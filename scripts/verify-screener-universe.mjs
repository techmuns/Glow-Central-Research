#!/usr/bin/env node
// The live-universe discovery's pure half — the Screener export parser, the health gate and the merge —
// tested offline with synthetic exports. No browser, no egress. Run: `node scripts/verify-screener-universe.mjs`.

import assert from 'node:assert/strict';
import { parseUniverseExport, assertHealthy, mergeUniverse, parseCsvTable } from './lib/screener-universe.mjs';

let failures = 0, count = 0;
function test(name, fn) {
  count++;
  try { fn(); console.log(`  PASS  ${name}`); }
  catch (e) { failures++; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}

// A Screener-style export (the default screen export carries Name, codes, CMP, market cap).
const EXPORT_CSV = [
  'Name,BSE Code,NSE Code,ISIN Code,Current Price,Market Capitalization',
  'Alpha Industries,500001,ALPHA,INE000A01001,250.5,1500.00',
  'Beta Ltd,500002,BETA,INE000A01002,99.9,2000.50',
  'Gamma Corp,500003,GAMMA,INE000A01003,10,"12,345.67"',   // market cap with a thousands comma, quoted
  'Dupe Alpha,500001,ALPHA,INE000A01001,260,1600.00',       // same NSE code, larger cap → wins
  'No Cap Co,500004,NOCAP,INE000A01004,5,',                 // no market cap → dropped
].join('\n');

// The committed CSV the funnel reads: identity + sector + a base ratio (the columns build-funnel-fundamentals reads).
const EXISTING_CSV = [
  'Name,BSE Code,NSE Code,ISIN Code,Industry Group,Industry,Current Price,Market Capitalization,Return on capital employed',
  'Alpha Industries,500001,ALPHA,INE000A01001,Capital Goods,Pumps,240,1400,18.5',
  'Beta Ltd,500002,BETA,INE000A01002,Chemicals,Specialty,95,900,12.0',
  'Zeta BSE Only,500099,,INE000A01099,Textiles,Apparel,30,650,8.0',   // BSE-only (no NSE code)
].join('\n');

console.log('\n— parseUniverseExport —');

test('parses the export, keeps the larger duplicate, drops a capless row', () => {
  const recs = parseUniverseExport(Buffer.from(EXPORT_CSV, 'utf8'));
  const byNse = Object.fromEntries(recs.map((r) => [r.nseCode, r]));
  assert.equal(recs.length, 3, 'ALPHA/BETA/GAMMA — the dupe folds and NOCAP drops');
  assert.equal(byNse.ALPHA.marketCapCr, 1600, 'the larger duplicate cap wins');
  assert.equal(byNse.GAMMA.marketCapCr, 12345.67, 'a quoted thousands-comma cap parses');
  assert.equal(byNse.ALPHA.cmp, 260);
  assert.equal(byNse.BETA.isin, 'INE000A01002');
  assert.ok(!recs.some((r) => r.nseCode === 'NOCAP'), 'a row with no market cap is not a company');
});

test('an export with no market-cap column throws, never returns a short universe', () => {
  assert.throws(() => parseUniverseExport('Name,NSE Code\nAlpha,ALPHA\n'), /Market Capitalization/);
});

test('an export with no usable rows throws', () => {
  assert.throws(() => parseUniverseExport('Name,NSE Code,Market Capitalization\n'), /no usable company rows/);
});

console.log('\n— assertHealthy —');

test('a full export is healthy; a short or shrunken one is not', () => {
  assert.equal(assertHealthy(3000, 2000), null, 'plenty of rows, grew');
  assert.equal(assertHealthy(1900, 2000), null, 'slightly fewer but within 80%');
  assert.ok(assertHealthy(900, 2000), 'below the 1500 floor → unhealthy');
  assert.ok(assertHealthy(1550, 2500), 'under 80% of what we held → unhealthy');
});

console.log('\n— mergeUniverse —');

test('refreshes caps, preserves sector/metrics, adds new, drops fallen, keeps BSE-only', () => {
  const discovered = [
    { name: 'Alpha Industries', nseCode: 'ALPHA', bseCode: '500001', isin: 'INE000A01001', marketCapCr: 1600, cmp: 260 },
    { name: 'Gamma Corp', nseCode: 'GAMMA', bseCode: '500003', isin: 'INE000A01003', marketCapCr: 12345.67, cmp: 10 },
    // BETA is absent from the export → it has fallen below the floor / delisted → it leaves.
  ];
  const { csv, stats } = mergeUniverse(EXISTING_CSV, discovered, { bandLo: 1000, bandHi: 25000 });
  assert.deepEqual(
    { kept: stats.kept, added: stats.added, dropped: stats.dropped, bseOnlyKept: stats.bseOnlyKept, inBand: stats.inBand },
    { kept: 1, added: 1, dropped: 1, bseOnlyKept: 1, inBand: 2 },
  );
  const rows = parseCsvTable(csv);
  const header = rows[0];
  const iNse = header.indexOf('NSE Code');
  const iMcap = header.indexOf('Market Capitalization');
  const iGroup = header.indexOf('Industry Group');
  const iRoce = header.indexOf('Return on capital employed');
  const byNse = Object.fromEntries(rows.slice(1).map((r) => [r[iNse], r]));

  // Alpha: kept, cap refreshed, sector + ROCE carried forward verbatim.
  assert.equal(byNse.ALPHA[iMcap], '1600', 'Alpha cap refreshed to the live figure');
  assert.equal(byNse.ALPHA[iGroup], 'Capital Goods', 'Alpha sector preserved');
  assert.equal(byNse.ALPHA[iRoce], '18.5', 'Alpha base metric preserved');
  // Gamma: new entrant, identity + cap only, sector blank (filled later by the per-company walk).
  assert.equal(byNse.GAMMA[iMcap], '12345.67');
  assert.equal(byNse.GAMMA[iGroup], '', 'a new entrant has no sector yet — blank, not invented');
  // Beta: fallen out, gone.
  assert.ok(!byNse.BETA, 'Beta left the universe');
  // Zeta: BSE-only, preserved untouched.
  assert.ok(rows.slice(1).some((r) => r[header.indexOf('BSE Code')] === '500099' && r[iNse] === ''), 'BSE-only row preserved');
});

test('a new company whose name has a comma is kept alignment-safe (no quoting needed)', () => {
  const discovered = [
    { name: 'Alpha Industries', nseCode: 'ALPHA', bseCode: '500001', isin: 'INE000A01001', marketCapCr: 1600, cmp: 260 },
    { name: 'Delta, Epsilon & Co', nseCode: 'DELTA', bseCode: '500010', isin: 'INE000A01010', marketCapCr: 3000, cmp: 50 },
  ];
  const { csv } = mergeUniverse(EXISTING_CSV, discovered);
  // The funnel reads this CSV with a NAIVE split, so a new row must have exactly header-width fields.
  const header = csv.split('\n')[0].split(',');
  const delta = csv.split('\n').find((l) => l.includes('DELTA'));
  assert.equal(delta.split(',').length, header.length, 'the added row survives a naive comma split');
  assert.ok(!delta.includes('"'), 'the added row carries no quoted field');
  assert.ok(/Delta Epsilon/.test(delta), 'the comma in the name was sanitized to a space');
});

test('a committed CSV missing a required column throws rather than mangling', () => {
  assert.throws(() => mergeUniverse('Name,Current Price\nAlpha,240\n', []), /missing a NSE Code|missing a Market Capitalization/);
});

console.log(`\n${failures ? 'FAILED' : 'PASSED'} — ${count - failures}/${count} checks\n`);
process.exit(failures ? 1 : 0);
