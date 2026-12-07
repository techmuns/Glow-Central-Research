// verify-metric-history.mjs — the metric-history capture and every series derived from it. Offline;
// no server, no egress. GLOW-OWNED.
//
//   1. The capture's builders (scripts/lib/screener-metric-history.mjs) against constructed Screener
//      responses: the page's tables, the Profit-for-EPS schedule, the weekly chart, aligned by date.
//   2. Each derivation in public/js/data/metric-history-shared.js against hand-worked numbers, and
//      each refusal: a gap is null (never 0, never interpolated), a loose share count is left blank,
//      a growth rate across a loss is blank, a bank's debt counts its deposits.
//   3. The ranges a chart may offer, and the formatting of a value and of a change.
//   4. The SHIPPED capture (public/data/metric-history/): every indexed company is in its shard,
//      reconciles, yields a series or a stated reason for every chip, and carries no NaN; the weekly
//      P/E is on the page's own basis (the standalone/consolidated trap the capture closes).
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  parsePageForHistory, profitForEpsFromSchedule, weeklyFromChart, buildRecord, keepEarlierYears, keepEarlierWeeks,
} from './lib/screener-metric-history.mjs';
import { keepLastGood } from './scrape-metric-history.mjs';
import { renamedTo } from '../public/js/data/announcement-identity.js';
import {
  HISTORY_METRICS, seriesFor, rangesFor, defaultRange, windowPoints, windowEnds, fmtValue, fmtAxis, fmtChange,
  encodeWeekly, decodeWeeklyDates, periodEnd, periodMonths, periodKey, shardOf, shardPath, SHARDS, reconcile,
  sharesByYear, sharesToday, dividendsByYear, HISTORY_INDEX,
} from '../public/js/data/metric-history-shared.js';

let passed = 0;
const pass = (m) => { passed++; console.log('  PASS ', m); };
const vals = (s) => s.points.filter((p) => p.v != null);
const at = (s, t) => s.points.find((p) => p.t === t)?.v;

// ---- 1. builders -----------------------------------------------------------------------------------
const table = (id, heads, rows) => `<section id="${id}"><table><thead><tr><th></th>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
  .map(([label, cells]) => `<tr><td class="text">${label}</td>${cells.map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
const PL_Y = ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'];
const BS_Y = ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Sep 2025'];
const page = (extra = {}) => `<html><body><h1>Acme Industries Ltd</h1><div data-company-id="4242"></div>
  <ul id="top-ratios">
    <li><span class="name">Market Cap</span><span class="nowrap value">₹ <span class="number">2,000</span> Cr.</span></li>
    <li><span class="name">Current Price</span><span class="nowrap value">₹ <span class="number">200</span></span></li>
    <li><span class="name">Stock P/E</span><span class="nowrap value"><span class="number">20.0</span></span></li>
    <li><span class="name">ROCE</span><span class="nowrap value"><span class="number">18.0</span> %</span></li>
    <li><span class="name">ROE</span><span class="nowrap value"><span class="number">15.0</span> %</span></li>
    <li><span class="name">Dividend Yield</span><span class="nowrap value"><span class="number">1.00</span> %</span></li>
  </ul>
  ${table('profit-loss', PL_Y, [
    [extra.lender ? 'Revenue&nbsp;+' : 'Sales&nbsp;+', [800, 1000, 1200, 1350, 1600, 1700]],
    ['Net Profit&nbsp;+', [-20, 50, 80, 90, 100, 110]],
    ['EPS in Rs', [-2, 5, 8, 9, 10, 11]],
    ['Dividend Payout %', ['0%', '10%', '20%', '', '20%', '']],
  ])}
  ${table('balance-sheet', BS_Y, [
    ['Equity Capital', [10, 10, 10, 10, 10, 10]],
    ['Reserves', [390, 440, 510, 590, 690, 740]],
    ...(extra.lender ? [['Deposits', [1000, 1100, 1200, 1300, 1400, 1500]], ['Borrowing', [100, 110, 120, 130, 140, 150]]] : [['Borrowings&nbsp;+', [200, 180, 160, 100, 70, 75]]]),
  ])}
  ${table('cash-flow', ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'], [['Cash from Operating Activity&nbsp;+', [30, 40, 100, 81, 120]]])}
  ${table('ratios', ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'], extra.lender ? [['ROE %', ['5%', '11%', '15%', '14%', '15%']]] : [['Debtor Days', [40, 41, 42, 43, 44]], ['ROCE %', ['9%', '12%', '16%', '17%', '18%']]])}
</body></html>`;

const parsed = parsePageForHistory(page(), { symbol: 'ACME', url: 'https://www.screener.in/company/ACME/consolidated/', basis: 'consolidated' });
assert.ok(parsed, 'a company page parses');
assert.deepEqual(parsed.annual.pl.years, PL_Y);
assert.deepEqual(parsed.annual.pl.payoutPct, [0, 10, 20, null, 20, null], 'the payout row is read cell by cell, a blank cell null');
assert.deepEqual(parsed.annual.bs.borrowings, [200, 180, 160, 100, 70, 75]);
assert.deepEqual(parsed.annual.ratios.rocePct, [9, 12, 16, 17, 18]);
assert.equal(parsed.annual.ratios.roePct.filter((v) => v != null).length, 0, 'no ROE row → nothing read for it');
pass('the page builder reads the P&L, payout, balance sheet, cash flow and ratios rows');

const lenderPage = parsePageForHistory(page({ lender: true }), { symbol: 'BANKCO', basis: 'standalone' });
assert.deepEqual(lenderPage.annual.pl.sales, [800, 1000, 1200, 1350, 1600, 1700], 'a lender\'s "Revenue" stands in for "Sales"');
assert.equal(lenderPage.annual.pl.salesLabel, 'Revenue');
assert.deepEqual(lenderPage.annual.bs.borrowings, [100, 110, 120, 130, 140, 150], '"Borrowing" (singular) is read');
assert.deepEqual(lenderPage.annual.bs.deposits, [1000, 1100, 1200, 1300, 1400, 1500]);
pass('a lender\'s page: Revenue for Sales, Borrowing and Deposits read');

const sched = { 'Profit for EPS': { 'Mar 2021': '-20', 'Mar 2022': '50', 'Mar 2023': '80', 'Mar 2024': '1,000', 'Mar 2025': '100', TTM: '110' }, 'Minority share': {} };
assert.deepEqual(profitForEpsFromSchedule(sched, PL_Y), [-20, 50, 80, 1000, 100, null], 'aligned to the P&L labels; TTM never read');
assert.deepEqual(profitForEpsFromSchedule(sched, ['Mar 2025 15m', 'Mar 2024 (S)']), [100, 1000], 'a 15-month or (S) label matches its "Mon YYYY" key');
assert.deepEqual(profitForEpsFromSchedule(null, PL_Y), [null, null, null, null, null, null], 'no schedule → all null, never 0');
pass('Profit for EPS aligns by period, TTM excluded, absence null');

const chart = { datasets: [
  { metric: 'Price', label: 'Price', values: [['2024-01-05', '100.00'], ['2024-01-12', '102.50'], ['2024-01-12', '103.00'], ['2024-01-19', '104']], meta: { is_weekly: true, note: 'Prices from NSE.' } },
  { metric: 'Price to Earning', label: 'PE', values: [['2024-01-05', null], ['2024-01-12', 20.1], ['2024-01-19', 21], ['2024-02-02', 99]] },
  { metric: 'Price to book value', label: 'Price to BV', values: [['2024-01-19', 3.1]] },
] };
const w = weeklyFromChart(chart);
assert.deepEqual(decodeWeeklyDates(w), ['2024-01-05', '2024-01-12', '2024-01-19'], 'dates from the price dataset, a repeated date once');
assert.deepEqual(w.price, [100, 103, 104], 'a repeated date keeps its last value');
assert.deepEqual(w.pe, [null, 20.1, 21], 'P/E aligned by date; a date the price lacks is dropped');
assert.deepEqual(w.pb, [null, null, 3.1]);
assert.equal(w.note, 'Prices from NSE.');
assert.equal(weeklyFromChart({ datasets: [] }), null, 'no price → no weekly block');
pass('the chart builder aligns P/E and P/B to the weekly price dates');

const rec = buildRecord({ page: parsed, schedule: sched, chart, ticker: 'acme', name: 'Acme' });
assert.equal(rec.ticker, 'ACME');
assert.deepEqual(rec.current, { marketCapCr: 2000, price: 200, pe: 20, roce: 18, roe: 15, divYieldPct: 1 });
assert.ok(!rec.annual.ratios.roePct, 'an all-empty row is dropped from the stored record');
assert.deepEqual(reconcile(rec), ['the chart\'s last price 104 is not within 20% of the page\'s 200'], 'a chart that does not match its page is refused');
pass('buildRecord assembles the stored record, and reconcile refuses a mismatched chart');

// A partial read keeps the last good chart and schedule, and says so; a complete read replaces.
const prevRec = { weekly: { from: '2024-01-05', step: [7], price: [100, 101], pe: [20, 21], pb: [3, 3] }, annual: { pl: { years: ['Mar 2024', 'Mar 2025', 'TTM'], profitForEps: [90, 100, null] } } };
const partialRec = { partial: ['the price chart answered HTTP 503', 'the profit schedule answered HTTP 503'], weekly: null, annual: { pl: { years: ['Mar 2025', 'Mar 2026 15m', 'TTM'] } } };
const merged = keepLastGood(structuredClone(partialRec), prevRec);
assert.deepEqual(merged.weekly, prevRec.weekly, 'the earlier weekly chart is kept');
assert.deepEqual(merged.annual.pl.profitForEps, [100, null, null], 'earlier Profit for EPS re-aligned to this read\'s years');
assert.deepEqual(merged.retained, ['weekly', 'profitForEps'], 'the record names what is older than the read');
const complete = { weekly: { from: '2025-01-03', step: [], price: [1], pe: [null], pb: [null] }, annual: { pl: { years: ['Mar 2025'] } } };
assert.equal(keepLastGood(complete, prevRec), complete, 'a complete read is never merged');
assert.equal(keepLastGood(structuredClone(partialRec), null).retained, undefined, 'nothing earlier → nothing retained');
pass('a partial read keeps the last good chart and schedule and names them; a complete read replaces');

// A 200 that carries no chart, or a schedule that lost Profit for EPS, is a regression → partial, kept.
const regressed = keepLastGood({ weekly: null, annual: { pl: { years: ['Mar 2025', 'TTM'] } } }, prevRec);
assert.deepEqual(regressed.partial, ['the price chart carried no price data this time', 'the profit schedule carried no Profit for EPS this time']);
assert.deepEqual(regressed.weekly, prevRec.weekly, 'the earlier chart survives a payload with no price');
assert.equal(weeklyFromChart({ datasets: [{ metric: 'Price', values: [] }] }), null, 'an empty Price dataset is no chart');
pass('an answer with no price data, or a schedule without Profit for EPS, keeps the last good copy');

// The annual window rolls forward; earlier years are kept, this read's figures win where both have one.
const prevA = { annual: {
  pl: { years: ['Mar 2014', 'Mar 2015', 'Mar 2016', 'TTM'], sales: [10, 20, 30, 33], eps: [1, 2, 3, 3.3] },
  bs: { years: ['Mar 2014', 'Mar 2015', 'Sep 2015'], equityCapital: [5, 5, 5], reserves: [50, 60, 62], borrowings: [7, 8, 9] },
  ratios: { years: ['Mar 2014', 'Mar 2015', 'Mar 2016'], rocePct: [11, 12, 13] },
} };
const nextA = { annual: {
  pl: { years: ['Mar 2015', 'Mar 2016 15m', 'Mar 2017', 'TTM'], sales: [21, 31, 40, 44], eps: [2.1, 3.1, 4, 4.4] },
  bs: { years: ['Mar 2015', 'Mar 2016', 'Sep 2016'], equityCapital: [5, 5, 5], reserves: [60, 70, 75], borrowings: [8, 9, 10] },
  cf: { years: ['Mar 2017'], operating: [5] },
  ratios: { years: ['Mar 2015', 'Mar 2016', 'Mar 2017'], rocePct: [12, 14, 15] },
} };
const mergedA = keepEarlierYears(structuredClone(nextA), prevA);
assert.deepEqual(mergedA.annual.pl.years, ['Mar 2014', 'Mar 2015', 'Mar 2016 15m', 'Mar 2017', 'TTM'], 'the earlier year is kept, the relabelled year is one period, TTM stays last');
assert.deepEqual(mergedA.annual.pl.sales, [10, 21, 31, 40, 44], 'this read\'s figures win where both carry a year; the TTM is this read\'s');
assert.deepEqual(mergedA.annual.bs.years, ['Mar 2014', 'Sep 2015', 'Mar 2015', 'Mar 2016', 'Sep 2016'].sort((a, b) => (periodEnd(a) < periodEnd(b) ? -1 : 1)), 'balance-sheet dates ordered, the old half-year kept');
assert.deepEqual(mergedA.annual.ratios.rocePct, [11, 12, 14, 15]);
assert.equal(mergedA.keptYears, 1, 'the record counts the years only an earlier read carried');
assert.deepEqual(mergedA.annual.cf, nextA.annual.cf, 'a table the earlier read lacked is this read\'s');
assert.equal(keepEarlierYears(structuredClone(nextA), null).keptYears, undefined, 'nothing earlier → nothing kept');
pass('annual tables merge by period with the earlier record: the rolling window never drops a captured year');

// Consolidated and standalone are different measurements: nothing crosses a change of basis.
const consPrev = { ...structuredClone(prevA), basis: 'consolidated', weekly: prevRec.weekly };
const standNext = { ...structuredClone(nextA), basis: 'standalone' };
assert.deepEqual(keepEarlierYears(structuredClone(standNext), consPrev).annual.pl.years, nextA.annual.pl.years, 'no earlier year joins across a change of basis');
assert.equal(keepLastGood({ basis: 'standalone', partial: ['the price chart answered HTTP 503'], weekly: null, annual: { pl: { years: [] } } }, consPrev).weekly, null, 'nor does an earlier chart');
pass('a change of basis keeps nothing from the other basis');

// A chart that comes back starting later keeps the earlier weeks, all three columns aligned.
const wPrev = { basis: 'consolidated', weekly: { ...encodeWeekly(['2005-01-07', '2005-01-14', '2005-01-21']), price: [1, 2, 3], pe: [null, 5, 6], pb: [1, 1, 1] } };
const wNext = { basis: 'consolidated', weekly: { ...encodeWeekly(['2005-01-21', '2005-01-28']), price: [3.1, 4], pe: [6.1, 7], pb: [1.1, 1.2] } };
const wMerged = keepEarlierWeeks(structuredClone(wNext), wPrev);
assert.deepEqual(decodeWeeklyDates(wMerged.weekly), ['2005-01-07', '2005-01-14', '2005-01-21', '2005-01-28'], 'held weeks before the answer\'s first date go back in front');
assert.deepEqual([wMerged.weekly.price, wMerged.weekly.pe, wMerged.weekly.pb], [[1, 2, 3.1, 4], [null, 5, 6.1, 7], [1, 1, 1.1, 1.2]], 'this answer wins on the weeks it carries');
assert.equal(wMerged.keptWeeks, 2);
assert.equal(keepEarlierWeeks(structuredClone(wPrev), wNext).keptWeeks, undefined, 'an answer reaching back as far keeps nothing extra');
assert.equal(keepEarlierWeeks({ ...structuredClone(wNext), basis: 'standalone' }, wPrev).keptWeeks, undefined, 'never across a change of basis');
pass('a chart that comes back shorter keeps the weeks an earlier read captured');

// ---- 2. derivations on a constructed record ---------------------------------------------------------
const weeks = [];
for (let t = Date.UTC(2019, 0, 4); t <= Date.UTC(2025, 11, 26); t += 7 * 864e5) weeks.push(new Date(t).toISOString().slice(0, 10));
const R = {
  v: 1, ticker: 'ACME', name: 'Acme', basis: 'consolidated',
  current: { marketCapCr: 2000, price: 200 },
  weekly: { ...encodeWeekly(weeks), price: weeks.map((t) => (t < '2019-06-01' ? null : 100)), pe: weeks.map((t, i) => (i % 2 ? 20 : null)), pb: weeks.map(() => 3) },
  annual: {
    pl: { years: ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
      sales: [500, 800, 1000, 1200, 1350, 1600, 1700],
      netProfit: [10, -20, 50, 80, 90, 100, 110],
      eps: [1, -20, 5, 8, 9, 10, 11],
      payoutPct: [null, 0, 10, 20, null, 20, null],
      profitForEps: [3, -200, 50, 80, 90, 100, null] },
    bs: { years: ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Sep 2025'],
      equityCapital: [10, 10, 10, 10, 10, 10, 10], reserves: [390, 390, 440, 510, 590, 690, 740], borrowings: [200, 200, 180, 160, 100, 70, 75] },
    cf: { years: ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024 15m', 'Mar 2025'], operating: [30, 40, 100, 81, 120] },
    ratios: { years: ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'], rocePct: [9, 12, null, 17, 18] },
  },
};
assert.deepEqual(decodeWeeklyDates(R.weekly), weeks, 'weekly dates round-trip through first date + day gaps');
assert.equal(periodEnd('Mar 2026'), '2026-03-31'); assert.equal(periodEnd('Sep 2025'), '2025-09-30'); assert.equal(periodEnd('Feb 2024'), '2024-02-29');
assert.equal(periodEnd('TTM'), null); assert.equal(periodMonths('Mar 2026 15m'), 15); assert.equal(periodMonths('Mar 2026'), 12); assert.equal(periodKey('Mar 2026 (S)'), 'Mar 2026');
pass('period labels: end dates (leap year included), 15-month years, TTM has no date');

// Market cap: price × each year's Profit-for-EPS ÷ EPS; today's count after the last year.
const shares = sharesByYear(R);
assert.equal(shares.find((r) => r.label === 'Mar 2020').shares, null, '₹3 Cr ÷ ₹1: rounding alone moves the count 50% → left blank');
assert.equal(shares.find((r) => r.label === 'Mar 2021').shares, 10, 'a loss year still gives a count (−200 ÷ −20)');
assert.equal(sharesByYear({ annual: { pl: { years: ['Mar 2021'], eps: [-2], profitForEps: [-20] } } })[0].shares, null, '₹20 Cr ÷ ₹2 could be off by 2.75% → blank');
assert.equal(shares.find((r) => r.label === 'Mar 2025').shares, 10);
assert.equal(sharesToday(R), 10);
const mcap = seriesFor(R, 'marketCapCr');
assert.equal(mcap.method, 'derived');
assert.equal(at(mcap, '2019-06-07'), null, 'a week in a year without a reliable count is a gap');
assert.equal(at(mcap, '2020-06-05'), 1000, '100 × 10 crore shares');
assert.equal(at(mcap, '2025-12-26'), 1000, 'after the last reported year, today\'s count');
assert.equal(at(mcap, '2019-01-04'), null, 'no price → no value');
assert.ok(mcap.points.every((p) => p.v === null || p.v > 0), 'never a zero for a missing week');
pass('market cap = weekly price × the year\'s share count; loose or missing counts are gaps');

const noPfe = seriesFor({ ...R, annual: { ...R.annual, pl: { ...R.annual.pl, profitForEps: undefined } } }, 'marketCapCr');
assert.ok(vals(noPfe).length > 0 && vals(noPfe).every((p) => p.t > '2025-03-31'), 'no yearly count → only the weeks after the last reported year, on today\'s count');
const noCount = seriesFor({ ...R, current: {}, annual: { ...R.annual, pl: { ...R.annual.pl, profitForEps: undefined } } }, 'marketCapCr');
assert.match(noCount.reason, /no share count/i, 'no count at all → a stated reason, nothing drawn');
assert.equal(noCount.points.length, 0);
pass('a company with no share count says so instead of drawing a market cap');

// ROE: Screener's row where printed; else Profit for EPS ÷ average net worth.
const roe = seriesFor(R, 'roe');
assert.equal(roe.method, 'derived');
assert.equal(at(roe, '2025-03-31'), Math.round((100 / ((600 + 700) / 2)) * 1000) / 10, '100 ÷ avg(600, 700) = 15.4%');
assert.equal(at(roe, '2020-03-31'), null, 'the first year has no opening balance sheet → gap');
const roeOwn = seriesFor({ ...R, annual: { ...R.annual, ratios: { years: ['Mar 2025'], roePct: [17] } } }, 'roe');
assert.equal(roeOwn.method, 'reproduced'); assert.equal(at(roeOwn, '2025-03-31'), 17);
const odd = { ...R, annual: { ...R.annual, pl: { ...R.annual.pl, years: ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025 15m', 'TTM'] } } };
assert.equal(at(seriesFor(odd, 'roe'), '2025-03-31'), null, 'a 15-month year\'s profit is not an annual return → gap');
assert.equal(dividendsByYear(odd).find((r) => r.label === 'Mar 2025 15m').dps, null, 'nor is its dividend a year\'s dividend');
pass('ROE reproduced where Screener prints it, derived (and labelled) where it does not; 9/15-month years are gaps');

const roce = seriesFor(R, 'roce');
assert.equal(roce.method, 'reproduced');
assert.equal(at(roce, '2023-03-31'), null, 'a blank year stays a gap');
assert.deepEqual(vals(roce).map((p) => p.v), [9, 12, 17, 18]);
const roceBank = seriesFor({ ...R, annual: { ...R.annual, ratios: { years: ['Mar 2025'], roePct: [15] } } }, 'roce');
assert.match(roceBank.reason, /reports ROE for financial companies/);
pass('ROCE reproduced; a financial company says why it has none');

// 3-year growth: compound, positive 12-month ends ~3 years apart, else a gap.
const sales3 = seriesFor(R, 'salesGrowth3y');
assert.equal(at(sales3, '2023-03-31'), Math.round((Math.pow(1200 / 500, 1 / 3) - 1) * 1000) / 10);
assert.equal(at(sales3, '2022-03-31'), null, 'fewer than three years back → gap');
const prof3 = seriesFor(R, 'profitVar3y');
assert.equal(at(prof3, '2024-03-31'), null, 'a loss three years earlier → gap, never a rate across a loss');
assert.equal(at(prof3, '2025-03-31'), Math.round((Math.pow(100 / 50, 1 / 3) - 1) * 1000) / 10);
const fifteen = seriesFor({ ...R, annual: { ...R.annual, pl: { ...R.annual.pl, years: ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024 15m', 'Mar 2025', 'TTM'] } } }, 'salesGrowth3y');
assert.equal(at(fifteen, '2024-03-31'), null, 'a 15-month year is not a 12-month end');
pass('3-year growth: compound, gaps across losses, short records and 15-month years');

const de = seriesFor(R, 'debtToEquity');
assert.equal(at(de, '2025-09-30'), 0.1, 'the half-year column is a point: 75 ÷ 750');
const deBank = seriesFor({ ...R, annual: { ...R.annual, bs: { ...R.annual.bs, deposits: [800, 800, 900, 1000, 1100, 1200, 1300] } } }, 'debtToEquity');
assert.equal(at(deBank, '2025-09-30'), Math.round(((75 + 1300) / 750) * 100) / 100, 'a bank\'s deposits count as debt');
assert.match(deBank.how, /deposits/);
pass('debt / equity, with a bank\'s deposits counted as the chip counts them');

const cc = seriesFor(R, 'cashConversionPct');
assert.equal(at(cc, '2021-03-31'), null, 'a loss year → gap');
assert.equal(at(cc, '2023-03-31'), 125, '100 ÷ 80');
assert.equal(at(cc, '2024-03-31'), 90, 'the cash-flow "Mar 2024 15m" pairs with the P&L "Mar 2024"');
pass('cash conversion pairs the same financial year across differently-labelled tables');

const dps = dividendsByYear(R);
assert.equal(dps.find((r) => r.label === 'Mar 2021').dps, 0, 'a 0% payout is a real zero');
assert.equal(dps.find((r) => r.label === 'Mar 2024').dps, null, 'a blank payout is unknown');
const dy = seriesFor(R, 'divYieldPct');
assert.equal(at(dy, '2021-03-26'), null, 'before Mar 2021 ended, the Mar 2020 year (unknown payout) applies → gap');
assert.equal(at(dy, '2021-04-02'), 0, 'after Mar 2021 ended: nothing paid → 0%');
assert.equal(at(dy, '2022-04-01'), 0.5, 'FY22: 5 × 10% = 0.5 ÷ 100');
assert.equal(at(dy, '2024-04-05'), null, 'FY24 payout unknown → gap');
assert.equal(at(dy, '2025-04-04'), 2, 'FY25: 10 × 20% = 2 ÷ 100');
pass('dividend yield applies each year\'s dividend from that year\'s end, zero and unknown kept apart');

const pe = seriesFor(R, 'pe');
assert.equal(pe.method, 'reproduced');
assert.ok(pe.points.some((p) => p.v === null) && pe.points.some((p) => p.v === 20), 'P/E keeps its blanks as gaps');
assert.match(seriesFor(null, 'pe').reason, /No history has been captured/);
pass('P/E and P/B reproduced, blanks kept; no record → a stated reason');

// A hole in the annual table (HAZOOR: Mar 2015 → Mar 2024) is a hole in every derived series: a year's
// start comes from its own length, ROE needs the year immediately before, a dividend is not carried.
const holeWeeks = [];
for (let t = Date.UTC(2014, 3, 4); t <= Date.UTC(2025, 2, 28); t += 7 * 864e5) holeWeeks.push(new Date(t).toISOString().slice(0, 10));
const H = {
  basis: 'consolidated', current: { marketCapCr: 1000, price: 100 },
  weekly: { ...encodeWeekly(holeWeeks), price: holeWeeks.map(() => 100), pe: holeWeeks.map(() => 10), pb: holeWeeks.map(() => 2) },
  annual: {
    pl: { years: ['Mar 2015', 'Mar 2024', 'Mar 2025', 'TTM'], eps: [10, 10, 10, 10], profitForEps: [100, 100, 100, null], payoutPct: [20, 20, 20, null], netProfit: [100, 100, 100, 100], sales: [1, 1, 1, 1] },
    bs: { years: ['Mar 2014', 'Mar 2015', 'Mar 2023', 'Mar 2024', 'Mar 2025'], equityCapital: [10, 10, 10, 10, 10], reserves: [490, 490, 490, 490, 490] },
  },
};
const hm = seriesFor(H, 'marketCapCr');
assert.equal(at(hm, '2018-06-01'), null, 'no share count is stretched over the missing years');
assert.equal(at(hm, '2014-06-06'), 1000, 'FY2015 covers Apr 2014 – Mar 2015');
assert.equal(at(hm, '2023-06-02'), 1000, 'FY2024 covers Apr 2023 – Mar 2024 only');
const hr = seriesFor(H, 'roe');
assert.equal(at(hr, '2024-03-31'), null, 'FY2024 has no immediately preceding year in the P&L → no derived ROE');
assert.equal(at(hr, '2025-03-31'), 20, 'FY2025 follows FY2024: 100 ÷ 500');
const hd = seriesFor(H, 'divYieldPct');
assert.equal(at(hd, '2015-06-05'), 2, 'FY2015\'s dividend (10 × 20% = 2) over the next year');
assert.equal(at(hd, '2019-06-07'), null, 'not carried across the missing years');
pass('a hole in the annual table is a hole in market cap, ROE and dividend yield — nothing is stretched over it');

// A trading suspension in the weekly record breaks every weekly line.
const susp = ['2019-06-04', '2019-06-11', '2020-02-28', '2020-03-06'];
const S1 = { weekly: { ...encodeWeekly(susp), price: [10, 11, 12, 13], pe: [5, 5, 5, 5], pb: [1, 1, 1, 1] }, annual: {} };
const sp = seriesFor(S1, 'pe').points;
assert.deepEqual(sp.map((p) => p.v), [5, 5, null, 5, 5], 'a null a week after the last figure before a 262-day gap');
assert.equal(sp[2].t, '2019-06-18');
pass('a gap of more than three weeks in the weekly record breaks the line');

// ---- 3. ranges and formatting -------------------------------------------------------------------
assert.deepEqual(rangesFor(roce.points, 'annual'), ['3Y', 'Max'], 'an annual series never offers 1Y; 5Y needs the record to reach back');
assert.deepEqual(rangesFor(mcap.points, 'weekly'), ['1Y', '3Y', '5Y', 'Max'], 'a weekly record from mid-2020 fills 5Y but not 10Y');
assert.equal(defaultRange(['1Y', '3Y', '5Y', 'Max'], 'weekly'), '5Y');
assert.equal(defaultRange(['3Y', 'Max'], 'annual'), 'Max');
assert.deepEqual(rangesFor([{ t: '2025-03-31', v: 1 }], 'annual'), [], 'one figure is not a trend');
const w1 = windowPoints(pe.points, '1Y');
const lastPeT = vals(pe).at(-1).t;
assert.ok(w1[0].t >= `${Number(lastPeT.slice(0, 4)) - 1}${lastPeT.slice(4)}` && w1.at(-1).t === lastPeT, 'a 1Y window runs from a year before the last figure to it');
assert.ok(w1.some((p) => p.v === null), 'a window keeps its gaps');
assert.deepEqual(windowEnds(w1).last.v, 20);
assert.equal(SHARDS, 256);
assert.equal(shardOf('RELIANCE'), shardOf(' reliance '), 'case and spaces do not move a shard');
assert.match(shardOf('M&M'), /^[0-9a-f]{2}$/);
assert.equal(shardPath('0a'), 'data/metric-history/0a.json');
assert.equal(fmtValue('marketCapCr', 16958.4), '₹16,958 Cr');
assert.equal(fmtValue('marketCapCr', 1756523), '₹17.57L Cr');
assert.equal(fmtValue('roce', 21), '21%', 'a whole per cent stays whole');
assert.equal(fmtValue('roe', 13.43), '13.4%');
assert.equal(fmtValue('pe', 35.63), '35.6×');
assert.equal(fmtValue('debtToEquity', 0.36), '0.36×');
assert.equal(fmtValue('salesGrowth3y', -3.9), '−3.9%');
assert.equal(fmtValue('pe', null), '—');
assert.equal(fmtChange('marketCapCr', 2314, 9948), '+330%');
assert.equal(fmtChange('roce', 10, 21), '+11 pp');
assert.equal(fmtChange('roe', 6, 15.8), '+9.8 pp');
assert.equal(fmtChange('pe', 19.5, 32), '+12.5', 'a move in a multiple carries no ×');
assert.equal(fmtChange('marketCapCr', 0, 10), null, 'no percentage change from nothing');
assert.equal(fmtAxis('marketCapCr', 15000), '15,000');
assert.equal(fmtAxis('pct' && 'roce', 30), '30%');
pass('ranges offered only where the record reaches; values and changes read the way each metric is read');

// ---- 4. the shipped capture ---------------------------------------------------------------------
const indexFile = `public/${HISTORY_INDEX}`;
if (!existsSync(indexFile)) {
  console.log('  SKIP  no shipped capture (public/data/metric-history/index.json absent)');
} else {
  const index = JSON.parse(readFileSync(indexFile, 'utf8'));
  const tickers = Object.keys(index.companies || {});
  assert.ok(tickers.length > 0, 'the index lists captured companies');
  const shards = new Map();
  const shard = (t) => {
    const s = shardOf(t);
    if (!shards.has(s)) shards.set(s, JSON.parse(readFileSync(`public/${shardPath(s)}`, 'utf8')));
    return shards.get(s);
  };
  let peOnBasis = 0; let peCompared = 0; let mcapChecked = 0;
  for (const t of tickers) {
    const rec = shard(t).companies?.[t];
    assert.ok(rec, `${t} is in its shard ${shardOf(t)}`);
    assert.deepEqual(reconcile(rec), [], `${t} reconciles`);
    for (const m of HISTORY_METRICS) {
      const s = seriesFor(rec, m.key);
      assert.ok(s.points.length > 0 || s.reason, `${t} ${m.key}: a series or a stated reason`);
      for (const p of s.points) assert.ok(p.v === null || Number.isFinite(p.v), `${t} ${m.key}: no NaN or Infinity`);
    }
    // The weekly P/E is on the page's own basis (a standalone chart under a consolidated page read
    // Reliance at 40.7 against 22.5): its latest figure sits near the page's headline P/E.
    const lastPe = vals(seriesFor(rec, 'pe')).at(-1)?.v;
    if (lastPe && rec.current?.pe > 0) { peCompared++; if (Math.abs(lastPe / rec.current.pe - 1) < 0.25) peOnBasis++; }
    // The last market-cap point is the last weekly price × today's share count, by construction.
    const m = vals(seriesFor(rec, 'marketCapCr')).at(-1);
    const lastPrice = (rec.weekly?.price || []).filter((v) => v != null).at(-1);
    if (m && lastPrice && rec.current?.marketCapCr && rec.current?.price) {
      mcapChecked++;
      assert.ok(Math.abs(m.v / (rec.current.marketCapCr * (lastPrice / rec.current.price)) - 1) < 0.01, `${t}: latest market cap = last price × today's count`);
    }
  }
  assert.ok(peCompared === 0 || peOnBasis / peCompared >= 0.9, `the weekly P/E matches the page's basis for ${peOnBasis}/${peCompared} companies`);
  for (const [t, f] of Object.entries(index.failed || {})) assert.ok(f.reason && f.at, `${t}: a failure names its reason and date`);
  for (const t of [...tickers, ...Object.keys(index.failed || {})]) assert.equal(renamedTo(t), null, `${t} is keyed by its current symbol (${renamedTo(t)})`);
  pass(`shipped capture: ${tickers.length} companies across ${shards.size} shards reconcile; P/E on basis ${peOnBasis}/${peCompared}; market cap anchored ${mcapChecked}; ${Object.keys(index.failed || {}).length} named failures`);
}

console.log(`\nverify-metric-history: ${passed} groups passed`);
