#!/usr/bin/env node
// The shared Framework "5-Minute Idea" report store + route, tested where they are decided — the
// durable store (node:sqlite, exactly as the Workers runtime drives it) and the request handler with
// a mock env. No server, no egress. Run: `node scripts/verify-framework-idea.mjs`.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FrameworkIdeaStore, FRAMEWORK_IDEA_OBJECT, FRAMEWORK_IDEA_MAX_BYTES, FRAMEWORK_IDEA_CLAIM_MS } from '../worker/framework-idea-store.mjs';
import { handleFrameworkIdea, frameworkIdeaArchiver, FRAMEWORK_IDEAS_ARCHIVE_WORKFLOW } from '../worker/framework-idea.mjs';
import { planArchive, archivedReport, archiveOnce } from './archive-framework-ideas.mjs';

// The browser module reads `localStorage`; give node one per simulated device.
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() };
}
globalThis.localStorage = memoryStorage();
const idea = await import('../public/js/data/framework-idea.js');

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
let clock = Date.parse('2026-11-26T09:00:00.000Z');
const makeStore = () => new FrameworkIdeaStore(storage(), { now: () => (clock += 1000) });

// A mock env whose FRAMEWORK_IDEA binding delegates to one real store, so the route is tested end to end.
function mockEnv(store, { limiterOk = true, hasLimiter = true, hasBinding = true } = {}) {
  return {
    FRAMEWORK_IDEA: hasBinding ? { getByName: (name) => { assert.equal(name, FRAMEWORK_IDEA_OBJECT); return {
      frameworkIdeaGet: (t) => store.get(t), frameworkIdeaSet: (t, p) => store.set(t, p),
      frameworkIdeaState: (t) => store.state(t), frameworkIdeaList: () => store.list(),
      frameworkIdeaWrite: (mode, t, p) => ({ set: () => store.set(t, p), seed: () => store.seed(t, p), claim: () => store.claim(t, p), release: () => store.release(t, p) }[mode] || (() => ({ ok: false, reason: 'mode' })))(),
    }; } } : undefined,
    FRAMEWORK_IDEA_LIMITER: hasLimiter ? { limit: async () => ({ success: limiterOk }) } : undefined,
  };
}
const ORIGIN = 'https://glow.test';
function req(method, { body = undefined, origin = ORIGIN, site = 'same-origin', ctype = 'application/json', query = '' } = {}) {
  const headers = { accept: 'application/json' };
  if (origin) headers.origin = origin;
  if (site) headers['sec-fetch-site'] = site;
  if (ctype && method !== 'GET') headers['content-type'] = ctype;
  return new Request(`${ORIGIN}/api/framework-idea${query}`, { method, headers, body });
}

const REPORT = '## VERDICT: Buy\n\nSome **detailed** markdown report with figures ₹1,234cr.';

await (async () => {
  console.log('\n— the store —');

  await test('set then get returns the report, server-stamped', () => {
    const store = makeStore();
    const w = store.set('infy', { text: REPORT, model: 'claude' });
    assert.equal(w.ok, true);
    assert.equal(w.ticker, 'INFY', 'ticker is normalised');
    const got = store.get('INFY');
    assert.equal(got.text, REPORT);
    assert.equal(got.model, 'claude');
    assert.ok(got.generatedAt, 'the server stamps when it was saved');
  });

  await test('get normalises the ticker and unknown is null', () => {
    const store = makeStore();
    store.set('HAL', { text: REPORT });
    assert.equal(store.get(' hal ').text, REPORT, 'case + whitespace normalised');
    assert.equal(store.get('NOPE'), null);
    assert.equal(store.get(''), null);
  });

  await test('regenerate overwrites the shared copy (last writer wins)', () => {
    const store = makeStore();
    store.set('INFY', { text: 'old report' });
    const first = store.get('INFY').generatedAt;
    store.set('INFY', { text: 'new report', model: 'claude' });
    const got = store.get('INFY');
    assert.equal(got.text, 'new report');
    assert.ok(got.generatedAt >= first, 'the stamp advanced');
    assert.equal(store.count(), 1, 'still one row per ticker');
  });

  await test('empty text and a missing ticker are refused, never stored', () => {
    const store = makeStore();
    assert.equal(store.set('INFY', { text: '   ' }).reason, 'empty');
    assert.equal(store.set('', { text: REPORT }).reason, 'invalid-ticker');
    assert.equal(store.count(), 0);
  });

  await test('an oversized report is refused rather than truncated', () => {
    const store = makeStore();
    const huge = 'x'.repeat(FRAMEWORK_IDEA_MAX_BYTES + 1);
    assert.equal(store.set('INFY', { text: huge }).reason, 'too-large');
    assert.equal(store.get('INFY'), null);
    // Exactly at the cap is allowed.
    assert.equal(store.set('INFY', { text: 'y'.repeat(FRAMEWORK_IDEA_MAX_BYTES) }).ok, true);
  });

  console.log('\n— the route —');

  await test('GET returns a saved report; an unknown company is idea:null, never an error', async () => {
    const store = makeStore();
    store.set('INFY', { text: REPORT });
    const env = mockEnv(store);
    const hit = await handleFrameworkIdea(req('GET', { query: '?ticker=INFY' }), env);
    assert.equal(hit.status, 200);
    const body = await hit.json();
    assert.equal(body.ok, true);
    assert.equal(body.idea.text, REPORT);
    const miss = await handleFrameworkIdea(req('GET', { query: '?ticker=NOPE' }), env);
    const missBody = await miss.json();
    assert.equal(missBody.ok, true);
    assert.equal(missBody.idea, null, 'read happened, nothing stored → null, not a failure');
  });

  await test('a same-origin POST saves it for everyone', async () => {
    const store = makeStore();
    const res = await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'cyient', text: REPORT, model: 'claude' }) }), mockEnv(store));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.ticker, 'CYIENT');
    assert.equal(store.get('CYIENT').text, REPORT, 'the shared store now holds it');
  });

  await test('a cross-site POST is refused (it reaches here past the CORS-* preflight)', async () => {
    const store = makeStore();
    const res = await handleFrameworkIdea(req('POST', { origin: 'https://evil.test', site: 'cross-site', body: JSON.stringify({ ticker: 'INFY', text: REPORT }) }), mockEnv(store));
    assert.equal(res.status, 403);
    assert.equal((await res.json()).reason, 'origin');
    assert.equal(store.count(), 0, 'nothing was written');
  });

  await test('a rate-limited POST is 429 and writes nothing', async () => {
    const store = makeStore();
    const res = await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'INFY', text: REPORT }) }), mockEnv(store, { limiterOk: false }));
    assert.equal(res.status, 429);
    assert.equal(store.count(), 0);
  });

  await test('an empty body is a 400 and a non-POST/GET method is 405', async () => {
    const store = makeStore();
    const empty = await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'INFY', text: '' }) }), mockEnv(store));
    assert.equal(empty.status, 400);
    const bad = await handleFrameworkIdea(req('PUT', { body: '{}' }), mockEnv(store));
    assert.equal(bad.status, 405);
  });

  await test('a missing binding or limiter degrades to 503, never a crash', async () => {
    const store = makeStore();
    assert.equal((await handleFrameworkIdea(req('GET', { query: '?ticker=INFY' }), mockEnv(store, { hasBinding: false }))).status, 503);
    assert.equal((await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'INFY', text: REPORT }) }), mockEnv(store, { hasLimiter: false }))).status, 503);
  });


  console.log('\n— the store: seed, claim, list —');

  await test('a seed inserts only where the store has nothing, keeping the original generation date', () => {
    const store = makeStore();
    const w = store.seed('hal', { text: REPORT, generatedAt: '2026-11-20T08:00:00.000Z' });
    assert.equal(w.ok, true);
    assert.equal(w.applied, true);
    assert.equal(store.get('HAL').generatedAt, '2026-11-20T08:00:00.000Z', 'the date it was really written travels');
    const again = store.seed('HAL', { text: 'an older device copy', generatedAt: '2026-11-01T08:00:00.000Z' });
    assert.equal(again.applied, false, 'a seed never overwrites');
    assert.equal(store.get('HAL').text, REPORT, 'the shared copy is untouched');
  });

  await test('a seed with a future or implausible date is stamped with the server clock instead', () => {
    const store = makeStore();
    store.seed('A1', { text: REPORT, generatedAt: '2099-01-01T00:00:00.000Z' });
    store.seed('A2', { text: REPORT, generatedAt: '2019-01-01T00:00:00.000Z' });
    store.seed('A3', { text: REPORT, generatedAt: 'not a date' });
    for (const t of ['A1', 'A2', 'A3']) assert.ok(Date.parse(store.get(t).generatedAt) >= Date.parse('2026-11-26T09:00:00.000Z'), `${t} carries the server time`);
  });

  await test('a ticker that could escape a file path is refused by every write', () => {
    const store = makeStore();
    for (const bad of ['../X', 'A B', 'X/Y', 'A\\B', '-LEADING', 'x'.repeat(41)]) {
      assert.equal(store.set(bad, { text: REPORT }).reason, 'invalid-ticker', bad);
      assert.equal(store.seed(bad, { text: REPORT }).reason, 'invalid-ticker', bad);
      assert.equal(store.claim(bad).reason, 'invalid-ticker', bad);
      assert.equal(store.get(bad), null, bad);
    }
    for (const good of ['M&M', 'BAJAJ-AUTO', 'NAM-INDIA', 'TRAVELFOOD', '3MINDIA']) assert.equal(store.set(good, { text: REPORT }).ok, true, good);
    assert.equal(store.count(), 5);
  });

  await test('a claim says "being written" until the report lands or the claim expires', () => {
    let now = Date.parse('2026-11-26T09:00:00.000Z');
    const store = new FrameworkIdeaStore(storage(), { now: () => now });
    assert.equal(store.state('INFY').generating, null);
    store.claim('INFY');
    assert.ok(store.state('INFY').generating?.since, 'a fresh claim is reported');
    now += 30_000;
    store.set('INFY', { text: REPORT });
    assert.equal(store.state('INFY').generating, null, 'a set clears the claim it answered');
    now += 60_000;
    store.claim('HAL');
    now += FRAMEWORK_IDEA_CLAIM_MS + 1;
    assert.equal(store.state('HAL').generating, null, 'an expired claim holds nobody back');
    store.claim('INFY');
    assert.ok(store.state('INFY').generating, 'a regeneration claim newer than the saved copy is reported');
    store.release('INFY');
    assert.equal(store.state('INFY').generating, null, 'a released claim is gone');
  });

  await test('a claim is exclusive: a second reader is refused while it holds, unless it forces', () => {
    let now = Date.parse('2026-11-26T09:00:00.000Z');
    const store = new FrameworkIdeaStore(storage(), { now: () => now });
    assert.equal(store.claim('INFY', { id: 'a' }).acquired, true, 'the first reader gets it');
    const second = store.claim('INFY', { id: 'b' });
    assert.equal(second.acquired, false, 'the second reader is refused, so it does not pay');
    assert.ok(second.since, 'and is told when the first run began');
    assert.equal(store.claim('INFY', { id: 'a' }).acquired, true, 'the owner may renew its own claim');
    store.release('INFY', { id: 'b' });
    assert.ok(store.state('INFY').generating, 'a release by somebody else frees nothing');
    assert.equal(store.claim('INFY', { id: 'b', force: true }).acquired, true, '"Generate anyway" forces it');
    store.release('INFY', { id: 'b' });
    assert.equal(store.state('INFY').generating, null, 'the owner releases it');
    store.claim('HAL', { id: 'a' });
    now += FRAMEWORK_IDEA_CLAIM_MS + 1;
    assert.equal(store.claim('HAL', { id: 'b' }).acquired, true, 'an expired claim is free to take');
  });

  await test('a conditional set lands only while the row still holds the expected version', () => {
    const store = makeStore();
    assert.equal(store.set('INFY', { text: 'first', expect: null }).ok, true, 'expect null: there was no copy — lands');
    const x = store.get('INFY').generatedAt;
    assert.equal(store.set('INFY', { text: 'again', expect: null }).reason, 'stale', 'expect null over a row is refused');
    store.set('INFY', { text: 'Y by another reader' });
    const stale = store.set('INFY', { text: 'late re-save based on X', expect: x });
    assert.equal(stale.ok, false);
    assert.equal(stale.reason, 'stale');
    assert.equal(stale.generatedAt, store.get('INFY').generatedAt, 'and names the current version');
    assert.equal(store.get('INFY').text, 'Y by another reader', 'the newer copy is untouched');
    assert.equal(store.set('INFY', { text: 'based on Y', expect: store.get('INFY').generatedAt }).ok, true, 'the matching version lands');
  });

  await test('list carries every ticker and date and no report text', () => {
    const store = makeStore();
    store.set('INFY', { text: REPORT, model: 'claude' });
    store.seed('HAL', { text: REPORT, generatedAt: '2026-11-20T08:00:00.000Z' });
    const list = store.list();
    assert.deepEqual(list.map((r) => r.ticker), ['HAL', 'INFY']);
    assert.ok(list.every((r) => r.generatedAt && !('text' in r)));
  });

  console.log('\n— the route: modes, list, failures —');

  await test('GET reports a run in flight; ?list=1 lists without text', async () => {
    const store = makeStore();
    store.claim('INFY');
    store.set('HAL', { text: REPORT });
    const env = mockEnv(store);
    const body = await (await handleFrameworkIdea(req('GET', { query: '?ticker=INFY' }), env)).json();
    assert.equal(body.idea, null);
    assert.ok(body.generating?.since, 'the second reader is told it is being written');
    const list = await (await handleFrameworkIdea(req('GET', { query: '?list=1' }), env)).json();
    assert.equal(list.ok, true);
    assert.deepEqual(list.ideas.map((r) => r.ticker), ['HAL']);
    assert.equal(JSON.stringify(list).includes('detailed'), false, 'no report text in the list');
  });

  await test('a store that cannot be read is a 503 with no idea field — never an empty report', async () => {
    const env = { FRAMEWORK_IDEA: { getByName: () => ({ frameworkIdeaState: async () => { throw new Error('object reset'); } }) } };
    const res = await handleFrameworkIdea(req('GET', { query: '?ticker=INFY' }), env);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal('idea' in body, false);
  });

  await test('onSaved runs after a set and a landed seed, never after a claim or a refused seed', async () => {
    const store = makeStore();
    const env = mockEnv(store);
    const saved = [];
    const post = (body) => handleFrameworkIdea(req('POST', { body: JSON.stringify(body) }), env, null, { onSaved: (t) => { saved.push(t); } });
    assert.equal((await post({ mode: 'claim', ticker: 'INFY' })).status, 200);
    assert.equal((await post({ mode: 'set', ticker: 'INFY', text: REPORT })).status, 200);
    assert.equal((await post({ mode: 'seed', ticker: 'HAL', text: REPORT, generatedAt: '2026-11-20T08:00:00.000Z' })).status, 200);
    const refused = await (await post({ mode: 'seed', ticker: 'HAL', text: 'older' })).json();
    assert.equal(refused.applied, false);
    assert.equal((await post({ mode: 'release', ticker: 'INFY' })).status, 200);
    assert.deepEqual(saved, ['INFY', 'HAL']);
    assert.equal((await post({ mode: 'bogus', ticker: 'INFY' })).status, 400);
  });

  await test('a stale conditional set is a 409 naming the current version, and writes nothing', async () => {
    const store = makeStore();
    store.set('INFY', { text: 'Y' });
    const res = await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'INFY', text: 'late', expect: '2026-01-01T00:00:00.000Z' }) }), mockEnv(store));
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.reason, 'stale');
    assert.equal(body.generatedAt, store.get('INFY').generatedAt);
    assert.equal(store.get('INFY').text, 'Y');
  });

  await test('a report with many newlines and quotes still fits the request bound', async () => {
    const store = makeStore();
    const text = ('"quoted"\n'.repeat(Math.ceil(FRAMEWORK_IDEA_MAX_BYTES / 9))).slice(0, FRAMEWORK_IDEA_MAX_BYTES - 10);
    const res = await handleFrameworkIdea(req('POST', { body: JSON.stringify({ ticker: 'INFY', text }) }), mockEnv(store));
    assert.equal(res.status, 200, 'JSON escaping roughly doubles the bytes; the bound allows it');
    assert.equal(store.get('INFY').text, text.trim());
  });

  console.log('\n— the GitHub archive —');

  await test('the archiver dispatches the archive workflow with the server-held token, and nothing without one', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); };
    const out = await frameworkIdeaArchiver({ GH_DISPATCH_TOKEN: 'ghs_test', GH_REPO: 'techmuns/Glow-Central-Research', GH_REF: 'main' }, { fetchImpl })('INFY');
    assert.equal(out.dispatched, true);
    assert.equal(calls[0].url, `https://api.github.com/repos/techmuns/Glow-Central-Research/actions/workflows/${FRAMEWORK_IDEAS_ARCHIVE_WORKFLOW}/dispatches`);
    assert.equal(calls[0].init.headers.authorization, 'Bearer ghs_test');
    assert.deepEqual(JSON.parse(calls[0].init.body), { ref: 'main', inputs: { source: 'auto' } });
    calls.length = 0;
    assert.equal((await frameworkIdeaArchiver({ GH_REPO: 'techmuns/Glow-Central-Research' }, { fetchImpl })('INFY')).reason, 'no-token');
    assert.equal(calls.length, 0);
    const refused = await frameworkIdeaArchiver({ GH_DISPATCH_TOKEN: 't', GH_REPO: 'a/b' }, { fetchImpl: async () => new Response('{}', { status: 422 }) })('INFY');
    assert.equal(refused.dispatched, false, 'a refusal is reported, never thrown');
  });

  await test('planArchive takes new and newer reports only; archivedReport refuses an unusable one', () => {
    const index = { ideas: { HAL: { generatedAt: '2026-11-20T08:00:00.000Z' }, INFY: { generatedAt: '2026-11-25T08:00:00.000Z' } } };
    const plan = planArchive(index, [
      { ticker: 'HAL', generatedAt: '2026-11-20T08:00:00.000Z' },   // unchanged
      { ticker: 'INFY', generatedAt: '2026-11-26T08:00:00.000Z' },  // regenerated
      { ticker: 'TRAVELFOOD', generatedAt: '2026-11-26T09:00:00.000Z' }, // new
      { ticker: '../ETC', generatedAt: '2026-11-26T09:00:00.000Z' },   // never a file
    ]);
    assert.deepEqual(plan.map((p) => p.ticker), ['INFY', 'TRAVELFOOD']);
    assert.equal(archivedReport('INFY', { ticker: 'INFY', text: '  ', generatedAt: '2026-11-26T08:00:00.000Z' }), null);
    assert.equal(archivedReport('INFY', { ticker: 'HAL', text: REPORT, generatedAt: '2026-11-26T08:00:00.000Z' }), null);
    assert.equal(archivedReport('INFY', { ticker: 'INFY', text: 'x'.repeat(FRAMEWORK_IDEA_MAX_BYTES + 1), generatedAt: '2026-11-26T08:00:00.000Z' }), null);
    assert.equal(archivedReport('INFY', { ticker: 'INFY', text: REPORT, generatedAt: '2026-11-26T08:00:00.000Z' }).text, REPORT);
  });

  await test('archiveOnce commits what the store holds, never deletes, and a failed read writes nothing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fw-ideas-'));
    const store = makeStore();
    store.set('INFY', { text: REPORT, model: 'claude' });
    store.seed('HAL', { text: 'HAL report', generatedAt: '2026-11-20T08:00:00.000Z' });
    const env = mockEnv(store);
    const fetchImpl = async (url) => handleFrameworkIdea(new Request(url), env);
    const first = await archiveOnce({ origin: ORIGIN, dir, fetchImpl });
    assert.deepEqual(first.written.sort(), ['HAL', 'INFY']);
    const infy = JSON.parse(await readFile(join(dir, 'INFY.json'), 'utf8'));
    assert.equal(infy.text, REPORT);
    const index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
    assert.deepEqual(Object.keys(index.ideas), ['HAL', 'INFY']);
    const second = await archiveOnce({ origin: ORIGIN, dir, fetchImpl });
    assert.equal(second.written.length, 0, 'an unchanged store writes nothing (no empty commit)');
    // The store loses a row: the archive keeps its file.
    const emptyEnv = mockEnv(makeStore());
    await archiveOnce({ origin: ORIGIN, dir, fetchImpl: async (url) => handleFrameworkIdea(new Request(url), emptyEnv) });
    assert.ok((await readdir(dir)).includes('HAL.json'), 'nothing is deleted');
    // A failed list read throws and leaves every file as it was.
    const before = await readFile(join(dir, 'index.json'), 'utf8');
    await assert.rejects(archiveOnce({ origin: ORIGIN, dir, fetchImpl: async () => new Response('{"ok":false}', { status: 503 }) }));
    assert.equal(await readFile(join(dir, 'index.json'), 'utf8'), before);
  });

  console.log('\n— the reader (public/js/data/framework-idea.js), end to end against the store —');

  // A simulated site: the real route over a real store, plus the committed archive as static files.
  function site({ store, files = new Map(), apiStatus = null, getStatus = null, malformed = false, failPosts = 0 } = {}) {
    const env = mockEnv(store);
    const calls = [];
    let postsToFail = failPosts;
    const fetchImpl = async (input, init = {}) => {
      const url = new URL(String(input), `${ORIGIN}/`);
      const method = init.method || 'GET';
      calls.push(`${method} ${url.pathname}${url.search}`);
      if (url.pathname === '/api/research') throw new Error('a read must never reach the AI writer');
      if (url.pathname === '/api/framework-idea') {
        if (apiStatus || (getStatus && method === 'GET')) return new Response(JSON.stringify({ ok: false, reason: 'framework-idea-unavailable' }), { status: apiStatus || getStatus });
        if (malformed) return new Response('{}', { status: 200 });
        if (method === 'POST' && postsToFail > 0) { postsToFail--; return new Response('{"ok":false,"reason":"framework-idea-unavailable"}', { status: 503 }); }
        const headers = { ...(init.headers || {}), origin: ORIGIN, 'sec-fetch-site': 'same-origin' };
        return handleFrameworkIdea(new Request(url, { method, headers, body: init.body }), env);
      }
      if (url.pathname.startsWith('/data/framework-ideas/')) {
        assert.equal(init.headers?.['x-sattva-refresh'], '1', 'archive reads take the service worker\'s network-first path');
        const name = decodeURIComponent(url.pathname.slice('/data/framework-ideas/'.length));
        return files.has(name) ? new Response(JSON.stringify(files.get(name)), { status: 200 }) : new Response('', { status: 404 });
      }
      return new Response('', { status: 404 });
    };
    return { fetchImpl, calls };
  }
  const writerFor = (text) => {
    const w = async ({ isCurrent, onText }) => {
      w.calls++;
      onText?.(text.slice(0, 10));
      assert.equal(isCurrent(), true, 'the run is never cancelled by its popup closing');
      return { status: 'ok', text };
    };
    w.calls = 0;
    return w;
  };
  const noWait = () => Promise.resolve();
  const device = () => { globalThis.localStorage = memoryStorage(); };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  await test('generated once on one device, a second reader on another device reads it — no generation call', async () => {
    const store = makeStore();
    const { fetchImpl, calls } = site({ store });
    device();
    const writerA = writerFor(REPORT);
    const job = idea.generateIdea({ ticker: 'travelfood', name: 'Travel Food' }, { writer: writerA, fetchImpl, wait: noWait });
    await job.done;
    assert.equal(writerA.calls, 1);
    assert.equal(job.status, 'saved', 'the report is saved for the desk');
    assert.equal(store.get('TRAVELFOOD').text, REPORT);
    assert.ok(calls.includes('POST /api/framework-idea'), 'a claim + a save reached the store');

    device();   // a different reader, fresh browser
    calls.length = 0;
    const read = await idea.readIdea('TRAVELFOOD', { fetchImpl });
    assert.equal(read.status, 'found');
    assert.equal(read.idea.from, 'store');
    assert.equal(read.idea.text, REPORT);
    assert.ok(read.idea.at, 'it carries its generation date');
    const { show, sync } = idea.reconcile('TRAVELFOOD', idea.readLocal('TRAVELFOOD'), read, { fetchImpl });
    assert.equal(show.text, REPORT);
    assert.equal(sync, null, 'nothing to write back');
    assert.equal(idea.readLocal('TRAVELFOOD').text, REPORT, 'mirrored on the second device');
    assert.ok(!calls.some((c) => c.includes('/api/research')), 'the second reader made no generation call');
    assert.equal(idea.inflightFor('TRAVELFOOD'), null);
  });

  await test('a read that fails is "unreadable" or "no-store" — never "no report"', async () => {
    device();
    const down = await idea.readIdea('INFY', { fetchImpl: site({ store: makeStore(), apiStatus: 503 }).fetchImpl });
    assert.equal(down.status, 'unreadable');
    const missing = await idea.readIdea('INFY', { fetchImpl: site({ store: makeStore(), apiStatus: 404 }).fetchImpl });
    assert.equal(missing.status, 'no-store', 'a deployment without the route (the pre-deploy 404) is named as such');
    const odd = await idea.readIdea('INFY', { fetchImpl: site({ store: makeStore(), malformed: true }).fetchImpl });
    assert.equal(odd.status, 'unreadable', 'an answer without ok:true is not an empty store');
    const offline = await idea.readIdea('INFY', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
    assert.equal(offline.status, 'unreadable');
    const empty = await idea.readIdea('INFY', { fetchImpl: site({ store: makeStore() }).fetchImpl });
    assert.equal(empty.status, 'none', 'only a successful read may say there is none');
  });

  await test('the committed archive answers when the store is down, and is seeded back when the store lost it', async () => {
    device();
    const files = new Map([
      ['index.json', { schema: 1, ideas: { HAL: { generatedAt: '2026-11-20T08:00:00.000Z' } } }],
      ['HAL.json', { ticker: 'HAL', text: 'HAL archived report', model: null, generatedAt: '2026-11-20T08:00:00.000Z' }],
    ]);
    const viaDown = await idea.readIdea('HAL', { fetchImpl: site({ store: makeStore(), files, apiStatus: 503 }).fetchImpl });
    assert.equal(viaDown.status, 'found');
    assert.equal(viaDown.idea.from, 'archive');
    assert.equal(viaDown.live, 'unreadable');
    const store = makeStore();
    const viaEmpty = await idea.readIdea('HAL', { fetchImpl: site({ store, files }).fetchImpl });
    assert.equal(viaEmpty.idea.text, 'HAL archived report');
    await tick(); await tick();
    assert.equal(store.get('HAL')?.text, 'HAL archived report', 'the committed copy was put back for everyone');
    assert.equal(store.get('HAL').generatedAt, '2026-11-20T08:00:00.000Z', 'with its own date');
  });

  await test('a save refused once is retried; one that keeps failing is reported and offered again next open', async () => {
    device();
    const store = makeStore();
    const flaky = site({ store, failPosts: 2 });   // the claim and the first save attempt fail
    const job = idea.generateIdea({ ticker: 'CYIENT' }, { writer: writerFor(REPORT), fetchImpl: flaky.fetchImpl, wait: noWait });
    await job.done;
    assert.equal(job.status, 'saved', 'a transient 503 is retried');
    assert.equal(store.get('CYIENT').text, REPORT);

    device();
    const store2 = makeStore();
    const dead = site({ store: store2, apiStatus: 503 });
    const job2 = idea.generateIdea({ ticker: 'CYIENT' }, { writer: writerFor(REPORT), fetchImpl: dead.fetchImpl, wait: noWait });
    await job2.done;
    assert.equal(job2.status, 'unsaved', 'a save that never landed says so');
    assert.equal(idea.readLocal('CYIENT').unsaved, true, 'and is kept on the device, marked unsaved');
    // The next open, with the store back: the device's report is saved for the desk.
    const back = site({ store: store2 });
    const read = await idea.readIdea('CYIENT', { fetchImpl: back.fetchImpl });
    assert.equal(read.status, 'none');
    const { show, sync } = idea.reconcile('CYIENT', idea.readLocal('CYIENT'), read, { fetchImpl: back.fetchImpl });
    assert.equal(show.text, REPORT);
    assert.equal(sync.mode, 'set');
    assert.equal((await sync.promise).ok, true);
    assert.equal(store2.get('CYIENT').text, REPORT);
    assert.equal(idea.readLocal('CYIENT').unsaved, false);
  });

  await test('a copy only this device holds (written before the store existed) is offered as a seed, never over a newer shared copy', async () => {
    device();
    const store = makeStore();
    const { fetchImpl } = site({ store });
    const old = Date.parse('2026-11-24T10:00:00.000Z');
    idea.writeLocal('HAL', { text: 'pre-store HAL report', at: old });
    const read = await idea.readIdea('HAL', { fetchImpl });
    const { sync } = idea.reconcile('HAL', idea.readLocal('HAL'), read, { fetchImpl });
    assert.equal(sync.mode, 'seed');
    await sync.promise;
    assert.equal(store.get('HAL').text, 'pre-store HAL report');
    assert.equal(store.get('HAL').generatedAt, new Date(old).toISOString());

    // Another device holds a stale mirror; the desk's copy wins and nothing is written.
    store.set('INFY', { text: 'the desk copy' });
    device();
    idea.writeLocal('INFY', { text: 'stale mirror', at: old });
    const r2 = await idea.readIdea('INFY', { fetchImpl });
    const out = idea.reconcile('INFY', idea.readLocal('INFY'), r2, { fetchImpl });
    assert.equal(out.show.text, 'the desk copy');
    assert.equal(out.sync, null);
    assert.equal(idea.readLocal('INFY').text, 'the desk copy');
  });

  await test('opening the same company while a run is in flight joins it instead of paying twice', async () => {
    device();
    const store = makeStore();
    const { fetchImpl } = site({ store });
    let release;
    const gate = new Promise((r) => { release = r; });
    const writer = async () => { writer.calls++; await gate; return { status: 'ok', text: REPORT }; };
    writer.calls = 0;
    const a = idea.generateIdea({ ticker: 'BEL' }, { writer, fetchImpl, wait: noWait });
    const b = idea.generateIdea({ ticker: 'bel' }, { writer, fetchImpl, wait: noWait });
    assert.equal(a, b, 'the second open attaches to the first run');
    assert.equal(idea.inflightFor('BEL'), a);
    await tick();
    const read = await idea.readIdea('BEL', { fetchImpl });
    assert.ok(read.generating, 'another reader is told it is being written');
    release();
    await a.done;
    assert.equal(writer.calls, 1);
    assert.equal(idea.inflightFor('BEL'), null);
    assert.equal(store.get('BEL').text, REPORT);
  });

  await test('a generation that fails or is not configured releases its claim and saves nothing', async () => {
    device();
    const store = makeStore();
    const { fetchImpl } = site({ store });
    const fail = idea.generateIdea({ ticker: 'SBIN' }, { writer: async () => ({ status: 'error', message: 'down' }), fetchImpl, wait: noWait });
    await fail.done;
    assert.equal(fail.status, 'failed');
    const off = idea.generateIdea({ ticker: 'SBIN' }, { writer: async () => ({ status: 'unconfigured' }), fetchImpl, wait: noWait });
    await off.done;
    assert.equal(off.status, 'unconfigured');
    await tick();
    assert.equal(store.state('SBIN').generating, null, 'the claim was released');
    assert.equal(store.get('SBIN'), null);
    assert.equal(idea.readLocal('SBIN'), null);
  });


  await test('two devices pressing Generate in the same moment pay once: the second waits for the first', async () => {
    const store = makeStore();
    const { fetchImpl } = site({ store });
    // Two separate page instances of the module — two browsers — sharing one store.
    const deviceA = await import('../public/js/data/framework-idea.js?device=a');
    const deviceB = await import('../public/js/data/framework-idea.js?device=b');
    let release;
    const gate = new Promise((r) => { release = r; });
    const writerA = async () => { writerA.calls++; await gate; return { status: 'ok', text: REPORT }; };
    writerA.calls = 0;
    const writerB = writerFor('a duplicate report');
    globalThis.localStorage = memoryStorage();
    const a = deviceA.generateIdea({ ticker: 'TRAVELFOOD' }, { writer: writerA, fetchImpl, wait: noWait });
    await tick(); await tick();
    globalThis.localStorage = memoryStorage();
    const b = deviceB.generateIdea({ ticker: 'TRAVELFOOD' }, { writer: writerB, fetchImpl, wait: noWait });
    await b.done;
    assert.equal(b.status, 'busy', 'the second device is told someone is already writing it');
    assert.ok(b.since);
    assert.equal(writerB.calls, 0, 'and makes no generation call');
    release();
    await a.done;
    assert.equal(a.status, 'saved');
    assert.equal(writerA.calls, 1);
    assert.equal(store.get('TRAVELFOOD').text, REPORT, 'the one report is the desk copy');
    // "Generate anyway" overrides the claim, deliberately.
    store.claim('HAL', { id: 'someone-else' });
    const forced = deviceB.generateIdea({ ticker: 'HAL', force: true }, { writer: writerFor(REPORT), fetchImpl, wait: noWait });
    await forced.done;
    assert.equal(forced.status, 'saved');
  });

  await test('an unsaved regeneration never overwrites a newer desk copy, whatever this device\'s clock says', async () => {
    device();
    const store = makeStore();
    const { fetchImpl } = site({ store });
    store.set('INFY', { text: 'first desk copy' });
    const firstAt = store.get('INFY').generatedAt;
    // This device regenerated from the first copy, could not save, and its clock is years ahead.
    idea.writeLocal('INFY', { text: 'my unsaved regeneration', at: Date.parse('2099-01-01T00:00:00Z'), unsaved: true, base: firstAt });
    // Meanwhile somebody else regenerated it and saved.
    store.set('INFY', { text: 'a newer desk copy' });
    const read = await idea.readIdea('INFY', { fetchImpl });
    const out = idea.reconcile('INFY', idea.readLocal('INFY'), read, { fetchImpl });
    assert.equal(out.show.text, 'a newer desk copy', 'the desk copy wins');
    assert.equal(out.sync, null, 'and nothing is written over it');
    assert.equal(store.get('INFY').text, 'a newer desk copy');
    // Had nobody touched it, the same unsaved regeneration (base = the copy it replaced) is saved.
    const now = store.get('INFY').generatedAt;
    idea.writeLocal('INFY', { text: 'my unsaved regeneration', at: 1, unsaved: true, base: now });
    const read2 = await idea.readIdea('INFY', { fetchImpl });
    const out2 = idea.reconcile('INFY', idea.readLocal('INFY'), read2, { fetchImpl });
    assert.equal(out2.sync?.mode, 'set', 'a regeneration of exactly the desk copy replaces it, by server date');
    await out2.sync.promise;
    assert.equal(store.get('INFY').text, 'my unsaved regeneration');
  });

  await test('the store refuses a re-save that a stale archive read let through (live GET down, archive at X, store at Y)', async () => {
    device();
    const store = makeStore();
    store.set('INFY', { text: 'X — archived' });
    const x = store.get('INFY').generatedAt;
    const files = new Map([
      ['index.json', { schema: 1, ideas: { INFY: { generatedAt: x } } }],
      ['INFY.json', { ticker: 'INFY', text: 'X — archived', model: null, generatedAt: x }],
    ]);
    store.set('INFY', { text: 'Y — saved by another device, not yet archived' });
    idea.writeLocal('INFY', { text: 'my unsaved report based on X', at: Date.now(), unsaved: true, base: x });
    const { fetchImpl } = site({ store, files, getStatus: 503 });   // GET fails, POST reaches the store
    const read = await idea.readIdea('INFY', { fetchImpl });
    assert.equal(read.idea.from, 'archive');
    assert.equal(read.live, 'unreadable');
    const { sync } = idea.reconcile('INFY', idea.readLocal('INFY'), read, { fetchImpl });
    assert.equal(sync?.mode, 'set', 'the browser\'s own check passes on the stale archive copy…');
    const res = await sync.promise;
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'stale', '…and the store refuses it');
    assert.equal(store.get('INFY').text, 'Y — saved by another device, not yet archived', 'Y survives');
  });

  console.log(`\n${failures ? 'FAILED' : 'PASSED'} — ${count - failures}/${count} checks\n`);
  process.exit(failures ? 1 : 0);
})();
