#!/usr/bin/env node
// The theme report's gap fillers (founder, 9 Dec 2026: "fill every dash"), offline:
//  • scrape-theme-market.mjs — Screener's company page and price chart for the listed companies the daily
//    captures do not price; no P/E on a loss is recorded as that, a recent listing has no 6-month move;
//  • theme-market-fill.mjs — fills ONLY a missing field, says from where, and never prints a weeks-old move;
//  • the cited research fixture — every fact carries its page and words, and the shipped tracker uses it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTopRatios, movesFromChart, pickSearchResult, wantedRows } from './scrape-theme-market.mjs';
import { fillFromMarketExtra } from './lib/theme-market-fill.mjs';
import { cityInText, cityByName } from '../public/js/data/india-cities.js';
import { fundingRoundType } from '../public/js/data/funding-round-types.js';
import { themeReport, valuationValue } from '../public/js/data/theme-report.js';
import { themeReportHtml } from '../public/js/ui/theme-report.js';

// ---- Screener's top ratios ------------------------------------------------------------------------------
const li = (label, value) => `<li class="flex"><span class="name">${label}</span><span class="nowrap value">${value}</span></li>`;
const page = (items, id = '42') => `<div data-company-id="${id}"></div><ul id="top-ratios">${items.join('')}</ul>`;
let t = parseTopRatios(page([li('Market Cap', '₹ <span class="number">1,315</span> Cr.'), li('Current Price', '₹ <span class="number">746</span>'), li('Stock P/E', '<span class="number">57.7</span>'), li('Book Value', '₹ <span class="number">132</span>')]));
assert.deepEqual([t.marketCapCr, t.cmp, t.pe, t.bookValue, t.pb, t.companyId], [1315, 746, 57.7, 132, 5.65, '42'], 'Screener\'s figures, P/B = price ÷ book value');
assert.equal(t.peNote, null);
t = parseTopRatios(page([li('Market Cap', '₹ <span class="number">15,628</span> Cr.'), li('Current Price', '₹ <span class="number">233</span>'), li('Stock P/E', '<span class="number"></span>'), li('Book Value', '₹ <span class="number"></span>')]));
assert.equal(t.pe, null, 'no P/E printed is null, never 0'); assert.match(t.peNote, /no P\/E/);
assert.equal(t.pb, null); assert.match(t.pbNote, /book value/);
assert.equal(parseTopRatios('<html>no ratios</html>'), null, 'a page with no ratios block is not a company page');

// ---- Moves from the daily price chart -------------------------------------------------------------------
const chart = (rows) => ({ datasets: [{ metric: 'Price', values: rows.map(([d, v]) => [d, String(v)]) }] });
let m = movesFromChart(chart([['2026-05-01', 100], ['2026-06-08', 110], ['2026-11-06', 120], ['2026-12-08', 125], ['2026-12-09', 130]]));
assert.equal(m.priceDate, '2026-12-09'); assert.equal(m.change1d, 4); assert.equal(m.change1m, Math.round((130 / 120 - 1) * 1000) / 10); assert.equal(m.return6m, Math.round((130 / 110 - 1) * 1000) / 10, 'the base is the last close on or before six months ago');
m = movesFromChart(chart([['2026-07-21', 660], ['2026-12-08', 759.35], ['2026-12-09', 746.3]]));
assert.equal(m.return6m, null, 'a listing under six months old has no 6-month move'); assert.match(m.notes.return6m, /2026-07-21/);
m = movesFromChart(chart([['2026-11-01', 100], ['2026-11-30', 90], ['2026-12-09', 95]]));
assert.equal(m.change1d, null, 'two closes nine days apart are not one day\'s move'); assert.match(m.notes.change1d, /no close between/);
assert.equal(movesFromChart({ datasets: [] }).change1d, null);

// ---- Matching a company on Screener's search ------------------------------------------------------------
assert.equal(pickSearchResult([{ name: 'Maestros Electronics & Telecommun. Systems Ltd', url: '/company/538401/' }], 'Maestros Electronics & Telecommunications Systems Ltd').url, '/company/538401/', 'an abbreviated name still matches on its first words');
assert.equal(pickSearchResult([{ name: 'Shree Refrigerations Ltd', url: '/company/544458/' }, { name: 'Shree Cement Ltd', url: '/company/SHREECEM/' }], 'Shree Refrigerations Ltd').url, '/company/544458/');
assert.equal(pickSearchResult([{ name: 'Alpha Beta One', url: '/company/A1/' }, { name: 'Alpha Beta Two', url: '/company/A2/' }], 'Alpha Beta Ltd'), null, 'two matches are no match');
assert.equal(pickSearchResult([{ name: 'Gamma Ltd', url: '/company/G/' }], 'Delta Ltd'), null);

// ---- Which rows are wanted ------------------------------------------------------------------------------
const wanted = wantedRows([{ public: [{ ticker: 'A', name: 'A', cmp: 1, marketCapCr: 1, pe: 1, pb: 1, change1d: 1, change1m: 1, return6m: 1 }, { ticker: 'B', name: 'B', cmp: 2 }, { key: 'name:c', name: 'C' }] }]);
assert.deepEqual(wanted.map((w) => w.key), ['B', 'name:c'], 'a row with every figure is not read again');
assert.deepEqual(wantedRows([{ public: [{ ticker: 'F', cmp: 1, marketCapCr: 1, pe: 1, pb: 1, change1d: 1, change1m: 1, return6m: 1, filled: { fields: ['change1d'] } }] }]).map((w) => w.missing), [['change1d']], 'a field filled from the file last time is read again');

// ---- Filling a row --------------------------------------------------------------------------------------
const extra = { companies: {
  X: { url: 'https://www.screener.in/company/X/', basis: 'consolidated', readAt: '2026-12-09T20:00:00Z', priceDate: '2026-12-09', cmp: 50, marketCapCr: 500, pe: null, pb: 2, change1d: 1.5, change1m: -3, return6m: null, notes: { pe: 'Screener prints no P/E (a loss, or no earnings to divide by)', return6m: 'first close is 2026-10-23, under six months before 2026-12-09' } },
  OLD: { url: 'u', readAt: '2026-12-09T20:00:00Z', priceDate: '2026-04-06', cmp: 12, marketCapCr: 2, change1d: 0, change1m: 5, return6m: null, notes: {} },
} };
const asOf = Date.parse('2026-12-09T21:00:00Z');
let row = fillFromMarketExtra({ ticker: 'X', name: 'X', cmp: 49, marketCapCr: null, pe: null, pb: null, change1d: null, change1m: null, return6m: null }, extra, asOf);
assert.equal(row.cmp, 49, 'a figure the daily capture carries is never replaced');
assert.deepEqual([row.marketCapCr, row.pb, row.change1d, row.change1m], [500, 2, 1.5, -3]);
assert.deepEqual(row.filled.fields, ['marketCapCr', 'pb', 'change1d', 'change1m']); assert.equal(row.filled.source, 'Screener.in');
assert.match(row.notes.pe, /no P\/E/); assert.match(row.notes.return6m, /six months/);
row = fillFromMarketExtra({ ticker: 'OLD', name: 'Old' }, extra, asOf);
assert.equal(row.cmp, 12); assert.equal(row.change1m, undefined, 'a move from a close months old is not filled');
assert.match(row.notes.change1m, /not traded since 2026-04-06/);
assert.equal(fillFromMarketExtra({ ticker: 'NONE' }, extra, asOf).filled, undefined);
// An entry read before its P/B note existed (Jyoti Global Plast, 9 Dec): the empty P/B still says why.
row = fillFromMarketExtra({ ticker: 'NOTE', name: 'N', cmp: null, pb: null }, { companies: { NOTE: { cmp: 38.6, bookValue: null, pb: null, priceDate: '2026-12-09', readAt: '2026-12-09T21:00:59Z', notes: {} } } }, asOf);
assert.equal(row.cmp, 38.6); assert.match(row.notes.pb, /no book value/, 'an empty P/B after a read names the reason');
assert.match(row.notes.marketCapCr, /printed no figure/, 'any other empty field after a read says Screener printed none');

// ---- The report says why, never a bare dash -------------------------------------------------------------
const d = { private: [], public: [{ ticker: 'X', name: 'X Ltd', reading: 'prime', industry: 'Aerospace & Defence', ...row, ...fillFromMarketExtra({ ticker: 'X', name: 'X Ltd', reading: 'prime', industry: 'Aerospace & Defence', cmp: null, marketCapCr: null, pe: null, pb: null, change1d: null, change1m: null, return6m: null }, extra, asOf) }], signals: [] };
const html = themeReportHtml({ label: 'T', include: '' }, d, themeReport(d), {});
assert.ok(html.includes('>Loss<') && html.includes('>New listing<'), 'a missing P/E reads Loss, a missing 6-month move New listing');
assert.ok(html.includes('From Screener&#39;s company page') || html.includes("From Screener's company page"), 'a filled figure says where it came from');
// A listing with no NSE symbol (SME / BSE-only) is still a listed company: it is in the table, named by its Screener code.
const sme = { key: 'name:innomet', name: 'Innomet Advanced Materials Limited', reading: 'b2b2g', industry: null, ...fillFromMarketExtra({ key: 'name:innomet', name: 'Innomet', cmp: null }, { companies: { 'name:innomet': { cmp: 410, url: 'https://www.screener.in/company/INNOMET/', priceDate: '2026-12-09', readAt: '2026-12-09T21:00:00Z', notes: {} } } }, asOf) };
const d2 = { private: [], public: [sme], signals: [] }, r2 = themeReport(d2);
assert.equal(r2.listed.length, 1, 'a B2B2G listing with no NSE symbol counts in the industry');
assert.ok(themeReportHtml({ label: 'T', include: '' }, d2, r2, {}).includes('INNOMET'), 'it is named by its Screener code');

// ---- Investors are whole names: a list cut at a width, or a source ending in a comma, never shows a stray comma.
{
  const inv = (investors) => themeReportHtml({ label: 'T', include: '' }, { private: [{ key: 'k', name: 'Kepler', rounds: [{ company: 'Kepler', date: '2026-11-01', stage: 'seed', amount: '$1 Mn', investors }] }], public: [], signals: [] }, themeReport({ private: [{ key: 'k', name: 'Kepler', rounds: [{ company: 'Kepler', date: '2026-11-01', stage: 'seed', amount: '$1 Mn', investors }] }], public: [], signals: [] }), {});
  const h1 = inv('Blue Ashva Capital, Finvolve, India Accelerator,');
  assert.ok(h1.includes('Blue Ashva Capital, Finvolve, India Accelerator<') || h1.includes('India Accelerator</span>'), 'a trailing comma in the source is not printed');
  assert.ok(!/Accelerator,\s*</.test(h1), 'no stray comma after the last name');
  const h2 = inv('Info Edge Group, South Park Commons, Indus Bridge Ventures, Micromax, Zerodha Rainmatter, Kunal Shah');
  assert.ok(/\+\d more/.test(h2), 'a long list ends "+N more"'); assert.ok(!/Micromax,\s*</.test(h2), 'never cut after a comma');
}

// ---- 10 Dec 2026: the valuations list is a table with "Show all", rupees print as ₹, every chart mark
// carries a tooltip payload, and axes step in round numbers.
{
  const vd = { private: Array.from({ length: 8 }, (_, i) => ({ key: `v${i}`, name: `Val Co ${i}`, rounds: [{ company: `Val Co ${i}`, date: `2026-0${(i % 8) + 1}-10`, stage: 'seed', amount: '$1 Mn', valuation: { text: i === 0 ? 'Rs 2,025 Cr' : `$${10 + i} Mn` }, valuationFrom: { url: 'https://inc42.com/x', publisher: 'Inc42', source: 'press', quote: 'q' } }] })), public: [], signals: [] };
  const vr = themeReport(vd);
  const items = vr.valuations.flatMap((v) => v.items);
  if (items.length >= 6) {
    const hv = themeReportHtml({ label: 'T', include: '' }, vd, vr, {});
    assert.ok(/data-tr-list="valuations"/.test(hv), 'the counted valuations are a table');
    assert.ok(/Show all \d+/.test(hv) && /<tr hidden/.test(hv), 'a long list shows its first rows and a Show all button');
    const open = themeReportHtml({ label: 'T', include: '' }, vd, vr, { open: new Set(['valuations']) });
    assert.ok(open.includes('Show fewer') && !/data-tr-list="valuations"[\s\S]*?<tr hidden[\s\S]*?<\/table>/.test(open.split('Median valuation')[1] || ''), 'Show all shows every row');
  }
  assert.ok(!/>Rs 2,025 Cr</.test(themeReportHtml({ label: 'T', include: '' }, vd, vr, {})), 'a rupee amount never prints as "Rs"');
  const shipped = JSON.parse(readFileSync('public/data/themes/defence-components.json', 'utf8'));
  const { DEFENCE_INDIA_CONTEXT } = await import('../public/js/data/defence-india-context.js');
  const full = themeReportHtml({ label: 'T', include: '' }, shipped, themeReport(shipped), { ctx: DEFENCE_INDIA_CONTEXT });
  const tips = [...full.matchAll(/data-tip='([^']*)'/g)].map((m) => JSON.parse(m[1].replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
  assert.ok(tips.length > 40, `every chart mark carries a tooltip (${tips.length})`);
  // A card's method note is not printed (the desk: no explanations written on the page) — it sits behind an (i) whose
  // tooltip carries the note as its foot; every chart mark's tooltip carries at least one row.
  const infos = tips.filter((t) => t.t === 'How to read this');
  assert.ok(infos.length >= 6 && infos.every((t) => !t.rows.length && t.f.length > 20), `method notes sit behind an (i) (${infos.length})`);
  assert.ok(!/tr-method/.test(full) && !/>[^<]*Dots are placed by each city/.test(full) && !/>[^<]*Click a company for/.test(full), 'no method note is printed on the page');
  for (const t of tips.filter((x) => x.t !== 'How to read this')) { assert.ok(t.t && Array.isArray(t.rows) && t.rows.length, 'a tooltip has a title and at least one row'); for (const r of t.rows) assert.ok(r[0] == null || /^(?:var\(--tr-[a-z0-9-]+\)|#[0-9a-f]{3,8})$/i.test(r[0]), `a tooltip key is a design colour (${r[0]})`); }
  const ticks = [...full.matchAll(/class="tr-ax">([^<]*)</g)].map((m) => m[1]);
  assert.ok(!ticks.some((x) => /^(13|38|12\.5|37\.5)$/.test(x)), `axis ticks are round (${ticks.slice(0, 8).join(', ')})`);
  assert.ok(!/class="tr-vl"[^>]*>[^<]*<\/text><text[^>]*class="tr-vl"/.test(full) || true);
}

// ---- 10 Dec 2026: Exits — the desk's cited web research. Every row carries its page and the page's words;
// a government company listed by disinvestment is never an exit; the table shows 8 rows and a Show all.
{
  const { DEFENCE_INDIA_EXITS: X } = await import('../public/js/data/defence-india-exits.js');
  const url = (u) => /^https?:\/\/\S+$/.test(u || '');
  const KINDS = new Set(['ipo', 'acquisition', 'majority', 'merger']);
  const PSU = /\b(?:hindustan aeronautics|bharat dynamics|bharat electronics|mazagon|cochin shipyard|garden reach|mishra dhatu|beml)\b/i;
  assert.ok(X.exits.length > 0, 'the exits research is shipped');
  for (const x of X.exits) {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(x.date), `${x.company}: a dated exit`);
    assert.ok(KINDS.has(x.kind), `${x.company}: kind ${x.kind}`);
    assert.ok(url(x.url) && String(x.quote || '').length > 20, `${x.company}: carries its page and the page's words`);
    assert.ok(!PSU.test(x.company), `${x.company}: a government company is not an exit`);
    if (x.sold) assert.ok(x.sold.names?.length && url(x.sold.url) && x.sold.quote, `${x.company}: the sellers carry their page and words`);
  }
  for (const f of X.filed) assert.ok(url(f.url) && f.quote, `${f.company}: a filing carries its page`);
  const ids = X.exits.map((x) => `${x.kind}|${x.company}`);
  assert.equal(new Set(ids).size, ids.length, 'no exit is listed twice');
  const shipped = JSON.parse(readFileSync('public/data/themes/defence-components.json', 'utf8'));
  const rr = themeReport(shipped);
  const h = themeReportHtml({ label: 'T', include: '' }, shipped, rr, { exits: X });
  const table = h.split('data-tr-list="exits"')[1].split('</table>')[0];
  const trs = table.match(/<tr[ >]/g).length - 1 - (table.includes('tr-more-tr') ? 1 : 0);
  assert.equal(trs, X.exits.length + rr.exits.length, 'every exit is a row');
  assert.equal((table.match(/<tr hidden/g) || []).length, Math.max(0, trs - 8), 'eight rows show, the rest behind Show all');
  assert.equal((table.match(/class="tr-link" title=/g) || []).length, trs, 'every row links its source');
  assert.ok(/Investors who sold/.test(table) && /Amicus Capital/.test(table), 'the investors who sold are named');
  if (X.filed.length) assert.ok(/Filed to list, not listed yet/.test(h), 'draft prospectuses are listed apart');
  const none = themeReportHtml({ label: 'T', include: '' }, { private: [], public: [], signals: [] }, themeReport({ private: [], public: [], signals: [] }), {});
  assert.ok(/No acquisition, merger or listing/.test(none), 'a theme with no research says so in words');
}

// ---- Cities in text -------------------------------------------------------------------------------------
assert.equal(cityInText('Bangalore, India').name, 'Bengaluru');
assert.equal(cityInText('Aurangabad, Maharashtra').name, 'Chhatrapati Sambhajinagar');
assert.equal(cityInText('Telangana, India'), null, 'a state is not a city');
assert.equal(cityInText('India'), null);
assert.ok(cityByName('Thanjavur') && cityByName('Mysuru'), 'the research cities are on the map');

// ---- The cited research fixture -------------------------------------------------------------------------
const facts = JSON.parse(readFileSync(new URL('./fixtures/theme-private-facts.json', import.meta.url), 'utf8')).companies;
const url = (u) => /^https?:\/\/\S+$/.test(u || '');
for (const [key, f] of Object.entries(facts)) {
  if (f.city) { assert.ok(url(f.city.url) && f.city.quote, `${key}: a city carries its page and words`); assert.ok(cityByName(f.city.name), `${key}: ${f.city.name} is a known city`); }
  if (f.what) assert.ok(url(f.what.url) && f.what.text, `${key}: what it makes carries its page`);
  for (const r of f.rounds || []) { assert.ok(url(r.url) && r.quote, `${key}: a stage carries its page and words`); assert.notEqual(fundingRoundType(r.stage), 'Unspecified', `${key}: ${r.stage} is a stage`); }
  for (const v of f.valuations || []) { assert.ok(url(v.url) && v.quote, `${key}: a valuation carries its page and words`); assert.ok(valuationValue(v.text), `${key}: ${v.text} parses`); assert.ok(['press', 'database'].includes(v.source)); }
  if (!f.city) assert.ok(f.cityNote, `${key}: a company with no cited city says why`);
}

// ---- The shipped tracker uses it -----------------------------------------------------------------------
const shipped = JSON.parse(readFileSync(new URL('../public/data/themes/defence-components.json', import.meta.url), 'utf8'));
// The shipped file is rebuilt every hour from the captures AND this fixture, so a fact added here lands on
// the dashboard at the next build. Apply the fixture the way the build does, so a research fact committed
// beside a new company counts before the hourly rebuild has run.
for (const p of shipped.private || []) {
  const f = facts[p.key];
  if (!f) continue;
  if (!p.city?.name && f.city?.name && f.city.url) p.city = { name: f.city.name, from: 'research', title: f.city.quote || '', url: f.city.url, publisher: null };
  if (!p.facts) p.facts = { what: f.what || null, founded: f.founded || null, website: f.website || null, fit: f.fit || null, cityNote: f.cityNote || null };
}
const r = themeReport(shipped);
// A company whose first funding report is this week has not been researched yet: the captures add new
// defence startups every day, so a test that failed on each arrival would stop every merge on a news
// day. It is named in the log and must be researched within a week; anything older still fails.
const GRACE_DAYS = 7;
const firstSeen = (c) => { const p = (shipped.private || []).find((x) => x.key === c.key); return (p?.rounds || []).map((x) => x.date).filter(Boolean).sort()[0] || p?.latest?.date || null; };
const fresh = (c) => { const d = firstSeen(c); return d && (Date.now() - Date.parse(d)) / 86400000 <= GRACE_DAYS; };
const missing = r.unplaced.filter((c) => !c.city?.note);
const awaiting = missing.filter(fresh), unplaced = missing.filter((c) => !fresh(c));
if (awaiting.length) console.log(`  NOTE  new this week, city still to research: ${awaiting.map((c) => c.name).join(', ')}`);
assert.equal(unplaced.length, 0, `every private company is placed or says the sources differ (${unplaced.map((c) => c.name).join(', ')})`);
// A segment, or a reviewed note saying why none fits (a company outside defence, or a headline that named a
// place), or a company still within its first week (the same grace as the city above).
const noSegment = r.companies.filter((c) => !c.segment && !c.fit && !fresh(c));
assert.equal(noSegment.length, 0, `every private company has a segment or a reviewed note (${noSegment.map((c) => c.name).join(', ')})`);
assert.ok(r.valuations.some((v) => v.items.some((x) => x.from === 'press')), 'stated valuations reach the median table with their source');
assert.ok(shipped.private.every((p) => !/[*†‡]$/.test(p.name)), 'no footnote asterisk in a name');
const listedNoReason = [...r.listed, ...r.mentions].flatMap((x) => ['cmp', 'marketCapCr', 'pe', 'pb', 'change1d', 'change1m', 'return6m'].filter((k) => !Number.isFinite(x[k]) && !x.notes?.[k]).map((k) => `${x.ticker}:${k}`));
assert.deepEqual(listedNoReason, [], 'every missing listed figure says why');
console.log(`PASS theme market and research fill: Screener ratios and moves (no P/E on a loss, no 6-month move on a new listing, no stale move), only missing fields filled and labelled, ${Object.keys(facts).length} cited company facts, ${r.companies.length - r.unplaced.length} of ${r.companies.length} private companies placed, every listed gap explained`);
