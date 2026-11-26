#!/usr/bin/env node
// The shared Framework "5-Minute Idea" report store + route, tested where they are decided — the
// durable store (node:sqlite, exactly as the Workers runtime drives it) and the request handler with
// a mock env. No server, no egress. Run: `node scripts/verify-framework-idea.mjs`.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { FrameworkIdeaStore, FRAMEWORK_IDEA_OBJECT, FRAMEWORK_IDEA_MAX_BYTES } from '../worker/framework-idea-store.mjs';
import { handleFrameworkIdea } from '../worker/framework-idea.mjs';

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
    FRAMEWORK_IDEA: hasBinding ? { getByName: (name) => { assert.equal(name, FRAMEWORK_IDEA_OBJECT); return { frameworkIdeaGet: (t) => store.get(t), frameworkIdeaSet: (t, p) => store.set(t, p) }; } } : undefined,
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

  console.log(`\n${failures ? 'FAILED' : 'PASSED'} — ${count - failures}/${count} checks\n`);
  process.exit(failures ? 1 : 0);
})();
