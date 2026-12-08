#!/usr/bin/env node
// verify-web-search.mjs — OFFLINE checks for the Framework web-search governance pass (A7c). No server, no
// egress, no token: the Muns call is stubbed. Covers the pure `<ans>` parser + mapper (web-search-shared.js),
// the server-side caller's gating and failure handling (worker/web-search.mjs, with an injected fetch), and
// the contract wiring (framework-answer-shared.js / framework-evidence-shared.js) that lets a `web` item flow.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import {
  parseAnsTable, ansRowsToObjects, webEvidenceFromAns, buildGovernanceQuery,
  WEB_SEARCH_MAX_ROWS,
} from '../public/js/data/web-search-shared.js';
import { webSearchConfigured, fetchChatMuns, webEvidenceFor } from '../worker/web-search.mjs';
import { EVIDENCE_KINDS, QUESTION_EVIDENCE, FA_ANSWER_VERSION, renderEvidence } from '../public/js/data/framework-answer-shared.js';
import { assembleEvidence } from '../public/js/data/framework-evidence-shared.js';

let pass = 0, fail = 0;
// Checks run in order and an async check is AWAITED — before, its assertions resolved after the count was
// printed, so a failing async check could never fail the suite.
const queue = [];
const ok = (name, fn) => { queue.push([name, fn]); };

// A realistic chat-muns response body: prose + tool tags around one <ans> markdown table, mixed cell quality.
const SAMPLE = `<task>
<1>
<tool><s>searching the web…</s></tool>
<ans>| Date | Headline | Source | News Type | Key Datapoint / Event | Why It Matters | Impact | Link |
|---|---|---|---|---|---|---|---|
| 2026-11-20 | SEBI issues show-cause notice to Acme over related-party deals | Economic Times | Regulatory | SEBI SCN on RPTs | Governance overhang until resolved | Negative | https://ex.com/a |
| 2026-10-02 | Acme auditor flags going-concern qualification | Business Standard | Audit | Auditor qualification | Earnings-quality risk | Negative | not-a-url |
| last week | Promoter pledge rises to 45% | Mint | Pledge | Pledge up 12pp | Financing stress | Negative | https://ex.com/c |
</ans>
</1>
</task>
<summary>Three governance items found for Acme.</summary>`;

ok('parseAnsTable finds the table: 8-col header, 3 data rows, no tag/separator leakage', () => {
  const t = parseAnsTable(SAMPLE);
  assert.equal(t.header.length, 8, `header cols ${t.header.length}`);
  assert.equal(t.header[0].toLowerCase(), 'date');
  assert.equal(t.rows.length, 3, `rows ${t.rows.length}`);
  for (const r of t.rows) assert.equal(r.length, 8, 'each row padded/truncated to header width');
  assert.ok(!t.rows.some((r) => r.join('').includes('<')), 'no tag line slipped in as a row');
});

ok('ansRowsToObjects keys by lowercased header', () => {
  const objs = ansRowsToObjects(parseAnsTable(SAMPLE));
  assert.equal(objs.length, 3);
  assert.ok('headline' in objs[0] && 'link' in objs[0] && 'why it matters' in objs[0]);
});

ok('webEvidenceFromAns maps rows to web evidence, honestly', () => {
  const items = webEvidenceFromAns(SAMPLE);
  assert.equal(items.length, 3, `items ${items.length}`);
  assert.ok(items.every((i) => i.kind === 'web'), 'every item is kind web');
  assert.match(items[0].label, /SEBI show-cause|SEBI issues show-cause/i);
  assert.equal(items[0].url, 'https://ex.com/a', 'http link kept');
  assert.equal(items[0].date, '2026-11-20', 'ISO date kept');
  assert.match(items[0].text, /Governance overhang/, 'why-it-matters folded into the text');
  assert.match(items[0].text, /Economic Times/, 'source folded into the text');
  assert.equal(items[1].url, null, 'a non-http link is dropped to null, never shown as a link');
  assert.equal(items[2].date, null, 'a relative date ("last week") is null, never faked');
});

ok('webEvidenceFromAns dedupes by link/headline and honours the row cap', () => {
  const dup = SAMPLE.replace('</ans>', '| 2026-11-20 | SEBI issues show-cause notice to Acme over related-party deals | ET | Regulatory | dup | dup | Negative | https://ex.com/a |\n</ans>');
  assert.equal(webEvidenceFromAns(dup).length, 3, 'the duplicate link is folded');
  // Build 20 distinct rows; the cap keeps WEB_SEARCH_MAX_ROWS.
  let big = '<ans>| Date | Headline | Link |\n|---|---|---|\n';
  for (let i = 0; i < 20; i++) big += `| 2026-11-${String(i + 1).padStart(2, '0')} | Item number ${i} about Acme governance | https://ex.com/${i} |\n`;
  big += '</ans>';
  assert.equal(webEvidenceFromAns(big).length, WEB_SEARCH_MAX_ROWS, `capped at ${WEB_SEARCH_MAX_ROWS}`);
});

ok('parseAnsTable returns empty on a body with no table (never throws)', () => {
  const t = parseAnsTable('<task><ans>No credible governance items found.</ans></task>');
  assert.deepEqual(t, { header: [], rows: [] });
  assert.deepEqual(webEvidenceFromAns('garbage'), []);
  assert.deepEqual(webEvidenceFromAns(''), []);
});

ok('buildGovernanceQuery names the company + ticker, scopes to governance, asks for the <ans> table', () => {
  const q = buildGovernanceQuery({ company: 'Acme Industries Ltd', ticker: 'acme' });
  assert.match(q, /Acme Industries Ltd/);
  assert.match(q, /NSE: ACME/, 'ticker upper-cased into the query');
  assert.match(q, /governance/i);
  assert.match(q, /SEBI/);
  assert.match(q, /<ans>/, 'asks for the parseable table wrapper');
  // F2: the CG checklist's web-sourced red flags are asked for too.
  for (const re of [/ED, CBI, SFIO/, /past frauds, defaults/, /family disputes/, /political/, /PE funds or HNIs exiting/, /Regulation 30/, /operator-like/]) assert.match(q, re);
});

ok('webSearchConfigured is OFF without the flag, ON only with flag + token', () => {
  assert.equal(webSearchConfigured({}), false, 'nothing set');
  assert.equal(webSearchConfigured({ MUNS_TOKEN: 'x' }), false, 'token but no flag -> off (no accidental spend)');
  assert.equal(webSearchConfigured({ FRAMEWORK_WEB_SEARCH: '1' }), false, 'flag but no token -> off');
  assert.equal(webSearchConfigured({ MUNS_TOKEN: 'x', FRAMEWORK_WEB_SEARCH: '1' }), true, 'both -> on');
  // F2: the deployment switches it on (the desk approved the spend on 7 Dec 2026).
  const vars = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(vars, /"FRAMEWORK_WEB_SEARCH":\s*"1"/, 'wrangler.jsonc switches the web-search pass on');
});

ok('webEvidenceFor is a no-op when disabled (no fetch, [] with reason disabled)', async () => {
  let called = false;
  const r = await webEvidenceFor({ MUNS_TOKEN: 'x' }, { company: 'Acme', ticker: 'ACME' }, { fetchImpl: () => { called = true; throw new Error('should not fetch'); } });
  assert.deepEqual(r.items, []);
  assert.equal(r.reason, 'disabled');
  assert.equal(called, false, 'disabled must not make a network call');
});

ok('webEvidenceFor enabled: calls chat-muns correctly and parses the result', async () => {
  let seenUrl, seenAuth, seenBody;
  const fetchImpl = async (url, opts) => {
    seenUrl = url; seenAuth = opts.headers.Authorization; seenBody = JSON.parse(opts.body);
    return { ok: true, status: 200, text: async () => SAMPLE };
  };
  const r = await webEvidenceFor({ MUNS_TOKEN: 'tok123', FRAMEWORK_WEB_SEARCH: '1' }, { company: 'Acme', ticker: 'ACME' }, { fetchImpl });
  assert.equal(seenUrl, 'https://devde.muns.io/chat/chat-muns', 'the chat endpoint');
  assert.equal(seenAuth, 'Bearer tok123', 'the server-side token is the bearer');
  assert.equal(seenBody.query_context.WEB_SEARCH_ENABLED, true, 'web search is enabled in the request');
  assert.equal(seenBody.user_index, 124, 'a service token names its user (chat-muns 400s without user_index)');
  assert.ok(Array.isArray(seenBody.tasks) && /Acme/.test(seenBody.tasks[0]), 'the prompt is the governance query');
  assert.equal(r.reason, 'ok');
  assert.equal(r.items.length, 3);
});

ok('webEvidenceFor enabled: a 403 is a named failure, not a crash, and contributes []', async () => {
  const r = await webEvidenceFor({ MUNS_TOKEN: 't', FRAMEWORK_WEB_SEARCH: '1' }, { ticker: 'ACME' }, { fetchImpl: async () => ({ ok: false, status: 403, text: async () => 'blocked' }) });
  assert.deepEqual(r.items, []);
  assert.equal(r.reason, 'unauthorised');
});

ok('webEvidenceFor enabled: an upstream error keeps its status and the provider\'s own message, one short line', async () => {
  const r = await webEvidenceFor({ MUNS_TOKEN: 't', FRAMEWORK_WEB_SEARCH: '1' }, { ticker: 'ACME' }, { fetchImpl: async () => ({ ok: false, status: 500, text: async () => `{"statusCode":500,\n "message":"Internal error"}${'x'.repeat(400)}` }) });
  assert.equal(r.reason, 'upstream'); assert.equal(r.status, 500);
  assert.match(r.detail, /^\{"statusCode":500, "message":"Internal error"\}/); assert.equal(r.detail.length, 300);
});

ok('webEvidenceFor enabled: Muns\' nested { message: { message } } is kept as the reason, not the header', async () => {
  const body = JSON.stringify({ statusCode: 400, timestamp: 't', path: '/chat/chat-muns', requestId: 'r', sessionId: 's', message: { message: ['tasks must be a string'], error: 'Bad Request', statusCode: 400 } });
  const r = await webEvidenceFor({ MUNS_TOKEN: 't', FRAMEWORK_WEB_SEARCH: '1' }, { ticker: 'ACME' }, { fetchImpl: async () => ({ ok: false, status: 400, text: async () => body }) });
  assert.equal(r.status, 400); assert.equal(r.detail, '["tasks must be a string"]');
});

ok('webEvidenceFor enabled: a thrown fetch (host_not_allowed) contributes [] with reason network', async () => {
  const r = await webEvidenceFor({ MUNS_TOKEN: 't', FRAMEWORK_WEB_SEARCH: '1' }, { ticker: 'ACME' }, { fetchImpl: async () => { throw new Error('refused'); } });
  assert.deepEqual(r.items, []);
  assert.equal(r.reason, 'network');
});
ok('fetchChatMuns past its deadline reads as a timeout, not a failure', async () => {
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  await assert.rejects(() => fetchChatMuns({ MUNS_TOKEN: 't' }, 'q', { deadlineMs: 20, fetchImpl: hang }), (e) => e.reason === 'timeout');
});

ok('fetchChatMuns without a token throws a no-token reason (never a bare crash)', async () => {
  await assert.rejects(() => fetchChatMuns({}, 'q', { fetchImpl: async () => ({ ok: true, text: async () => '' }) }), (e) => e.reason === 'no-token');
});

ok("contract: 'web' is an evidence kind, the version was bumped, and the question hints stay valid", () => {
  assert.ok(EVIDENCE_KINDS.includes('web'), "'web' is a declared evidence kind");
  assert.equal(FA_ANSWER_VERSION, 5, 'answer version bumped so every company is re-asked under the new prompt');
  for (const [k, kinds] of Object.entries(QUESTION_EVIDENCE)) {
    for (const kind of kinds) assert.ok(EVIDENCE_KINDS.includes(kind), `${k} references an undeclared kind ${kind}`);
  }
});

ok('assembleEvidence now KEEPS a web extra (and still drops an unknown kind)', () => {
  const items = assembleEvidence({
    ticker: 'ACME',
    extra: [
      { kind: 'web', label: 'SEBI notice', url: 'https://ex.com/a', date: '2026-11-20', text: 'SEBI SCN on RPTs' },
      { kind: 'bogus', label: 'nope', text: 'x' },
    ],
  });
  const web = items.filter((i) => i.kind === 'web');
  assert.equal(web.length, 1, 'the web item is carried through as evidence');
  assert.equal(web[0].url, 'https://ex.com/a');
  assert.ok(!items.some((i) => i.kind === 'bogus'), 'an unknown kind is still dropped');
});

ok('renderEvidence prints a WEB SEARCH section when a web item is present', () => {
  const text = renderEvidence([{ kind: 'web', label: 'SEBI notice', url: 'https://ex.com/a', date: '2026-11-20', text: 'SEBI SCN on RPTs' }]);
  assert.match(text, /WEB SEARCH/);
  assert.match(text, /SEBI notice/);
});

for (const [name, fn] of queue) {
  try { await fn(); pass++; console.log(`  PASS  ${name}`); } catch (e) { fail++; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}
console.log(`\nverify-web-search: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
