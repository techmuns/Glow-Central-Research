#!/usr/bin/env node
// B2 (client call, Dec 2026): Private Market funding by quarter and sector. Offline; pure functions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectorSlots, niceAxis, sectorFundingChartHtml, wireSectorFundingChart } from '../public/js/ui/sector-funding-chart.js';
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
// The chart's SVG colours are theme tokens (light and dark), not Tailwind fill/stroke utilities the
// committed stylesheet does not carry (review, 7 Dec 2026).
const html = sectorFundingChartHtml(f);
assert.doesNotMatch(html, /class="[^"]*\b(fill|stroke)-slate-/, 'no fill-/stroke-slate utility classes in the chart');
// 10 Dec 2026: the chart is styled by classes in theme.css (light and dark), on the shared tokens.
{
  const css = readFileSync(new URL('../public/css/theme.css', import.meta.url), 'utf8');
  assert.match(html, /class="sfc-gl/, 'grid lines carry their class');
  assert.match(css, /\.sfc-gl \{ stroke: rgb\(var\(--edge-slate-200/, 'grid lines use the shared edge token');
  assert.match(css, /\.sfc-ax \{ fill: rgb\(var\(--text-slate-500/, 'axis labels use the shared text token');
  assert.match(css, /html\[data-theme="dark"\] \.sfc, html\[data-theme="dark"\] \.tr-tip \{ --tr-sfc-1:/, 'the sector colours have dark steps');
  // A sector keeps its colour whatever else is shown; the stack follows the fixed order.
  const a = sectorSlots(['AI', 'Fintech', 'Other sectors']), b = sectorSlots(['Fintech', 'Edtech', 'AI']);
  assert.equal(a.color.get('Fintech'), b.color.get('Fintech'), 'Fintech keeps its colour');
  assert.equal(a.color.get('AI'), b.color.get('AI'), 'AI keeps its colour');
  assert.deepEqual(a.order, ['Fintech', 'AI', 'Other sectors'], 'the stack follows the fixed order, Other on top');
  assert.deepEqual(niceAxis(4.0e3).slice(0, 3), [0, 1000, 2000], 'axis steps are round');
  const tips = [...html.matchAll(/data-tip='([^']*)'/g)].map((m) => JSON.parse(m[1].replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
  assert.ok(tips.length >= 3 && tips.every((t) => t.t && t.rows.length), 'every piece and column carries a hover card');
  assert.ok(/Show the numbers/.test(html), 'the figures are also a table');
}
// An "Other sectors" piece carries the sectors it groups, and a click reports them.
const g = sectorFunding(rows, { today: '2026-12-07', quarters: 2, top: 2, measure: 'count' });
const otherAttr = sectorFundingChartHtml(g).match(/data-fund-piece data-sector="Other sectors" data-sectors="([^"]*)"/);
assert(otherAttr, 'the Other piece names its grouped sectors');
const unesc = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
assert.deepEqual(JSON.parse(unesc(otherAttr[1])), g.otherSectors);
const picks = [], listeners = {};
const fakeRoot = { addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener() {} };
wireSectorFundingChart(fakeRoot, (p) => picks.push(p));
const fakeEl = (dataset) => ({ dataset, closest: () => fakeEl.self, matches: () => true });
fakeEl.self = fakeEl({ sector: OTHER, quarter: '2026-Q3', sectors: unesc(otherAttr[1]) });
listeners.click({ target: fakeEl.self });
fakeEl.self = fakeEl({ sector: 'AI', quarter: '2026-Q4' });
listeners.click({ target: fakeEl.self });
assert.deepEqual(picks, [{ sector: OTHER, quarter: '2026-Q3', sectors: g.otherSectors }, { sector: 'AI', quarter: '2026-Q4', sectors: ['AI'] }], 'a click on Other reports its grouped sectors');
console.log('PASS sector funding: quarters, to-date marker, dollars only in USD, M&A/talks/undated left out, top sectors + Other');
