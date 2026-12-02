// verify-metric-history-ui.mjs — the Framework popup's figures open their history, in a real browser.
// GLOW-OWNED. Serves public/ itself, stubs /api/, and serves a CONSTRUCTED capture for three client-list
// companies so every state is exercised whatever the shipped capture holds:
//   X — captured: weekly price / P/E (with a gap) / P/B for eight years, annual tables with no ratios row
//   Y — not captured, with the capture's own failure reason in the index
//   Z — not captured, never tried
// Asserts: each chip is a button that opens one panel per strip; the ranges offered are exactly the ones
// the series fills; a range switch redraws; a gap breaks the line; a metric with no history says so in
// words; Escape closes the panel (not the popup) and focus returns to the chip; Enter toggles; nothing
// is fetched before a chip is pressed and nothing 404s; reduced motion drops the panel's movement.
// Then, against the SHIPPED capture, it screenshots a real company's chart in light and dark
// (METRIC_HISTORY_SHOTS=<dir> to keep them).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, extname, sep, join } from 'node:path';
import { encodeWeekly, shardOf, rangesFor, seriesFor } from '../public/js/data/metric-history-shared.js';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const SHOTS = process.env.METRIC_HISTORY_SHOTS || '';

// ---- the three companies: client-list companies the funnel has figures for -------------------------
const fw = JSON.parse(readFileSync(resolve(root, 'data/framework.json'), 'utf8'));
const funnel = new Map(JSON.parse(readFileSync(resolve(root, 'data/funnel-fundamentals.json'), 'utf8')).companies.map((c) => [c.ticker, c]));
const usable = fw.companies.filter((c) => {
  const f = c.ticker && funnel.get(c.ticker);
  return f && f.marketCapCr != null && f.roce != null && f.roe != null && f.pe != null && c.name;
});
assert.ok(usable.length >= 3, 'three client-list companies with fundamentals');
const [X, Y, Z] = usable;

const weeks = [];
for (let t = Date.UTC(2018, 0, 5); t <= Date.UTC(2026, 10, 20); t += 7 * 864e5) weeks.push(new Date(t).toISOString().slice(0, 10));
const fixture = {
  v: 1, ticker: X.ticker, name: X.name, basis: 'consolidated', sourceUrl: `https://www.screener.in/company/${X.ticker}/consolidated/`,
  current: { marketCapCr: 5000, price: 500, pe: 25 },
  weekly: {
    ...encodeWeekly(weeks),
    price: weeks.map((_, i) => Math.round((200 + i * 0.7) * 100) / 100),
    pe: weeks.map((t) => (t >= '2024-03-01' && t < '2024-07-01' ? null : 20 + (Number(t.slice(5, 7)) % 5))),
    pb: weeks.map(() => 3.2),
    note: 'Prices from NSE.',
  },
  annual: {
    pl: { years: ['Mar 2018', 'Mar 2019', 'Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026', 'TTM'],
      sales: [400, 450, 500, 560, 640, 700, 800, 900, 1000, 1050], netProfit: [40, 45, 50, 56, 64, 70, 80, 90, 100, 105],
      eps: [4, 4.5, 5, 5.6, 6.4, 7, 8, 9, 10, 10.5], payoutPct: [10, 10, 10, 10, 10, 10, 10, 10, 10, null],
      profitForEps: [40, 45, 50, 56, 64, 70, 80, 90, 100, null] },
    bs: { years: ['Mar 2018', 'Mar 2019', 'Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026', 'Sep 2026'],
      equityCapital: Array(10).fill(10), reserves: [290, 330, 370, 420, 480, 540, 610, 690, 780, 830], borrowings: [100, 90, 80, 70, 60, 50, 40, 30, 20, 25] },
    cf: { years: ['Mar 2019', 'Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026'], operating: [40, 45, 50, 60, 66, 75, 85, 95] },
  },
};
const fixtureIndex = {
  v: 1, generatedAt: '2026-11-26T05:00:00Z', count: 1,
  companies: { [X.ticker]: { readAt: '2026-11-26', basis: 'consolidated' } },
  failed: { [Y.ticker]: { reason: 'no readable company page', at: '2026-11-25', kept: false } },
};
const expected = (key) => rangesFor(seriesFor(fixture, key).points, seriesFor(fixture, key).kind);
// Y's record, served only once the test "captures" it, to prove an open dashboard picks it up.
const fixtureY = { ...structuredClone(fixture), ticker: Y.ticker, name: Y.name, sourceUrl: `https://www.screener.in/company/${Y.ticker}/` };
let yCaptured = false;
let xDegraded = false;
const shardBody = (ticker, rec) => {
  const companies = { [ticker]: rec };
  if (yCaptured && shardOf(Y.ticker) === shardOf(ticker)) companies[Y.ticker] = fixtureY;
  return JSON.stringify({ v: 1, companies });
};
const xRecord = () => (xDegraded ? { ...fixture, partial: ['the price chart answered HTTP 503'], retained: ['weekly'] } : fixture);
const indexBody = () => JSON.stringify({
  ...fixtureIndex,
  companies: { ...fixtureIndex.companies, ...(yCaptured ? { [Y.ticker]: { readAt: '2026-11-26', basis: 'consolidated' } } : {}) },
  failed: { ...(yCaptured ? {} : fixtureIndex.failed), ...(xDegraded ? { [X.ticker]: { reason: 'company page HTTP 502', at: '2026-11-27', kept: true } } : {}) },
});

// ---- server ---------------------------------------------------------------------------------------
let useFixture = true;
const historyRequests = [];
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  res.setHeader('cache-control', 'no-cache');
  if (path.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  if (path.startsWith('/data/metric-history/')) historyRequests.push(path);
  if (useFixture && path === '/data/metric-history/index.json') { res.setHeader('content-type', 'application/json'); res.end(indexBody()); return; }
  if (useFixture && path === `/data/metric-history/${shardOf(X.ticker)}.json`) { res.setHeader('content-type', 'application/json'); res.end(shardBody(X.ticker, xRecord())); return; }
  if (useFixture && yCaptured && path === `/data/metric-history/${shardOf(Y.ticker)}.json`) { res.setHeader('content-type', 'application/json'); res.end(shardBody(Y.ticker, fixtureY)); return; }
  if (useFixture && path.startsWith('/data/metric-history/')) { res.writeHead(404); res.end(); return; }
  try {
    const file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad path');
    const body = readFileSync(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const pass = (m) => console.log('  PASS ', m);
const ROW = '[data-table-scroll] tbody tr:not([aria-hidden="true"])';
// "The numbers" strip was removed from the framework drill at the desk's request; the same figures and
// their history now live only in the 5-Minute Idea view, so the metric-history coverage runs there.
const FW = '[data-fwd-panel="idea"]';

async function openPage({ colorScheme = 'light', reducedMotion = 'no-preference', viewport = { width: 1440, height: 950 } } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport, colorScheme, reducedMotion });
  await ctx.addInitScript(() => { try { localStorage.setItem('glow:funnel:list:v1', 'client'); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  const missing = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() === 404 && r.url().includes('/data/metric-history/')) missing.push(r.url()); });
  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  await page.locator(ROW).first().waitFor({ timeout: 45000 });
  return { ctx, page, errors, missing };
}

async function openCompany(page, company) {
  await page.locator('[data-table-search]').first().fill(company.name);
  await page.waitForTimeout(400);
  await page.locator(ROW).filter({ hasText: company.ticker }).first().click();
  await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  // The figures strip ("The numbers") is in the 5-Minute Idea view now, not the framework drill.
  await page.locator('[data-fwd-view="idea"]').click();
  await page.locator('[data-fwd-panel="idea"]').waitFor({ timeout: 8000 });
  await page.waitForTimeout(150);
}
// The first Escape closes an open history panel; the next closes the popup.
const closeModal = async (page) => {
  for (let i = 0; i < 3 && !(await page.locator('#modal-overlay.hidden').count()); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
  assert.equal(await page.locator('#modal-overlay.hidden').count(), 1, 'the popup closed');
  await page.waitForTimeout(250);
};

let failed = 0;
try {
  const { ctx, page, errors, missing } = await openPage();

  // 1) Every chip with a symbol behind it is a button; nothing fetched before a press.
  await openCompany(page, X);
  const chips = page.locator(`${FW} button[data-mh-metric]`);
  const n = await chips.count();
  assert.ok(n >= 8, `the strip's chips are history buttons (${n})`);
  for (let i = 0; i < n; i++) {
    assert.equal(await chips.nth(i).getAttribute('aria-expanded'), 'false');
    assert.equal(await chips.nth(i).getAttribute('aria-controls'), null, 'no chip names a panel that does not exist yet');
  }
  assert.equal(await page.locator(`${FW} .mh-hint`).count(), 1, 'the strip says its figures open');
  assert.equal(historyRequests.length, 0, 'opening the popup fetches no history');
  pass(`${n} chips are history buttons; nothing fetched until one is pressed`);

  // 2) Market cap: one panel, the ranges the series fills, 5Y by default, a drawn line.
  await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).click();
  const panel = page.locator(`${FW} .mh-panel`);
  await panel.locator('[data-chart-line]').waitFor({ timeout: 8000 });
  assert.equal(await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).getAttribute('aria-controls'), await panel.getAttribute('id'), 'the open chip names its panel');
  const ranges = await panel.locator('[data-mh-range]').allInnerTexts();
  assert.deepEqual(ranges, expected('marketCapCr'), 'exactly the ranges the series fills');
  assert.ok(!ranges.includes('10Y'), 'an eight-year record never offers 10Y');
  assert.equal(await panel.locator('[data-mh-range][aria-pressed="true"]').innerText(), '5Y');
  assert.match(await panel.locator('.mh-stat').innerText(), /₹[\d,]+ Cr[\s\S]*over 5Y/);
  assert.match(await panel.locator('.mh-tag').innerText(), /derived/i);
  assert.match(await panel.locator('.mh-note').innerText(), /Profit for EPS ÷ EPS/);
  assert.ok(historyRequests.includes('/data/metric-history/index.json') && historyRequests.includes(`/data/metric-history/${shardOf(X.ticker)}.json`), 'the index and the one shard were read');
  assert.equal(historyRequests.filter((p) => !p.endsWith('index.json')).length, 1, 'only the company\'s own shard');
  pass(`Market cap opens a labelled chart with ranges ${ranges.join('/')}, 5Y first`);

  // 3) A range switch redraws, and the tooltip names the week and the value.
  const d5 = await panel.locator('[data-chart-line]').getAttribute('d');
  await panel.locator('[data-mh-range="1Y"]').click();
  assert.equal(await panel.locator('[data-mh-range][aria-pressed="true"]').innerText(), '1Y');
  assert.notEqual(await panel.locator('[data-chart-line]').getAttribute('d'), d5, 'the line is redrawn for 1Y');
  assert.match(await panel.locator('.mh-stat').innerText(), /over 1Y/);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.mhRange), '1Y', 'focus stays on the pressed range');
  const box = await panel.locator('[data-chart-canvas]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.waitForTimeout(150);
  assert.match(await panel.locator('[data-chart-tip]').innerText(), /Week of[\s\S]*₹[\d,]+ Cr/);
  pass('a range switch redraws the line; the tooltip names the week and the value');

  // 4) P/E: Screener's own figure, and the gap in the record breaks the line.
  await page.locator(`${FW} button[data-mh-metric="pe"]`).click();
  await panel.locator('[data-chart-line]').waitFor();
  assert.equal(await page.locator(`${FW} .mh-panel`).count(), 1, 'one panel per strip — the chip switches it');
  assert.equal(await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).getAttribute('aria-expanded'), 'false');
  assert.match(await panel.locator('.mh-tag').innerText(), /screener/i);
  const peD = await panel.locator('[data-chart-line]').getAttribute('d');
  assert.ok((peD.match(/M/g) || []).length >= 2, 'the four-month gap in the P/E record splits the line');
  pass('P/E is reproduced and its gap is drawn as a gap');

  // 5) ROCE: this record has no ratios row → said in words, nothing drawn. ROE: derived, annual.
  await page.locator(`${FW} button[data-mh-metric="roce"]`).click();
  await panel.locator('.mh-empty').waitFor();
  assert.match(await panel.locator('.mh-empty').innerText(), /No history captured for this metric\. Screener prints no annual ROCE/);
  assert.equal(await panel.locator('svg').count(), 0, 'nothing drawn for a metric without history');
  await page.locator(`${FW} button[data-mh-metric="roe"]`).click();
  await panel.locator('[data-chart-line]').waitFor();
  const roeRanges = await panel.locator('[data-mh-range]').allInnerTexts();
  assert.deepEqual(roeRanges, expected('roe'));
  assert.ok(!roeRanges.includes('1Y'), 'an annual series never offers 1Y');
  assert.ok(await panel.locator('[data-chart-dot]').count() >= 5, 'an annual series draws a dot per year');
  assert.match(await panel.locator('.mh-stat').innerText(), /Year to Mar 2026/);
  pass('ROCE says why it has no history; ROE is derived, annual, dotted, no 1Y');

  // 6) Escape closes the panel — not the popup — and focus returns to the chip; Enter toggles.
  await page.locator(`${FW} button[data-mh-metric="roe"]`).focus();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator(`${FW} .mh-panel`).count(), 0, 'Escape closed the panel');
  assert.equal(await page.locator('#modal-overlay.hidden').count(), 0, 'the popup is still open');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.mhMetric), 'roe', 'focus is back on the chip');
  await page.keyboard.press('Enter');
  await page.locator(`${FW} .mh-panel [data-chart-line]`).waitFor();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(`${FW} .mh-panel`).count(), 0, 'Enter on the open chip closes it');
  await page.locator(`${FW} button[data-mh-metric="pb"]`).click();
  await page.locator(`${FW} .mh-panel [data-mh-close]`).click();
  assert.equal(await page.locator(`${FW} .mh-panel`).count(), 0, 'the × closes it');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.mhMetric), 'pb');
  pass('Escape, Enter and × close the panel and return focus; the popup stays open');

  // 7) The dividend-yield figure also opens its history, with the payout note.
  await page.locator(`${FW} button[data-mh-metric="divYieldPct"]`).click();
  await page.locator(`${FW} .mh-panel [data-chart-line]`).waitFor();
  assert.match(await page.locator(`${FW} .mh-note`).innerText(), /payout/);
  pass('the 5-Minute Idea view\'s strip opens its own history panel');
  await closeModal(page);

  // 8) Not captured: the capture's own reason where it tried, and plainly where it has not.
  await openCompany(page, Y);
  await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).click();
  await page.locator(`${FW} .mh-empty`).waitFor();
  assert.match(await page.locator(`${FW} .mh-empty`).innerText(), /No history captured for this company yet[\s\S]*could not read it: no readable company page/);
  await closeModal(page);
  await openCompany(page, Z);
  await page.locator(`${FW} button[data-mh-metric="pe"]`).click();
  await page.locator(`${FW} .mh-empty`).waitFor();
  assert.match(await page.locator(`${FW} .mh-empty`).innerText(), /has not reached it yet/);
  await closeModal(page);
  pass('a company the capture could not read names the reason; one it has not reached says so');

  // 9) An open dashboard picks up a later capture once the held read is ten minutes old — Y is captured
  //    now, and X's latest read failed (its last good chart stays, said so on the chart).
  yCaptured = true;
  xDegraded = true;
  const before = historyRequests.filter((p) => p.endsWith('index.json')).length;
  await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 11 * 60 * 1000; });
  await openCompany(page, Y);
  await page.locator(`${FW} button[data-mh-metric="marketCapCr"]`).click();
  await page.locator(`${FW} .mh-panel [data-chart-line]`).waitFor({ timeout: 8000 });
  assert.ok(historyRequests.filter((p) => p.endsWith('index.json')).length > before, 'the index was asked again after the reuse window');
  await closeModal(page);
  await openCompany(page, X);
  await page.locator(`${FW} button[data-mh-metric="pe"]`).click();
  await page.locator(`${FW} .mh-panel [data-chart-line]`).waitFor({ timeout: 8000 });
  const warn = await page.locator(`${FW} .mh-panel .mh-warn`).innerText();
  assert.match(warn, /latest read, on .* could not read this company \(company page HTTP 502\); this is the last good capture/);
  assert.match(warn, /could not fetch Screener's price chart, so this is the chart an earlier read captured/);
  await closeModal(page);
  pass('a later capture reaches an open dashboard; a failed or partial read is said on the chart it kept');

  assert.deepEqual(missing, [], `no history request 404s: ${missing.join(' ')}`);
  assert.deepEqual(errors, [], `no page errors: ${errors.join(' | ')}`);
  pass('no history 404s and no page errors');
  await ctx.close();
  yCaptured = false;
  xDegraded = false;

  // 10) Reduced motion: the panel fades without moving.
  const rm = await openPage({ reducedMotion: 'reduce' });
  await openCompany(rm.page, X);
  await rm.page.locator(`${FW} button[data-mh-metric="pe"]`).click();
  await rm.page.locator(`${FW} .mh-panel [data-chart-line]`).waitFor();
  const tp = await rm.page.locator(`${FW} .mh-panel`).evaluate((el) => getComputedStyle(el).transitionProperty);
  assert.ok(!/transform/.test(tp), `reduced motion: no transform transition (${tp})`);
  pass('reduced motion: the panel does not move');
  await rm.ctx.close();

  // 11) The shipped capture, light and dark: a real company's chart.
  useFixture = false;
  const index = existsSync(resolve(root, 'data/metric-history/index.json')) ? JSON.parse(readFileSync(resolve(root, 'data/metric-history/index.json'), 'utf8')) : null;
  const real = index && usable.find((c) => index.companies?.[c.ticker]);
  if (!real) console.log('  SKIP  no client-list company in the shipped capture yet');
  else {
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark']) {
      const s = await openPage({ colorScheme: scheme });
      await openCompany(s.page, real);
      for (const key of ['marketCapCr', 'roce']) {
        await s.page.locator(`${FW} button[data-mh-metric="${key}"]`).click();
        await s.page.locator(`${FW} .mh-panel`).locator('[data-chart-line], .mh-empty').first().waitFor({ timeout: 8000 });
        await s.page.waitForTimeout(300);
        if (SHOTS) {
          await s.page.locator(`${FW} .mh-panel`).scrollIntoViewIfNeeded();
          await s.page.locator('#modal-container').screenshot({ path: join(SHOTS, `metric-history-${real.ticker}-${key}-${scheme}.png`) });
        }
      }
      assert.deepEqual(s.errors, [], `no page errors (${scheme})`);
      assert.deepEqual(s.missing, [], `no history 404s (${scheme})`);
      await s.ctx.close();
    }
    pass(`the shipped capture draws ${real.name}'s history in light and dark${SHOTS ? ` (screenshots in ${SHOTS})` : ''}`);
  }
} catch (e) {
  failed = 1;
  console.error('  FAIL  ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-metric-history-ui: FAILED' : '\nverify-metric-history-ui: OK');
process.exit(failed);
