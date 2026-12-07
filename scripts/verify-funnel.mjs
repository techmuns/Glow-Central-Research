// verify-funnel.mjs — the Screening Funnel engine + fundamental parser, offline.
// Run: node scripts/verify-funnel.mjs   (no server, no egress)

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseCr, parsePct, parseNum, parseSeries, screenerSlug, normaliseScreenRow,
} from './lib/funnel-fundamentals.mjs';
import {
  runFunnel, defaultConfig, passesFilter, sectorCounts, missingDataCount, passesQualitative, selectedCriteria,
} from '../public/js/data/funnel.js';
import { overlay, RICH_FIELDS } from './build-funnel-fundamentals.mjs';
import { _internal as screenerInternal } from './lib/screener-fundamentals.mjs';
import { flatten } from './scrape-funnel-universe.mjs';

let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.error(`✗ ${name}\n   ${e.message}`); } };

// ---- parsers ------------------------------------------------------------------
ok('parseCr strips commas and Cr.', () => {
  assert.equal(parseCr('22,820 Cr.'), 22820);
  assert.equal(parseCr('8,71,055 Cr.'), 871055);
  assert.equal(parseCr('1,234'), 1234);
  assert.equal(parseCr(''), null);
  assert.equal(parseCr('-'), null);
  assert.equal(parseCr(null), null);
});
ok('parsePct strips the percent', () => {
  assert.equal(parsePct('3.27 %'), 3.27);
  assert.equal(parsePct('157 %'), 157);
  assert.equal(parsePct('-0.37 %'), -0.37);
  assert.equal(parsePct('0.00 %'), 0);
  assert.equal(parsePct(''), null);
});
ok('parseNum and parseSeries', () => {
  assert.equal(parseNum('7,030'), 7030);
  assert.equal(parseNum('29.4'), 29.4);
  assert.deepEqual(parseSeries('426|352|445'), [426, 352, 445]);
  assert.deepEqual(parseSeries(''), []);
});
ok('screenerSlug reads the symbol', () => {
  assert.equal(screenerSlug('https://www.screener.in/company/TCS/consolidated/'), 'TCS');
  assert.equal(screenerSlug('https://www.screener.in/company/PGHH/'), 'PGHH');
  assert.equal(screenerSlug(''), null);
});

ok('normaliseScreenRow: numbers, cash conversion, P/B, nulls', () => {
  const row = normaliseScreenRow({
    Company: 'Test Co', 'Screener URL': 'https://www.screener.in/company/TESTCO/consolidated/',
    'Market Cap': '12,500 Cr.', 'Current Price': '1,000', 'Stock P/E': '20.0', 'Book Value': '250',
    'Dividend Yield': '1.50 %', ROCE: '25 %', ROE: '18 %', 'Debt to equity': '0.30',
    'Sales growth 3Years': '15 %', 'Profit Var 3Yrs': '20 %', 'CF Operations LY': '80',
    'PAT Series': '40|50|60|100', 'Revenue Series': '500|600|700|800', 'Broad Sector': 'Industrials', Sector: 'Capital Goods',
  });
  assert.equal(row.ticker, 'TESTCO');
  assert.equal(row.marketCapCr, 12500);
  assert.equal(row.pe, 20);
  assert.equal(row.roce, 25);
  assert.equal(row.debtToEquity, 0.3);
  assert.equal(row.patLy, 100);
  assert.equal(row.cashConversionPct, 80); // 80/100 = 80%
  assert.equal(row.pb, 4); // 1000/250
  assert.equal(row.broadSector, 'Industrials');
});
ok('cash conversion is null on a loss (never a fabricated 0)', () => {
  const row = normaliseScreenRow({ 'Screener URL': 'x/company/L/', 'CF Operations LY': '80', 'PAT Series': '10|-20' });
  assert.equal(row.patLy, -20);
  assert.equal(row.cashConversionPct, null);
});
ok('P/B null when book value missing', () => {
  const row = normaliseScreenRow({ 'Screener URL': 'x/company/N/', 'Current Price': '100' });
  assert.equal(row.pb, null);
});

// ---- passesFilter -------------------------------------------------------------
ok('passesFilter modes', () => {
  const c = { roce: 20, pe: 30, debtToEquity: 0.5 };
  assert.equal(passesFilter(c, { enabled: true, metric: 'roce', mode: 'gte', min: 15 }), true);
  assert.equal(passesFilter(c, { enabled: true, metric: 'roce', mode: 'gte', min: 25 }), false);
  assert.equal(passesFilter(c, { enabled: true, metric: 'debtToEquity', mode: 'lte', max: 1 }), true);
  assert.equal(passesFilter(c, { enabled: true, metric: 'pe', mode: 'between', min: 10, max: 40 }), true);
  assert.equal(passesFilter(c, { enabled: true, metric: 'pe', mode: 'between', min: 10, max: 25 }), false);
  assert.equal(passesFilter(c, { enabled: false, metric: 'roce', mode: 'gte', min: 99 }), true); // disabled = pass
});
ok('a null metric fails its filter (can not confirm a pass)', () => {
  assert.equal(passesFilter({ roce: null }, { enabled: true, metric: 'roce', mode: 'gte', min: 15 }), false);
});

// ---- runFunnel on a constructed universe --------------------------------------
const UNIV = [
  { ticker: 'A', name: 'A', marketCapCr: 5000, broadSector: 'Industrials', roce: 25, salesGrowth3y: 15, profitVar3y: 15, debtToEquity: 0.2 },
  { ticker: 'B', name: 'B', marketCapCr: 40000, broadSector: 'Industrials', roce: 30, salesGrowth3y: 20, profitVar3y: 20, debtToEquity: 0.1 }, // too big
  { ticker: 'C', name: 'C', marketCapCr: 8000, broadSector: 'Commodities', roce: 25, salesGrowth3y: 12, profitVar3y: 12, debtToEquity: 0.3 },
  { ticker: 'D', name: 'D', marketCapCr: 3000, broadSector: 'Industrials', roce: 5, salesGrowth3y: 2, profitVar3y: 2, debtToEquity: 2.0 }, // weak quant
  { ticker: 'E', name: 'E', marketCapCr: 2000, broadSector: 'Industrials', roce: null, salesGrowth3y: null, profitVar3y: null, debtToEquity: null }, // missing data
];

ok('default funnel narrows by stage', () => {
  const res = runFunnel(UNIV, defaultConfig(), {});
  const by = Object.fromEntries(res.steps.map((s) => [s.id, s.after]));
  assert.equal(by.universe, 5);
  assert.equal(by.marketCap, 4); // B dropped (40000)
  assert.equal(res.byStage.marketCap.every((c) => c.ticker !== 'B'), true);
});
ok('sector exclude drops the sector', () => {
  const cfg = { ...defaultConfig(), excludeSectors: ['Commodities'] };
  const res = runFunnel(UNIV, cfg, {});
  assert.equal(res.byStage.sector.some((c) => c.ticker === 'C'), false);
});
ok('quantitative drops weak + missing-data companies', () => {
  const res = runFunnel(UNIV, defaultConfig(), {});
  const quant = res.byStage.quant.map((c) => c.ticker);
  assert.equal(quant.includes('A'), true);
  assert.equal(quant.includes('D'), false); // weak
  assert.equal(quant.includes('E'), false); // missing data can't confirm a pass
});
ok('per-stage match ANY is looser than match ALL (quantitative)', () => {
  const all = runFunnel(UNIV, { ...defaultConfig(), quantMatch: 'all' }, {}).byStage.quant.length;
  const any = runFunnel(UNIV, { ...defaultConfig(), quantMatch: 'any' }, {}).byStage.quant.length;
  assert.ok(any >= all, `any(${any}) >= all(${all})`);
});
ok('the two stages combine independently (valuationMatch does not touch the quant cut)', () => {
  const base = { ...defaultConfig(), quantMatch: 'all' };
  const a = runFunnel(UNIV, { ...base, valuationMatch: 'all' }, {}).byStage.quant.length;
  const b = runFunnel(UNIV, { ...base, valuationMatch: 'any' }, {}).byStage.quant.length;
  assert.equal(a, b, 'changing the valuation stage leaves the quantitative cut unchanged');
});
ok('inflection rescue keeps a failing company flagged, only when enabled', () => {
  const inflection = new Set(['D']);
  const kept = runFunnel(UNIV, { ...defaultConfig(), keepInflection: true }, { inflection });
  const d = kept.byStage.quant.find((c) => c.ticker === 'D');
  assert.ok(d, 'D rescued');
  assert.equal(d._rescued, true);
  const notKept = runFunnel(UNIV, { ...defaultConfig(), keepInflection: false }, { inflection });
  assert.equal(notKept.byStage.quant.some((c) => c.ticker === 'D'), false);
});
ok('qualitative gate uses the framework map when enabled', () => {
  const fw = new Map([['A', { total: 8, gate: 'pass', scoredCount: 5 }], ['C', { total: 3, gate: 'fail', scoredCount: 5 }]]);
  const cfg = { ...defaultConfig(), excludeSectors: [], qualitative: { enabled: true, requireGovPass: true, minTotal: 5 } };
  const res = runFunnel(UNIV, cfg, { framework: fw });
  const q = res.byStage.qualitative.map((c) => c.ticker);
  assert.equal(q.includes('A'), true);   // scored 8, gov pass
  assert.equal(q.includes('C'), false);  // gov fail (also excluded earlier if commodity, but gate would drop it)
  assert.equal(q.includes('B'), false);  // unscored -> can't confirm
});
ok('F1: pick criteria and a minimum score on each', () => {
  const scores = (b, d, g, c, e) => ({ business: b, diff: d, growth: g, catalyst: c, earnings: e });
  const fw = new Map([
    ['A', { total: 6, gate: 'pass', scores: scores(2, 2, 2, 0, 0) }],
    ['B', { total: 8, gate: 'pass', scores: scores(1, 2, 2, 2, 1) }],
    ['C', { total: 5, gate: 'pass', scores: scores(2, 2, null, 1, 0) }],
  ]);
  const pass = (t, q) => passesQualitative({ ticker: t }, { enabled: true, requireGovPass: true, ...q }, fw);
  // Old saved config (no criteria): exactly as before — total out of 10.
  assert.equal(pass('A', { minTotal: 7 }), false); assert.equal(pass('B', { minTotal: 7 }), true);
  // "I don't care about catalyst and earnings… score two on business, differentiation and growth"
  const only3 = { catalyst: { on: false }, earnings: { on: false }, business: { min: 2 }, diff: { min: 2 }, growth: { min: 2 } };
  assert.equal(pass('A', { criteria: only3 }), true, 'all three at 2');
  assert.equal(pass('B', { criteria: only3 }), false, 'business is only 1');
  assert.equal(pass('C', { criteria: only3 }), false, 'an unscored criterion is not a pass');
  // Total is over the ticked criteria only: business + differentiation, minimum 4 out of 4.
  const two = { growth: { on: false }, catalyst: { on: false }, earnings: { on: false } };
  assert.equal(pass('A', { criteria: two, minTotal: 4 }), true);
  assert.equal(pass('B', { criteria: two, minTotal: 4 }), false, '1 + 2 = 3 < 4 even though its full total is 8');
  // An unticked criterion with a minimum on it does not block.
  assert.equal(pass('B', { criteria: { business: { on: false, min: 2 } } }), true);
  // Unticking everything means "no criterion chosen", not "nothing passes".
  assert.deepEqual(selectedCriteria({ criteria: { a: { on: false }, b: { on: false } } }, ['a', 'b']), ['a', 'b']);
  // …and a remembered minimum on a switched-off criterion stays switched off even then.
  const allOff = Object.fromEntries(['business', 'diff', 'growth', 'catalyst', 'earnings'].map((k) => [k, { on: false }]));
  allOff.business.min = 2;
  assert.equal(pass('B', { criteria: allOff, minTotal: 0 }), true, 'a disabled minimum does not reject a company when every criterion is off');
});
ok('sectorCounts + missingDataCount', () => {
  const sc = sectorCounts(UNIV);
  assert.equal(sc.find((s) => s.sector === 'Industrials').count, 4);
  const miss = missingDataCount(UNIV, defaultConfig().quant);
  assert.equal(miss, 1); // only E has all-null for the enabled criteria
});

// ---- the rich-walk overlay fills roce/roe/pe only where the CSV left them null ---
ok('overlay fills roce/roe/pe from the walk ONLY where the base is null (never overrides the CSV)', () => {
  // roce/roe/pe must be overlaid — this is the fix that lets the authenticated walk's small-cap
  // figures reach the tab instead of sitting unused in funnel-universe-rich.json.
  for (const k of ['roce', 'roe', 'pe']) assert.ok(RICH_FIELDS.includes(k), `${k} is overlaid`);
  // a small-cap the CSV left blank: the walk fills it.
  const gap = overlay({ roce: null, roe: null, pe: null, salesGrowth3y: null },
    { roce: 8.93, roe: 6.02, pe: 17.7, salesGrowth3y: 12 });
  assert.equal(gap.roce, 8.93); assert.equal(gap.roe, 6.02); assert.equal(gap.pe, 17.7);
  // a large-cap the CSV already carries: the walk NEVER overrides it.
  const csv = overlay({ roce: 31.97, roe: 23.97, pe: 34.91 }, { roce: 32, roe: 24, pe: 38.1 });
  assert.equal(csv.roce, 31.97); assert.equal(csv.roe, 23.97); assert.equal(csv.pe, 34.91);
  // a null in the walk never blanks a figure the base has, and null-over-null stays null.
  assert.equal(overlay({ roce: 12 }, { roce: null }).roce, 12);
  assert.equal(overlay({ roce: null }, { roce: null }).roce, null);
});

// ---- the shipped snapshot is well-formed --------------------------------------
ok('shipped screener-fundamentals.json is well-formed', () => {
  const doc = JSON.parse(fs.readFileSync(new URL('../public/data/funnel-fundamentals.json', import.meta.url)));
  assert.ok(Array.isArray(doc.companies) && doc.companies.length > 200, 'has companies');
  assert.ok(doc.capturedAt, 'has a capture date');
  for (const c of doc.companies.slice(0, 50)) {
    assert.ok(c.ticker, 'row has a ticker');
    assert.ok(c.marketCapCr == null || typeof c.marketCapCr === 'number', 'market cap is numeric or null');
    assert.ok(c.roce == null || typeof c.roce === 'number', 'roce numeric or null');
  }
  const res = runFunnel(doc.companies, defaultConfig(), {});
  assert.ok(res.survivors.length > 0 && res.survivors.length < doc.companies.length, 'funnel narrows the real universe');
});

// ---- the compounded-growth parse reads the table it names (not the NEXT one) ------------------------
// Regression: Screener stacks the Sales / Profit / Price-CAGR tables, each with its label in its OWN
// <th>. The old "label then the next <table>" grabbed the following table, so Sales read Profit's 3-year
// number — feeding a wrong growth figure into the funnel's filters.
ok('rangesTable reads its own stacked table, not the next (Sales ≠ Profit)', () => {
  const html = `
    <table class="ranges-table"><tbody>
      <tr><th colspan="2">Compounded Sales Growth</th></tr>
      <tr><td>10 Years:</td><td>17%</td></tr><tr><td>5 Years:</td><td>58%</td></tr>
      <tr><td>3 Years:</td><td>35%</td></tr><tr><td>TTM:</td><td>-17%</td></tr>
    </tbody></table>
    <table class="ranges-table"><tbody>
      <tr><th colspan="2">Compounded Profit Growth</th></tr>
      <tr><td>10 Years:</td><td>23%</td></tr><tr><td>5 Years:</td><td>46%</td></tr>
      <tr><td>3 Years:</td><td>60%</td></tr><tr><td>TTM:</td><td>3%</td></tr>
    </tbody></table>`;
  const sales = screenerInternal.rangesTable(html, 'Compounded Sales Growth');
  const profit = screenerInternal.rangesTable(html, 'Compounded Profit Growth');
  assert.equal(sales.y3, 35, 'Sales 3Y reads its own 35, not Profit\'s 60');
  assert.equal(sales.ttm, -17);
  assert.equal(profit.y3, 60, 'Profit 3Y reads its own 60');
  assert.equal(profit.ttm, 3);
});

// ---- flatten() emits the desk's section-D fields, honestly ------------------------------------------
const YEARS = ['Mar 2019', 'Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026', 'TTM'];
const BS_YEARS = YEARS.slice(0, 8); // balance sheet / cash flow carry no TTM column
function fixtureParsed(overrides = {}) {
  return {
    annual: {
      years: YEARS,
      sales: [100, 110, 90, 120, 150, 160, 175, 200, 205],
      operatingProfit: [20, 22, 15, 25, 30, 33, 37, 42, 43],
      opm: [20, 20, 17, 21, 20, 20, 21, 21, 21],
      netProfit: [-10, 2, -5, 8, 12, 16, 20, 28, 29], // FY19 is a loss
      eps: [-1, 0.2, -0.5, 0.8, 1.2, 1.6, 2, 2.8, 2.9],
      ...(overrides.annual || {}),
    },
    ratiosAnnual: { years: ['Mar 2024', 'Mar 2025', 'Mar 2026'], roce: [10, 11, 17] },
    balanceSheet: {
      years: BS_YEARS,
      equityCapital: [10, 10, 10, 10, 10, 10, 10, 10],
      reserves: [50, 52, 48, 60, 80, 100, 130, 170], // net worth 60..180
      borrowings: [40, 42, 45, 50, 55, 60, 65, 70],
      investments: [5, 5, 5, 5, 5, 5, 5, 5],
    },
    cashFlow: { years: BS_YEARS, operating: [8, 5, 6, 14, 20, 26, 35, 46], freeCashFlow: [5, -2, 3, 10, 15, 20, 30, 40] },
    borrowingsSplit: { longTerm: { v: 40 }, shortTerm: { v: 10 }, lease: { v: 5 } },
    financialLiabilities: { v: -3 },
    ratios: { marketCap: 1000, debtToEquity: 0.4, pe: 25, roce: 17, roe: 15.6 },
    ...overrides,
  };
}
ok('flatten D1/D2: ROCE and derived ROE trends are the latest three fiscal years', () => {
  const f = flatten(fixtureParsed());
  assert.deepEqual(f.roce3, [{ fy: 'FY24', v: 10 }, { fy: 'FY25', v: 11 }, { fy: 'FY26', v: 17 }]);
  // ROE = net profit ÷ (equity + reserves): FY24 16/110=14.5, FY25 20/140=14.3, FY26 28/180=15.6
  assert.deepEqual(f.roe3Derived, [{ fy: 'FY24', v: 14.5 }, { fy: 'FY25', v: 14.3 }, { fy: 'FY26', v: 15.6 }]);
});
ok('flatten D3: sales CAGR from FY19 is the long-base compound (FY19→FY26)', () => {
  const f = flatten(fixtureParsed());
  assert.equal(f.salesCagrFy19, 10.4); // (200/100)^(1/7)-1
  assert.equal(f.salesCagrFy19Span, 'FY19→FY26');
});
ok('flatten D4: a profit CAGR across a loss is n/a with its reason — never a fabricated %', () => {
  const loss = flatten(fixtureParsed()); // FY19 netProfit -10
  assert.equal(loss.profitCagrFy19, null);
  assert.equal(loss.profitCagrFy19Kind, 'from-loss');
  // and when the base year is a real profit, it computes normally
  const pos = flatten(fixtureParsed({ annual: { years: YEARS, sales: [100, 110, 90, 120, 150, 160, 175, 200, 205], operatingProfit: [20, 22, 15, 25, 30, 33, 37, 42, 43], opm: [20, 20, 17, 21, 20, 20, 21, 21, 21], netProfit: [10, 2, 5, 8, 12, 16, 20, 28, 29], eps: [1, 0.2, 0.5, 0.8, 1.2, 1.6, 2, 2.8, 2.9] } }));
  assert.equal(pos.profitCagrFy19Kind, 'ok');
  assert.equal(pos.profitCagrFy19, 15.8); // (28/10)^(1/7)-1
});
ok('flatten D5/D6/D7/D8: D/E ex-lease, FCF, FCF-ex-financing and EV/EBITDA', () => {
  const f = flatten(fixtureParsed());
  assert.equal(f.deExLease, 0.28);        // (40+10)/180 net worth
  assert.equal(f.deInclLease, 0.4);       // Screener's own D/E, reproduced
  assert.equal(f.leaseLiabLy, 5);
  assert.equal(f.fcfLy, 40);              // Screener's own FCF, Mar 2026
  assert.equal(f.fcfPctEbitda, 95.2);    // 40 / operatingProfit(Mar 2026)=42
  assert.equal(f.fcfExFinLiab, 37);      // 40 + (-3) financing lease repayment
  assert.equal(f.evEbitda, 24.8);        // (1000 + 70 − 5) / 43 (TTM operating profit)
  assert.equal(f.latestFy, 'FY26');
});
ok('flatten D10: interest cover is (PBT + interest) / interest on the latest March year; n/a for a financier or no interest', () => {
  const withRows = (extra) => { const p = fixtureParsed(); p.annual = { ...p.annual, ...extra }; return flatten(p); };
  const rows = { interest: [1, 1, 1, 1, 1, 1, 2, 4, 4], profitBeforeTax: [-8, 3, -4, 10, 15, 20, 25, 36, 37] };
  assert.equal(withRows(rows).intCoverage, 10);                     // (36 + 4) / 4 on Mar 2026, never TTM
  assert.equal(withRows({ ...rows, financier: true }).intCoverage, null); // a lender's interest is its cost of goods
  assert.equal(withRows({ ...rows, interest: [0, 0, 0, 0, 0, 0, 0, 0, 0] }).intCoverage, null); // nothing to cover, never Infinity
  assert.equal(flatten(fixtureParsed()).intCoverage, null);          // rows not captured → null, never 0
});
ok('flatten reads a year Screener marks standalone ("Mar 2026 (S)") and names it, rather than blanking every year-based field', () => {
  const p = fixtureParsed();
  const mark = (ys) => ys.map((y) => (/^Mar/.test(y) ? `${y} (S)` : y));
  p.annual = { ...p.annual, years: mark(p.annual.years), interest: [1, 1, 1, 1, 1, 1, 2, 4, 4], profitBeforeTax: [-8, 3, -4, 10, 15, 20, 25, 36, 37] };
  p.balanceSheet = { ...p.balanceSheet, years: mark(p.balanceSheet.years) };
  p.cashFlow = { ...p.cashFlow, years: mark(p.cashFlow.years) };
  const f = flatten(p);
  assert.equal(f.latestFy, 'FY26');
  assert.equal(f.salesCagrFy19, 10.4);
  assert.equal(f.intCoverage, 10);
  assert.equal(f.fcfLy, 40);
  assert.ok(f.standaloneFy.includes('FY26') && f.standaloneFy.includes('FY19'));
  assert.deepEqual(flatten(fixtureParsed()).standaloneFy, []);
});
ok('flatten never invents a figure when its inputs are missing', () => {
  const f = flatten({ annual: { years: ['Mar 2026', 'TTM'], sales: [200, 205], netProfit: [28, 29], operatingProfit: [42, 43], opm: [21, 21], eps: [2.8, 2.9] }, ratios: {}, cashFlow: {}, balanceSheet: {} });
  assert.equal(f.roce3.length, 0);       // no ratiosAnnual → empty, never zeros
  assert.equal(f.salesCagrFy19, null);   // no FY19 column → null, never a short window relabelled
  assert.equal(f.deExLease, null);       // no borrowings split → null
  assert.equal(f.fcfLy, null);           // no cash-flow FCF → null
  assert.equal(f.evEbitda, null);        // no market cap / borrowings → null
});
ok('the section-D fields are overlaid from the walk (reach the tab)', () => {
  for (const k of ['roce3', 'roe3Derived', 'salesCagrFy19', 'profitCagrFy19', 'deExLease', 'fcfLy', 'fcfPctEbitda', 'evEbitda']) {
    assert.ok(RICH_FIELDS.includes(k), `${k} is overlaid into funnel-fundamentals.json`);
  }
});

console.log(`\nverify-funnel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
