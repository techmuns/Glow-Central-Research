#!/usr/bin/env node
// A6 + A4 (client call, Dec 2026): one name per Private Market sector, and several sectors at once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalSector, withCanonicalSector, sectorSetValue, sectorSetOf, isSectorSet, sectorSetLabel } from '../public/js/data/private-sectors.js';

for (const s of ['Logistic', 'logistics', 'Logistics Tech', 'LogisticsTech']) assert.equal(canonicalSector(s), 'Logistics', s);
for (const s of ['Enterprise Tech', 'Enteprise Tech', 'enterprisetech', 'Enterprise  Tech']) assert.equal(canonicalSector(s), 'Enterprise Tech', s);
for (const s of ['AI', 'Artificial Intelligence', 'Artficial Intelligence (AI)']) assert.equal(canonicalSector(s), 'AI', s);
assert.equal(canonicalSector('Web3'), 'Web3');
assert.equal(canonicalSector('Advance Hardware & Technology'), 'Advanced Hardware & Technology', 'the "Advance" typo folds into its sector');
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
// A5: sector → sub-sector. Sub-sector spellings collapse (case, plurals, typos); different ones stay apart.
const S = await import('../public/js/data/private-sectors.js');
const name = S.subsectorNamer([{ subsector: 'Climate Tech' }, { subsector: 'Climate Tech' }, { subsector: 'Climate tech' }]);
assert.equal(name('Climate tech'), 'Climate Tech', 'the spelling most deals use wins');
for (const t of ['Lendingtech', 'Lending Tech', 'Lendigtech', 'Lending tech']) assert.equal(name(t), 'Lending Tech', t);
for (const t of ['Electric Vehicle', 'Electric Vehicles', 'Electirc Vehicle', 'EV']) assert.equal(name(t), 'Electric Vehicles', t);
assert.equal(name('Defense Tech'), 'Defence Tech'); assert.equal(name('K12'), 'K-12');
assert.equal(name('Internet Of Things (IoT)\n& Hardware'), 'Internet of Things (IoT) & Hardware', 'line breaks tidied');
assert.notEqual(name('Hardware & IoT'), name('Internet Of Things (IoT) & Hardware'), 'different sub-sectors stay apart');
assert.notEqual(name('Horizontal SaaS'), name('Vertical SaaS'));
assert.equal(name('–'), ''); assert.equal(name(''), '');
const tree = S.sectorTree(S.withCanonicalSectors([
  { sector: 'Fintech', subsector: 'Lendingtech' }, { sector: 'FIntech', subsector: 'Lending Tech' }, { sector: 'Fintech', subsector: 'Payments' },
  { sector: 'Health Tech', subsector: 'Telemedicine' }, { sector: 'Healthtech', subsector: '–' }]));
assert.deepEqual(tree.map(n => [n.sector, n.count, n.subs.map(x => `${x.name}:${x.count}`)]),
  [['Fintech', 3, ['Lending Tech:2', 'Payments:1']], ['Healthtech', 2, ['Telemedicine:1', 'Not sub-classified:1']]], 'each sector lists its own sub-sectors with counts');
const sub = S.subValue('Fintech', 'Payments');
assert(S.isSubValue(sub) && !S.isSubValue('Fintech') && !S.isSubValue(S.sectorSetValue(['A', 'B'])));
assert(S.sectorValueMatches({ sector: 'Fintech', subsector: 'Payments' }, sub));
assert(!S.sectorValueMatches({ sector: 'Fintech', subsector: 'Lending Tech' }, sub), 'a sub-sector filter keeps only its sub-sector');
assert(!S.sectorValueMatches({ sector: 'Healthtech', subsector: 'Payments' }, sub), 'the same sub-sector name in another sector is not it');
assert(S.sectorValueMatches({ sector: 'Fintech', subsector: 'Lending Tech' }, 'Fintech'), 'a whole sector still takes all of it');
const mix = S.sectorSetValue(['Healthtech', sub]);
assert(S.sectorValueMatches({ sector: 'Healthtech' }, mix) && S.sectorValueMatches({ sector: 'Fintech', subsector: 'Payments' }, mix));
assert.equal(S.sectorValueLabel(sub), 'Fintech › Payments');
assert.equal(S.sectorValueLabel(mix), 'Payments + Healthtech');
assert.equal(S.sectorValueLabel(S.sectorSetValue(['A', 'B', sub])), '3 sectors / sub-sectors');
// Review fixes: deals with no sub-sector are a child of their own, so ticking every child equals the sector.
const t2 = S.sectorTree([{ sector: 'Alcoholic Beverages', subsector: 'Beer' }, { sector: 'Alcoholic Beverages', subsector: '' }, { sector: 'Alcoholic Beverages', subsector: 'Beer' }, { sector: 'Solo', subsector: '' }]);
assert.deepEqual(t2.map(n => [n.sector, n.subs.map(x => `${x.name}:${x.count}`)]), [['Alcoholic Beverages', ['Beer:2', `${S.NO_SUB}:1`]], ['Solo', []]], 'unfiled deals are listed last as their own child; a sector with none filed has no children');
assert(S.sectorValueMatches({ sector: 'Alcoholic Beverages', subsector: '' }, S.subValue('Alcoholic Beverages', S.NO_SUB)));
assert(!S.sectorValueMatches({ sector: 'Alcoholic Beverages', subsector: 'Beer' }, S.subValue('Alcoholic Beverages', S.NO_SUB)));
assert(!S.sectorValueMatches({ sector: 'Alcoholic Beverages', subsector: '' }, S.subValue('Alcoholic Beverages', 'Beer')), 'a named child never takes the unfiled deals');
// ...and a saved sub-sector keeps matching when a refresh changes the spelling most deals use.
assert(S.sectorValueMatches({ sector: 'Cleantech', subsector: 'Climate tech' }, S.subValue('Cleantech', 'Climate Tech')), 'spelling-independent match');
assert(S.sectorValueMatches({ sector: 'Fintech', subsector: 'Lending Tech' }, S.subValue('Fintech', 'Lendingtech')));
assert(!S.sectorValueMatches({ sector: 'Fintech', subsector: 'Payments' }, S.subValue('Fintech', 'Lendingtech')));
assert(S.sameSubItem(S.subValue('Cleantech', 'Climate tech'), 'Cleantech', 'Climate Tech'));
assert.equal(S.canonicalSectorValue('Health Tech › Telemedicine'), 'Healthtech › Telemedicine', 'a saved sub-sector moves to today\'s sector name');
// On the shipped Inc42 capture: far fewer sub-sector names, none lost.
try {
  const deals = JSON.parse(readFileSync(new URL('../public/data/private-market-news.json', import.meta.url), 'utf8')).deals || [];
  if (deals.length) {
    const raw = new Set(deals.map(r => r.subsector).filter(Boolean)), shown = new Set(S.withCanonicalSectors(deals).map(r => r.subsector).filter(Boolean));
    assert(shown.size < raw.size, `sub-sector names shrink (${raw.size} -> ${shown.size})`);
    console.log(`  shipped Inc42 capture: ${raw.size} sub-sector spellings -> ${shown.size} names`);
  }
} catch (e) { if (e.code !== 'ENOENT') throw e; }
console.log('PASS private sectors: one name per sector, unknown kept, different sectors apart, multi-sector values round-trip, sector → sub-sector tree');

// 9 Dec 2026: spellings still split on the live picker.
{
  const { subsectorNamer: namer } = await import('../public/js/data/private-sectors.js');
  const n = namer([]);
  assert.equal(n('Alcohol Beverage'), 'Alcoholic Beverages');
  assert.equal(n('Listing & Discovery Services'), 'Listing & Discovery');
  assert.equal(n('Robotics Process Automation'), n('Robotics Process Automation (RPA)'));
  assert.equal(n('Social Ecommerce'), 'Social Commerce');
  assert.notEqual(n('Robotics'), n('Robotics Process Automation'), 'robotics is not folded into RPA');
}

// G10 (client call, Dec 2026: "where's hotels covered"): hotel deals are Traveltech › Accommodation, and the
// source's "Accomodation" spelling is the same sub-sector; "hotels" and "hospitality" find it in the picker.
{
  const { subsectorNamer, subIdentity, subFindWords } = await import('../public/js/data/private-sectors.js');
  const n = subsectorNamer([{ subsector: 'Accomodation' }, { subsector: 'Accomodation' }, { subsector: 'Accommodation' }]);
  assert.equal(n('Accomodation'), 'Accommodation'); assert.equal(subIdentity('Accomodation'), subIdentity('Accommodation'));
  assert.equal(n('Transpor Tech'), 'Transport Tech'); assert.equal(n('OTA'), 'Online Travel Agency');
  for (const q of ['hotels', 'hospitality', 'homestays']) assert(subFindWords('Accomodation').includes(q), q);
  assert.equal(subFindWords('Lending'), '', 'no words are made up for other sub-sectors');
  // The shipped capture: every hotel deal reaches one Accommodation sub-sector.
  const cap = JSON.parse(readFileSync(new URL('../public/data/private-market-news.json', import.meta.url), 'utf8'));
  const { withCanonicalSectors } = await import('../public/js/data/private-sectors.js');
  const subs = new Set(withCanonicalSectors(cap.deals).filter((r) => /^accom+odation$/i.test(String(r.subsectorAsPublished || r.subsector || ''))).map((r) => r.subsector));
  assert(subs.size <= 1 && (!subs.size || subs.has('Accommodation')), [...subs].join(', '));
  console.log('PASS private sectors G10: "Accomodation" folds into Accommodation, and hotels/hospitality find it');
}
