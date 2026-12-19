#!/usr/bin/env node
// verify-framework-idea-view-ui.mjs — the 5-Minute Idea one-pager in a real browser. GLOW-OWNED.
// Serves public/ with /api/* stubbed and a SAVED report for TRAVELFOOD on /api/framework-idea (the old
// bullet shape, as reports already stored are), opens the Framework tab's company popup and checks the
// panel the reader sees: two boxes side by side (stacked when narrow), green and rose, quiet numbered
// sources, no "[Dashboard: …]"/"[KPI: …]" brackets, the quick read as the same one-pager, a streamed
// report that does not rebuild what it already drew, the fallback renderer, model text that cannot
// become markup — light and dark, zero console errors. No egress, no AI call.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const REPORT = readFileSync(resolve('scripts/fixtures/five-minute-idea/travelfood-legacy.md'), 'utf8');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('cache-control', 'no-cache');
  if (url.pathname === '/api/framework-idea') {
    res.setHeader('content-type', 'application/json');
    const idea = url.searchParams.get('ticker') === 'TRAVELFOOD' ? { ticker: 'TRAVELFOOD', text: REPORT, generatedAt: '2026-11-24T10:00:00.000Z' } : null;
    res.end(JSON.stringify({ ok: true, idea }));
    return;
  }
  if (url.pathname.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  // The committed 5-Minute Idea archive (data/framework-ideas/) holds reports for some companies, and a
  // company with one shows the saved report rather than the quick read (by design). Step 5 opens a
  // company with NO saved report to exercise the quick-read/Generate path, but the top-ranked non-TRAVELFOOD
  // row is often an archived one. Serve an EMPTY archive index so only TRAVELFOOD (via the /api stub above)
  // has a saved report, keeping which row ranks first from deciding the branch.
  if (url.pathname === '/data/framework-ideas/index.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ideas":{}}'); return; }
  try {
    const file = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad path');
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const pass = (m) => console.log('  PASS ', m);
const ROW = '[data-table-scroll] tbody tr:not([aria-hidden="true"])';

// `avoid` skips a row by its key: the table opens ranked by the Framework, so which company comes
// first depends on the day's scores and must not decide which branch a check exercises.
async function openIdea({ colorScheme = 'light', width = 1440, search = 'Travel Food', avoid = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  await page.locator('.fnl-grid').waitFor({ timeout: 30000 });
  await page.locator(ROW).first().waitFor({ timeout: 30000 });
  if (search) {
    await page.locator('[data-table-search]').first().fill(search);
    await page.waitForTimeout(500);
  }
  await page.locator(avoid ? `${ROW}:not([data-row-key="${avoid}"])` : ROW).first().click();
  await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  await page.click('[data-fwd-view="idea"]');
  return { ctx, page, errors };
}

// Layout position, not the painted box: the boxes slide in by a few pixels, and a transform moves the
// bounding box while the entrance runs.
const layout = (page, sel) => page.locator(sel).evaluate((e) => ({ x: e.offsetLeft, y: e.offsetTop, width: e.offsetWidth, height: e.offsetHeight }));
const rgb = (s) => (String(s).match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
let failed = 0;
try {
  // 1) A saved report draws as the one-pager — two boxes side by side, green beside rose.
  {
    const { ctx, page, errors } = await openIdea();
    await page.locator('.fwd-report-out .fwi-sheet').waitFor({ timeout: 8000 });
    assert.ok(await page.locator('[data-fwd-quick]').isHidden(), 'the quick read steps aside for the saved report');
    const like = await layout(page, '.fwd-report-out .fwi-like');
    const dislike = await layout(page, '.fwd-report-out .fwi-dislike');
    assert.ok(Math.abs(like.y - dislike.y) < 2 && like.x < dislike.x, 'What we like sits beside What we don\'t like');
    const [lr, lg] = rgb(await page.locator('.fwd-report-out .fwi-like').evaluate((e) => getComputedStyle(e).backgroundColor));
    const [dr, dg] = rgb(await page.locator('.fwd-report-out .fwi-dislike').evaluate((e) => getComputedStyle(e).backgroundColor));
    assert.ok(lg > lr && dr > dg, `green pastel beside rose pastel (like ${lr},${lg} · dislike ${dr},${dg})`);
    assert.equal(await page.locator('.fwd-report-out .fwi-like .fwi-theme-title').count(), 3, 'three themed points on the like side');
    assert.equal(await page.locator('.fwd-report-out .fwi-call').textContent(), 'Watch', 'the verdict word leads the sheet');
    assert.match(await page.locator('.fwd-report-out .fwi-call').getAttribute('data-fwi-call'), /^watch$/);
    pass('a saved report: verdict, then two themed boxes side by side, green and rose');

    const panel = await page.locator('[data-fwd-panel="idea"]').innerText();
    assert.ok(!/\[Dashboard:|\[KPI:/.test(panel), 'no citation or KPI bracket in the prose');
    assert.ok(!/dated 2026-/.test(panel), 'no "dated …" fragments mid-sentence');
    assert.equal(await page.locator('.fwd-idea .fwi-sources').count(), 1, 'one sources list');
    assert.equal(await page.locator('[data-fwd-sources-end] .fwi-sources li').count(), 3, 'each source listed once, at the end of the view');
    assert.ok(await page.evaluate(() => { const idea = document.querySelector('.fwd-idea'); const end = idea?.querySelector('[data-fwd-sources-end]'); const kpis = idea?.querySelector('[data-fwd-kpis]'); return !!end && (!kpis || !!(kpis.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'sources come after Company KPIs');
    assert.equal(await page.locator('.fwd-report-out .fwi-ref').count(), 5, 'a numbered marker where each citation was');
    const marker = page.locator('.fwd-report-out .fwi-ref a').first();
    assert.ok(await marker.getAttribute('aria-label'), 'a marker names its source for a screen reader');
    assert.ok((await page.locator('[data-fwd-sources-end] .fwi-sources a').count()) >= 1, 'sources that can be opened are links');
    assert.equal(await page.locator('.fwd-report-out .fwi-kpi').count(), 5, 'KPI brackets become quiet tags');
    assert.equal(await page.locator('.fwd-report-out .fwi-tile').count(), 3, 'key financials as tiles');
    assert.equal(await page.locator('.fwd-report-out .fwi-watch li').count(), 2, 'a What to watch box');
    pass('sources are quiet numbered markers with one list; KPI tags, figure tiles and a watch box');

    // The PDF carries the broker table when the view has one, and the sources still close it; the
    // printed page is white, not the beige page colour (17 Dec 2026, Astra Microwave for a client).
    await page.evaluate(() => { window.print = () => {}; });
    await page.locator('[data-fwd-pdf]').first().click();
    await page.waitForSelector('#fwi-print', { state: 'attached' });
    const printed = await page.evaluate(() => {
      const root = document.querySelector('#fwi-print');
      const kids = [...root.children].map((el) => el.className.split(' ')[0]);
      return { kids, viewHasStreet: !!document.querySelector('.fwd-idea .fwd-street table'),
        printedRows: root.querySelectorAll('.fwd-street tbody tr').length,
        viewRows: document.querySelectorAll('.fwd-idea .fwd-street tbody tr').length };
    });
    assert.equal(printed.kids.at(-1), 'fwi-print-foot', 'the footer closes the PDF');
    assert.equal(printed.kids.at(-2), 'fwi-sources', 'the sources come last, before the footer');
    if (printed.viewHasStreet) {
      assert.ok(printed.kids.indexOf('fwd-street') > 0 && printed.kids.indexOf('fwd-street') < printed.kids.indexOf('fwi-sources'), 'the broker table is printed before the sources');
      assert.equal(printed.printedRows, printed.viewRows, 'every broker row on screen is printed');
    } else assert.ok(!printed.kids.includes('fwd-street'), 'no empty broker section in the PDF');
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)', 'the printed page is white');
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); });
    pass(`the PDF ends with ${printed.viewHasStreet ? 'the broker table, then ' : ''}the sources, on a white page`);

    // 2) A streamed report keeps what it already drew; a non one-pager falls back; model text stays text.
    const s = await page.evaluate(async (report) => {
      const v = await import('/js/ui/framework-idea-view.js');
      const out = document.createElement('div');
      document.body.appendChild(out);
      const cut = report.indexOf('## What we don');
      v.renderIdeaReport(out, report.slice(0, cut + 40), { streaming: true });
      const firstTitle = out.querySelector('.fwi-like .fwi-theme-title');
      const busy = out.firstElementChild.getAttribute('aria-busy');
      v.renderIdeaReport(out, report.slice(0, cut + 400), { streaming: true });
      v.renderIdeaReport(out, report, { streaming: false });
      const kept = out.querySelector('.fwi-like .fwi-theme-title') === firstTitle;
      const done = out.firstElementChild.getAttribute('aria-busy');
      const fb = document.createElement('div');
      const how = v.renderIdeaReport(fb, 'Travel Food runs airport outlets.\n\n## Summary\n- 518 outlets', {});
      const evil = document.createElement('div');
      v.renderIdeaReport(evil, 'VERDICT: Buy — <img src=x onerror="window.__pwned=1">\n## What we like\n- **<script>window.__pwned=2</script>** — x [Dashboard: <b>y</b>]\n## What we don\'t like\n- **z** — [a](javascript:alert(1))', { resolve: () => ({ href: 'javascript:alert(1)' }) });
      document.body.appendChild(evil);
      await new Promise((r) => setTimeout(r, 50));
      out.remove(); evil.remove();
      return { kept, busy, done, how, legacy: !!fb.querySelector('.fwi-legacy .research-answer-heading'), tags: evil.querySelectorAll('img,script,b').length, hrefs: [...evil.querySelectorAll('a')].map((a) => a.getAttribute('href')), pwned: window.__pwned || 0, text: evil.textContent.includes('<img src=x') };
    }, REPORT);
    assert.equal(s.busy, 'true');
    assert.equal(s.done, 'false');
    assert.ok(s.kept, 'a streamed report patches in place — the drawn theme title is the same node');
    assert.equal(s.how, 'fallback');
    assert.ok(s.legacy, 'a report that is not a one-pager goes through the research renderer');
    assert.equal(s.tags, 0, 'no model text became an element');
    assert.deepEqual(s.hrefs, [], 'no unsafe link was emitted');
    assert.equal(s.pwned, 0, 'nothing ran');
    assert.ok(s.text, 'the model text is shown as text');
    pass('streaming patches in place; fallback renderer; model text never becomes markup');
    assert.deepEqual(errors, [], `no console errors: ${errors.join(' | ')}`);
    pass('no console errors (light)');
    await ctx.close();
  }

  // 3) Dark theme keeps the two surfaces distinct and dark.
  {
    const { ctx, page, errors } = await openIdea({ colorScheme: 'dark' });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.locator('.fwd-report-out .fwi-sheet').waitFor({ timeout: 8000 });
    const lum = async (sel) => { const [r, g, b] = rgb(await page.locator(sel).evaluate((e) => getComputedStyle(e).backgroundColor)); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
    const l = await lum('.fwd-report-out .fwi-like');
    const d = await lum('.fwd-report-out .fwi-dislike');
    assert.ok(l < 0.35 && d < 0.35, `both boxes are dark surfaces in dark mode (${l.toFixed(2)}, ${d.toFixed(2)})`);
    const ink = rgb(await page.locator('.fwd-report-out .fwi-like .fwi-theme-title').first().evaluate((e) => getComputedStyle(e).color));
    assert.ok(ink[0] > 180, 'theme titles are light ink in dark mode');
    assert.deepEqual(errors, [], `no console errors: ${errors.join(' | ')}`);
    pass('dark theme: tinted dark surfaces, light ink, no console errors');
    await ctx.close();
  }

  // 4) Narrow: the boxes stack.
  {
    const { ctx, page, errors } = await openIdea({ width: 420 });
    await page.locator('.fwd-report-out .fwi-sheet').waitFor({ timeout: 8000 });
    const like = await layout(page, '.fwd-report-out .fwi-like');
    const dislike = await layout(page, '.fwd-report-out .fwi-dislike');
    assert.ok(dislike.y >= like.y + like.height - 1 && Math.abs(like.x - dislike.x) < 2, 'the boxes stack on a narrow screen');
    const overflow = await page.locator('.fwd-body').evaluate((e) => e.scrollWidth - e.clientWidth);
    assert.ok(overflow <= 1, `no sideways scroll in the panel (${overflow}px)`);
    assert.deepEqual(errors, [], `no console errors: ${errors.join(' | ')}`);
    pass('narrow: the two boxes stack with no sideways scroll');
    await ctx.close();
  }

  // 5) A company with no saved report: Generate is offered and NO placeholder is shown (F3, client call
  //    Dec 2026). The quick read is still built as the same one-pager, held back as the fallback.
  {
    // Any company but TRAVELFOOD, the one the stub holds a saved report for.
    const { ctx, page, errors } = await openIdea({ search: null, avoid: 'TRAVELFOOD' });
    await page.waitForTimeout(400);
    assert.ok(await page.locator('[data-fwd-quick]').isHidden(), 'no placeholder quick read before a report is generated');
    assert.equal(await page.locator('[data-fwd-quick] .fwi-sheet-quick').count(), 1, 'the fallback quick read is built as the one-pager');
    assert.equal(await page.locator('[data-fwd-quick] .fwi-box').count(), 2, 'with both boxes');
    assert.ok(await page.locator('[data-fwd-report] [data-fwd-run]').isVisible(), 'Generate report is offered');
    assert.equal(await page.locator('.fwd-report-out .fwi-sheet').count(), 0, 'no report is drawn for a company without one');
    assert.deepEqual(errors, [], `no console errors: ${errors.join(' | ')}`);
    pass('no saved report: no placeholder, Generate offered, fallback quick read held back');
    await ctx.close();
  }
} catch (e) {
  failed = 1;
  console.error('  FAIL  ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-framework-idea-view-ui: FAILED' : '\nverify-framework-idea-view-ui: OK');
process.exit(failed);
