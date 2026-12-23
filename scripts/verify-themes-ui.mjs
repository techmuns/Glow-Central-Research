#!/usr/bin/env node
// C1–C9: the Themes view in a browser, against a fixed tracker file. Serves public/ itself.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT}/index.mjs`);

const root = resolve('public');
const today = new Date().toISOString().slice(0, 10);
const old = '2026-01-05';
const ev = (date, text, customer, customerKind) => ({ date, text, url: 'https://www.bseindia.com/x.pdf', source: 'BSE', customer, customerKind, order: !!customer });
const fixture = {
  version: 1, themeId: 'defence-components', generatedAt: new Date().toISOString(),
  inputs: { filingsFrom: '2026-09-01', filingsTo: today, filingDays: 180, filings: 1000, newsCapturedAt: new Date().toISOString(), newsDays: 60, fundingDeals: 50, pricesAsOf: today, bookAsOf: today },
  public: [
    { key: 'SUPP', ticker: 'SUPP', name: 'Supplier <b>Precision</b> Ltd', reading: 'b2b2g', why: ['its filings mention defence'], themeFilings: 2, orders: 2, primeOrders: 2, govOrders: 0, customers: [{ name: 'HAL', kind: 'prime', count: 2 }], lastFilingAt: today, evidence: [ev(today, 'Received order from HAL for precision parts', 'HAL', 'prime')], marketCap: '900 Cr.', industry: 'Industrial', return6m: 40.5, cmp: 100, inBook: true, orderValueCr: 26.44, ordersWithValue: 1, foreignOrders: 0, largestOrder: { crore: 26.44, stated: 'Rs. 26.44 Crore', date: today, text: 'order', url: 'https://www.bseindia.com/x.pdf' } },
    { key: 'GOVT', ticker: 'GOVT', name: 'Govt Seller Ltd', reading: 'direct', why: ['its filings mention defence'], themeFilings: 1, orders: 1, primeOrders: 0, govOrders: 1, customers: [{ name: 'DRDO', kind: 'government', count: 1 }], lastFilingAt: old, evidence: [ev(old, 'Order from DRDO, Ministry of Defence', 'DRDO', 'government')], marketCap: '500 Cr.', industry: null, return6m: -12, cmp: 50, inBook: false },
    { key: 'BIGP', ticker: 'BIGP', name: 'Big Prime Ltd', reading: 'prime', why: ['a defence business that sells to the forces (others supply it)'], themeFilings: 0, orders: 0, primeOrders: 0, govOrders: 0, customers: [], lastFilingAt: null, evidence: [], marketCap: '90,000 Cr.', industry: 'Aerospace & Defense', return6m: 5, cmp: 300, inBook: false },
  ],
  private: [{ key: 'droneco', name: 'DroneCo', why: ['filed under Defence Tech'], sector: 'Advanced Hardware & Technology', subsector: 'Defence Tech', deals: 1, latest: { round: 'Seed', amount: '$2 Mn', date: today, url: 'https://inc42.com/x', publisher: 'Inc42 Funding Galore' }, about: null, customerHint: null, family: null }],
  signals: [
    { kind: 'news', date: today, title: 'DAC clears procurement of drones for India', url: 'https://example.com/n1', source: 'Mint', company: null, ticker: null, portfolio: false, bucket: 'driver', india: true },
    { kind: 'filing', date: today, title: 'Received order from HAL for precision parts', url: 'https://www.bseindia.com/x.pdf', source: 'BSE', company: 'Supplier Precision Ltd', ticker: 'SUPP', customerKind: 'prime', portfolio: true, bucket: 'driver', india: true },
    { kind: 'news', date: old, title: 'Pentagon seeks budget for munitions', url: 'https://example.com/n2', source: 'Reuters', company: null, ticker: null, portfolio: false, bucket: 'driver', india: false },
    { kind: 'news', date: old, title: 'Missile programme delayed again in India', url: 'https://example.com/n3', source: 'ET', company: null, ticker: null, portfolio: false, bucket: 'blocker', india: true },
  ],
  signalCount: 4,
  programmes: [
    { id: 'tejas', label: 'Tejas / LCA fighter', count: 2, filings: 1, news: 1, companies: [{ name: 'Supplier Precision Ltd', n: 1 }], portfolio: true, latest: [{ kind: 'news', date: today, title: 'HAL hands over Tejas Mk1A jets', url: 'https://example.com/t1', source: 'Mint', company: null }] },
    { id: 'amca', label: 'AMCA stealth fighter', count: 0, filings: 0, news: 0, companies: [], portfolio: false, latest: [] },
  ],
  thesesFound: [{ date: today, at: null, title: 'Jefferies picks 5 defence stocks after DAC approvals', url: 'https://example.com/j1', publisher: 'ET', house: 'Jefferies' }], thesesFoundCount: 1,
};
// C4: the desk's own theme, once its tracker is built.
const customFixture = { version: 1, themeId: 'my-electric-vehicles', generatedAt: new Date().toISOString(),
  custom: { label: 'Electric vehicles', words: ['EV', 'electric vehicle'], excludeWords: [], include: '', exclude: '', createdBy: 'Asha', createdAt: new Date().toISOString() },
  inputs: fixture.inputs,
  public: [{ key: 'EVCO', ticker: 'EVCO', name: 'EV Motors Ltd', reading: 'unknown', why: ['its filings carry the theme’s words'], themeFilings: 3, orders: 1, primeOrders: 0, govOrders: 0, customers: [], lastFilingAt: today, evidence: [ev(today, 'Launch of electric vehicle plant')], marketCap: '1,200 Cr.', industry: 'Auto', return6m: 10, cmp: 100, inBook: false, orderValueCr: null, ordersWithValue: 0, foreignOrders: 0, largestOrder: null }],
  private: [], signals: [{ kind: 'news', date: today, title: 'EV sales rise in India', url: 'https://example.com/e1', source: 'Mint', company: null, ticker: null, portfolio: false, bucket: null, india: true }], signalCount: 1,
  programmes: [], thesesFound: [], thesesFoundCount: 0 };
let customBuilt = false;
const { CustomThemesStore } = await import('../worker/custom-themes-store.mjs');
const { handleCustomThemes } = await import('../worker/custom-themes.mjs');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
const themeStore = new CustomThemesStore({ sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
  transactionSync: (fn) => { db.exec('BEGIN'); try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } });
const themeEnv = { CAPTURE_REGISTRY: { getByName: () => ({ customThemesSnapshot: () => themeStore.snapshot(), customThemesApply: (i) => themeStore.apply(i) }) }, SHARED_WATCHLIST_LIMITER: { limit: async () => ({ success: true }) } };
let dispatched = 0;
// 200 older non-India funding items, so "Show more" has a second page to reach (India only hides them).
for (let i = 0; i < 200; i++) fixture.signals.push({ kind: 'funding', date: '2025-12-01', title: `Overseas drone round ${i}`, url: `https://example.com/f${i}`, source: 'Inc42', company: `Foreign Drone ${i}`, ticker: null, portfolio: false, bucket: null, india: false });
fixture.signalCount = fixture.signals.length;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
let fail = false, storeFail = false, mfgFile = null;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/custom-themes') {
    if (storeFail && req.method === 'GET') { res.writeHead(503, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, reason: 'store-unavailable' })); return; }
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(`${origin}${req.url}`, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined });
    const out = await handleCustomThemes(request, themeEnv, { onCreated: async () => { dispatched += 1; return { dispatched: true }; } });
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer())); return;
  }
  if (path === '/data/themes/custom-themes.json') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ version: 1, themes: customBuilt || mfgFile ? themeStore.snapshot().themes : [], exclusions: themeStore.snapshot().exclusions })); return; }
  if (path === '/data/themes/my-manufacturing.json') { if (!mfgFile) { res.writeHead(404); res.end(); return; } res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(mfgFile)); return; }
  if (path === '/data/themes/my-electric-vehicles.json') { if (!customBuilt) { res.writeHead(404); res.end(); return; } res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(customFixture)); return; }
  if (path === '/data/themes/defence-components.json') { if (fail) { res.writeHead(503); res.end('{}'); return; } res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(fixture)); return; }
  const file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
  if (!file.startsWith(root + sep)) { res.writeHead(404); res.end(); return; }
  try { res.setHeader('content-type', types[extname(file)] || 'application/octet-stream'); res.end(readFileSync(file)); } catch { res.writeHead(404); res.end(); }
}).listen(0);
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
try {
  // Only the Report shows on the live dashboard (founder, 10 Dec 2026): no view toggles, the data kept.
  {
    const plain = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    const p0 = await plain.newPage();
    await p0.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
    await p0.addInitScript(() => localStorage.setItem('glow:themes:view:v2', JSON.stringify({ theme: 'defence-components', view: 'public' })));
    await p0.goto(`${origin}/#/research/themes`);
    await p0.locator('[data-theme-report]').waitFor({ timeout: 30000 });
    assert.equal(await p0.locator('[data-theme-views]').count(), 0, 'no view toggles on the live dashboard');
    assert.equal(await p0.locator('[data-theme-view]').count(), 0);
    await plain.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('glow:themes:seen:v1', JSON.stringify({ 'defence-components': '2026-06-01' })));
  await ctx.addInitScript(() => localStorage.setItem('glow:themes:all-views', '1')); // the hidden views, for their own checks
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
  await page.goto(`${origin}/#/research/themes`);
  // The Report opens first (founder, 9 Dec 2026): a sector report, private companies first, sources named.
  await page.locator('[data-theme-report]').waitFor({ timeout: 30000 });
  assert.equal(await page.locator('[data-theme-view]').first().getAttribute('data-theme-view'), 'report');
  assert.match(await page.locator('[data-theme-views]').innerText(), /Report[\s\S]*Private[\s\S]*Public[\s\S]*Defence programmes[\s\S]*What’s new/, 'Programmes and Updates say what they are');
  assert.match(await page.locator('[data-tr="snapshot"]').innerText(), /Private companies/i);
  for (const id of ['by-year', 'biggest', 'map', 'industry', 'spend', 'production']) assert.equal(await page.locator(`[data-tr="${id}"]`).count(), 1, `the report draws ${id}`);
  assert.ok(await page.locator('[data-tr="by-year"]').evaluate((a) => a.compareDocumentPosition(document.querySelector('[data-tr="spend"]')) & Node.DOCUMENT_POSITION_FOLLOWING), 'private companies come before the market context');
  assert.doesNotMatch(await page.locator('[data-theme-report]').innerText(), /undefined|NaN/);
  assert.equal(await page.locator('[data-theme-map]').count(), 0, 'the report carries its own snapshot, not the sector map');
  await page.locator('[data-theme-view="public"]').click();
  await page.locator('[data-theme-map]').waitFor({ timeout: 30000 });
  // The rule (C7), in the client's words, and the portfolio line (C9).
  assert.doesNotMatch(await page.locator('[data-section-head]').innerText(), /Client call|GICS/, 'no description line under the heading');
  assert(!(await page.locator('[data-theme-rule]').evaluate((e) => e.open)), 'the rule is behind one click, not on the page');
  await page.locator('[data-theme-rule] summary').click();
  assert.match(await page.locator('[data-theme-rule]').innerText(), /intermediary layer[\s\S]*Kept aside: Businesses that sell directly to the government/);
  await page.locator('[data-theme-rule] summary').click();
  assert.match(await page.locator('[data-theme-mine]').innerText(), /Supplier <b>Precision<\/b> Ltd/, 'family holdings in the theme are named, as text');
  // The sector map (C5): drivers from India news only, blockers, top B2B2G, winners and losers by price.
  const map = await page.locator('[data-theme-map]').innerText();
  assert.match(map, /Drivers 1 · Blockers 1/i);
  assert.match(map, /DAC clears procurement[\s\S]*Driver/i, 'drivers are India news headlines only');
  assert.doesNotMatch(map, /Pentagon/, 'a non-India headline is not an India driver');
  assert.match(map, /Missile programme delayed[\s\S]*Blocker/i);
  assert.match(map, /Top public · B2B2G[\s\S]*Supplier <b>Precision<\/b> Ltd\s+2\s+HAL/i);
  assert.match(map, /Share price · 6 months[\s\S]*Supplier <b>Precision<\/b> Ltd\s+\+40\.5%[\s\S]*Govt Seller Ltd\s+-12\.0%/i);
  assert.equal(await page.locator('[data-theme-map] table').count(), 4, 'each panel is a table');
  // Public (C2, C7, C8): every company with its reading; the Order filter narrows to 2nd order.
  assert.equal(await page.locator('tbody tr[data-row-key]').count(), 3);
  await page.getByRole('combobox', { name: 'Order' }).selectOption('b2b2g');
  assert.equal(await page.locator('tbody tr[data-row-key]').count(), 1, 'the 2nd-order filter keeps the B2B2G supplier only');
  await page.locator('tbody tr[data-row-key]').first().click();
  const drill = page.locator('[data-theme-company]');
  await drill.waitFor();
  assert.match(await drill.innerText(), /Supplies defence businesses \(B2B2G\)[\s\S]*2nd order[\s\S]*customer: HAL \(a defence business\)/);
  await page.keyboard.press('Escape');
  // Each view keeps its own search and filters: a Public search does not follow the reader into Private.
  await page.locator('[data-table-search]').fill('Supplier');
  // Private (C8).
  await page.locator('[data-theme-view="private"]').click();
  await page.locator('tbody tr[data-row-key]', { hasText: 'DroneCo' }).waitFor({ timeout: 5000 });
  assert.equal(await page.locator('[data-table-search]').inputValue(), '', 'Private does not inherit the Public search');
  await page.locator('[data-theme-view="public"]').click();
  assert.match(await page.locator('[data-table-search]').inputValue(), /^supplier$/i, 'Public keeps its own search');
  assert.equal(await page.getByRole('combobox', { name: 'Order' }).inputValue(), 'b2b2g', 'and its Order filter');
  await page.locator('[data-theme-view="private"]').click();
  await page.locator('tbody tr[data-row-key]', { hasText: 'DroneCo' }).waitFor({ timeout: 5000 });
  assert.match(await page.locator('main').innerText(), /Not stated yet/);
  // Updates (C3): NEW since the last visit, India only by default, and the holding filter.
  await page.locator('[data-theme-view="updates"]').click();
  const updates = page.locator('[data-theme-updates]');
  assert.equal(await updates.locator('[data-theme-signal]').count(), 3, 'India only hides the Pentagon headline');
  assert.equal(await updates.getByText('NEW', { exact: true }).count(), 2, 'today’s two items are new since the last visit');
  await page.locator('[data-theme-india]').uncheck();
  assert.equal(await updates.getByText('NEW', { exact: true }).count(), 2, 'NEW stays fixed for this visit through a filter change');
  assert.equal(await updates.locator('[data-theme-signal]').count(), 150, 'the first page of 204');
  assert.match(await updates.innerText(), /Showing the newest 150 of 204/);
  await updates.locator('[data-theme-more]').click();
  assert.equal(await updates.locator('[data-theme-signal]').count(), 204, 'every counted update is reachable');
  await page.locator('[data-theme-mine-only]').check();
  assert.equal(await updates.locator('[data-theme-signal]').count(), 1, 'only the update naming a family holding');
  const u = await updates.innerText(); assert.match(u, /Your holding/); assert.match(u, /Order from a defence business/);
  // Theses (C1), with the ones found in the news.
  await page.locator('[data-theme-view="theses"]').click();
  assert(await page.locator('[data-theme-thesis]').count() >= 8);
  const theses = await page.locator('[data-theme-theses]').innerText();
  assert.match(theses, /VC · Blume Ventures[\s\S]*Sell-side · Goldman Sachs/i);
  assert.match(theses, /Found in the news · updated automatically[\s\S]*JEFFERIES[\s\S]*Jefferies picks 5 defence stocks/i, 'theses found in the news are listed with the house');
  // Programmes (C9): named programmes with their mentions; quiet ones listed by name.
  await page.locator('[data-theme-view="programmes"]').click();
  const prog = await page.locator('[data-theme-programmes]').innerText();
  assert.match(prog, /Tejas \/ LCA fighter[\s\S]*2 mentions · 1 filing · 1 headline[\s\S]*Names one of your holdings[\s\S]*HAL hands over Tejas/);
  assert.match(prog, /Not named in the window: AMCA stealth fighter/);
  assert.equal(await page.locator('main b').count(), 0, 'nothing from the data is markup');
  // An open tab re-reads the tracker on return to the page: a newer build reaches it without a reload.
  await page.locator('[data-theme-view="public"]').click();
  // C9: the stated order value, with how many orders state one.
  assert.match(await page.locator('tbody tr[data-row-key="SUPP"]').innerText(), /₹26\.44 Cr[\s\S]*1 of 2 orders state a value/);
  await page.locator('[data-table-search]').fill('');
  await page.getByRole('combobox', { name: 'Order' }).selectOption('all');
  fixture.generatedAt = new Date(Date.now() + 60000).toISOString();
  fixture.public.push({ ...fixture.public[0], key: 'NEWC', ticker: 'NEWC', name: 'Newly Added Castings Ltd', inBook: false });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('tbody tr[data-row-key]', { hasText: 'Newly Added Castings' }).waitFor({ timeout: 10000 });
  // C4: create a theme on the screen; it builds, then opens as its own tracker.
  await page.locator('[data-theme-new-open]').click();
  const form = page.locator('[data-theme-new]');
  await form.locator('[name="label"]').fill('E');
  await form.locator('[name="words"]').fill('EV');
  await page.evaluate(() => document.querySelector('[data-theme-new-label]').removeAttribute('minlength'));
  await form.locator('[data-theme-new-save]').click();
  await form.locator('[data-theme-new-error]').getByText(/name/).waitFor({ timeout: 5000 });
  await form.locator('[name="label"]').fill('Electric vehicles');
  await form.locator('[name="words"]').fill('EV, electric vehicle');
  await form.locator('[name="createdBy"]').fill('Asha');
  await form.locator('[data-theme-new-save]').click();
  await page.locator('[data-theme-building]').waitFor({ timeout: 10000 });
  assert.match(await page.locator('[data-theme-notice]').innerText(), /being built now/);
  assert.equal(dispatched, 1, 'creating a theme starts one build');
  assert.equal(await page.locator('[data-theme-pick]').inputValue(), 'my-electric-vehicles');
  await page.locator('[data-theme-rule] summary').click();
  assert.match(await page.locator('[data-theme-rule]').innerText(), /EV, electric vehicle/, 'the rule says which words put a record in the theme');
  await page.locator('[data-theme-rule] summary').click();
  // Review fix (#1659): a tracker built for an EARLIER theme of the same name (deleted and made again) is
  // held back, not shown under the new words.
  customBuilt = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('[data-theme-building]', { hasText: 'earlier theme of the same name' }).waitFor({ timeout: 15000 });
  assert.equal(await page.locator('tbody tr[data-row-key="EVCO"]').count(), 0, 'the old theme\'s companies are not shown');
  customFixture.custom.createdAt = themeStore.snapshot().themes[0].createdAt;   // now rebuilt for this theme
  customFixture.generatedAt = new Date(Date.now() + 1000).toISOString();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('tbody tr[data-row-key="EVCO"]').waitFor({ timeout: 15000 });
  const heads = await page.locator('thead[data-table-head]').innerText();
  assert.match(heads, /Filings with the theme’s words/i); assert.doesNotMatch(heads, /Reading|Orders from defence/i, 'a custom theme has no buyer reading');
  assert.equal(await page.locator('[data-theme-view="programmes"]').count(), 0, 'no programmes for a custom theme');
  assert.match(await page.locator('main').innerText(), /A company is in the theme when its name or its own exchange filings carry the theme’s words \(EV, electric vehicle\)/);
  // Review fix (#1659): an unchanged background read does not repaint (the table keeps its place).
  await page.evaluate(() => { document.querySelector('[data-table-scroll]').dataset.sameNode = '1'; });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('[data-table-scroll][data-same-node="1"]').count(), 1, 'the table was not rebuilt');
  // Deleting is two steps and returns to the first theme.
  await page.locator('[data-theme-delete]').click();
  await page.locator('[data-theme-delete]', { hasText: 'Delete for the whole desk?' }).click();
  await page.locator('[data-theme-notice]', { hasText: 'Theme deleted.' }).waitFor({ timeout: 10000 });
  assert.equal(await page.locator('[data-theme-pick]').inputValue(), 'defence-components');
  assert.deepEqual(themeStore.snapshot().themes, []);
  // G1/G2/G4/G5 (client call, Dec 2026), on the Report alone as the live dashboard shows it.
  {
    const gctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    const g = await gctx.newPage(); const gErrors = [];
    g.on('pageerror', (e) => gErrors.push(String(e))); g.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) gErrors.push(m.text()); });
    await g.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
    await g.goto(`${origin}/#/research/themes`);
    await g.locator('[data-theme-pick] optgroup[label^="Ready-made sectors"] option[value="ready:Manufacturing"]').waitFor({ state: 'attached', timeout: 30000 });
    assert.equal(await g.locator('[data-theme-pick] optgroup[label^="Ready-made sectors"] option').count(), 23, 'every Private Market sector is offered, except Healthtech, which is built in');
    assert.equal(await g.locator('[data-theme-pick] optgroup[label="Built in"] option[value="healthtech"]').count(), 1);
    assert.equal(await g.locator('[data-theme-pick] option[value="ready:Artificial intelligence"]').count(), 1, 'a two-letter sector is offered under its full name');
    // Healthtech (24 Dec 2026): a built-in sector report, as deep as Defence, from its own shipped file.
    await g.locator('[data-theme-pick]').selectOption('healthtech');
    await g.locator('[data-tr="market-abha"] svg.tr-svg').waitFor({ timeout: 30000 });
    for (const id of ['by-year', 'biggest', 'valuation', 'exits', 'map', 'segments', 'investors', 'companies', 'industry', 'market-venture', 'market-devices', 'market-facts']) assert.equal(await g.locator(`[data-tr="${id}"]`).count(), 1, `Healthtech draws ${id}`);
    const health = await g.locator('[data-theme-report]').innerText();
    assert.match(health, /SECTOR REPORT\s+Healthtech \(India\)/i);
    assert(!/defence orders|B2B2G/i.test(health) && !/undefined|NaN/.test(health), 'and says nothing about defence');
    assert.equal(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'no sideways scroll');
    const point = g.locator('[data-tr="market-abha"] .tr-mark').last(); await point.hover();
    assert.match(await g.locator('.tr-tip').innerText(), /Aug 2026[\s\S]*96\.43 crore/, 'a point on a timeline says its date and figure');
    assert.equal(await g.locator('[data-theme-delete]').count(), 0, 'a built-in theme cannot be deleted');
    await g.locator('[data-theme-pick]').selectOption('defence-components');
    await g.locator('[data-tr="spend"]').waitFor({ timeout: 30000 });
    // G1: picking a ready-made sector creates it on the shared store and starts its build.
    const before = dispatched;
    await g.locator('[data-theme-pick]').selectOption('ready:Manufacturing');
    await g.locator('[data-theme-notice]', { hasText: /Manufacturing: its tracker is being built now/ }).waitFor({ timeout: 15000 });
    const mfg = themeStore.snapshot().themes.find((x) => x.id === 'my-manufacturing');
    assert(mfg && mfg.sectors[0] === 'Manufacturing' && mfg.words.includes('manufactur*'), 'stored with the sector and its words');
    assert.equal(dispatched, before + 1, 'its build starts once');
    assert.equal(await g.locator('[data-theme-pick] option[value="ready:Manufacturing"]').count(), 0, 'a sector already made is no longer offered as new');
    // Its tracker arrives: a general theme's report, the deals behind a year, a company taken out and put back.
    const yr = today.slice(0, 4);
    mfgFile = { version: 1, themeId: 'my-manufacturing', generatedAt: new Date().toISOString(), custom: mfg, inputs: fixture.inputs,
      public: [{ key: 'ACMEMFG', ticker: 'ACMEMFG', name: 'Acme Manufacturing Ltd', reading: 'unknown', why: ['its name carries the theme’s words', 'its filings carry the theme’s words'], themeFilings: 4, orders: 0, primeOrders: 0, govOrders: 0, customers: [], lastFilingAt: today, evidence: [], marketCapCr: 1200, industry: 'Industrial Manufacturing' },
        { key: 'TCS', ticker: 'TCS', name: 'Tata Consultancy Services', reading: 'unknown', why: ['its filings carry the theme’s words'], themeFilings: 2, orders: 0, primeOrders: 0, govOrders: 0, customers: [], lastFilingAt: today, evidence: [], marketCapCr: 1200000, industry: 'IT Services' }],
      private: [
        { key: 'capgrid', name: 'CapGrid', sector: 'Manufacturing', subsector: 'Manufacturing Solutions', deals: 2, about: { text: 'Contract manufacturing platform for engineered parts.', kind: 'website', url: 'https://capgrid.example' },
          rounds: [{ date: `${yr}-03-02`, kind: 'funding', round: 'Series B', stage: 'Series B', amount: '$40 Mn', currency: 'USD', amountValue: 40, investors: 'Accel, Elevation', title: 'CapGrid raises $40 Mn', url: 'https://example.com/capgrid', publisher: 'Entrackr' },
            { date: '2025-06-01', kind: 'funding', round: 'Series A', stage: 'Series A', amount: '₹80 Cr', currency: 'INR', amountValue: 80, investors: 'Elevation', title: 'CapGrid raises Rs 80 Cr', url: 'https://example.com/capgrid-a', publisher: 'Inc42' }] },
        { key: 'wrongco', name: 'WrongCo', sector: 'Fintech', subsector: 'Lending', deals: 1, about: null,
          rounds: [{ date: `${yr}-05-10`, kind: 'funding', round: 'Seed', stage: 'Seed', amount: '$1 Mn', currency: 'USD', amountValue: 1, investors: '', title: 'WrongCo raises $1 Mn', url: 'https://example.com/wrong', publisher: 'Inc42' }] }],
      signals: [{ kind: 'news', date: today, title: 'Manufacturing PMI rises in India', url: 'https://example.com/pmi', source: 'Mint', company: null, ticker: null, portfolio: false, bucket: null, india: true }], signalCount: 1 };
    await g.reload();
    await g.locator('[data-theme-report]').waitFor({ timeout: 30000 });
    const reportText = await g.locator('[data-theme-report]').innerText();
    assert(!/defence|B2B2G|sell to government/i.test(reportText), `a general theme says nothing about defence: ${(reportText.match(/.{0,60}(?:defence|B2B2G|sell to government).{0,40}/i) || [''])[0]}`);
    assert(/Why in the theme/i.test(reportText) && /Theme filings/i.test(reportText), 'the listed table reads for a general theme');
    // G4: a year's bar opens exactly the deals the chart counts for that year.
    await g.locator(`g[data-tr-year="${yr}"]`).click();
    const modal = g.locator('[data-tr-deals]');
    await modal.waitFor({ timeout: 10000 });
    assert.equal(await modal.locator('tbody tr').count(), 2, 'two rounds this year');
    const m = await modal.innerText();
    assert(/CapGrid/.test(m) && /Contract manufacturing platform/.test(m) && /\$40 Mn/.test(m) && /Accel/.test(m) && /Entrackr/.test(m), 'company, business, amount, investors and source');
    assert(/2 rounds · 2 companies · \$41\.0 Mn in dollar rounds/.test(m), m.slice(0, 200));
    await g.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached', timeout: 5000 });
    await g.locator('[data-tr="deal-years"] [data-tr-year="all"]').click();
    await g.locator('[data-tr-deals] tbody tr').nth(2).waitFor({ timeout: 10000 });
    assert.equal(await g.locator('[data-tr-deals] tbody tr').count(), 3, 'All years lists every round');
    await g.keyboard.press('Escape');
    // G5: two clicks take a company out for the whole desk; Restore puts it back.
    const remove = g.locator('[data-tr-remove="private:wrongco"]');
    await remove.click();
    assert.equal(await remove.innerText(), 'Remove for the whole desk?');
    await remove.click();
    await g.locator('[data-theme-notice]', { hasText: /WrongCo was taken out of Manufacturing/ }).waitFor({ timeout: 10000 });
    assert.deepEqual(themeStore.snapshot().exclusions['my-manufacturing'].map((x) => x.key), ['private:wrongco']);
    assert.equal(await g.locator('[data-tr-company="WrongCo"]').count(), 0, 'it leaves every table and chart at once');
    await g.locator('[data-tr-restore="private:wrongco"]').waitFor({ timeout: 5000 });
    await g.locator(`g[data-tr-year="${yr}"]`).click();
    await g.locator('[data-tr-deals]').waitFor({ timeout: 10000 });
    assert.equal(await g.locator('[data-tr-deals] tbody tr').count(), 1, 'and from the deals behind the total');
    await g.keyboard.press('Escape');
    await g.locator('[data-tr-restore="private:wrongco"]').click();
    await g.locator('[data-theme-notice]', { hasText: /WrongCo is back in Manufacturing/ }).waitFor({ timeout: 10000 });
    assert.equal(themeStore.snapshot().exclusions['my-manufacturing'], undefined);
    assert(await g.locator('[data-tr-company="WrongCo"]').count() > 0, 'back in the report');
    // G2: a theme made with its name alone.
    await g.locator('[data-theme-new-open]').click();
    await g.locator('[data-theme-new-label]').fill('Hotels');
    await g.locator('[data-theme-new-save]').click();
    await g.locator('[data-theme-notice]', { hasText: /Theme created/ }).waitFor({ timeout: 10000 });
    assert.deepEqual(themeStore.snapshot().themes.find((x) => x.id === 'my-hotels')?.words, ['Hotels', 'hotel*'], 'the name gives the words');
    assert.deepEqual(gErrors, []);
    await gctx.close();
    themeStore.apply([{ op: 'delete', id: 'my-manufacturing' }, { op: 'delete', id: 'my-hotels' }]); mfgFile = null;
  }
  // A failed re-check of the shared theme list is said, and the page keeps working.
  storeFail = true;
  const p3 = await ctx.newPage();
  await p3.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
  await p3.goto(`${origin}/#/research/themes?fresh=1`);
  await p3.locator('[data-theme-store-error]', { hasText: /could not be re-checked \(store-unavailable\).*last tracker build/ }).waitFor({ timeout: 30000 });
  assert(await p3.locator('[data-theme-new-open]').isDisabled(), 'creating needs the shared list');
  await p3.close();
  storeFail = false;
  // A failed read is said, not shown as an empty theme.
  fail = true;
  const p2 = await ctx.newPage();
  await p2.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
  await p2.goto(`${origin}/#/research/themes?fresh=1`);
  await p2.getByText(/could not be read .*This is a failed read, not an empty theme/).waitFor({ timeout: 30000 });
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS themes browser: rule and portfolio line, sector map (India drivers/blockers, top B2B2G, winners/losers), 1st/2nd-order filter, evidence drill, private tab, updates (NEW, India only, my holdings), theses (+ found in the news), programmes, stated order value, create → build → open → delete a custom theme, escaped text');
} finally { await browser.close(); server.close(); }
