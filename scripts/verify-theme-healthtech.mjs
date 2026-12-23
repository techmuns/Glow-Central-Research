// The Healthtech (India) sector theme — offline: its definition, the reviewed listed segments, the cited
// research files behind its report, and the report drawn from the shipped tracker file. It must be as complete
// as the Defence report and say nothing about defence.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { THEMES, themeById, builtInSectors, isThemeText } from '../public/js/data/themes.js';
import { HEALTH_SEGMENTS, LISTED_SEGMENTS, LISTED_NAMES, listedHealthSegment } from '../public/js/data/theme-healthtech.js';
import { READY_MADE_SECTORS } from '../public/js/data/custom-themes-shared.js';
import { researchFor } from '../public/js/data/theme-research.js';
import { themeReport, sectorSegmentOf } from '../public/js/data/theme-report.js';
import { themeReportHtml } from '../public/js/ui/theme-report.js';
import { cityByName, cityInText } from '../public/js/data/india-cities.js';
import { fundingRoundType } from '../public/js/data/funding-round-types.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const https = (u, what) => { const p = new URL(u); assert(p.protocol === 'https:' || p.protocol === 'http:', `${what}: ${u}`); };

// ---- The theme ------------------------------------------------------------------------------------------
const t = themeById('healthtech');
assert(t && THEMES[0].id === 'defence-components', 'Healthtech is built in, after the client’s case study');
assert(t.general && !t.custom, 'a sector theme: no buyer rule, and nobody can delete it');
assert(builtInSectors().has('Healthtech') && READY_MADE_SECTORS.includes('Healthtech'), 'so the ready-made list leaves it out');
assert(isThemeText(t, 'Hospital chains look beyond metros') && isThemeText(t, 'Medtech exporters seek duty cut') && !isThemeText(t, 'Your health insurance says ₹10 lakh'), 'the sector’s news, not insurance tips');
assert(t.noise.test('Healthcare worker dies in accident'), 'accidents are not sector news');

// A listed company is in by what it does, never by a word in its name.
assert.equal(listedHealthSegment({ codes: ['APOLLOHOSP'], industry: 'Hospital' }), 'hospitals');
assert.equal(listedHealthSegment({ codes: ['LALPATHLAB'], industry: 'Healthcare Service Provider' }), 'diagnostics', 'the reviewed segment beats the broad industry');
assert.equal(listedHealthSegment({ codes: ['NEWHOSP'], industry: 'Hospital' }), 'hospitals', 'a new listing joins by its exchange industry');
assert.equal(listedHealthSegment({ codes: ['BLUEJET'], industry: 'Pharmaceuticals' }), null, 'Blue Jet Healthcare is a drug maker');
assert.equal(listedHealthSegment({ codes: ['SYNGENE'], industry: 'Healthcare Research, Analytics & Technology' }), null, 'a contract research firm is kept aside');
assert(Object.values(LISTED_NAMES).every((n) => n.length > 6));

// A private company's segment: the research, else its printed sub-sector, else words in its own description.
assert.equal(sectorSegmentOf(HEALTH_SEGMENTS, { reviewed: 'mental', subsector: 'Online Pharmacy' }).id, 'mental');
assert.equal(sectorSegmentOf(HEALTH_SEGMENTS, { subsector: 'Online Pharmacy' }).id, 'pharmacy');
assert.equal(sectorSegmentOf(HEALTH_SEGMENTS, { texts: ['Acme', 'builds wearable patches'] }).id, 'devices');
assert.equal(sectorSegmentOf(HEALTH_SEGMENTS, { texts: ['Acme', 'runs dialysis centres'] }).id, 'hospitals');
assert.equal(sectorSegmentOf(HEALTH_SEGMENTS, { texts: ['Acme'] }), null, 'nothing known is not a segment');

// ---- The cited research ------------------------------------------------------------------------------------
const { context: ctx, exits } = researchFor('healthtech');
assert.equal(researchFor('my-fintech').context, null, 'a theme the desk makes has no research, and no Defence figures');
assert(ctx.charts.length >= 6, 'as many market charts as Defence');
for (const c of ctx.charts) for (const id of c.series) {
  const s = ctx.series[id]; assert(s, `${c.id} draws a series that exists: ${id}`);
  assert(s.points.length >= 3, `${id} has a trend to draw`); assert(s.points.every((p) => p.label && Number.isFinite(p.value)), id);
  assert.equal(new Set(s.points.map((p) => p.label)).size, s.points.length, `${id}: one point a period`);
  assert(s.source?.name && s.source?.published, id); https(s.source.url, id); assert(s.quote?.length > 10, `${id} carries its page's words`);
}
for (const c of ctx.charts) { assert.equal(new Set(c.series.map((id) => ctx.series[id].unit)).size, 1, `${c.id} never puts two units on one axis`); for (const f of c.facts || []) assert(ctx.facts[f], f); }
for (const f of ctx.keyFacts) { const v = ctx.facts[f]; assert(v?.text && v.quote, f); https(v.source.url, f); }
assert(Array.isArray(ctx.notFound));
const KINDS = new Set(['ipo', 'acquisition', 'majority', 'merger']);
assert(exits.exits.length >= 30, 'listings and acquisitions');
for (const x of exits.exits) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date <= exits.asOf && KINDS.has(x.kind), `${x.company}: ${x.date} ${x.kind}`);
  assert(x.company && x.counterparty && x.what && x.publisher && x.quote?.length > 15, x.company); https(x.url, x.company);
  assert(x.sold?.names?.length || x.soldNote, `${x.company}: who sold, or that nobody says`);
  if (x.kind !== 'ipo') assert(['announced', 'completed'].includes(x.status), x.company);
}
assert.equal(new Set(exits.exits.map((x) => `${x.company}|${x.kind}|${x.date.slice(0, 7)}`)).size, exits.exits.length, 'one row an exit');
for (const x of exits.filed) { assert(x.quote && x.label, x.company); https(x.url, x.company); assert(!exits.exits.some((y) => y.kind === 'ipo' && y.company === x.company), `${x.company} is listed, not waiting`); }

const facts = read('scripts/fixtures/theme-private-facts-healthtech.json').companies;
const SEG = new Set(HEALTH_SEGMENTS.map((s) => s.id));
for (const [k, f] of Object.entries(facts)) {
  if (f.aliasOf) { assert.equal(Object.keys(f).filter((x) => !['name', 'aliasOf'].includes(x)).length, 0, `${k}: an alias carries no facts of its own`); continue; }
  if (f.leaveOut) { assert(f.leaveOut.reason, k); continue; }
  assert(SEG.has(f.segment), `${k}: segment ${f.segment}`);
  if (f.city) { assert(cityByName(f.city.name) || cityInText(f.city.name), `${k}: ${f.city.name} is a city the map can place`); assert(f.city.quote, k); https(f.city.url, k); }
  assert(!(f.city && f.abroad), `${k}: one base`);
  if (f.what) { assert(f.what.text.length <= 240, k); https(f.what.url, k); }
  for (const r of f.rounds || []) { assert(r.date && fundingRoundType(r.stage) !== 'Unspecified' && r.quote, `${k}: ${r.stage}`); https(r.url, k); }
  for (const v of f.valuations || []) { assert(/[$₹]|Rs|INR/.test(v.text) && v.date && v.quote && ['press', 'database'].includes(v.source), `${k}: ${v.text}`); https(v.url, k); }
}

// ---- The shipped report ------------------------------------------------------------------------------------
assert(existsSync(new URL('../public/data/themes/healthtech.json', import.meta.url)));
const d = read('public/data/themes/healthtech.json');
assert(d.custom?.builtIn && d.themeId === 'healthtech');
const names = d.private.map((p) => p.name.toLowerCase());
assert.equal(new Set(names).size, names.length);
assert(names.filter((n) => /gleneagles/.test(n)).length <= 1, 'four spellings of Gleneagles are one company');
const r = themeReport(d, { theme: t });
assert(r.sector && r.segments.length >= 8 && r.industry.bySegment.length === LISTED_SEGMENTS.length);
assert.equal(r.industry.bySegment.reduce((a, s) => a + s.companies, 0), r.industry.companies, 'every listed company is in one segment');
assert(r.industry.companies >= 60 && !r.listed.some((x) => ['BLUEJET', 'BAJAJHCARE', 'SAKAR', 'EMCURE', 'AUROPHARMA', 'SANOFI', 'TTKHLTCARE'].includes(x.ticker)), 'no drug maker in the industry totals');
const placed = r.companies.filter((c) => c.city?.city || c.city?.abroad).length;
assert(placed / r.companies.length > 0.85, `${placed} of ${r.companies.length} companies have a known base`);
assert(r.companies.filter((c) => c.about).length / r.companies.length > 0.9, 'and nearly all say what they do');
const html = themeReportHtml(t, d, r, { ctx, exits });
for (const id of ['snapshot', 'by-year', 'biggest', 'valuation', 'exits', 'map', 'segments', 'investors', 'companies', 'industry', 'news', 'market-facts', ...ctx.charts.map((c) => `market-${c.id}`)]) assert(html.includes(`data-tr="${id}"`), `the report draws ${id}`);
assert(!/undefined|NaN|\[object/.test(html));
assert(!/defen[cs]e|B2B2G|sell to government/i.test(html.replace(/Defen[cs]e (?:Colony|Services)/gi, '')), (html.match(/.{0,80}(?:defen[cs]e|B2B2G).{0,60}/i) || [''])[0]);
console.log(`PASS healthtech theme: ${r.companies.length} private (${placed} placed), ${r.industry.companies} listed in ${r.industry.bySegment.length} segments, ${ctx.charts.length} market charts, ${exits.exits.length} exits (${exits.filed.length} filed), every figure sourced, nothing about defence`);
