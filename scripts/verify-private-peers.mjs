#!/usr/bin/env node
// B1 (client call, Dec 2026): "more like this" peers on the Private Market company card. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { peersFor } from '../public/js/data/private-peers.js';
import { withCanonicalSectors } from '../public/js/data/private-sectors.js';

let n = 0;
const r = (company, sector, subsector, businessModel, dateISO, extra = {}) => ({ id: `${company}:${dateISO}:${n++}`, company, sector, subsector, businessModel, dateISO, ...extra });
const rows = [
  r('Acme Pay', 'Fintech', 'Lending Tech', 'B2C', '2026-10-01'),
  r('Acme Pay Pvt Ltd', 'Fintech', 'Lending Tech', 'B2C', '2026-06-01'),          // same company under its legal name
  r('Beta Loans', 'Fintech', 'lending-tech', 'B2B', '2026-09-01'),                 // same sub (another spelling), other model
  r('Gamma Wealth', 'Fintech', 'Wealthtech', 'B2C', '2026-11-01'),                 // same model only, newest
  r('Delta Cards', 'Fintech', '', 'B2B', '2026-08-01'),                            // sector only
  r('Delta Cards', 'Fintech', '', 'B2B', '2026-08-20'),
  r('Eta Health', 'Healthtech', 'Lending Tech', 'B2C', '2026-11-20'),              // another sector: never a peer
  r('Zeta Lend', 'Fintech', 'Lending Tech', 'B2C', '2026-05-01'),                  // closest: same sub, same model
  r('No Sector Co', '', '', 'B2C', '2026-11-01'),
];
const out = peersFor('Acme Pay', rows);
assert.deepEqual(out.sectors, ['Fintech']);
assert.equal(out.total, 4, 'every other same-sector company counts; the company itself and other sectors do not');
assert.deepEqual(out.peers.map((p) => p.name), ['Zeta Lend', 'Beta Loans', 'Gamma Wealth', 'Delta Cards'], 'same sub + model, then same sub, then same model, then sector only');
assert.equal(out.peers[0].why, 'same sub-sector (Lending Tech) · same business model');
assert.equal(out.peers[1].why, 'same sub-sector (lending-tech)', 'a sub-sector matches whatever its spelling');
assert.equal(out.peers[2].why, 'same sector (Fintech) · same business model');
assert.equal(out.peers[3].deals, 2); assert.equal(out.peers[3].latest.dateISO, '2026-08-20', 'the latest deal is shown');
assert.equal(peersFor('Acme Pay', rows, { limit: 2 }).peers.length, 2);
assert.equal(peersFor('Acme Pay', rows, { limit: 2 }).total, 4, 'the total is not cut by the limit');
assert.deepEqual(peersFor('No Sector Co', rows).peers, [], 'no sector, no peers');
assert.deepEqual(peersFor('', rows).peers, []);
assert.deepEqual(peersFor('Unknown Co', rows), { sectors: [], subsectors: [], total: 0, peers: [] });

// The shipped capture: a well-funded company has peers in its sector, and none of them is itself.
const deals = JSON.parse(readFileSync('public/data/private-market-news.json', 'utf8')).deals || [];
const shipped = withCanonicalSectors(deals);
const zepto = peersFor('Zepto', shipped);
if (shipped.some((d) => d.company === 'Zepto' && d.sector)) {
  assert(zepto.total > 0, 'Zepto has same-sector peers in the shipped capture');
  assert(!zepto.peers.some((p) => /^zepto$/i.test(p.name)));
}
console.log(`PASS private peers: same sector only, closest first (sub-sector, business model, newest), reason printed, self excluded, total kept (shipped: Zepto ${zepto.total} peers)`);
