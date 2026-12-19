#!/usr/bin/env node
// The ON-DEMAND Framework AI answers — store + route + the drill's row merge, tested where they are
// decided: the durable store (node:sqlite, as the Workers runtime drives it), the request handler with a
// mock env (ASSETS + Bedrock both stubbed), and the pure applyAiToRow merge. No server, no egress.
// Run: `node scripts/verify-framework-answer-store.mjs`

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { FrameworkAnswerStore, FRAMEWORK_ANSWER_OBJECT, FRAMEWORK_ANSWER_MAX_BYTES } from '../worker/framework-answer-store.mjs';
import { handleFrameworkAnswer } from '../worker/framework-answer.mjs';
import { applyAiToRow } from '../public/js/data/framework-rows.js';

let failures = 0, count = 0;
function test(name, fn) {
  count++;
  return Promise.resolve().then(fn).then(
    () => console.log(`  PASS  ${name}`),
    (error) => { failures++; console.log(`  FAIL  ${name}\n        ${error.message}`); },
  );
}

function storage() {
  const db = new DatabaseSync(':memory:');
  return { sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } } };
}
let clock = Date.parse('2026-11-30T09:00:00.000Z');
const makeStore = () => new FrameworkAnswerStore(storage(), { now: () => (clock += 1000) });
const PAYLOAD = (score = 2) => ({
  answers: { biz: { score, rationale: `ROCE 25% and 3-yr sales +15% — scores ${score} and not ${score - 1} because margins held.`, confidence: 'high', citations: [{ kind: 'financials', label: 'Screener fundamentals' }] } },
  gate: { value: 'unknown', rationale: null, citations: [] },
  answerVersion: 3, name: 'Test Co', evidenceKinds: ['financials'], sourceCount: 1,
});

// ---- the durable store -------------------------------------------------------------------------
await test('set → get round-trips the answer payload, server-stamped', () => {
  const s = makeStore();
  const w = s.set('TESTCO', { payload: PAYLOAD(2), model: 'claude-sonnet-5' });
  assert.equal(w.ok, true);
  const got = s.get('TESTCO');
  assert.equal(got.answers.biz.score, 2);
  assert.equal(got.model, 'claude-sonnet-5');
  assert.equal(got.answeredAt, w.generatedAt);
});

await test('validate refuses an empty answer and an oversized one — never a hollow or blob row', () => {
  const s = makeStore();
  assert.equal(s.set('TESTCO', { payload: { answers: {} } }).ok, false);               // nothing scored
  assert.equal(s.set('TESTCO', { payload: { answers: { biz: { score: null } } } }).ok, false);
  const huge = { answers: { biz: { score: 2, rationale: 'x'.repeat(FRAMEWORK_ANSWER_MAX_BYTES + 10), citations: [] } } };
  assert.equal(s.set('TESTCO', { payload: huge }).reason, 'too-large');
  assert.equal(s.get('TESTCO'), null);
});

await test('claim is EXCLUSIVE, state reports generating, and a set clears the claim', () => {
  const s = makeStore();
  const a = s.claim('TESTCO', { id: 'a' });
  assert.equal(a.acquired, true);
  assert.equal(s.claim('TESTCO', { id: 'b' }).acquired, false);   // someone else holds it — do not generate
  assert.ok(s.state('TESTCO').generating);                        // reported while it holds
  s.set('TESTCO', { payload: PAYLOAD(1) });                       // the run landed
  assert.equal(s.state('TESTCO').generating, null);               // claim cleared
});

await test('seed inserts only where absent; a set is a conditional replace via expect', () => {
  const s = makeStore();
  const seeded = s.seed('TESTCO', { payload: PAYLOAD(2), generatedAt: '2026-11-28T00:00:00.000Z' });
  assert.equal(seeded.applied, true);
  assert.equal(s.seed('TESTCO', { payload: PAYLOAD(0) }).applied, false); // never overwrites
  assert.equal(s.get('TESTCO').answers.biz.score, 2);
  const stale = s.set('TESTCO', { payload: PAYLOAD(1), expect: 'WRONG' });
  assert.equal(stale.reason, 'stale');                            // a late re-save cannot clobber a newer copy
});

// ---- the drill's row merge (typed > AI > proxy, monotonic) -------------------------------------
await test('applyAiToRow: typed wins, AI fills the rest, keeps a reading where the fresh answer is silent', () => {
  const criteria = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  const row = {
    scores: { a: 2, b: 1, c: 0 }, source: { a: 'typed', b: 'auto', c: 'ai' },
    aiBasis: { c: 'old ai' }, aiCitations: {}, aiConfidence: {}, autoBasis: { b: 'ROCE 12%' }, rationale: {},
    gate: null, gateSource: null, total: 3, scoredCount: 3, typedCount: 1, autoCount: 1, aiCount: 1, aiModel: null, aiAnsweredAt: null, max: 6,
  };
  const aiRec = {
    answers: { a: { score: 0, rationale: 'ai a' }, b: { score: 2, rationale: 'ai b', citations: [{ kind: 'concall', label: 'call' }] }, c: { score: null } },
    gate: { value: 'fail', rationale: 'pledge 60%', citations: [{ kind: 'announcement', label: 'x' }] }, model: 'claude', answeredAt: '2026-11-30T10:00:00Z',
  };
  const out = applyAiToRow(row, criteria, aiRec);
  assert.equal(out.scores.a, 2, 'typed a is untouched');
  assert.equal(out.source.a, 'typed');
  assert.equal(out.scores.b, 2, 'b took the fresh AI score over the proxy');
  assert.equal(out.source.b, 'ai');
  assert.equal(out.scores.c, 0, 'c kept its existing AI reading (fresh answer was null)');
  assert.equal(out.gate, 'fail');
  assert.equal(out.gateSource, 'ai');
  assert.equal(out.total, 4);        // 2 + 2 + 0
  assert.equal(out.typedCount, 1);
  assert.equal(out.aiCount, 2);      // b and c
  assert.notEqual(out, row, 'pure — returns a new row');
});

// ---- the route, end to end (ASSETS + Bedrock stubbed) ------------------------------------------
function mockEnv(store, { hasBinding = true, limiterOk = true, extraAssets = {} } = {}) {
  const assets = {
    '/data/framework.json': { criteria: [{ key: 'biz', label: 'Business quality', question: 'Good?', levels: ['weak', 'ok', 'strong'] }], gate: { label: 'Governance' } },
    '/data/funnel-fundamentals.json': { companies: [{ ticker: 'TESTCO', roce: 25, opmPct: 20, salesGrowth3y: 15, revenueSeries: [100, 120], patSeries: [10, 14] }] },
    '/data/screener-announcements.json': { rows: [] },
    '/data/concall-scans.json': { rows: [] },
    '/data/broker-reports.json': { reports: [] },
    ...extraAssets,
  };
  return {
    CLAUDE_KEY: 'ABSK-dummy-key-for-tests-only-00000',
    ASSETS: { fetch: async (u) => {
      const path = (u instanceof URL ? u : new URL(u.url || u)).pathname;
      return path in assets ? Response.json(assets[path]) : new Response('not found', { status: 404 });
    } },
    FRAMEWORK_ANSWER: hasBinding ? { getByName: (name) => { assert.equal(name, FRAMEWORK_ANSWER_OBJECT); return {
      frameworkAnswerState: (t) => store.state(t), frameworkAnswerList: () => store.list(),
      frameworkAnswerWrite: (mode, t, p) => store.write(mode, t, p),
    }; } } : undefined,
    FRAMEWORK_IDEA_LIMITER: { limit: async () => ({ success: limiterOk }) },
  };
}
const ORIGIN = 'https://glow.test';
const req = (method, { body, query = '' } = {}) => new Request(`${ORIGIN}/api/framework-answer${query}`, {
  method, headers: { accept: 'application/json', origin: ORIGIN, 'sec-fetch-site': 'same-origin', ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

// The (stubbed) model's tool-call answer — overridable per test so a deliberately imperfect reply can
// be exercised against the route's lenient validation.
let modelAnswer = {
  answers: [{ criterion: 'biz', score: 2, rationale: 'ROCE 25% with OPM 20% and 3-yr sales +15% — scores 2 and not 1 because returns and growth are both high.', confidence: 'high', citations: [{ kind: 'financials', label: 'Screener fundamentals' }] }],
  gate: { value: 'unknown', rationale: '', citations: [] },
};
const realFetch = globalThis.fetch;
let lastModelBody = null;
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('bedrock-runtime')) {
    lastModelBody = String(opts?.body || '');
    return Response.json({ stop_reason: 'tool_use', model: 'claude-sonnet-5',
      content: [{ type: 'tool_use', name: 'record_framework_answer', input: modelAnswer }] });
  }
  return realFetch(url, opts);
};

// First, while the Worker's asset cache is empty: the broker feed keeps days 31-60 in a second file it
// names (19 Dec 2026), and the on-demand answer reads both, as the batch runner does.
await test('POST generate reads the broker window across both broker files', async () => {
  const report = (id, broker) => ({ id, broker, ticker: 'TESTCO', company: 'Test Co', named: 'Test Co', kind: 'view', rating: 'BUY',
    stance: 'bullish', points: `${broker} sees order wins`, publishedAt: '2026-12-01T05:00:00.000Z', url: `https://t.me/researchreportss/${id}` });
  const extraAssets = {
    '/data/broker-reports.json': { schemaVersion: 1, windowDays: 60, olderFile: 'broker-reports-older.json', reports: [report('2:TESTCO', 'Recent Securities')] },
    '/data/broker-reports-older.json': { schemaVersion: 1, windowDays: 60, reports: [report('1:TESTCO', 'Older Capital')] },
  };
  lastModelBody = null;
  const res = await handleFrameworkAnswer(req('POST', { body: { mode: 'generate', ticker: 'TESTCO', name: 'Test Co' } }), mockEnv(makeStore(), { extraAssets }), { waitUntil() {} });
  const b = await res.json();
  assert.equal(b.ok, true, `generate failed: ${b.reason}`);
  assert.match(lastModelBody || '', /Recent Securities/, 'the last 30 days reach the model');
  assert.match(lastModelBody || '', /Older Capital/, 'days 31-60 reach the model too');
});

await test('GET ?ticker before any generation → answer:null', async () => {
  const res = await handleFrameworkAnswer(req('GET', { query: '?ticker=TESTCO' }), mockEnv(makeStore()), null);
  const b = await res.json();
  assert.equal(b.ok, true);
  assert.equal(b.answer, null);
});

await test('POST generate → reads documents, runs the (stubbed) model, validates, SAVES and returns the answer', async () => {
  const store = makeStore();
  const env = mockEnv(store);
  const res = await handleFrameworkAnswer(req('POST', { body: { mode: 'generate', ticker: 'TESTCO', name: 'Test Co' } }), env, { waitUntil() {} });
  const b = await res.json();
  assert.equal(b.ok, true, `generate failed: ${b.reason}`);
  assert.equal(b.started, true);
  assert.equal(b.answer.answers.biz.score, 2);
  assert.match(b.answer.answers.biz.rationale, /scores 2 and not 1/);
  // and it was saved for the desk: a later GET returns it with no further model call
  const got = await (await handleFrameworkAnswer(req('GET', { query: '?ticker=TESTCO' }), env, null)).json();
  assert.equal(got.answer.answers.biz.score, 2);
});

// REGRESSION for the live "Couldn't generate just now (bad-answer)": a model reply with a non-http
// citation url and an uncited fail gate used to throw in validateAnswers and fail the whole generation.
// The route validates leniently now, so the answer is salvaged (link dropped, gate -> unknown) and saved.
await test('POST generate salvages an imperfect model reply instead of failing with bad-answer', async () => {
  const saved = modelAnswer;
  modelAnswer = {
    answers: [{ criterion: 'biz', score: 2, rationale: 'ROCE 25%, OPM 20%, 3-yr sales +15% — scores 2 not 1 because both are high.', confidence: 'high', citations: [{ kind: 'financials', label: 'Screener fundamentals', url: 'Screener' }] }],
    gate: { value: 'fail', rationale: 'a general governance remark', citations: [] },
  };
  try {
    const res = await handleFrameworkAnswer(req('POST', { body: { mode: 'generate', ticker: 'TESTCO', name: 'Test Co' } }), mockEnv(makeStore()), { waitUntil() {} });
    const b = await res.json();
    assert.equal(b.ok, true, `generate failed: ${b.reason}`);           // was 'bad-answer' before the lenient fix
    assert.equal(b.answer.answers.biz.score, 2, 'the scored answer is kept');
    assert.equal(b.answer.answers.biz.citations[0].url, null, 'the non-http link is dropped, the citation is kept');
    assert.equal(b.answer.gate.value, 'unknown', 'an uncited fail gate degrades to unknown');
  } finally { modelAnswer = saved; }
});

await test('POST generate while another reader holds the claim → started:false (do not pay twice)', async () => {
  const store = makeStore();
  store.claim('TESTCO', { id: 'someone-else' });
  const res = await handleFrameworkAnswer(req('POST', { body: { mode: 'generate', ticker: 'TESTCO' } }), mockEnv(store), { waitUntil() {} });
  const b = await res.json();
  assert.equal(b.ok, true);
  assert.equal(b.started, false);
  assert.ok(b.since);
});

await test('a deployment without the binding answers 503 (never a false "no answer")', async () => {
  const res = await handleFrameworkAnswer(req('GET', { query: '?ticker=TESTCO' }), mockEnv(makeStore(), { hasBinding: false }), null);
  assert.equal(res.status, 503);
  const b = await res.json();
  assert.equal(b.ok, false);
});

await test('a cross-origin POST is refused (same-origin writes only)', async () => {
  const bad = new Request(`${ORIGIN}/api/framework-answer`, { method: 'POST', headers: { origin: 'https://evil.test', 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }, body: '{"mode":"generate","ticker":"TESTCO"}' });
  const res = await handleFrameworkAnswer(bad, mockEnv(makeStore()), null);
  assert.equal(res.status, 403);
});

await test('F2: the web-search record survives a save → read round trip', () => {
  const s = makeStore();
  s.set('WEBCO', { payload: { ...PAYLOAD(2), webSearch: { reason: 'timeout', items: 0 } }, model: 'm' });
  assert.deepEqual(s.get('WEBCO').webSearch, { reason: 'timeout', items: 0 });
  s.set('WEBUP', { payload: { ...PAYLOAD(2), webSearch: { reason: 'upstream', items: 0, status: 502, detail: 'Bad gateway' } }, model: 'm' });
  assert.deepEqual(s.get('WEBUP').webSearch, { reason: 'upstream', items: 0, status: 502, detail: 'Bad gateway' }, 'the status and the provider\'s message are kept');
  s.set('OLDCO', { payload: PAYLOAD(2), model: 'm' });
  assert.equal(s.get('OLDCO').webSearch, null, 'an answer saved before the record existed reads null, not a made-up reason');
});

globalThis.fetch = realFetch;
console.log(`\nverify-framework-answer-store: ${count - failures}/${count} passed`);
process.exit(failures ? 1 : 0);
