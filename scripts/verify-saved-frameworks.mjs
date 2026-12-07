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
