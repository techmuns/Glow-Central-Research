#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readNewsJson, writeNewsJson } from './lib/news-json-storage.mjs';
import { hydrateJsonShards, shardSpec } from '../public/js/core/json-shards.js';
import { conditionalJson, readEntry, writeEntry, clearAll } from '../public/js/core/store.js';
import { checkNewsPublication, carryingDeploy, awaitPublication } from './check-news-publication.mjs';
import { withNewsHistory } from '../public/js/data/news-history.js';

const dir = mkdtempSync(join(tmpdir(), 'sattva-news-publication-'));
const originalFetch = globalThis.fetch;
try {
  const path = join(dir, 'news.json');
  const row = n => ({ title: `Company update ${n} - ₹ ₹ 日本語`, url: `https://example.test/${n}`,
    date: '2026-08-01', publishedAt: null, summary: 'Source text '.repeat(60), nested: { nullValue: null, array: [1, 2] } });
  const before = { capturedAt: '2026-09-07T04:00:00Z', rowCount: 440, empty: ['EMPTY'], failed: {},
    byTicker: { ALPHA: Array.from({ length: 240 }, (_, n) => row(n)), 'ISIN:PRIVATE': Array.from({ length: 200 }, (_, n) => row(n+240)), EMPTY: [] } };
  writeNewsJson(path, before, { maxBytes: 64 * 1024 });
  const manifest = JSON.parse(readFileSync(path));
  assert(shardSpec(manifest).parts.length > 2);
  assert.deepEqual(readNewsJson(path), before, 'all fields, order, Unicode, tickerless records and history preserved');
  const calls = [];
  let unavailable = null, tag = 'v1';
  const fetcher = async input => {
    const relative = String(input).replace(/^https:\/\/fixture.test\/data\//, '');
    calls.push(relative);
    if (relative === unavailable) return new Response('', { status: 503 });
    try { return new Response(readFileSync(join(dir, relative)), { headers: { etag: relative === 'news.json' ? tag : relative } }); }
    catch { return new Response('', { status: 404 }); }
  };
  assert.deepEqual(await hydrateJsonShards(manifest, 'news.json', { fetcher }), before);
  const failOnce = new Set();
  assert.deepEqual(await hydrateJsonShards(manifest, 'news.json', { fetcher: async input => {
    if (!failOnce.has(input)) { failOnce.add(input); return new Response('', { status: 503 }); }
    return fetcher(input);
  } }), before, 'one transient part failure recovers without dropping rows');
  let deniedAttempts = 0;
  const single = { ...manifest, _jsonShards: { ...manifest._jsonShards, version: 1,
    parts: [manifest._jsonShards.parts[0]], rows: manifest._jsonShards.parts[0].rows } };
  delete single._jsonShards.bucketRows; // This request-failure fixture intentionally keeps only one source part.
  await assert.rejects(hydrateJsonShards(single, 'news.json', { fetcher: async () => {
    deniedAttempts++; return new Response('', { status: 403 });
  } }), /unavailable/);
  assert.equal(deniedAttempts, 1, 'access failures are not retried');
  let oversizedAttempts = 0;
  await assert.rejects(hydrateJsonShards(single, 'news.json', { fetcher: async () => {
    oversizedAttempts++; return new Response('x'.repeat(single._jsonShards.parts[0].bytes + 1));
  } }), /byte count/);
  assert.equal(oversizedAttempts, 1, 'oversized/corrupt bodies are bounded and not retried');
  const cancelled = AbortSignal.abort();
  await assert.rejects(hydrateJsonShards(single, 'news.json', { signal: cancelled, fetcher: async () => {
    assert.fail('cancelled reads must not start a request');
  } }));
  globalThis.fetch = fetcher;
  const first = await conditionalJson('news.json', { key: 'news-test' });
  assert.deepEqual(first.value, before);
  await writeEntry('news-test', { tag, value: manifest, savedAt: Date.now() });
  assert.deepEqual((await conditionalJson('news.json', { key: 'news-test' })).value, before,
    'a pre-upgrade client caching a bare manifest cannot poison the matching-ETag cache');
  const count = calls.length;
  assert.equal((await conditionalJson('news.json', { key: 'news-test' })).status, 304);
  assert.equal(calls.length, count+1, 'unchanged manifest does not re-download its parts');
  const after = { ...before, capturedAt: '2026-09-07T05:00:00Z', byTicker: { ...before.byTicker, ALPHA: [...before.byTicker.ALPHA, row(999)] } };
  writeNewsJson(path, after, { maxBytes: 64 * 1024 });
  const newer = JSON.parse(readFileSync(path));
  unavailable = newer._jsonShards.parts.at(-1).file; tag = 'v2';
  assert.equal((await conditionalJson('news.json', { key: 'news-test', optional: true })).value, null);
  assert.deepEqual((await readEntry('news-test')).value, before, 'partial refresh cannot replace last-good rows or ETag');
  unavailable = null;
  assert.deepEqual((await conditionalJson('news.json', { key: 'news-test' })).value, after, 'recovery brings the new row without losing old rows');
  const part = newer._jsonShards.parts[0], partPath = join(dir, part.file), bytes = readFileSync(partPath);
  writeFileSync(partPath, bytes.toString().replace('Company update', 'Changed update'));
  assert.throws(() => readNewsJson(path, {}), /integrity/);
  assert.deepEqual(await hydrateJsonShards(newer, 'news.json', { fetcher }), after,
    'already verified immutable content remains valid even if the origin later corrupts its copy');
  await assert.rejects(hydrateJsonShards(newer, 'news.json', { fetcher: (...args) => fetcher(...args) }), /count|integrity/,
    'an uncached corrupt part never passes integrity verification');
  writeFileSync(partPath, bytes);
  assert.throws(() => shardSpec({ ...newer, _jsonShards: { ...newer._jsonShards, rows: 1 } }), /count|order/);
  await assert.rejects(hydrateJsonShards({ ...newer, _jsonShards: { ...newer._jsonShards,
    parts: [{ ...part, file: '../outside.json' }] } }, 'news.json', { fetcher }), /reference/);
  assert.throws(() => writeNewsJson(path, { byTicker: { ALPHA: [{ text: 'x'.repeat(100000) }] } }, { maxBytes: 65536 }), /record exceeds/);
  assert.deepEqual(readNewsJson(path), after, 'oversize single row fails before manifest replacement');
  writeNewsJson(join(dir, 'month.json'), { month: '2026-08', articles: before.byTicker.ALPHA }, { maxBytes: 65536 });
  assert.deepEqual(readNewsJson(join(dir, 'month.json')).articles, before.byTicker.ALPHA);
  mkdirSync(join(dir, 'tradingview-news'));
  writeNewsJson(join(dir, 'tradingview-news/latest.json'), { capturedAt: after.capturedAt, byTicker: {} });
  writeNewsJson(join(dir, 'market-news.json'), { capturedAt: after.capturedAt, articles: [] });
  const options = { dataDir: dir, base: 'https://fixture.test', fetcher, now: Date.parse(after.capturedAt)+60000 };
  assert.equal((await checkNewsPublication(options)).ok, true);
  const behind = await checkNewsPublication({ ...options, fetcher: async url => String(url).endsWith('/news.json') ? Response.json(before) : fetcher(url) });
  assert(behind.findings.some(f => f.code === 'capture-not-published'), 'successful capture cannot conceal an old live deployment');
  unavailable = newer._jsonShards.parts[0].file;
  assert.equal((await checkNewsPublication(options)).ok, false, 'reachable manifest alone is not publication success');
  // Which Deploy run carries the checked commit: only a queued/running one may extend the wait.
  {
    const C = 'c'.repeat(40), NEW = 'd'.repeat(40), OLD = 'b'.repeat(40);
    const github = (runs, order = { [NEW]: 'ahead', [C]: 'identical', [OLD]: 'behind' }) => async url => {
      const u = new URL(url);
      assert.equal(u.hostname, 'api.github.com');
      if (u.pathname.endsWith('/actions/workflows/deploy.yml/runs')) return Response.json({ workflow_runs: runs });
      const m = u.pathname.match(/compare\/([a-f0-9]{40})\.\.\.([a-f0-9]{40})$/);
      assert(m && m[1] === C, 'every comparison starts from the checked commit');
      return Response.json({ status: order[m[2]] });
    };
    const ask = (runs, extra) => carryingDeploy({ repository: 'techmuns/Glow-Central-Research', token: 't', sha: C, fetcher: github(runs, extra) });
    const run = (id, head_sha, status, conclusion = null) => ({ id, head_sha, status, conclusion, created_at: '2026-12-20T09:00:00Z' });
    assert.equal((await ask([run(3, NEW, 'queued'), run(2, C, 'completed', 'cancelled'), run(1, OLD, 'completed', 'success')])).state, 'running',
      'a queued Deploy run that includes the commit extends the wait');
    assert.equal((await ask([run(3, NEW, 'completed', 'cancelled'), run(2, C, 'in_progress')])).state, 'running',
      'a superseded queued run does not hide the run still uploading the commit');
    assert.equal((await ask([run(2, C, 'completed', 'success'), run(1, OLD, 'in_progress')])).state, 'done',
      'a finished Deploy of the commit ends the wait: the site must already show it');
    assert.equal((await ask([run(2, C, 'completed', 'failure')])).state, 'failed', 'a Deploy of the commit that failed is reported');
    assert.equal((await ask([run(1, OLD, 'in_progress')])).state, 'none', 'a Deploy of an older commit never extends the wait');
    assert.equal((await carryingDeploy({ repository: 'techmuns/Glow-Central-Research', token: '', sha: C, fetcher: github([]) })).state, 'unknown',
      'without a token the wait is never extended');
    assert.equal((await carryingDeploy({ repository: 'techmuns/Glow-Central-Research', token: 't', sha: C, fetcher: async () => new Response('', { status: 503 }) })).state,
      'unknown', 'an unreadable run list never extends the wait');
    console.log('PASS publication waits past 8 minutes only for a Deploy run that carries the checked commit');
    // The wait itself, on a fake clock.
    const MIN = 60000, late = { ok: false, findings: [{ path: 'news.json', code: 'capture-not-published' }] }, good = { ok: true, findings: [] };
    const drive = async ({ reads, deploys }) => {
      let t = 0, checks = 0, asks = 0;
      const report = await awaitPublication({ waitMs: 8 * MIN, deployWaitMs: 16 * MIN, clock: () => t, sleep: async ms => { t += ms; },
        check: async () => reads(t, checks++), deployState: async () => deploys(t, asks++) });
      return { report, t, checks, asks };
    };
    // The Deploy finishes between the site read and the run-list read: the site is read again.
    let r0done = false;
    let r = await drive({ reads: (t, n) => (t >= 9 * MIN && n > 0 && r0done ? good : late), deploys: t => (t >= 9 * MIN ? (r0done = true, { state: 'done' }) : { state: 'running', run: { id: 1, status: 'in_progress' } }) });
    assert.equal(r.report.ok, true, 'a Deploy that finished after the last reading is followed by a fresh reading, not a failure');
    // Edge propagation: a few seconds after the Deploy, the site is read for up to two minutes more.
    let shownAt = null;
    r = await drive({ reads: t => (shownAt !== null && t >= shownAt + 60000 ? good : late), deploys: t => { shownAt ??= t; return { state: 'done' }; } });
    assert.equal(r.report.ok, true, 'the site is read again while the deployed copy reaches the edge');
    r = await drive({ reads: () => late, deploys: () => ({ state: 'done' }) });
    assert.equal(r.report.ok, false); assert(r.t <= 8 * MIN + 2 * MIN + 30000, 'a finished Deploy that never shows ends the wait about two minutes later');
    // A carrying Deploy that is still going may extend the wait by the full 16 minutes past the 8.
    r = await drive({ reads: t => (t >= 22 * MIN ? good : late), deploys: () => ({ state: 'running', run: { id: 2, status: 'queued' } }) });
    assert.equal(r.report.ok, true, 'a Deploy that takes 22 minutes is waited for (8 + up to 16)');
    r = await drive({ reads: () => late, deploys: () => ({ state: 'running', run: { id: 2, status: 'queued' } }) });
    assert.equal(r.report.ok, false); assert(r.t >= 24 * MIN && r.t < 25 * MIN, 'and never past 8 + 16 minutes');
    r = await drive({ reads: () => late, deploys: () => ({ state: 'none' }) });
    assert(r.t >= 8 * MIN && r.t < 9 * MIN && r.asks === 1, 'no carrying Deploy: the wait ends at 8 minutes');
    r = await drive({ reads: () => late, deploys: () => ({ state: 'failed', run: { id: 3 } }) });
    assert(r.report.findings.some(f => f.code === 'deploy-failed'), 'a failed carrying Deploy is reported');
    console.log('PASS the publication wait reads the site again after the carrying Deploy, and extends only while it runs');
  }
  let archiveFails = false, indexRevision = 1, headRows = [{ ...row(1), ticker: 'ALPHA' }], notifyBase = () => {};
  const oldStory = { ...row(800), ticker: 'ALPHA', entityId: 'ticker:ALPHA', date: '2020-01-01' };
  const base = { rows: () => headRows, meta: () => ({ ok: true, archive: { index: 'company-news/index.json' } }),
    seed: async () => {}, load: async () => {}, refresh: async () => ({}), refreshSnapshot: async () => ({ available: true }),
    onChange: fn => { notifyBase = fn; return () => {}; }, wasAskedEmpty: () => true, invalidate() {} };
  const history = withNewsHistory(base, { read: async path => {
    if (path.endsWith('/index.json')) return { tag: String(indexRevision), value: { archive: [{ file: 'company-news/2020-01.json', count: 1 }] } };
    if (archiveFails) throw Error('Offline');
    return { value: { articles: [oldStory] } };
  } });
  await history.seed();
  assert(history.rows().some(r => r.url === oldStory.url), 'customer readers include records older than the recent head');
  assert.equal(history.wasAskedEmpty('ALPHA'), false, 'historical evidence is not labelled an empty company search');
  const off = history.onChange(() => {});
  archiveFails = true; indexRevision++;
  assert.equal((await history.refreshSnapshot()).partial, true);
  assert(history.rows().some(r => r.url === oldStory.url), 'failed history refresh retains previously loaded history');
  assert(history.meta().newsHistory.error);
  archiveFails = false; notifyBase(); await history.loadArchive();
  assert.equal(history.meta().newsHistory.error, null);
  off();
  history.invalidate(); assert.equal(history.rows().length, 1, 'portfolio invalidation clears adopted history');
  console.log('PASS lossless split, complete hydration, corruption/missing-part refusal, cache recovery and end-to-end publication checks.');
} finally {
  globalThis.fetch = originalFetch;
  await clearAll();
  rmSync(dir, { recursive: true, force: true });
}
