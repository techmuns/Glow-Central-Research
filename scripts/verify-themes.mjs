#!/usr/bin/env node
// C1–C9 (client call, Dec 2026): the theme engine's rules and the shipped Components-for-Defence tracker.
// Offline: no server, no network.
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { THEMES, themeById, isThemeText, customerOf, isOrderText, bucketOf, readingOf, READING_LABEL, ORDER_OF, isDefenceOnlyBuyer, orderValueOf, programmesOf, themeFromDefinition } from '../public/js/data/themes.js';
import { customThemeIntents, validCustomThemes, themeIdOf, wordList, wordsForName, customThemeDefinition, validExclusions, withoutExcluded, READY_MADE_SECTORS, readyMadeLabel, MAX_CUSTOM_THEMES } from '../public/js/data/custom-themes-shared.js';
import { roundsBehind, themeReport } from '../public/js/data/theme-report.js';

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

// C9: an order's stated value — the first rupee amount, in ₹ crore; another currency is kept apart.
assert.deepEqual(orderValueOf('secured an order of amounting to Rs. 26.44 Crore'), { kind: 'inr', crore: 26.44, exact: 26.44, stated: 'Rs. 26.44 Crore' });
assert.equal(orderValueOf('valued at an approximately Rs. 26. 59 Crores (including taxes)').crore, 26.59, 'a stray space inside the number');
assert.equal(orderValueOf('Sigma Advanced Systems Secures INR 973 crores Order').crore, 973);
assert.equal(orderValueOf('contract of worth Rs. 6741660.26').crore, 0.67, 'a bare rupee figure is rupees');
assert.equal(orderValueOf('order worth ₹2,500 lakh').crore, 25);
assert.equal(orderValueOf('order worth Rs 120 million').crore, 12);
assert.equal(orderValueOf('shares of Rs. 10 each'), null, 'a face value is not an order');
assert.equal(orderValueOf('order from HAL'), null, 'no amount, no value');
assert.deepEqual(orderValueOf('export order worth USD 12 million'), { kind: 'foreign', stated: 'USD 12 million' }, 'never converted');
// C9: programmes — named, and never a person or a company that shares a word.
assert.deepEqual(programmesOf(t, 'HAL hands over Tejas Mk1A jets to IAF'), ['tejas']);
assert.deepEqual(programmesOf(t, 'Akash Ambani visits the plant'), [], 'a person named Akash is not the missile');
assert.deepEqual(programmesOf(t, 'Astra Microwave bags order'), [], 'the company is not the missile');
assert.deepEqual(programmesOf(t, 'Dhruv Rathee posts video'), []);
assert(programmesOf(t, 'ALH Dhruv fleet grounded').includes('helicopters'));
assert(programmesOf(t, 'Agni-V test fired').includes('strategic-missiles'));
assert(programmesOf(t, 'GRSE signs contract for Next Generation Corvettes').includes('warships'));
// C1: an investor or analyst house in a headline is found; the theme's words are still required.
assert(t.thesisHouses.test('Jefferies picks 5 defence stocks after DAC approvals'));
assert(t.thesisHouses.test('Peak XV leads round in drone maker'));
assert(!t.thesisHouses.test('Defence ministry signs contract'));

// C4: a theme the desk creates — the contract is the same on the server, the builder and the browser.
assert.equal(themeIdOf('Electric vehicles (India)'), 'my-electric-vehicles-india');
assert.deepEqual(wordList('EV, electric vehicle,EV ,  battery cells'), ['EV', 'electric vehicle', 'battery cells'], 'commas split, duplicates fold');
assert.throws(() => wordList('', { min: 1 }), /1–25/);
assert.throws(() => wordList('x'), /2–40/);
assert.throws(() => customThemeIntents([{ op: 'create', theme: { label: 'EV', words: 'EV' } }]), /name/, 'a name under three characters');
assert.throws(() => customThemeIntents([{ op: 'delete', id: 'defence-components' }]), /intent/, 'a built-in theme cannot be deleted');
const [created] = customThemeIntents([{ op: 'create', theme: { id: 'defence-components', label: 'Electric vehicles', words: ['EV', 'electric vehicle'], createdAt: '1999-01-01' } }]);
assert.equal(created.theme.id, 'my-electric-vehicles', 'the id is made from the name, never taken from the request');
assert.equal(created.theme.createdAt, null, 'the server stamps the time');
assert.deepEqual(validCustomThemes({ themes: [{ id: 'my-ok', label: 'Okay theme', words: ['alpha'] }, { id: '../etc', label: 'Bad', words: ['x'] }] }).map((x) => x.id), ['my-ok'], 'a malformed entry is dropped');
const ev = themeFromDefinition({ id: 'my-ev', label: 'EV', words: ['electric vehicle', 'EV'], excludeWords: ['EV stocks'] });
assert(ev.custom && isThemeText(ev, 'Tata launches electric vehicle plant') && isThemeText(ev, 'EV sales rise'));
assert(!isThemeText(ev, 'EVERY company'), 'a word matches whole, not inside another word');
assert(ev.noise.test('Top EV stocks to buy'), 'the desk’s keep-out words');
assert.equal(customerOf(ev, 'order from HAL'), null, 'a custom theme has no buyer rule');
{
  const { CustomThemesStore } = await import('../worker/custom-themes-store.mjs');
  const { handleCustomThemes } = await import('../worker/custom-themes.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const store = new CustomThemesStore({
    sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
    transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  }, { now: () => Date.parse('2026-12-08T10:00:00Z') });
  assert.deepEqual(store.snapshot().themes, [], 'a fresh store is an empty list, not an error');
  let r = store.apply([{ op: 'create', theme: { label: 'Electric vehicles', words: 'EV, electric vehicle', createdBy: 'Asha' } }]);
  assert.equal(r.outcomes[0].outcome, 'created'); assert.equal(r.snapshot.themes[0].createdAt, '2026-12-08T10:00:00.000Z'); assert.equal(r.snapshot.revision, 1);
  r = store.apply([{ op: 'create', theme: { label: 'Electric Vehicles', words: 'battery' } }]);
  assert.equal(r.outcomes[0].outcome, 'exists', 'one name, one theme — never merged'); assert.equal(r.snapshot.themes[0].words.length, 2);
  const env = (dispatched) => ({ CAPTURE_REGISTRY: { getByName: (name) => { assert.equal(name, 'custom-themes:v1'); return { customThemesSnapshot: () => store.snapshot(), customThemesApply: (i) => store.apply(i) }; } }, SHARED_WATCHLIST_LIMITER: { limit: async () => ({ success: true }) } });
  let res = await handleCustomThemes(new Request('https://glow.test/api/custom-themes'), env());
  const tag = res.headers.get('etag'); assert.equal((await res.json()).themes.length, 1); assert.ok(tag);
  assert.equal((await handleCustomThemes(new Request('https://glow.test/api/custom-themes', { headers: { 'if-none-match': tag } }), env())).status, 304);
  const post = (origin, intents) => new Request('https://glow.test/api/custom-themes', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ intents }) });
  let built = 0;
  assert.equal((await handleCustomThemes(post('https://evil.test', [{ op: 'create', theme: { label: 'Rail', words: 'railway' } }]), env(), { onCreated: async () => { built += 1; } })).status, 403, 'another site cannot write');
  res = await handleCustomThemes(post('https://glow.test', [{ op: 'create', theme: { label: 'Railways', words: 'railway, Vande Bharat' } }]), env(), { onCreated: async () => { built += 1; return { dispatched: true }; } });
  const body = await res.json(); assert.equal(body.outcomes[0].outcome, 'created'); assert.equal(body.build.dispatched, true); assert.equal(built, 1, 'a created theme starts its build once');
  res = await handleCustomThemes(post('https://glow.test', [{ op: 'create', theme: { label: 'x', words: '' } }]), env(), { onCreated: async () => { built += 1; } });
  assert.equal(res.status, 400); assert.match((await res.json()).message, /name/, 'a refusal says why'); assert.equal(built, 1);
  res = await handleCustomThemes(post('https://glow.test', [{ op: 'delete', id: 'my-railways' }]), env(), { onCreated: async () => { built += 1; } });
  assert.deepEqual((await res.json()).themes.map((x) => x.id), ['my-electric-vehicles']); assert.equal(built, 1, 'a delete starts no build');
  const broken = { CAPTURE_REGISTRY: { getByName: () => ({ customThemesSnapshot: () => { throw Error('down'); } }) } };
  res = await handleCustomThemes(new Request('https://glow.test/api/custom-themes'), broken);
  assert.equal(res.status, 503); assert.equal((await res.json()).themes, undefined, 'a failed read carries no list');
}
// A tracker built now by this builder (from the committed captures) carries the programmes, the theses
// found and order values, each re-readable. Built fresh rather than read from the shipped file: main's
// theme job rewrites that file every half hour with whatever builder main has, so a change to the builder
// is checked on its own output, and the shipped file catches up on main's next run.
const freshDir = mkdtempSync(join(tmpdir(), 'theme-tracker-'));
execFileSync(process.execPath, ['scripts/build-theme-tracker.mjs'], { env: { ...process.env, THEME_OUT_DIR: freshDir }, stdio: 'ignore' });
const fresh = JSON.parse(readFileSync(join(freshDir, 'defence-components.json'), 'utf8'));
assert(Array.isArray(fresh.programmes) && fresh.programmes.length === t.programmes.length);
for (const pr of fresh.programmes) for (const x of pr.latest) assert(t.programmes.find((q) => q.id === pr.id).re.test(x.title), `${pr.label}: ${x.title}`);
for (const th of fresh.thesesFound || []) assert(t.thesisHouses.test(th.title) && isThemeText(t, th.title) && t.india.test(th.title), th.title);
for (const r of fresh.public) if (r.orderValueCr != null) { assert(r.ordersWithValue > 0 && r.ordersWithValue <= r.orders, r.name); assert(r.largestOrder && orderValueOf(r.largestOrder.stated).crore === r.largestOrder.crore, r.name); }
// Review fixes (#1659): a short word typed in capitals counts only in capitals ("it" is not IT), every
// other word in any case; two amounts that round to the same crore stay two amounts.
const it = themeFromDefinition({ id: 'my-it', label: 'IT services', words: ['IT', 'software services'], excludeWords: [] });
assert(isThemeText(it, 'IT exports rise 8%') && isThemeText(it, 'Software Services demand holds'));
assert(!isThemeText(it, 'The company says it has received an order'), '"it" is not IT');
assert.notEqual(orderValueOf('order worth Rs 1,01,000').exact, orderValueOf('order worth Rs 1,04,000').exact, 'unrounded amounts compare apart');
assert.equal(orderValueOf('an order worth Rs 1.2 lakh crore').crore, 120000, '"lakh crore" is read before "lakh"');
assert.equal(orderValueOf('order of Rs 5 lakh').crore, 0.05);
// A headline naming a programme but no other theme word still counts under Programmes (and only there).
for (const p of fresh.programmes) for (const x of p.latest) assert(t.programmes.find((q) => q.id === p.id).re.test(x.title), x.title);
console.log(`PASS themes C9/C1/C4: order values (rupees in crore, another currency kept apart), programmes (no person or namesake), theses found in the news, custom-theme contract/store/route (server-made id, one name one theme, same-origin, build on create, failure never empty); ${fresh.programmes.filter((p) => p.count).length} programmes named, ${fresh.thesesFoundCount} theses found, ${fresh.public.filter((r) => r.orderValueCr != null).length} companies with stated order values`);

// ---- G1 / G2 / G4 / G5 (client call, Dec 2026) -------------------------------------------------------------
{
  // G2: a theme made from its name alone. "Manufacturing" is a Private Market sector, so it brings the
  // sector's reviewed words, the name's stem with any ending, and every round filed under the sector.
  const m = customThemeDefinition({ label: 'Manufacturing' });
  assert.equal(m.id, 'my-manufacturing');
  assert.deepEqual(m.sectors, ['Manufacturing'], 'a sector name ties the theme to the sector');
  assert(m.words.includes('manufactur*') && m.words.includes('capital goods'), m.words.join(', '));
  const mt = themeFromDefinition(m);
  for (const h of ['Acme Manufacturers wins order', 'Manufacturing PMI at a 3-month high', 'Manufactured exports rise', 'The manufacture of steel'])
    assert(isThemeText(mt, h), `"${h}" is in a name-only Manufacturing theme`);
  assert(!isThemeText(mt, 'Bank Q3 results'), 'an unrelated headline stays out');
  assert(mt.privateSectors.has('Manufacturing') && /every funding round filed under Manufacturing/.test(mt.include), 'the rule says so in words');
  // A name that is no sector: the name and its stem, nothing borrowed.
  assert.deepEqual(wordsForName('Hotels'), { words: ['Hotels', 'hotel*'], sectors: [] });
  assert.deepEqual(wordsForName('Electric vehicles').words, ['Electric vehicles', 'Electric vehicle'], 'a plural phrase also finds its singular');
  assert.deepEqual(customThemeDefinition({ label: 'Health Tech' }).sectors, ['Healthtech'], 'a sector name is read in its canonical spelling');
  // Words the desk typed always win over the name's.
  assert.deepEqual(customThemeDefinition({ label: 'Manufacturing', words: 'PLI scheme' }).words, ['PLI scheme']);
  // A stem needs four letters before "*", and "*" only at the end — "AI*" cannot match half the language.
  assert.throws(() => wordList('AI*'), /\*/); assert.throws(() => wordList('man*ufacture'), /\*/);
  assert.throws(() => customThemeDefinition({ label: 'Okay theme', sectors: 'Fintech' }), /sectors/, 'sectors must be a list');
  assert.throws(() => customThemeDefinition({ label: 'Okay theme', sectors: ['', 'Fintech'] }), /sectors/);
  // G1: every Private Market sector is offered ready-made, and the store has room for them and the desk's own.
  assert.equal(READY_MADE_SECTORS.length, 24); assert(MAX_CUSTOM_THEMES >= READY_MADE_SECTORS.length + 25);
  for (const sector of READY_MADE_SECTORS) { const def = customThemeDefinition({ label: readyMadeLabel(sector) }); assert.deepEqual(def.sectors, [sector], sector); assert(def.words.length >= 1 && def.words.length <= 25, sector); }

  // G5: a company the desk took out of a theme leaves every row, count and signal; nothing else moves.
  const d = { themeId: 'my-x', public: [{ key: 'ACME', ticker: 'ACME', name: 'Acme Ltd' }, { key: 'name:other', ticker: null, name: 'Other Co' }],
    private: [{ key: 'wrongco', name: 'WrongCo', rounds: [{ date: '2026-03-01', kind: 'funding', round: 'Seed', stage: 'Seed', amount: '$2 Mn', currency: 'USD', amountValue: 2 }] },
      { key: 'rightco', name: 'RightCo', about: { text: 'Makes drones.' }, rounds: [{ date: '2026-05-01', kind: 'funding', round: 'Series A', stage: 'Series A', amount: '$10 Mn', currency: 'USD', amountValue: 10, investors: 'Accel', url: 'https://example.com/a', publisher: 'Entrackr' }, { date: '2025-05-01', kind: 'funding', status: 'talks', round: 'Series B', stage: 'Series B', amount: '$40 Mn', currency: 'USD', amountValue: 40 }] }],
    signals: [{ company: 'Acme Ltd', ticker: 'ACME' }, { company: 'WrongCo' }, { company: 'RightCo' }] };
  const removed = validExclusions({ exclusions: { 'my-x': [{ key: 'listed:ACME', name: 'Acme Ltd' }, { key: 'private:wrongco', name: 'WrongCo', at: '2026-12-22T10:00:00Z' }, { key: 'bad key', name: 'x' }], '../x': [{ key: 'listed:A' }] } });
  assert.deepEqual(Object.keys(removed), ['my-x']); assert.equal(removed['my-x'].length, 2, 'a malformed entry is dropped');
  const kept = withoutExcluded(d, removed['my-x']);
  assert.deepEqual(kept.public.map((r) => r.key), ['name:other']); assert.deepEqual(kept.private.map((p) => p.key), ['rightco']);
  assert.deepEqual(kept.signals.map((x) => x.company), ['RightCo'], 'its updates leave too');
  assert.equal(d.private.length, 2, 'the file itself is not changed');
  assert.equal(themeReport(kept).totals.rounds, 1, 'the report counts what is left (talks are not a round)');
  // G4: the deals behind a year's total are exactly the rounds the chart counts.
  const r26 = roundsBehind(kept, { year: '2026' });
  assert.equal(r26.length, themeReport(kept).byYear.find((y) => y.year === '2026').rounds);
  assert.deepEqual(r26.map((x) => [x.company, x.business, x.amount, x.investors, x.publisher]), [['RightCo', 'Makes drones.', '$10 Mn', 'Accel', 'Entrackr']]);
  assert.equal(roundsBehind(kept, { year: '2025' }).length, 0, 'a round still in talks is not a deal');
  assert.equal(roundsBehind(d).length, 2, 'every year, newest first');
  assert.deepEqual(roundsBehind(d).map((x) => x.company), ['RightCo', 'WrongCo']);
  // The shipped tracker: each year's button opens exactly that year's count.
  const ship = JSON.parse(readFileSync(new URL('../public/data/themes/defence-components.json', import.meta.url), 'utf8'));
  const rep = themeReport(ship);
  for (const y of rep.byYear) assert.equal(roundsBehind(ship, { year: y.year }).length, y.rounds, `deals behind ${y.year}`);

  // G5 on the store: exclude, list, restore; a deleted theme takes its removals with it.
  const { CustomThemesStore } = await import('../worker/custom-themes-store.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const store = new CustomThemesStore({ sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
    transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } }, { now: () => Date.parse('2026-12-22T10:00:00Z') });
  let out = store.apply([{ op: 'create', theme: { label: 'Manufacturing' } }]);
  assert.equal(out.outcomes[0].outcome, 'created'); assert.deepEqual(out.snapshot.themes[0].sectors, ['Manufacturing'], 'a name-only theme is stored with its derived words and sector');
  out = store.apply([{ op: 'exclude', themeId: 'defence-components', key: 'listed:TCS', name: 'Tata Consultancy Services', by: 'Vipul' }, { op: 'exclude', themeId: 'my-manufacturing', key: 'private:frido', name: 'Frido' }]);
  assert.deepEqual(out.outcomes.map((o) => o.outcome), ['excluded', 'excluded']);
  assert.deepEqual(out.snapshot.exclusions['defence-components'], [{ key: 'listed:TCS', name: 'Tata Consultancy Services', by: 'Vipul', at: '2026-12-22T10:00:00.000Z' }], 'the built-in theme takes removals too');
  assert.equal(store.apply([{ op: 'exclude', themeId: 'defence-components', key: 'listed:TCS', name: 'TCS' }]).outcomes[0].outcome, 'unchanged', 'a second removal changes nothing');
  assert.throws(() => store.apply([{ op: 'exclude', themeId: 'defence-components', key: 'TCS', name: 'TCS' }]), /intent/, 'a key names its kind');
  out = store.apply([{ op: 'restore', themeId: 'defence-components', key: 'listed:TCS' }]);
  assert.equal(out.outcomes[0].outcome, 'restored'); assert.equal(out.snapshot.exclusions['defence-components'], undefined);
  out = store.apply([{ op: 'delete', id: 'my-manufacturing' }]);
  assert.deepEqual(out.snapshot.exclusions, {}, 'a deleted theme takes its removals with it');
  // A hyphenated name makes a stem the word check accepts, so the stored theme is read back, not dropped.
  out = store.apply([{ op: 'create', theme: { label: 'E-commerce' } }]);
  assert.equal(out.outcomes[0].outcome, 'created');
  const ec = validCustomThemes(out.snapshot).find((x) => x.id === 'my-e-commerce');
  assert(ec && ec.words.includes('e-commerce*') && ec.sectors[0] === 'Ecommerce', 'stored and read back with its stem and sector');
  assert(isThemeText(themeFromDefinition(ec), 'E-commerce platforms see festive surge'), 'and the stem matches');
  // A restore starts a rebuild: the tracker published since the removal no longer carries the company.
  {
    const { handleCustomThemes } = await import('../worker/custom-themes.mjs');
    const env = { CAPTURE_REGISTRY: { getByName: () => ({ customThemesSnapshot: () => store.snapshot(), customThemesApply: (i) => store.apply(i) }) }, SHARED_WATCHLIST_LIMITER: { limit: async () => ({ success: true }) } };
    const post = (intents) => new Request('https://glow.test/api/custom-themes', { method: 'POST', headers: { origin: 'https://glow.test', 'content-type': 'application/json' }, body: JSON.stringify({ intents }) });
    let builds = 0; const onCreated = async () => { builds += 1; return { dispatched: true }; };
    let res = await (await handleCustomThemes(post([{ op: 'exclude', themeId: 'my-e-commerce', key: 'private:frido', name: 'Frido' }]), env, { onCreated })).json();
    assert.equal(res.outcomes[0].outcome, 'excluded'); assert.equal(builds, 0, 'a removal is applied by the page at once; no build is needed');
    res = await (await handleCustomThemes(post([{ op: 'restore', themeId: 'my-e-commerce', key: 'private:frido' }]), env, { onCreated })).json();
    assert.equal(res.outcomes[0].outcome, 'restored'); assert.equal(builds, 1, 'a restore starts one rebuild'); assert.equal(res.build.dispatched, true);
  }
  store.apply([{ op: 'delete', id: 'my-e-commerce' }]);
  console.log('PASS themes G1/G2/G4/G5: ready-made sector themes, a theme from its name alone (stem, sector words, sector rounds), the deals behind each year, a company taken out and put back');
}
