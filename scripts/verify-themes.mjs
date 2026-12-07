#!/usr/bin/env node
// C1–C9 (client call, Dec 2026): the theme engine's rules and the shipped Components-for-Defence tracker.
// Offline: no server, no network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, themeById, isThemeText, customerOf, isOrderText, bucketOf, readingOf, READING_LABEL, ORDER_OF, isDefenceOnlyBuyer } from '../public/js/data/themes.js';

const t = themeById('defence-components');
assert(t && THEMES[0] === t, 'the client’s case study is the first theme');

// C7: who the order is from decides B2B2G — read from the filing's own words.
const cust = (s) => customerOf(t, s);
assert.deepEqual(cust('Millworks Technologies secures HAL orders and signs MoU with TridenTech for UAV engines'), { name: 'HAL', kind: 'prime' });
assert.deepEqual(cust('Omnitech Engineering Limited has informed regarding receipt of a Development order from BrahMos Aerospace Private Limited'), { name: 'BrahMos', kind: 'prime' });
assert.deepEqual(cust('received 1 Purchase Order (PO) from Mazagon Dock Shipbuilders Limited (Ministry of Defence)'), { name: 'Mazagon Dock', kind: 'prime' }, 'the first buyer named is the customer, not its owner');
assert.deepEqual(cust('Paras has received an order from DRDO, Ministry of Defence valued at Rs. 26.59 Crores'), { name: 'DRDO', kind: 'government' });
assert.deepEqual(cust('bagged a new contract from Indian Army, Department of Military Affairs, Ministry of Defence'), { name: 'Indian Army', kind: 'government' });
assert.equal(cust('Intimation on Execution of Contract with HAL OFFSHORE LIMITED for charter hire of Vessel'), null, 'HAL Offshore is not Hindustan Aeronautics');
assert.equal(cust('BEL receives orders worth Rs.648 Crore'), null, 'a filing that names no buyer decides nothing');
assert.equal(cust('Receipt of order from Utkal Alumina International Ltd'), null, 'a buyer outside the theme decides nothing');
assert.equal(cust('Hindustan Aeronautics board meeting outcome'), null, 'no order, no customer');
assert(isOrderText('We have received a purchase order from Bharat Forge'));
// A defence-only buyer places a company in the theme on its own; a diversified or generic one does not.
for (const b of ['HAL', 'GRSE', 'DRDO', 'Indian Navy', 'Mazagon Dock', 'BrahMos']) assert(isDefenceOnlyBuyer(t, b), `${b} is a defence-only buyer`);
for (const b of ['L&T', 'Larsen & Toubro', 'BEML', 'Government of India', 'GoI', 'Directorate General', 'Boeing']) assert(!isDefenceOnlyBuyer(t, b), `${b} is not a defence-only buyer`);
assert(!isOrderText('Notice of annual general meeting'));

// The theme's words, and the words that only look like them.
assert(isThemeText(t, 'Indian Navy plans 230-warship fleet'));
assert(isThemeText(t, 'MKU ltd secures DRDO development order for long-range thermal camera'));
assert(!isThemeText(t, 'Tejas Networks wins BSNL order'), 'Tejas the company is not the aircraft');
assert(t.noise.test('Nvidia’s own lawyer blows a hole in Huang’s defence'));
assert(t.noise.test('Indian Army Agniveer Final Merit List 2026 out'));
assert(!t.noise.test('India tests KAL, its 1,000-km answer to the drone race'));
assert(t.india.test('UAE in advanced talks to buy BrahMos missile system from India'));
assert(!t.india.test('Pentagon seeks $45bn to replenish munitions'));

// C5: drivers and blockers are words, and a blocker word wins.
assert.equal(bucketOf(t, 'DAC clears Rs 2.12 lakh crore in defence procurement'), 'driver');
assert.equal(bucketOf(t, 'Defence budget cut delays procurement'), 'blocker');
assert.equal(bucketOf(t, 'Navy Chief speaks at seminar'), null);

// C2: first / second order.
assert.equal(readingOf({ primeOrders: 2 }), 'b2b2g'); assert.equal(readingOf({ govOrders: 1 }), 'direct');
assert.equal(readingOf({ primeOrders: 1, govOrders: 1 }), 'both'); assert.equal(readingOf({}), 'unknown');
assert.equal(ORDER_OF.b2b2g, '2nd order'); assert.equal(ORDER_OF.direct, '1st order'); assert.equal(ORDER_OF.prime, '1st order');
for (const k of ['b2b2g', 'direct', 'prime', 'both', 'unknown']) assert(READING_LABEL[k]);

// C1: every thesis is a real link with a publisher and kind.
for (const th of t.theses) { assert(/^https:\/\//.test(th.url), th.title); assert(th.publisher && th.kind && th.title && th.covers); }
assert(t.theses.some((x) => x.kind === 'VC') && t.theses.some((x) => x.kind === 'Sell-side'), 'both VC and sell-side views are there');

// The shipped tracker: every reading is backed by the evidence it carries.
const d = JSON.parse(readFileSync('public/data/themes/defence-components.json', 'utf8'));
assert.equal(d.version, 1); assert.equal(d.themeId, 'defence-components');
assert(d.public.length > 0 && d.private.length > 0 && d.signals.length > 0);
const keys = new Set();
for (const r of d.public) {
  assert(!keys.has(r.key), `one row per company (${r.key})`); keys.add(r.key);
  assert(!/mutual fund|\bETF\b/i.test(r.name), 'a fund is not a company');
  const prime = r.evidence.filter((f) => f.customerKind === 'prime').length, gov = r.evidence.filter((f) => f.customerKind === 'government').length;
  if (r.reading === 'b2b2g') assert(r.primeOrders > 0 && r.govOrders === 0 && prime > 0, `${r.name}: B2B2G needs a filed order from a defence business`);
  if (r.reading === 'direct') assert(r.govOrders > 0 && r.primeOrders === 0 && gov > 0, `${r.name}: direct needs a filed order from government`);
  for (const f of r.evidence) if (f.customer) {
    // The stored text is clipped, so check the named buyer itself against the theme's own lists.
    assert((f.customerKind === 'prime' ? t.defencePrimes : t.governmentBuyers).test(f.customer), `${r.name}: ${f.customer} is a ${f.customerKind} buyer`);
    if (!f.text.endsWith('…')) assert.equal(customerOf(t, f.text)?.kind, f.customerKind, `${r.name}: the evidence re-reads the same way`);
  }
}
for (const s of d.signals) {
  assert(['filing', 'news', 'funding'].includes(s.kind));
  if (s.kind === 'news') { assert(isThemeText(t, s.title) && !t.noise.test(s.title), `news signal is in the theme: ${s.title}`); }
}
const stamps = d.signals.map((s) => s.date); assert.deepEqual(stamps, [...stamps].sort().reverse(), 'signals newest first');
assert(d.private.every((p) => !/[:?!]/.test(p.name)), 'no headline fragment is a company name');
// An order from a defence-only buyer admits the company even with none of the theme's words in the filing.
assert(d.public.some((r) => /Investment & Precision Castings/i.test(r.name) && r.reading === 'b2b2g'), 'IPCL’s HAL order puts it in the theme');
assert(d.public.some((r) => /Shree Refrigerations/i.test(r.name) && r.reading === 'b2b2g'), 'Shree Refrigerations’ GRSE order puts it in the theme');
assert(!d.public.some((r) => /^(?:Seamec|Artson|Chiraharit|Midwest|Mstc)/i.test(r.name)), 'a diversified or generic buyer alone does not admit a company');
console.log(`PASS themes: B2B2G read from the buyer a filing names (HAL Offshore, unnamed and non-defence buyers decide nothing), theme words and noise, drivers/blockers, 1st/2nd order, sourced theses; shipped tracker ${d.public.length} listed / ${d.private.length} private / ${d.signals.length} signals all re-read the same way`);
