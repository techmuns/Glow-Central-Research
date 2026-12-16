import { returnAfterWorkerUpdate } from './lib/return-after-worker-update.mjs';
// Local integration: a warm returning session, shared navigation/scopes, and Glow-only data.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SharedWatchlistStore } from '../worker/watchlist-store.mjs';
import { handleGlowPortfolio, handleGlowHoldingSizes } from '../worker/glow-portfolio.mjs';
const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT}/index.mjs`);
const root = resolve('public'), output = resolve('.cache/sattva-parity');
mkdirSync(output, { recursive: true });
const db = new DatabaseSync(':memory:');
const watchlist = new SharedWatchlistStore({
  sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
  transactionSync: fn => { db.exec('BEGIN'); try { const v = fn(); db.exec('COMMIT'); return v; } catch (e) { db.exec('ROLLBACK'); throw e; } },
});
watchlist.watchlistApply([{ op: 'add', ticker: 'SBIN', name: 'State Bank of India', by: 'Glow fixture' }]);
let previous = true;
// The previous shell is reproduced by undoing this one line. If it is ever renamed the replace would
// match nothing and the "hidden selector" step would silently test the current shell, so fail first.
const SCOPE_HIDING_LINE = 'scopeControls.hidden = tabModule.meta.scopeIndependent === true && !ownList;';
assert(readFileSync(resolve(root, 'js/ui/shell.js'), 'utf8').includes(SCOPE_HIDING_LINE), 'the scope-hiding line in shell.js changed; update SCOPE_HIDING_LINE');
const send = (res, value, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
const assets = { fetch: async request => new Response(readFileSync(resolve(root, '.' + new URL(request.url).pathname))) };
const smallData = new Set(['/data/portfolio-companies.json', '/data/book.json', '/data/managers.json', '/data/sector-kpis.json']);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin), path = url.pathname;
  if (path === '/api/family-portfolio' || path === '/api/holding-sizes') {
    const response = await (path === '/api/holding-sizes' ? handleGlowHoldingSizes : handleGlowPortfolio)(new Request(url), { ASSETS: assets });
    res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
  }
  if (path === '/embed-fixture') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><iframe title="Research" width="1200" height="850" src="/#/research/funnel?scope=universe"></iframe>');
    return;
  }
  if (path === '/data/funnel-fundamentals.json') return send(res, { companies: Array.from({ length: 150 }, (_, i) =>
    ({ ticker: 'TEST' + i, name: 'Fixture company ' + i, marketCapCr: 5000 + i })) });
  if (path === '/data/upgrade-probe.json') return send(res, { revision: previous ? 1 : 2 });
  if (path === '/api/watchlist') return send(res, { ok: true, ...watchlist.watchlistSnapshot() });
  if (path.startsWith('/api/') || path.startsWith('/data/') && !smallData.has(path)) return send(res, { ok: false }, 503);
  if (path === '/sdk-fixture') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end('// Local SDK'); return; }
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
  if (!file.startsWith(root + sep)) return send(res, {}, 403);
  try {
    let bytes = readFileSync(file);
    if (path === '/sw.js') {
      bytes = bytes.toString().replace(/const MUNSHOT_SDK = .*;/, `const MUNSHOT_SDK = '${origin}/sdk-fixture';`);
      if (previous) bytes = bytes.replace(/const CACHE_NAME = .*;/, 'const CACHE_NAME = `${CACHE_PREFIX}previous-glow-hidden-scope`;');
    }
    if (previous && path === '/js/ui/shell.js') bytes = bytes.toString().replace(SCOPE_HIDING_LINE, 'scopeControls.hidden = tabModule.meta.scopeIndependent === true;');
    // Warm the preceding sheet interface: no upload control and explanatory editor paragraphs.
    if (previous && path === '/js/ui/sheet-workbook.js') bytes = bytes.toString()
      .replace(/export const sheetUploadHtml = \(\) => `[\s\S]*?`;/, "export const sheetUploadHtml = () => ''; ")
      .replace("const button = host.querySelector('[data-sheet-upload]');", "const button = host.querySelector('[data-sheet-upload]'); if (!button) return () => {};");
    if (previous && path === '/js/ui/sheet-editor.js') bytes = bytes.toString()
      .replace('${isDate ? \'\' : \'<button type="submit" class="sheet-editor-primary">Save</button>\'}', '<button type="submit" class="sheet-editor-primary">Save</button>')
      .replace("if (isDate) input.addEventListener('change', onSubmit);", '').replace(
      '<p class="sheet-editor-error"', '<p class="sheet-editor-note">Nothing is shown when it is empty — this one is the desk’s to fill.</p><p class="sheet-editor-error"');
    res.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' }[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(bytes);
  } catch { send(res, {}, 404); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
// Declutter (20 Nov): default nav shows Alerts/Portfolio/Watchlist; seed every optional section ON so these pre-existing assertions see the full strip (3-section default covered by verify-nav-declutter-ui.mjs).
browser.newContext = (orig => async (...a) => { const c = await orig(...a); await c.addInitScript(() => { try { localStorage.setItem('glow:nav-shown:v1', JSON.stringify(['announcements','earnings','breakouts','mutual-funds','news-section','super-investors','insider-trades','corp-announcements','corporate-actions','ipos','public-chatter','news','concall','earnings-hub','nse-filings','ai-insights','ai-recommendations','daily-alerts','ai-alerts','bookmarks','ask-research'])); } catch {} }); return c; })(browser.newContext.bind(browser));
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const errors = [], foreign = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (/sattva-family|sattva-central-research/.test(url.hostname)) foreign.push(url.href);
    return url.origin === origin ? route.continue() : route.fulfill({ status: 503, body: '{}' });
  });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${origin}/#/research/portfolio?scope=portfolio`);
  await page.locator('[data-sheet-table="portfolio"] tbody tr[data-row-key]').first().waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await page.locator('[data-sheet-table="portfolio"] tbody tr[data-row-key]').first().waitFor();
  assert.equal(await page.locator('[data-scope-controls]').isVisible(), false, 'reproduce the cached hidden scope selector');
  assert.equal(await page.locator('[data-sheet-upload]').count(), 0, 'warm the interface without Upload latest');
  // The cell's own button, not its fill handle (which shares the key and field), on whichever
  // public-direct row the synced book lists first rather than a company a later sync can drop.
  const buyPriceCell = page.locator('[data-sheet-table="portfolio"] [data-sheet-edit][data-sheet-field="buyPrice"]').first();
  await buyPriceCell.click();
  assert.equal(await page.locator('.sheet-editor-note').count(), 1, 'warm the preceding verbose editor');
  await page.locator('[data-sheet-input]').press('Escape');
  // The sheet paints a screenful and streams the rest in (screener.js, data-rows-pending), so the
  // membership is read only once every row has arrived. The synced book outgrew one screenful in
  // December 2026 (78 public-direct rows), and a read before the fill compared 40 rows with 78.
  // A scope switch rebuilds the sheet's table (measured: the outgoing 78 rows, then a new table of
  // 40 with 38 pending, then 78), so "no rows pending" alone can be read off the outgoing table.
  // The outgoing table is marked before the switch and the read waits for its replacement (or, if a
  // later build keeps the table across the switch, for the list to hold still).
  const portfolioKeys = async ({ replaced = false } = {}) => {
    if (replaced) await page.waitForFunction(() => {
      const host = document.querySelector('[data-sheet-table="portfolio"] [data-score-table]');
      return host && !host.dataset.beforeScope && !host.hasAttribute('data-rows-pending');
    }, null, { timeout: 10000 }).catch(() => {});
    const read = () => page.evaluate(() => {
      const host = document.querySelector('[data-sheet-table="portfolio"] [data-score-table]');
      return { pending: !host || host.hasAttribute('data-rows-pending'),
        keys: [...document.querySelectorAll('[data-sheet-table="portfolio"] tbody tr[data-row-key]')].map(row => row.dataset.rowKey) };
    });
    let last = null;
    for (let i = 0; i < 120; i++) {
      const now = await read();
      if (!now.pending && last && JSON.stringify(now.keys) === JSON.stringify(last.keys)) return now.keys;
      last = now.pending ? null : now;
      await page.waitForTimeout(250);
    }
    return (await read()).keys;
  };
  const before = await portfolioKeys();
  const dateCell = page.locator('[data-sheet-table="portfolio"] [data-sheet-edit][data-sheet-field="dateBought"]').first();
  await dateCell.click();
  assert.equal(await page.locator('[data-sheet-input]').getAttribute('type'), 'date', 'warm the preceding calendar editor');
  await page.locator('[data-sheet-input]').fill('2024-02-28');
  assert.equal(await page.locator('.sheet-editor button[type="submit"]').count(), 1, 'reproduce the calendar that still requires Save');
  await page.locator('[data-sheet-cancel]').click();
  // A reader in a second, embedded Framework session is mid-search when the release arrives.
  const host = await context.newPage();
  host.setDefaultTimeout(30000);
  host.on('pageerror', error => errors.push(error.message));
  // This step has timed out on CI only, now and then (16 Dec 2026), and never locally. Keep what the
  // embedded page did so the next failure explains itself: its console, its failed requests and
  // its own state, not only its URL.
  const embedLog = [];
  host.on('console', msg => { if (['error', 'warning'].includes(msg.type())) embedLog.push(`console.${msg.type()}: ${msg.text()}`.slice(0, 300)); });
  host.on('requestfailed', req => embedLog.push(`failed: ${new URL(req.url()).pathname} ${req.failure()?.errorText || ''}`));
  host.on('response', res => { const url = new URL(res.url());
    if (url.origin === origin && res.status() >= 400 && res.status() !== 503) embedLog.push(`${res.status()}: ${url.pathname}`); });
  const embedStart = Date.now();
  await host.goto(origin + '/embed-fixture');
  const reader = host.frameLocator('iframe[title="Research"]');
  const stage = reader.locator('[data-fnl-stage="universe"]').first();
  try { await stage.click(); }
  catch (error) {
    console.error('Embedded Framework failed to open after', Date.now() - embedStart, 'ms', JSON.stringify(await Promise.all(host.frames().map(f =>
      f.evaluate(() => ({ path: location.pathname, route: location.hash, title: document.title, ready: document.readyState,
        controlled: !!navigator.serviceWorker?.controller,
        heading: document.querySelector('main h2, main h1')?.textContent,
        contentHost: document.querySelector('#content-host')?.children.length ?? null,
        stages: document.querySelectorAll('[data-fnl-stage]').length,
        text: (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 400) })).catch(e => ({ unreadable: e.message })))), null, 1),
      embedLog.slice(-40), errors);
    throw error;
  }
  const search = reader.locator('[data-table-search]');
  await search.fill('Fixture company');
  const scroll = reader.locator('.fnl-right [data-table-scroll]');
  await scroll.evaluate(el => { el.scrollTop = 150; });
  const readState = () => search.evaluate(input => {
    const box = document.querySelector('.fnl-right [data-table-scroll]');
    return [performance.timeOrigin, input.value, document.activeElement === input, input.selectionStart, box.scrollTop];
  });
  const beforeUpdate = await readState();
  assert(beforeUpdate[2] && beforeUpdate[4] > 0, 'test starts in a focused, scrolled table');
  // Model an already deployed client: its old handler would reload if the new worker took control.
  await search.evaluate(input => navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()));
  previous = false;
  await returnAfterWorkerUpdate(page, { whileWaiting: async () => {
    assert.deepEqual(await readState(), beforeUpdate, 'the embedded Framework keeps its document, search, caret and scroll');
    const revision = await search.evaluate(async () => (await (await fetch('/data/upgrade-probe.json', { cache: 'reload' })).json()).revision);
    assert.equal(revision, 2, 'current data is available while the app release waits');
    assert.deepEqual(await readState(), beforeUpdate);
    await host.close();
  } });
  await page.locator('[data-scope-controls]').waitFor({ timeout: 30000 });
  await page.locator('[data-sheet-table="portfolio"] tbody tr[data-row-key]').first().waitFor();
  assert(await page.locator('[data-sheet-upload]').isVisible(), 'returning session receives Upload latest');
  await buyPriceCell.click();
  assert.equal(await page.locator('.sheet-editor-note, .sheet-editor-hint').count(), 0, 'returning session receives the compact editor');
  await page.locator('[data-sheet-input]').press('Escape');
  assert(!(await page.evaluate(() => caches.keys())).some(key => key.includes('previous-glow-hidden-scope')));
  await dateCell.click();
  assert.equal(await page.locator('[data-sheet-input]').getAttribute('type'), 'date', 'the returning session receives the calendar editor');
  assert.equal(await page.locator('.sheet-editor button[type="submit"]').count(), 0, 'returning date editors no longer require Save');
  await page.screenshot({ path: resolve(output, 'glow-date-picker.png') });
  await page.locator('[data-sheet-input]').fill('2024-02-29');
  await page.locator('.sheet-editor').waitFor({ state: 'detached' });
  await dateCell.click();
  assert.equal(await page.locator('[data-sheet-input]').inputValue(), '2024-02-29', 'the selected date survives the table repaint');
  await page.locator('[data-sheet-cancel]').click();
  const referenceCell = page.locator('[data-sheet-table="portfolio"] [data-sheet-field="reference"]').first();
  await referenceCell.click();
  assert.equal(await page.locator('[data-sheet-input]').getAttribute('type'), 'date', 'the returning session also receives the reference calendar');
  await page.locator('[data-sheet-input]').fill('2030-03-31');
  await page.locator('.sheet-editor').waitFor({ state: 'detached' });
  await referenceCell.click();
  assert.equal(await page.locator('[data-sheet-input]').inputValue(), '2030-03-31', 'future reference years remain selectable');
  await page.locator('[data-sheet-cancel]').click();
  const labels = await page.locator('#tabbar-mount [data-tab-id]').evaluateAll(tabs => tabs.map(tab => tab.textContent.trim()));
  // The unified Framework tab (id 'funnel', titled "Framework") leads the nav, to the left of Alerts
  // (the desk's 24 Nov call). It folds in the old standalone Framework + AI Insights tabs (now hidden).
  assert.deepEqual(labels, ['Framework', 'Alerts', 'Portfolio', 'Watchlist', 'Announcements', 'Earnings', 'Screens', 'Mutual Funds', 'News', 'Super Investors']);
  const scope = page.locator('[data-scope-controls]');
  for (const name of ['Current portfolio', 'Watchlist', 'Universe']) assert(await scope.getByRole('button', { name, exact: true }).isVisible());
  await page.evaluate(() => { document.querySelector('[data-sheet-table="portfolio"] [data-score-table]').dataset.beforeScope = '1'; });
  await scope.getByRole('button', { name: 'Universe', exact: true }).click();
  await page.waitForURL(/scope=universe/);
  await page.waitForFunction(() => !document.querySelector('#content-host').inert);
  const after = await portfolioKeys({ replaced: true });
  assert.deepEqual(after, before, 'global research scope cannot change the Portfolio sheet membership');
  await page.locator('#tabbar-mount [data-tab-id="watchlist"]').click();
  await page.locator('[data-sheet-table="watchlist"] tbody tr[data-row-key="SBIN"]').waitFor();
  assert(await scope.isVisible());
  await scope.getByRole('button', { name: 'Current portfolio', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#content-host').inert);
  assert.equal(await page.locator('[data-sheet-table="watchlist"] tbody tr[data-row-key]').count(), 1);
  const data = await page.evaluate(async () => {
    const coverage = await import('/js/data/coverage.js');
    const scope = await import('/js/data/scope.js');
    const own = coverage.holdings().find(h => h.ticker && h.ticker !== 'SBIN').ticker;
    const rows = [{ ticker: own }, { ticker: 'SBIN' }, { ticker: 'OUTSIDE' }];
    const bridge = await import('/js/research/portfolio-bridge.js');
    return { portfolio: scope.filterByScope(rows, 'portfolio').map(r => r.ticker), watchlist: scope.filterByScope(rows, 'watchlist').map(r => r.ticker),
      universe: scope.filterByScope(rows, 'universe').map(r => r.ticker), managers: await bridge.readManagerWorkbook(), own };
  });
  assert.deepEqual(data.portfolio, [data.own, 'SBIN']); assert.deepEqual(data.watchlist, ['SBIN']); assert.equal(data.universe.length, 3);
  assert.equal(data.managers.sourceKind, 'glow-statements'); assert(data.managers.managers.length > 0);
  assert.match(data.managers.coverage.note, /not current broker ownership/);
  const refusedForeign = await page.evaluate(async () => {
    const sizes = await import('/js/data/holding-sizes.js'), realFetch = window.fetch;
    const own = await (await realFetch('/api/holding-sizes')).json();
    try {
      window.fetch = async () => Response.json({ ...own, sizes: { ...own.sizes, sourceKind: 'other-family', valuation: 'workbook', basis: 'listed-market-value' } });
      try { await sizes.readHoldingSizes(undefined, { force: true }); return false; } catch { return true; }
    } finally { window.fetch = realFetch; await sizes.readHoldingSizes(undefined, { force: true }); }
  });
  assert(refusedForeign, 'a valid but foreign workbook cannot replace Glow statement holdings');
  await page.goto(`${origin}/#/research/portfolio?scope=portfolio`);
  await page.locator('[data-sheet-table="portfolio"] tbody tr').first().waitFor();
  await page.waitForFunction(() => !document.querySelector('#content-host').inert);
  await page.screenshot({ path: resolve(output, 'glow-parity-desktop.png'), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  assert(await scope.getByRole('button', { name: 'Universe', exact: true }).isVisible());
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const uploadBox = await page.locator('[data-sheet-upload]').boundingBox();
  assert(uploadBox.x >= 0 && uploadBox.x + uploadBox.width <= 390, 'the entire Portfolio upload button stays reachable on mobile');
  await page.screenshot({ path: resolve(output, 'glow-parity-mobile-dark.png'), fullPage: false });
  assert.deepEqual(foreign, []); assert.deepEqual(errors, []);
  console.log(`PASS warm-session scope restoration, Sattva navigation plus two unchanged sheets, three research scopes, Glow manager statements, responsive light/dark layout and no foreign family requests (${before.length} portfolio companies).`);
} finally { await browser.close(); server.closeAllConnections(); await new Promise(done => server.close(done)); db.close(); }
