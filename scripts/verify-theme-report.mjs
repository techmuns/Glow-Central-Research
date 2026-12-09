// The theme report (founder, 9 Dec 2026) — offline. Every rule the report rests on, on constructed data
// (so a rule the shipped captures do not happen to exercise is still held), then on the shipped tracker file.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { themeReport, stageOf, investorsOf, valuationValue, segmentOf, companyCity } from '../public/js/data/theme-report.js';
import { cityFromHeadline } from '../public/js/data/india-cities.js';
import { DEFENCE_INDIA_CONTEXT } from '../public/js/data/defence-india-context.js';
import { themeReportHtml } from '../public/js/ui/theme-report.js';

// Cities are read only where a headline says the company is BASED there.
assert.equal(cityFromHeadline('Hyderabad defence startup Apollyon Dynamics raises Rs. 3 crore')?.name, 'Hyderabad');
assert.equal(cityFromHeadline('Bangalore-based drone maker raises $5 Mn')?.name, 'Bengaluru', 'an old name reads as the city');
assert.equal(cityFromHeadline('Mumbai’s defence tech startup raises')?.name, 'Mumbai');
assert.equal(cityFromHeadline('Startup based in Chennai raises seed')?.name, 'Chennai');
assert.equal(cityFromHeadline('Drone firm to set up a plant in Nagpur'), null, 'a plant is not a base');
assert.equal(cityFromHeadline('Kolkata to host defence expo'), null, 'a mention is not a base');

// Stages fold round types; an unstated stage stays unstated.
assert.equal(stageOf('Seed'), 'seed'); assert.equal(stageOf('Pre-Series A'), 'early'); assert.equal(stageOf('Series B'), 'growth');
assert.equal(stageOf('Series F'), 'late'); assert.equal(stageOf('Debt'), 'other'); assert.equal(stageOf('Unspecified'), 'unspecified'); assert.equal(stageOf(undefined), 'unspecified');
assert.deepEqual(investorsOf('Accel, Lightspeed and others; Navam Capital & IPV'), ['Accel', 'Lightspeed', 'Navam Capital', 'IPV']);
assert.deepEqual(valuationValue('$120 Mn'), { currency: 'USD', value: 120 });
assert.deepEqual(valuationValue('₹500 crore'), { currency: 'INR', value: 500 });
assert.equal(valuationValue('undisclosed'), null);
assert.equal(segmentOf(['Acme', 'builds loitering munitions and counter-drone systems'])?.id, 'drones');
assert.equal(segmentOf(['Acme', 'a trading company']), null, 'nothing found is not a segment');
assert.equal(companyCity({ city: null }, { profile: { headquarters: 'Bengaluru, Karnataka, India' } })?.city?.name, 'Bengaluru', 'the AI reading places a company');
assert.equal(companyCity({ city: null }, { profile: { headquarters: 'Austin, Texas' } })?.city, null, 'a city outside India is not placed on India');
assert.equal(companyCity({ city: null }, null), null);

// Constructed tracker: two currencies, an unstated stage, a stated valuation, a TCS-like mention.
const round = (o) => ({ kind: 'funding', status: 'announced', currency: 'USD', amountValue: null, investors: '', valuation: null, ...o });
const d = {
  generatedAt: '2026-12-09T10:00:00Z', inputs: { newsCapturedAt: '2026-12-09T09:00:00Z', pricesAsOf: '2026-12-09', fundamentalsAt: '2026-12-07T00:00:00Z' },
  private: [
    { key: 'a', name: 'Alpha Drones', city: { name: 'Pune', title: 'Pune-based Alpha Drones raises $10 Mn', url: 'https://x/1' }, rounds: [round({ date: '2025-03-01', stage: 'Series A', amount: '$10 Mn', amountValue: 10, investors: 'Accel, IPV', valuation: '$60 Mn' }), round({ date: '2024-01-01', stage: 'Seed', amount: '$2 Mn', amountValue: 2, investors: 'IPV' })] },
    { key: 'b', name: 'Beta Space', city: null, about: { text: 'satellite buses' }, rounds: [round({ date: '2025-06-01', stage: 'Unspecified', amount: '₹50 Cr', currency: 'INR', amountValue: 50, investors: 'Navam Capital' })] },
    { key: 'c', name: 'Gamma', city: null, rounds: [round({ date: '2026-01-01', stage: 'Pre-Seed', amount: null, currency: null })], },
    { key: 'd', name: 'Delta Old', city: null }, // a tracker built before rounds existed
  ],
  public: [
    { ticker: 'HAL', name: 'HAL', reading: 'prime', marketCapCr: 300000, pe: 40, pb: 10, change1d: 1, change1m: 5, return6m: 10, cmp: 4000, primeOrders: 0, govOrders: 0 },
    { ticker: 'SUP', name: 'Supplier', reading: 'b2b2g', marketCapCr: 1000, pe: 60, pb: 8, change1d: -2, change1m: null, return6m: null, cmp: 100, primeOrders: 2, govOrders: 0 },
    { ticker: 'TCS', name: 'TCS', reading: 'unknown', industry: 'IT Services', marketCapCr: 1000000, pe: 25, pb: 12, change1d: 3, primeOrders: 0, govOrders: 0 },
    { ticker: 'AERO', name: 'Aero', reading: 'unknown', industry: 'Aerospace & Defense', marketCapCr: 5000, pe: null, pb: null, primeOrders: 0, govOrders: 0 },
  ],
  signals: [],
};
const r = themeReport(d, { aiByName: (n) => (n === 'Beta Space' ? { profile: { headquarters: 'Hyderabad, Telangana', description: 'Satellite maker' } } : null) });
assert.equal(r.totals.rounds, 4);
assert.equal(r.totals.usdMn, 12, 'dollars add only dollar rounds');
assert.equal(r.totals.inrCr, 50, 'rupees are summed apart, never converted');
assert.equal(r.totals.noAmount, 1);
assert.deepEqual(r.years, ['2024', '2025', '2026']);
const y25 = r.byYear.find((y) => y.year === '2025');
assert.equal(y25.count.early, 1); assert.equal(y25.count.unspecified, 1); assert.equal(y25.usd.early, 10); assert.equal(y25.usd.unspecified, 0, 'a rupee round adds nothing to the dollar bars');
assert.deepEqual(r.biggestUsd.map((x) => x.company), ['Alpha Drones', 'Alpha Drones']);
assert.deepEqual(r.biggestInr.map((x) => x.company), ['Beta Space']);
const early = r.valuations.find((v) => v.stage === 'early');
assert.equal(early.stated, 1); assert.equal(early.medianUsdMn, 60, 'a valuation only where a headline states one');
assert.equal(r.valuations.find((v) => v.stage === 'seed').medianUsdMn, null, 'no valuation stated is a dash, not zero');
assert.deepEqual(r.topCities.map((c) => [c.city.name, c.companies.length]).sort(), [['Hyderabad', 1], ['Pune', 1]]);
assert.equal(r.companies.find((c) => c.name === 'Beta Space').city.from, 'ai');
assert.equal(r.unplaced.length, 2);
assert.equal(r.segments.find((s) => s.id === 'space')?.companies, 1);
assert.equal(r.investorCount, 3); assert.equal(r.topInvestors[0].name, 'IPV'); assert.equal(r.topInvestors[0].rounds, 2);
assert.deepEqual(r.investorsByYear.map((y) => y.unique), [1, 3, 0]);
assert.equal(r.exits.length, 0);
assert.equal(r.industry.companies, 3, 'the industry is the companies the theme can place');
assert.deepEqual(r.mentions.map((x) => x.ticker), ['TCS'], 'a company whose filings only mention the theme stays out of the totals');
assert.equal(r.industry.marketCapCr, 306000);
assert.equal(r.industry.medianPe, 50); assert.equal(r.industry.withPe, 2);
assert.equal(r.industry.change1d.n, 2);
assert.equal(r.industry.change1d.value, Math.round(((1 * 300000) + (-2 * 1000)) / 301000 * 10) / 10, 'moves are weighted by market cap over the priced companies');

// Context: every series names its source; the drawing prints each one and never "undefined".
for (const [id, s] of Object.entries(DEFENCE_INDIA_CONTEXT.series)) {
  assert.ok(s.source?.url?.startsWith('https://'), `${id} has a source link`);
  assert.ok(s.points.length && s.points.every((p) => Number.isFinite(p.value)), `${id} has figures`);
}
const html = themeReportHtml({ label: 'Components for Defence (India)', include: 'x' }, d, r, { ctx: DEFENCE_INDIA_CONTEXT });
for (const id of ['snapshot', 'by-year', 'biggest', 'valuation', 'map', 'segments', 'investors', 'exits', 'companies', 'spend', 'production', 'split', 'exports', 'imports', 'budget', 'vc', 'industry', 'news']) assert.ok(html.includes(`data-tr="${id}"`), `the report draws ${id}`);
assert.ok(!/undefined|NaN/.test(html), 'no undefined or NaN reaches the page');
assert.ok(html.indexOf('data-tr="by-year"') < html.indexOf('data-tr="spend"'), 'private companies come first');
assert.ok(html.includes('sipri.org') && html.includes('pib.gov.in'), 'the market charts link their sources');
assert.ok(!/<script/i.test(themeReportHtml({ label: '<script>x</script>', include: '' }, d, r, {})), 'names are escaped');

// A tracker built before the Report's fields existed: "not built yet" and dashes, never $0 or ₹0 Cr.
{
  const old = { private: [{ key: 'a', name: 'Alpha Drones', description: 'x' }], public: [{ ticker: 'BEL', name: 'Bharat Electronics', reading: 'prime' }], updates: [] };
  const ro = themeReport(old);
  assert.deepEqual(ro.built, { rounds: false, listed: false });
  const out = themeReportHtml({ label: 'T', include: '' }, old, ro, {});
  assert.ok(!/\$0\.0 Mn|₹0 Cr/.test(out), 'no zero stands in for a figure the file does not carry');
  assert.ok(out.includes('data-tr-pending') && out.includes('Arrives with the next theme build'), 'the report says the detail is being rebuilt');
  assert.ok(!/news, —–—/.test(out) && !/undefined|NaN/.test(out), 'no empty year range');
}
assert.deepEqual(r.built, { rounds: true, listed: true });

// The shipped tracker: the report builds and prints no undefined.
const shipped = 'public/data/themes/defence-components.json';
if (existsSync(shipped)) {
  const real = JSON.parse(readFileSync(shipped, 'utf8'));
  const rr = themeReport(real);
  assert.ok(rr.companies.length === real.private.length);
  const out = themeReportHtml({ label: 'Components for Defence (India)', include: '' }, real, rr, { ctx: DEFENCE_INDIA_CONTEXT });
  assert.ok(!/undefined|NaN/.test(out), 'the shipped tracker draws cleanly');
}
console.log('PASS theme report: headline-only cities, stage folding, no currency mixing, stated valuations only, AI-placed cities, segments, investors, core-industry totals by market cap, sourced market charts, private first, escaped text');
