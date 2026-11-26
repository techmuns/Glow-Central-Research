// verify-funnel-ui.mjs — the Screening Funnel, driven in a real browser against the committed site.
//
// Asserts the two-pane funnel renders, the stages narrow, the table opens best-first on the Framework
// with the company column pinned, the panel folds into a remembered rail, clicking a stage filters the table, a live
// threshold edit moves the counts without a reload, Match ANY loosens the quantitative cut, and the
// page runs with no uncaught error. Serves public/ itself and stubs /api/ so it boots offline.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  res.setHeader('cache-control', 'no-cache');
  if (path.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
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
const count = (page, id) => page.evaluate((i) => Number(document.querySelector(`[data-fnl-count="${i}"]`)?.textContent || '0'), id);

let failed = 0;
try {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  await page.locator('.fnl-grid').waitFor({ timeout: 30000 });
  await page.locator('.fnl-stg').first().waitFor();
  await page.waitForTimeout(1500);

  // 1) Six stages, and the funnel narrows.
  const bars = await page.locator('.fnl-stg').count();
  assert.equal(bars, 6, 'six funnel stages');
  const universe = await count(page, 'universe');
  const mcap = await count(page, 'marketCap');
  const quant = await count(page, 'quant');
  assert.ok(universe > 200, `universe populated (${universe})`);
  assert.ok(mcap > 0 && mcap < universe, `market cap narrows (${universe} -> ${mcap})`);
  assert.ok(quant > 0 && quant <= mcap, `quantitative narrows (${mcap} -> ${quant})`);
  pass(`funnel narrows ${universe} -> ${mcap} -> ${quant}`);

  // 2) The table shows the selected stage's companies.
  const rows = await page.locator('.fnl-right tbody tr:not([aria-hidden="true"])').count();
  assert.ok(rows > 0, 'table has rows');
  pass(`table shows ${rows} rows`);

  // 2b) The table opens best-first on the Framework: it is the first column after the company, it
  //     carries the sort arrow, and the scores down the first rows never rise.
  const top = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('.fnl-right thead th')].map((t) => t.textContent.trim());
    const scores = [...document.querySelectorAll('.fnl-right tbody tr.row-line')].slice(0, 25)
      .map((tr) => tr.querySelector('.fnl-score-num')?.textContent.trim() || '')
      .map((t) => (/^\d+/.test(t) ? Number(t.match(/^\d+/)[0]) : -1));
    return { heads, scores };
  });
  assert.match(top.heads[1] || '', /^Framework\s*▾$/, `Framework is the first data column and the active sort (${top.heads.slice(0, 3).join(' | ')})`);
  assert.ok(top.scores.length > 0 && top.scores.every((s, i) => i === 0 || s <= top.scores[i - 1]), `Framework scores descend (${top.scores.join(',')})`);
  pass(`default sort is Framework, best first (${top.scores.slice(0, 5).join(', ')}…)`);

  // 2c) The company column stays pinned while the figures scroll sideways.
  const pinned = await page.evaluate(() => {
    const sc = document.querySelector('.fnl-right [data-table-scroll]');
    sc.scrollLeft = sc.scrollWidth;
    const td = document.querySelector('.fnl-right tbody tr.row-line td:has(> [data-record-identity])');
    const gap = Math.abs(td.getBoundingClientRect().left - sc.getBoundingClientRect().left);
    const moved = sc.scrollLeft;
    sc.scrollLeft = 0;
    return { gap, moved };
  });
  assert.ok(pinned.gap < 2, `the company column stays at the scroller's left edge (off by ${pinned.gap}px after ${pinned.moved}px of scroll)`);
  pass('company column pinned while scrolling sideways');

  // 2c') Shading is a position in the selected STAGE, and says so: a shaded cell names the stage and
  //      its basis, and searching for that company keeps the same shade and the same sentence.
  const shaded = await page.evaluate(() => {
    const span = document.querySelector('.fnl-right tbody tr.row-line .fnl-v-top');
    const tr = span?.closest('tr');
    return span ? { name: tr.querySelector('[data-record-name]')?.textContent.trim(), key: tr.dataset.rowKey, title: span.getAttribute('title') } : null;
  });
  assert.ok(shaded, 'at least one figure is shaded as top fifth');
  assert.match(shaded.title, /top fifth of the \d+ companies with a figure at the Valuation stage/, `a shaded cell names its basis (${shaded.title})`);
  await page.fill('.fnl-right [data-table-search]', shaded.name);
  await page.waitForTimeout(400);
  const afterSearch = await page.evaluate(({ key, title }) => {
    const tr = document.querySelector(`.fnl-right tbody tr.row-line[data-row-key="${CSS.escape(key)}"]`);
    return !!tr && [...tr.querySelectorAll('.fnl-v-top')].some((s) => s.getAttribute('title') === title);
  }, shaded);
  assert.ok(afterSearch, 'a searched company keeps its stage-relative shade and title');
  await page.fill('.fnl-right [data-table-search]', '');
  await page.waitForTimeout(400);
  pass(`shading is stage-relative and survives a search (${shaded.name})`);

  // 2d) The funnel folds into a rail: the table widens, the rail keeps a pip per stage that still
  //     switches the list, the choice survives a reload, and unfolding brings the panel back.
  const wideBefore = await page.evaluate(() => document.querySelector('.fnl-right').getBoundingClientRect().width);
  await page.click('.fnl-lefthead [data-fnl-collapse]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.fnl-left-rail .fnl-pip').count(), 6, 'the folded rail shows one pip per stage');
  const wideAfter = await page.evaluate(() => document.querySelector('.fnl-right').getBoundingClientRect().width);
  assert.ok(wideAfter > wideBefore + 200, `folding widens the table (${Math.round(wideBefore)} -> ${Math.round(wideAfter)}px)`);
  assert.equal(await page.locator('.fnl-rail-open').getAttribute('aria-expanded'), 'false', 'the rail control reports the panel as collapsed');
  await page.click('.fnl-pip[data-fnl-stage="marketCap"]');
  await page.waitForTimeout(400);
  assert.equal((await page.locator('.fnl-right-stage').textContent()).trim(), 'Market cap', 'a pip switches the stage while folded');
  assert.equal(await page.locator('.fnl-left-rail').count(), 1, 'switching a stage keeps the panel folded');
  await page.reload();
  await page.locator('.fnl-right tbody tr.row-line').first().waitFor({ timeout: 30000 });
  assert.equal(await page.locator('.fnl-left-rail').count(), 1, 'the fold is remembered across a reload');
  await page.click('.fnl-rail-open');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.fnl-stg').count(), 6, 'unfolding brings the full funnel back');
  await page.click('[data-fnl-stage="valuation"]');
  await page.waitForTimeout(400);
  pass(`fold/unfold: table ${Math.round(wideBefore)} -> ${Math.round(wideAfter)}px, pips switch stages, remembered on reload`);

  // 3) Clicking a stage selects it and shows its editor.
  await page.click('[data-fnl-stage="sector"]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.fnl-stg-active .fnl-stg-label').textContent(), 'Sector exclude', 'sector stage active');
  assert.match(await page.locator('.fnl-ed-head h4').first().textContent(), /Exclude sectors/, 'sector editor shown');
  pass('stage click selects the stage and its editor');

  // 4) A live threshold edit moves the quantitative count without a reload.
  await page.click('[data-fnl-stage="quant"]');
  await page.waitForTimeout(400);
  const before = await count(page, 'quant');
  const min = page.locator('.fnl-crit[data-fnl-idx="0"] [data-fnl-field="min"]').first();
  await min.fill('45');
  await page.waitForTimeout(400);
  const after = await count(page, 'quant');
  assert.ok(after < before, `raising a threshold shrinks the cut (${before} -> ${after})`);
  pass(`live threshold edit: quant ${before} -> ${after}`);

  // 5) The quant stage's own AND/OR control: "any" is looser than "all".
  await page.click('.fnl-editor [data-fnl-match="quant:any"]');
  await page.waitForTimeout(400);
  const anyCount = await count(page, 'quant');
  assert.ok(anyCount >= after, `per-stage "any" loosens the quant cut (${after} -> ${anyCount})`);
  assert.equal(await page.locator('.fnl-editor [data-fnl-match="quant:any"]').getAttribute('aria-pressed'), 'true', 'the chosen mode is marked pressed');
  pass(`per-stage AND/OR: quant "any" loosens to ${anyCount}`);

  // 6) A row opens the deep-dive drill with the Framework | 5-Minute Idea toggle; the Idea view
  //    carries the detailed-report block and the instant quick read; Generate falls back gracefully
  //    when the AI writer is not configured (the /api stub here), keeping the quick read.
  await page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  assert.equal(await page.locator('.fwd-switch [data-fwd-view]').count(), 2, 'the drill has a two-way view toggle');
  await page.click('[data-fwd-view="idea"]');
  await page.waitForTimeout(300);
  assert.ok(await page.locator('[data-fwd-report] [data-fwd-run]').isVisible(), 'the 5-Minute Idea view offers a Generate report button');
  assert.ok(!(await page.locator('[data-fwd-quick]').getAttribute('hidden')), 'the instant quick read is shown before any report');
  await page.click('[data-fwd-run]');
  await page.waitForTimeout(1200);
  assert.ok(!(await page.locator('[data-fwd-quick]').getAttribute('hidden')), 'an unconfigured AI writer keeps the quick read visible');
  assert.match(await page.locator('[data-fwd-report-out]').textContent(), /switched on|Could/i, 'the report block degrades to an honest message');
  await page.keyboard.press('Escape');
  pass('drill toggle: Framework | 5-Minute Idea with the report block and a graceful fallback');

  // 6b) The drill's emphasis, on a company the AI has read: every criterion and the gate carry the
  //     tone of their own score (the dot and the section agree), the scorecard mirrors the sections
  //     one for one, a coloured number chip names the rule that coloured it, and a scorecard chip
  //     moves focus to its section. Structural, so a re-answered company cannot make it flaky.
  const answered = Object.values(JSON.parse(readFileSync(resolve(root, 'data/framework-answers.json'), 'utf8')).companies || {})
    .filter((c) => c.ticker && Object.keys(c.answers || {}).length >= 5).map((c) => c.ticker);
  await page.waitForTimeout(300);
  await page.click('[data-fnl-stage="universe"]');
  await page.waitForTimeout(400);
  let opened = null;
  for (const ticker of answered.slice(0, 12)) {
    await page.locator('.fnl-right [data-table-search]').first().fill(ticker);
    await page.waitForTimeout(400);
    const row = page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first();
    if (!(await row.count()) || !(await row.innerText()).includes(ticker)) continue;
    await row.click();
    await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
    if (await page.locator('.fwd-scorecard').count()) { opened = ticker; break; }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  assert.ok(opened, 'an AI-read company opens a drill with a scorecard');
  const drill = await page.evaluate(() => {
    const dotTone = (d) => (!d ? null : d.classList.contains('fwd-dot-2') ? 'positive' : d.classList.contains('fwd-dot-1') ? 'caution' : d.classList.contains('fwd-dot-0') ? 'negative' : 'na');
    const sections = [...document.querySelectorAll('.fwd [data-fwd-crit]')].map((s) => ({ key: s.dataset.fwdCrit, tone: s.dataset.tone, dot: dotTone(s.querySelector('.fwd-crit-head .fwd-dot')) }));
    const chips = [...document.querySelectorAll('.fwd-scorecard [data-fwd-jump]')].map((c) => ({ key: c.dataset.fwdJump, tone: c.dataset.tone }));
    const fchips = [...document.querySelectorAll('[data-fwd-panel="framework"] .fwd-fchip[data-tone]')].map((c) => ({ tone: c.dataset.tone, title: c.title }));
    return { sections, chips, fchips };
  });
  assert.ok(drill.sections.length >= 6, `every criterion plus the gate is a section (${drill.sections.length})`);
  for (const s of drill.sections) {
    assert.ok(['positive', 'caution', 'negative', 'na'].includes(s.tone), `${s.key} carries a tone`);
    if (s.key !== 'governance') assert.equal(s.tone, s.dot, `${s.key}: the section's colour is its score's colour`);
  }
  assert.deepEqual(drill.chips, drill.sections.map(({ key, tone }) => ({ key, tone })), 'the scorecard mirrors the sections, in order and in colour');
  for (const f of drill.fchips) assert.match(f.title, /quick read — /, 'a coloured number names its rule');
  await page.locator('.fwd-scorecard [data-fwd-jump="governance"]').click();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.fwdCrit), 'governance', 'a scorecard chip moves focus to its section');
  await page.keyboard.press('Escape');
  pass(`drill emphasis (${opened}): ${drill.sections.length} toned sections, a matching scorecard, ${drill.fchips.length} rule-named number chips`);

  // 7) The header's Scope and Holding bar stays on Framework. It used to be hidden here (the tab is
  //    scope-independent), so the whole bar jumped every time the reader opened Framework. It must be
  //    visible, the header must be the same height as on a scoped tab, and a scope click must keep it.
  const headerOn = (p) => p.evaluate(() => {
    const el = document.querySelector('[data-scope-controls]');
    return { visible: !!el && !el.hidden && !!el.offsetParent, height: Math.round(document.querySelector('[data-app-header]').getBoundingClientRect().height) };
  });
  const onFramework = await headerOn(page);
  assert.ok(onFramework.visible, 'the Scope and Holding bar is visible on Framework');
  assert.ok(await page.locator('[data-holding-controls]').isVisible(), 'the Holding select is visible on Framework');
  await page.locator('[data-scope-controls] [data-value="portfolio"]').click();
  await page.waitForURL(/#\/research\/funnel\?scope=portfolio/);
  await page.locator('.fnl-grid').waitFor();
  assert.ok((await headerOn(page)).visible, 'a scope click keeps the bar on Framework');
  await page.goto(`${origin}/#/research/ai-alerts?scope=universe`);
  await page.locator('[data-scope-controls]').waitFor();
  const onAlerts = await headerOn(page);
  assert.equal(onFramework.height, onAlerts.height, `the header does not jump between Framework and Alerts (${onFramework.height} vs ${onAlerts.height}px)`);
  pass(`the scope bar stays on Framework (header ${onFramework.height}px on both tabs)`);

  // 8) No uncaught errors.
  assert.deepEqual(errors, [], `no page errors: ${errors.join(' | ')}`);
  pass('no uncaught errors');
} catch (e) {
  failed = 1;
  console.error('  FAIL  ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-funnel-ui: FAILED' : '\nverify-funnel-ui: OK');
process.exit(failed);
