#!/usr/bin/env node
// B2 (client call, Dec 2026): Private Market funding by quarter and sector. Offline; pure functions.
import assert from 'node:assert/strict';
import { sectorFunding, quarterKey, quarterLabel, quarterRange, recentQuarters, formatUsdMn, OTHER } from '../public/js/data/sector-funding.js';

assert.equal(quarterKey('2026-07-01'), '2026-Q3'); assert.equal(quarterKey('2026-12-31'), '2026-Q4');
assert.equal(quarterLabel('2026-Q1'), 'Jan–Mar 2026');
assert.deepEqual(quarterRange('2026-Q1'), { from: '2026-01-01', to: '2026-03-31' });
assert.deepEqual(quarterRange('2024-Q1'), { from: '2024-01-01', to: '2024-03-31' });
assert.deepEqual(quarterRange('2026-Q2'), { from: '2026-04-01', to: '2026-06-30' });
assert.deepEqual(recentQuarters('2026-02-10', 4), ['2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1'], 'crosses the year');
assert.equal(formatUsdMn(41.8), '$41.8 Mn'); assert.equal(formatUsdMn(1500), '$1.5 Bn'); assert.equal(formatUsdMn(250), '$250 Mn');

const row = (dateISO, sector, amountValue, extra = {}) => ({ dateISO, sector, amountValue, currency: amountValue ? 'USD' : '', ...extra });
const rows = [
  row('2026-11-05', 'Fintech', 10), row('2026-11-20', 'Fintech', 5), row('2026-10-02', 'AI', 30),
  row('2026-08-01', 'Fintech', 20), row('2026-08-02', 'Healthtech', null),            // no amount: a deal, adds no dollars
  row('2026-08-03', 'Edtech', 7, { currency: 'INR' }),                                // another currency: not added
  row('2026-09-09', 'AI', 50, { kind: 'acquisition' }),                               // M&A: left out
  row('2026-09-10', 'AI', 50, { status: 'talks' }),                                   // talks: left out
  row('', 'AI', 99),                                                                  // no date: left out
  row('2024-01-01', 'AI', 999),                                                       // outside the window
  row('2026-12-20', 'AI', 5),                                                         // after today
  row('2026-07-07', '', 3),
];
const f = sectorFunding(rows, { today: '2026-12-07', quarters: 2, top: 2 });
assert.deepEqual(f.quarters.map(q => [q.key, q.partial]), [['2026-Q3', false], ['2026-Q4', true]], 'the current quarter is marked to date');
assert.deepEqual(f.sectors, ['Fintech', 'AI', OTHER], 'top sectors by dollars, then Other');
assert.deepEqual(f.cells['2026-Q4'], { Fintech: { usd: 15, count: 2 }, AI: { usd: 30, count: 1 } });
assert.deepEqual(f.cells['2026-Q3'].Fintech, { usd: 20, count: 1 });
assert.deepEqual(f.cells['2026-Q3'][OTHER], { usd: 0, count: 2 }, 'Healthtech (no amount) and Edtech (INR) fold into Other; only dollars add');
assert.deepEqual(f.totals['2026-Q3'], { usd: 20, count: 3 });
assert.equal(f.notes.noSector, 1, 'a deal with no sector is left out and counted');
assert.equal(f.notes.latestDay, '2026-11-20', 'the newest deal day in the window is reported');
assert.equal(f.notes.noAmount, 1); assert.equal(f.notes.otherCurrency, 1); assert.equal(f.notes.undated, 1); assert.equal(f.notes.notFunding, 2);
const byCount = sectorFunding(rows, { today: '2026-12-07', quarters: 2, top: 1, measure: 'count' });
assert.deepEqual(byCount.sectors, ['Fintech', OTHER], 'the count measure ranks by number of deals');
assert.deepEqual(sectorFunding([], { today: '2026-12-07' }).sectors, [], 'no rows, no sectors');
console.log('PASS sector funding: quarters, to-date marker, dollars only in USD, M&A/talks/undated left out, top sectors + Other');
