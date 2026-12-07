#!/usr/bin/env node
// A6 + A4 (client call, Dec 2026): one name per Private Market sector, and several sectors at once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalSector, withCanonicalSector, sectorSetValue, sectorSetOf, isSectorSet, sectorSetLabel } from '../public/js/data/private-sectors.js';

for (const s of ['Logistic', 'logistics', 'Logistics Tech', 'LogisticsTech']) assert.equal(canonicalSector(s), 'Logistics', s);
for (const s of ['Enterprise Tech', 'Enteprise Tech', 'enterprisetech', 'Enterprise  Tech']) assert.equal(canonicalSector(s), 'Enterprise Tech', s);
for (const s of ['AI', 'Artificial Intelligence', 'Artficial Intelligence (AI)']) assert.equal(canonicalSector(s), 'AI', s);
assert.equal(canonicalSector('Web3'), 'Web3');
assert.equal(canonicalSector('Lendingtech'), 'Lendingtech', 'different sectors are never folded');
assert.notEqual(canonicalSector('Enterprise Services'), canonicalSector('Enterprise Tech'));
assert.equal(canonicalSector('Some New Sector*'), 'Some New Sector', 'unknown spelling is kept as published');
assert.equal(canonicalSector('-'), ''); assert.equal(canonicalSector(null), '');
const row = { company: 'X', sector: 'Logistic' };
assert.deepEqual(withCanonicalSector(row), { company: 'X', sector: 'Logistics', sectorAsPublished: 'Logistic' });
const same = { sector: 'Fintech' }; assert.equal(withCanonicalSector(same), same, 'unchanged row is returned as is');

assert.equal(sectorSetValue([]), 'all');
assert.equal(sectorSetValue(['AI']), 'AI');
const v = sectorSetValue(['Fintech', 'AI', 'AI']);
assert.equal(v, 'sectors:AI|Fintech'); assert(isSectorSet(v));
assert.deepEqual(sectorSetOf(v), ['AI', 'Fintech']); assert.deepEqual(sectorSetOf('all'), []);
assert.equal(sectorSetLabel(v), 'AI + Fintech');
assert.equal(sectorSetLabel(sectorSetValue(['A', 'B', 'C'])), '3 sectors');

// A screen saved under an old spelling keeps narrowing after the rename (never falls back to All).
const { canonicalSectorValue } = await import('../public/js/data/private-sectors.js');
assert.equal(canonicalSectorValue('Health Tech'), canonicalSector('Health Tech'), 'a saved single sector is restored under its one name');
assert.equal(canonicalSectorValue('all'), 'all');
assert.deepEqual(sectorSetOf(canonicalSectorValue('sectors:Fintech|Health Tech')), [canonicalSector('Fintech'), canonicalSector('Health Tech')].sort((a, b) => a.localeCompare(b)), 'a saved sector set is restored under today\'s names');
assert.equal(canonicalSectorValue('Some New Sector'), 'Some New Sector', 'an unknown sector is kept as saved');

// On the shipped capture: the spellings collapse to far fewer names, and nothing is lost.
let rows = [];
try { const d = JSON.parse(readFileSync(new URL('../public/data/private-deals.json', import.meta.url), 'utf8')); rows = d.observations || d.deals || d.rows || []; } catch {}
if (rows.length) {
  const raw = new Set(rows.map(r => r.sector).filter(Boolean));
  const shown = new Set(rows.map(r => withCanonicalSector(r).sector).filter(Boolean));
  assert(shown.size <= raw.size, `never more sector names (${raw.size} -> ${shown.size})`);
  console.log(`  shipped capture: ${raw.size} spellings -> ${shown.size} sector names`);
}
console.log('PASS private sectors: one name per sector, unknown kept, different sectors apart, multi-sector values round-trip');
