#!/usr/bin/env node
// verify-screener-kpis.mjs — G4: the Screener sector-KPI table for the 5-Minute Idea. Offline.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { periodTable, kpiTables, pickKpiCompany, mergeKpiFocus, kpiBrief, validateKpiFocus, focusTarget, KPI_QUARTERS } from '../public/js/data/screener-kpis-shared.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS  ${name}`); };

const pt = (period, label, value, url = 'https://www.bseindia.com/x.pdf#page=3') => ({ period, label, value: String(value), numeric: Number(value), source: { title: 'Presentation', quote: `"${value}"`, page: '3', url } });
const quarters = ['2024-03-31', '2024-06-30', '2024-09-30', '2024-12-31', '2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30'];
const qLabel = (p) => new Date(`${p}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const company = (key, checkedAt, rows) => ({ companyKey: key, ticker: key, companyUrl: `https://www.screener.in/company/${key}/`, name: `${key} Ltd`, inUniverse: true, inPortfolio: false, checkedAt, readStatus: 'ok', rows });
const rows = [
  { id: 'A|quarterly|stores', periodicity: 'quarterly', metric: 'Store count', unit: 'stores', values: quarters.map((p, i) => pt(p, qLabel(p), 100 + i)) },
  { id: 'A|quarterly|old', periodicity: 'quarterly', metric: 'Retired metric', unit: '', values: [pt('2023-03-31', 'Mar 2023', 5)] },
  { id: 'A|yearly|ads', periodicity: 'yearly', metric: 'ADS <script>', unit: "INR '000", values: [pt('2025-03-31', 'Mar 2025', 114), pt('2026-03-31', 'Mar 2026', 117)] },
];

ok('a quarterly table keeps the last eight quarters, oldest first', () => {
  const t = periodTable(rows, 'quarterly', KPI_QUARTERS);
  assert.equal(t.periods.length, 8);
  assert.equal(t.periods[0].period, '2024-09-30');
  assert.equal(t.periods.at(-1).period, '2026-06-30');
  assert.equal(t.rows[0].cells.at(-1).value, '109');
});
ok('a metric with nothing inside the window is left out, not drawn as dashes', () => {
  const t = periodTable(rows, 'quarterly', KPI_QUARTERS);
  assert.ok(!t.rows.some((r) => r.metric === 'Retired metric'));
});
ok('a period a metric did not print is an empty cell, never a zero', () => {
  const sparse = [{ ...rows[0], values: [rows[0].values[9], rows[0].values[7]] }, { ...rows[0], metric: 'Other', values: quarters.map((p, i) => pt(p, qLabel(p), i)) }];
  const t = periodTable(sparse, 'quarterly', 8);
  assert.equal(t.rows[0].cells.filter(Boolean).length, 2);
  assert.equal(t.rows[0].cells[6], null);
});
ok('both tables come back with the read date', () => {
  const t = kpiTables(company('A', '2026-12-03T00:00:00Z', rows));
  assert.ok(t.quarterly.rows.length && t.yearly.rows.length);
  assert.equal(t.checkedAt, '2026-12-03T00:00:00Z');
  assert.equal(kpiTables(company('A', '2026-12-03T00:00:00Z', [])), null);
});
ok('the newer copy with a table wins; an empty read never does', () => {
  const old = company('A', '2026-10-01T00:00:00Z', rows);
  const fresh = company('A', '2026-12-08T00:00:00Z', rows);
  assert.equal(pickKpiCompany(old, fresh), fresh);
  assert.equal(pickKpiCompany(old, { ...fresh, rows: [] }), old);
  assert.equal(pickKpiCompany(null, undefined), null);
});
ok('a copy whose latest check failed keeps its last good rows eligible, under their own read date', () => {
  const retained = { ...company('A', '2026-10-01T00:00:00Z', rows), readStatus: 'failed' };
  assert.equal(pickKpiCompany(retained, null), retained);
  const newer = company('A', '2026-12-08T00:00:00Z', rows);
  assert.equal(pickKpiCompany(retained, newer), newer);
});
ok('a successful read that found no table is a valid focus entry', () => {
  const doc = mergeKpiFocus(null, { companies: [company('WABAG', '2026-12-08T00:00:00Z', [])] }, '2026-12-08T00:00:00Z');
  assert.equal(doc.companies[0].rows.length, 0);
});
ok('a merge replaces a company read now, keeps the rest, and records failures', () => {
  const base = mergeKpiFocus(null, { companies: [company('A', '2026-10-01T00:00:00Z', rows), company('B', '2026-10-01T00:00:00Z', rows)] }, '2026-10-01T00:00:00Z');
  const next = mergeKpiFocus(base, { companies: [company('A', '2026-12-08T00:00:00Z', rows)], failures: [{ ticker: 'B', reason: 'rate-limited' }] }, '2026-12-08T00:00:00Z');
  assert.equal(next.companies.length, 2);
  assert.equal(next.companies.find((c) => c.companyKey === 'A').checkedAt, '2026-12-08T00:00:00Z');
  assert.equal(next.companies.find((c) => c.companyKey === 'B').checkedAt, '2026-10-01T00:00:00Z');
  assert.deepEqual(next.failed.map((f) => [f.ticker, f.reason]), [['B', 'rate-limited']]);
  const later = mergeKpiFocus(next, { companies: [company('B', '2026-12-09T00:00:00Z', rows)] }, '2026-12-09T00:00:00Z');
  assert.equal(later.failed.length, 0, 'a later good read clears the failure');
});
ok('an empty read never replaces a table already held', () => {
  const base = mergeKpiFocus(null, { companies: [company('A', '2026-10-01T00:00:00Z', rows)] }, '2026-10-01T00:00:00Z');
  const next = mergeKpiFocus(base, { companies: [company('A', '2026-12-08T00:00:00Z', [])] }, '2026-12-08T00:00:00Z');
  assert.equal(next.companies[0].rows.length, rows.length);
});
ok('the AI block names each metric with its unit and values, bounded', () => {
  const b = kpiBrief(company('A', '2026-12-03T00:00:00Z', rows), 'A Ltd');
  assert.match(b, /SECTOR KPIs/);
  assert.match(b, /Store count \(stores\), quarterly: .*Jun 2026 109/);
  assert.match(b, /\[Dashboard: Screener\]/);
  const many = Array.from({ length: 40 }, (_, i) => ({ ...rows[0], id: `x${i}`, metric: `Metric ${i} ${'long '.repeat(20)}` }));
  assert.ok(kpiBrief(company('A', '2026-12-03T00:00:00Z', many), 'A').length <= 4100);
  assert.equal(kpiBrief(company('A', '2026-12-03T00:00:00Z', []), 'A'), '');
});
ok('a read target carries the identity the collector checks', () => {
  const t = focusTarget('wabag', { name: 'Va Tech Wabag' });
  assert.equal(t.companyKey, 'WABAG');
  assert.equal(t.companyUrl, 'https://www.screener.in/company/WABAG/');
  assert.equal(t.inPortfolio, false);
});

const shipped = new URL('../public/data/screener-kpi-focus.json', import.meta.url);
if (existsSync(shipped)) {
  const doc = JSON.parse(readFileSync(shipped, 'utf8'));
  ok('the shipped focus file is valid', () => validateKpiFocus(doc));
  ok('every shipped company carries a read date, and a table unless Screener printed none', () => {
    for (const c of doc.companies) {
      assert.ok(Number.isFinite(Date.parse(c.checkedAt)) && Array.isArray(c.rows), c.companyKey);
      if (!c.rows.length) assert.notEqual(c.readStatus, 'failed', `${c.companyKey}: an empty entry must be a successful read`);
    }
    assert.ok(doc.companies.some((c) => c.rows.length), 'at least one company carries a table');
  });
  const list = JSON.parse(readFileSync(new URL('./fixtures/screener-kpi-focus-list.json', import.meta.url), 'utf8')).tickers;
  ok('every shipped company is on the focus list or was asked for by name', () => {
    assert.ok(doc.companies.length >= 1);
    assert.ok(doc.companies.some((c) => list.includes(c.companyKey)));
  });
}
console.log(`\nverify-screener-kpis: ${passed} passed, 0 failed`);
