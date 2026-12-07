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
