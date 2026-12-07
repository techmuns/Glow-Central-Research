#!/usr/bin/env node
// J1 (client call, Dec 2026): save the Framework filters under a name, keep several, rename, delete.
import assert from 'node:assert/strict';
import { readSaved, addSaved, updateSaved, renameSaved, removeSaved, uniqueName, sameFilters, MAX_SAVED, cleanName } from '../public/js/data/saved-frameworks.js';

const cfgA = { marketCap: { enabled: true, min: 500 }, quant: [{ metric: 'roe', min: 15 }] };
let { list, entry } = addSaved([], '', cfgA, 0);
assert.equal(entry.name, 'Framework 1', 'an unnamed save gets the next "Framework N"');
({ list } = addSaved(list, '  Construction   companies ', { ...cfgA, marketCap: { enabled: false } }, 1));
assert.equal(list[1].name, 'Construction companies', 'spaces are tidied');
({ list } = addSaved(list, 'construction COMPANIES', cfgA, 2));
assert.equal(list[2].name, 'construction COMPANIES (2)', 'a duplicate name is told apart, never overwritten');
assert.equal(uniqueName(list, ''), 'Framework 2');
// The stored filters are a copy: editing the live filters later does not change a saved one.
cfgA.quant[0].min = 99; assert.equal(list[0].cfg.quant[0].min, 15);
list = renameSaved(list, list[0].id, 'Banks'); assert.equal(list[0].name, 'Banks');
assert.equal(renameSaved(list, list[0].id, '   ')[0].name, 'Banks', 'an empty rename changes nothing');
assert.equal(renameSaved(list, list[0].id, 'Construction companies')[0].name, 'Construction companies (3)', '(2) is already taken');
list = updateSaved(list, list[0].id, { quant: [] }, 3); assert.deepEqual(list[0].cfg, { quant: [] });
list = removeSaved(list, list[1].id); assert.equal(list.length, 2);
// Round trip through storage, and junk is dropped rather than breaking the tab.
const back = readSaved(JSON.stringify([...list, null, { id: 'x' }, { id: list[0].id, name: 'dup', cfg: {} }]));
assert.deepEqual(back.map((e) => e.name), list.map((e) => e.name));
assert.deepEqual(readSaved('not json'), []); assert.deepEqual(readSaved(null), []);
assert.equal(cleanName('x'.repeat(200)).length, 60);
// A duplicate of a full-length (60-character) name must still become unique — this used to loop for ever.
const long = 'L'.repeat(60);
let twice = addSaved(addSaved([], long, {}).list, long, {}).list;
assert.equal(twice.length, 2); assert.notEqual(twice[0].name, twice[1].name);
assert.ok(twice[1].name.length <= 60 && twice[1].name.endsWith(' (2)'), 'the suffix fits inside the 60-character limit');
const withShort = addSaved(twice, 'short', {}).list;
const renamed = renameSaved(withShort, withShort[2].id, long);
assert.equal(new Set(renamed.map((e) => e.name.toLowerCase())).size, 3, 'renaming to a taken 60-character name also stays unique');
let full = []; for (let i = 0; i < MAX_SAVED; i++) full = addSaved(full, `F${i}`, {}, i).list;
assert.equal(addSaved(full, 'one more', {}).entry, null, 'the limit is stated, never silently dropped');
assert(sameFilters({ a: 1 }, { a: 1 }) && !sameFilters({ a: 1 }, { a: 2 }));
console.log('PASS saved frameworks: named saves, unique names, copies not references, rename, update, delete, safe storage read, limit');

// ---- shared across the desk: rules, store, route --------------------------------------------------
{
  const { savedIntent, applySavedIntents } = await import('../public/js/data/saved-frameworks.js');
  const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
  const { handleSavedFrameworks } = await import('../worker/saved-frameworks.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  assert.throws(() => savedIntent({ op: 'save', id: 'bad id', name: 'x', cfg: {} }), /id/);
  assert.throws(() => savedIntent({ op: 'save', id: 'fw-a', name: '  ', cfg: {} }), /name/);
  assert.throws(() => savedIntent({ op: 'save', id: 'fw-a', name: 'x', cfg: { big: 'x'.repeat(20000) } }), /filters/);
  assert.throws(() => savedIntent({ op: 'drop', id: 'fw-a' }), /operation/);
  assert.deepEqual(applySavedIntents([{ id: 'fw-a', name: 'A', cfg: {} }], [{ op: 'rename', id: 'fw-a', name: 'B' }]).map((e) => e.name), ['B']);

  const storage = () => {
    const db = new DatabaseSync(':memory:');
    return {
      sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
      transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    };
  };
  let clock = 0;
  const store = new SavedFrameworksStore(storage(), { now: () => (clock += 1000) });
  assert.deepEqual(store.snapshot().items, [], 'a fresh store is an empty list, not an error');
  let r = store.apply([{ op: 'save', id: 'fw-one', name: 'Construction companies', cfg: { marketCap: { min: 1000 } }, by: 'Pratik' }]);
  assert.equal(r.snapshot.items[0].savedBy, 'Pratik'); assert.equal(r.snapshot.revision, 1);
  r = store.apply([{ op: 'save', id: 'fw-two', name: 'Banks', cfg: {}, by: 'Asha' }]);
  r = store.apply([{ op: 'save', id: 'fw-one', name: 'Construction companies', cfg: { marketCap: { min: 1000 } }, by: 'Pratik' }]);
  assert.equal(r.outcomes[0].outcome, 'unchanged'); assert.equal(r.snapshot.revision, 2, 're-saving the same filters is not a change');
  r = store.apply([{ op: 'rename', id: 'fw-two', name: 'Private banks' }]);
  assert.deepEqual(r.snapshot.items.map((e) => e.name), ['Construction companies', 'Private banks'], 'one person renaming keeps the other\'s save');
  r = store.apply([{ op: 'delete', id: 'fw-one' }]);
  assert.deepEqual(r.snapshot.items.map((e) => e.id), ['fw-two']);
  assert.equal(store.apply([{ op: 'rename', id: 'fw-gone', name: 'x' }]).outcomes[0].outcome, 'missing');

  // The route: reads are conditional; writes are same-origin and rate-limited; a broken object is a 503, never an empty list.
  const env = (registry) => ({ CAPTURE_REGISTRY: registry, SHARED_WATCHLIST_LIMITER: { limit: async () => ({ success: true }) } });
  const obj = { savedFrameworksSnapshot: () => store.snapshot(), savedFrameworksApply: (i) => store.apply(i) };
  const reg = { getByName: (name) => { assert.equal(name, 'saved-frameworks:v1'); return obj; } };
  let res = await handleSavedFrameworks(new Request('https://glow.test/api/saved-frameworks'), env(reg));
  const body = await res.json(); assert.equal(body.ok, true); assert.equal(body.items.length, 1);
  const tag = res.headers.get('etag'); assert.ok(tag, 'the list carries an ETag');
  res = await handleSavedFrameworks(new Request('https://glow.test/api/saved-frameworks', { headers: { 'if-none-match': tag } }), env(reg));
  assert.equal(res.status, 304, 'an unchanged list is a bodyless 304');
  const post = (origin) => new Request('https://glow.test/api/saved-frameworks', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ intents: [{ op: 'save', id: 'fw-three', name: 'IT', cfg: {} }] }) });
  assert.equal((await handleSavedFrameworks(post('https://evil.test'), env(reg))).status, 403, 'another site cannot write');
  res = await handleSavedFrameworks(post('https://glow.test'), env(reg));
  assert.equal(res.status, 200); assert.equal((await res.json()).items.length, 2);
  const broken = { getByName: () => ({ savedFrameworksSnapshot: () => { throw new Error('down'); } }) };
  res = await handleSavedFrameworks(new Request('https://glow.test/api/saved-frameworks'), env(broken));
  assert.equal(res.status, 503); assert.equal((await res.json()).items, undefined, 'a failed read carries no list');
  console.log('PASS shared saved frameworks: rules, durable store (save/rename/delete, no clobbering), conditional reads, same-origin writes, failure is never an empty list');
}

// ---- the browser half: refusals are reported, flushes never overlap, an open page re-checks -------
{
  const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
  const { MAX_SAVED: LIMIT } = await import('../public/js/data/saved-frameworks.js');
  const { DatabaseSync } = await import('node:sqlite');
  const storage = () => {
    const db = new DatabaseSync(':memory:');
    return {
      sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
      transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    };
  };
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  let clock = 0;
  const store = new SavedFrameworksStore(storage(), { now: () => (clock += 1000) });
  let inFlight = 0, maxInFlight = 0, gets = 0;
  const gate = [];   // pending POSTs are released by the test, in reverse order when two are queued
  globalThis.fetch = async (url, init = {}) => {
    const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if ((init.method || 'GET') === 'GET') { gets += 1; return json({ ok: true, ...store.snapshot() }); }
    inFlight += 1; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((resolve) => gate.push(resolve));
    const r = store.apply(JSON.parse(init.body).intents);
    inFlight -= 1;
    return json({ ok: true, ...r.snapshot, outcomes: r.outcomes });
  };
  const release = async () => { for (let n = 0; n < 50; n += 1) { while (gate.length) gate.pop()(); await new Promise((r) => setTimeout(r, 1)); } };
  const client = await import('../public/js/core/saved-frameworks.js?client-test');
  await client.loadSavedFrameworks();

  // Two edits made back to back: one request at a time, in order, so the rename survives.
  const first = client.editSavedFrameworks([{ op: 'save', id: 'fw-order', name: 'First name', cfg: { a: 1 } }]);
  const second = client.editSavedFrameworks([{ op: 'rename', id: 'fw-order', name: 'Renamed' }]);
  await release();
  const [r1, r2] = await Promise.all([first, second]);
  assert.equal(maxInFlight, 1, 'saved-framework edits are sent one request at a time');
  assert(r1.accepted && r2.accepted, 'both edits are accepted');
  assert.deepEqual(store.snapshot().items.map((e) => e.name), ['Renamed'], 'an earlier save never undoes a later rename');
  assert.equal(client.pendingCount(), 0);

  // A refusal is reported, not acknowledged: a rename of an entry a colleague deleted, and a full list.
  store.apply([{ op: 'delete', id: 'fw-order' }]);
  const gone = client.editSavedFrameworks([{ op: 'rename', id: 'fw-order', name: 'Too late' }]);
  await release();
  const rGone = await gone;
  assert.equal(rGone.accepted, false); assert.equal(rGone.refused[0].outcome, 'missing', 'renaming a deleted framework is reported as missing');
  store.apply(Array.from({ length: 20 }, (_, i) => ({ op: 'save', id: `fw-fill-${i}`, name: `Fill ${i}`, cfg: {} })));
  store.apply(Array.from({ length: 20 }, (_, i) => ({ op: 'save', id: `fw-fill-b${i}`, name: `Fill b${i}`, cfg: {} })));
  store.apply(Array.from({ length: LIMIT - 40 }, (_, i) => ({ op: 'save', id: `fw-fill-c${i}`, name: `Fill c${i}`, cfg: {} })));
  assert.equal(store.snapshot().items.length, LIMIT);
  const full = client.editSavedFrameworks([{ op: 'save', id: 'fw-over', name: 'One too many', cfg: {} }]);
  await release();
  const rFull = await full;
  assert.equal(rFull.accepted, false); assert.equal(rFull.refused[0].outcome, 'limit', 'a save into a full shared list is reported as refused');
  assert.equal(client.pendingCount(), 0, 'a refusal leaves the outbox (resending cannot change it)');
  assert(!client.savedFrameworks().some((e) => e.id === 'fw-over'), 'a refused save is not shown as saved');

  // An open page re-checks: on focus, while visible, and stops when the view tears down.
  const doc = new EventTarget(); doc.visibilityState = 'visible';
  const win = new EventTarget();
  let changes = 0; const off = client.onSavedFrameworksChange(() => { changes += 1; });
  const stop = client.watchSavedFrameworks({ intervalMs: 60_000, doc, win });
  store.apply([{ op: 'delete', id: 'fw-fill-0' }, { op: 'save', id: 'fw-colleague', name: 'A colleague’s list', cfg: {} }]);
  const before = gets;
  win.dispatchEvent(new Event('focus'));
  await new Promise((r) => setTimeout(r, 20));
  assert(gets > before, 'returning to the page re-reads the shared list');
  assert(client.savedFrameworks().some((e) => e.id === 'fw-colleague'), 'a colleague’s save reaches an open page');
  assert(changes >= 1, 'the open view is told the list changed');
  const quiet = changes;
  win.dispatchEvent(new Event('focus'));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(changes, quiet, 'a re-check that finds nothing new repaints nothing');
  stop(); off();
  const afterStop = gets;
  win.dispatchEvent(new Event('focus')); doc.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(gets, afterStop, 'after teardown the page stops re-checking');
  console.log('PASS saved frameworks in the browser: one request at a time, refusals reported (full list, deleted entry), open page re-checks on return and stops on teardown');
}

// ---- two tabs during an outage: both pending saves survive, and both reach the shared list --------
{
  const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const store = new SavedFrameworksStore({
    sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
    transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  }, { now: () => Date.now() });
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  let online = false;
  globalThis.fetch = async (url, init = {}) => {
    if (!online) throw new TypeError('offline');
    const json = (b) => new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } });
    if ((init.method || 'GET') === 'GET') return json({ ok: true, ...store.snapshot() });
    const r = store.apply(JSON.parse(init.body).intents); return json({ ok: true, ...r.snapshot, outcomes: r.outcomes });
  };
  const tabA = await import('../public/js/core/saved-frameworks.js?tab-a');
  const tabB = await import('../public/js/core/saved-frameworks.js?tab-b');
  await tabA.loadSavedFrameworks(); await tabB.loadSavedFrameworks();
  const ra = await tabA.editSavedFrameworks([{ op: 'save', id: 'fw-tab-a', name: 'From tab A', cfg: {} }]);
  const rb = await tabB.editSavedFrameworks([{ op: 'save', id: 'fw-tab-b', name: 'From tab B', cfg: {} }]);
  assert(!ra.accepted && !rb.accepted && !ra.refused.length, 'offline saves are kept, not accepted');
  const reopened = await import('../public/js/core/saved-frameworks.js?tab-c');
  await reopened.loadSavedFrameworks();
  assert.deepEqual(reopened.savedFrameworks().map((e) => e.id).sort(), ['fw-tab-a', 'fw-tab-b'], 'a save made in one tab is not overwritten by a save made in another');
  online = true;
  await reopened.loadSavedFrameworks();
  assert.deepEqual(store.snapshot().items.map((e) => e.id).sort(), ['fw-tab-a', 'fw-tab-b'], 'once back online both tabs’ saves reach the shared list');
  assert.equal(reopened.pendingCount(), 0, 'and leave the queue');
  console.log('PASS saved frameworks across tabs: two offline saves both kept, both shared on reconnect');
}

// ---- across tabs, one drain at a time; a full storage never drops a save ---------------------------
{
  const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const makeStore = () => {
    const db = new DatabaseSync(':memory:');
    return new SavedFrameworksStore({
      sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
      transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    }, { now: () => Date.now() });
  };
  // A Web Locks stand-in: requests under one name run one after another, as the browser runs them.
  const chains = new Map();
  const locks = { request: (name, fn) => { const run = (chains.get(name) || Promise.resolve()).then(() => fn()); chains.set(name, run.catch(() => {})); return run; } };
  Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });

  const store = makeStore();
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  let inFlight = 0, maxInFlight = 0;
  const gate = [];
  globalThis.fetch = async (url, init = {}) => {
    const json = (b) => new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } });
    if ((init.method || 'GET') === 'GET') return json({ ok: true, ...store.snapshot() });
    inFlight += 1; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((resolve) => gate.push(resolve));
    const r = store.apply(JSON.parse(init.body).intents);
    inFlight -= 1;
    return json({ ok: true, ...r.snapshot, outcomes: r.outcomes });
  };
  const release = async () => { for (let n = 0; n < 60; n += 1) { while (gate.length) gate.pop()(); await new Promise((r) => setTimeout(r, 1)); } };
  const tabA = await import('../public/js/core/saved-frameworks.js?lock-a');
  const tabB = await import('../public/js/core/saved-frameworks.js?lock-b');
  await tabA.loadSavedFrameworks(); await tabB.loadSavedFrameworks();
  const a = tabA.editSavedFrameworks([{ op: 'save', id: 'fw-x-tab', name: 'Original', cfg: {} }]);
  await new Promise((r) => setTimeout(r, 5));
  const b = tabB.editSavedFrameworks([{ op: 'rename', id: 'fw-x-tab', name: 'Renamed in tab B' }]);
  await release();
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(maxInFlight, 1, 'two tabs never send at the same time');
  assert(ra.accepted && rb.accepted, 'both tabs’ edits are accepted');
  assert.deepEqual(store.snapshot().items.map((e) => e.name), ['Renamed in tab B'], 'a save from one tab never undoes a later rename from another');

  // Storage that accepts a small probe but refuses the queue (full): the save is still sent.
  const full = new Map();
  globalThis.localStorage = { getItem: (k) => (full.has(k) ? full.get(k) : null),
    setItem: (k, v) => { if (k.includes('outbox')) throw new Error('QuotaExceededError'); full.set(k, String(v)); }, removeItem: (k) => full.delete(k) };
  const store2 = makeStore();
  globalThis.fetch = async (url, init = {}) => {
    const json = (bdy) => new Response(JSON.stringify(bdy), { headers: { 'content-type': 'application/json' } });
    if ((init.method || 'GET') === 'GET') return json({ ok: true, ...store2.snapshot() });
    const r = store2.apply(JSON.parse(init.body).intents); return json({ ok: true, ...r.snapshot, outcomes: r.outcomes });
  };
  const tabFull = await import('../public/js/core/saved-frameworks.js?full-storage');
  await tabFull.loadSavedFrameworks();
  const rf = await tabFull.editSavedFrameworks([{ op: 'save', id: 'fw-full', name: 'Saved with full storage', cfg: {} }]);
  assert(rf.accepted, 'a save is accepted even when storage refuses the queue');
  assert.deepEqual(store2.snapshot().items.map((e) => e.id), ['fw-full'], 'and it reaches the shared list rather than vanishing');
  delete globalThis.navigator;
  console.log('PASS saved frameworks: one drain at a time across tabs (Web Locks), a full storage never drops a save');
}

// ---- a refusal reaches the tab that queued the edit; a backlog of large saves never sticks ---------
{
  const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
  const { SF_REQUEST_BYTES } = await import('../public/js/data/saved-frameworks.js');
  const { DatabaseSync } = await import('node:sqlite');
  const makeStore = () => {
    const db = new DatabaseSync(':memory:');
    return new SavedFrameworksStore({
      sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
      transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    }, { now: () => Date.now() });
  };
  const chains = new Map();
  const locks = { request: (name, fn) => { const run = (chains.get(name) || Promise.resolve()).then(() => fn()); chains.set(name, run.catch(() => {})); return run; } };
  Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true, writable: true });
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const store = makeStore();
  let online = true, tooBig = 0;
  const gate = [];
  globalThis.fetch = async (url, init = {}) => {
    if (!online) throw new TypeError('offline');
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    if ((init.method || 'GET') === 'GET') return json({ ok: true, ...store.snapshot() });
    if (new TextEncoder().encode(init.body).length > SF_REQUEST_BYTES) { tooBig += 1; return json({ ok: false, error: 'too large' }, 400); }
    await new Promise((resolve) => gate.push(resolve));
    const r = store.apply(JSON.parse(init.body).intents);
    return json({ ok: true, ...r.snapshot, outcomes: r.outcomes });
  };
  const release = async () => { for (let n = 0; n < 60; n += 1) { while (gate.length) gate.shift()(); await new Promise((r) => setTimeout(r, 1)); } };
  const tabA = await import('../public/js/core/saved-frameworks.js?refuse-a');
  const tabB = await import('../public/js/core/saved-frameworks.js?refuse-b');
  await tabA.loadSavedFrameworks(); await tabB.loadSavedFrameworks();
  // Tab A is mid-send when tab B queues a rename of a framework that no longer exists; A's drain sends it.
  const a = tabA.editSavedFrameworks([{ op: 'save', id: 'fw-r-a', name: 'A', cfg: {} }]);
  await new Promise((r) => setTimeout(r, 5));
  const b = tabB.editSavedFrameworks([{ op: 'rename', id: 'fw-r-none', name: 'Renamed' }]);
  await release();
  const [, rb] = await Promise.all([a, b]);
  assert.equal(rb.accepted, false, 'an edit another tab sent and the server refused is not reported as accepted');
  assert.equal(rb.refused[0]?.outcome, 'missing', 'the refusal reaches the tab that queued the edit');

  // Five large saves queued during an outage: sent in batches the route accepts, none stuck.
  online = false;
  const big = (n) => ({ op: 'save', id: `fw-big-${n}`, name: `Big ${n}`, cfg: { note: 'x'.repeat(15000) } });
  const pending = [1, 2, 3, 4, 5].map((n) => tabA.editSavedFrameworks([big(n)]));
  await Promise.all(pending);
  online = true;
  const sync = tabA.loadSavedFrameworks();
  await release(); await sync;
  assert.equal(tooBig, 0, 'no request is larger than the route accepts');
  assert(['fw-big-1', 'fw-big-2', 'fw-big-3', 'fw-big-4', 'fw-big-5'].every((id) => store.snapshot().items.some((e) => e.id === id)), 'every large save reaches the shared list');
  assert.equal(tabA.pendingCount(), 0, 'and nothing is left stuck in the queue');
  delete globalThis.navigator;
  console.log('PASS saved frameworks: a refusal reaches the tab that queued the edit; large backlogs are sent in route-sized batches');
}
