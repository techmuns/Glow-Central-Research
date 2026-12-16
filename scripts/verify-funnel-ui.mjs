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
// J1: a real shared saved-frameworks store behind /api/saved-frameworks (in memory), so the suite can
// show a save made in one browser reaching another.
const { SavedFrameworksStore } = await import('../worker/saved-frameworks-store.mjs');
const { handleSavedFrameworks } = await import('../worker/saved-frameworks.mjs');
let sfSlowMs = 0;
const { DatabaseSync } = await import('node:sqlite');
const sfDb = new DatabaseSync(':memory:');
const sfStore = new SavedFrameworksStore({
  sql: { exec: (sql, ...args) => { const rows = sfDb.prepare(sql).all(...args); return { toArray: () => rows }; } },
  transactionSync: (fn) => { sfDb.exec('BEGIN'); try { const out = fn(); sfDb.exec('COMMIT'); return out; } catch (e) { sfDb.exec('ROLLBACK'); throw e; } },
});
const sfEnv = { CAPTURE_REGISTRY: { getByName: () => ({ savedFrameworksSnapshot: () => sfStore.snapshot(), savedFrameworksApply: (i) => sfStore.apply(i) }) },
  SHARED_WATCHLIST_LIMITER: { limit: async () => ({ success: true }) } };
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };

// Step 8 switches the AI writer on and streams a long 5-Minute Idea slowly, a chunk at a time, so
// the drill can be scrolled while text is still arriving.
let streamResearch = false;
const STREAM_END = 'Last watch item: whether the new outlets ramp on schedule.';
const streamBullets = (label, n) => Array.from({ length: n }, (_, i) => `- **${label} ${i + 1}** — margin was ${30 + i}.${n}% against ${20 + i}% a year ago, which matters for operating leverage as new outlets ramp. [KPI: Operating margin]`).join('\n');
const STREAM_REPORT = `VERDICT: Watch — a deliberately long streamed report.\n\n## What we like\n${streamBullets('Strength', 8)}\n\n## What we don't like\n${streamBullets('Concern', 8)}\n\n## Key financials\n| Metric | Value |\n| --- | --- |\n| EBITDA margin | 37.1% |\n| Outlets | 518 |\n\n## What to watch\n${streamBullets('Watch', 4)}\n- ${STREAM_END}`;
const STREAM_CHUNK = 48, STREAM_DELAY_MS = 110;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// Step 10 swaps the DCF dashboard copy while a page stays open: the served body and its ETag change, and
// the open table must pick the new figure up without a reload.
let dcfOverride = null;
let dcfFail = false;
let lastResearchBody = '';   // the 5-Minute Idea writer's request, for step 9's KPI check   // HEAD answers with a new ETag but the body read fails (step 10)

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  res.setHeader('cache-control', 'no-cache');
  if (streamResearch && path === '/api/research') {
    if (req.method !== 'POST') { req.resume(); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"configured":true}'); return; }
    const chunks = []; for await (const c of req) chunks.push(c);
    lastResearchBody = Buffer.concat(chunks).toString('utf8');
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    for (let i = 0; i < STREAM_REPORT.length && !res.destroyed; i += STREAM_CHUNK) {
      res.write(`${JSON.stringify({ type: 'text', text: STREAM_REPORT.slice(i, i + STREAM_CHUNK) })}\n`);
      await sleep(STREAM_DELAY_MS);
    }
    res.end(`${JSON.stringify({ type: 'done' })}\n`);
    return;
  }
  if (path === '/api/saved-frameworks') {
    const chunks = []; for await (const c of req) chunks.push(c);
    if (req.method === 'POST' && sfSlowMs) await sleep(sfSlowMs);
    const host = `http://${req.headers.host}`;
    const reply = await handleSavedFrameworks(new Request(host + req.url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), sfEnv);
    res.writeHead(reply.status, Object.fromEntries(reply.headers)); res.end(Buffer.from(await reply.arrayBuffer())); return;
  }
  if (path.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  // The committed 5-Minute Idea archive (data/framework-ideas/) grows as the desk generates reports, and
  // a company that has one shows a "Regenerate" button rather than "Generate" (ui/framework-idea-report.js,
  // by design). Step 6 exercises the Generate path, so serve an EMPTY archive index — then no company
  // resolves to a saved copy and the report block reaches Generate deterministically, whatever is committed.
  if (path === '/data/dcf-dash.json') {
    if (dcfFail) { res.setHeader('etag', '"dcf-broken"'); if (req.method === 'HEAD') { res.end(); return; } res.writeHead(500); res.end(); return; }
    res.setHeader('etag', dcfOverride ? '"dcf-v2"' : '"dcf-v1"');
    if (dcfOverride) { res.setHeader('content-type', 'application/json'); res.end(req.method === 'HEAD' ? undefined : dcfOverride); return; }
  }
  if (path === '/data/framework-ideas/index.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ideas":{}}'); return; }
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

  // 3b) Sector exclude is alphabetical and searchable (client ask). The list reads A→Z, a search hides
  //     the rows that do not match in place (no repaint), and clearing it restores every sector.
  const sectorsAZ = await page.evaluate(() => [...document.querySelectorAll('[data-fnl-sector-list] .fnl-sector span')].map((s) => s.textContent.trim()));
  assert.ok(sectorsAZ.length > 5, `sector list populated (${sectorsAZ.length})`);
  assert.deepEqual(sectorsAZ, [...sectorsAZ].sort((a, b) => a.localeCompare(b)), 'sectors are listed alphabetically');
  const probe = (sectorsAZ.find((s) => /bank|pharma|soft|auto|chemical|finance/i.test(s)) || sectorsAZ[0]).slice(0, 4);
  await page.fill('[data-fnl-sector-search]', probe);
  await page.waitForTimeout(250);
  const vis = await page.evaluate(() => [...document.querySelectorAll('[data-fnl-sector-list] .fnl-sector')].filter((el) => !el.hidden).length);
  const expected = sectorsAZ.filter((s) => s.toLowerCase().includes(probe.toLowerCase())).length;
  assert.equal(vis, expected, `search "${probe}" shows only matching sectors (${vis}, expected ${expected})`);
  assert.ok(vis > 0 && vis < sectorsAZ.length, `the search actually narrows (${vis} of ${sectorsAZ.length})`);
  await page.fill('[data-fnl-sector-search]', '');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-fnl-sector-list] .fnl-sector')].filter((el) => !el.hidden).length), sectorsAZ.length, 'clearing the search restores every sector');
  pass(`sector exclude: alphabetical + search (${sectorsAZ.length} sectors, "${probe}" → ${vis})`);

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

  // 5b) The Valuation stage offers the DCF upside cut (client ask: a valuation filter to narrow the
  //     list). The metric picker lists it, and enabling "DCF upside ≥ 0" keeps only companies at or
  //     below the model's fair value, so the valuation cut shrinks.
  await page.click('[data-fnl-stage="valuation"]');
  await page.waitForTimeout(400);
  const hasDcf = await page.evaluate(() => [...document.querySelectorAll('.fnl-crit [data-fnl-field="metric"] option')].some((o) => o.value === 'dcfUpsidePct'));
  assert.ok(hasDcf, 'the valuation metric picker offers DCF upside');
  const dcfRowMetric = await page.locator('.fnl-crit[data-fnl-idx="0"] [data-fnl-field="metric"]').inputValue();
  assert.equal(dcfRowMetric, 'dcfUpsidePct', 'the valuation stage leads with the DCF upside criterion');
  const valBefore = await count(page, 'valuation');
  await page.locator('.fnl-crit[data-fnl-idx="0"] [data-fnl-field="enabled"]').check();
  await page.waitForTimeout(400);
  const valAfter = await count(page, 'valuation');
  assert.ok(valAfter < valBefore, `enabling DCF upside ≥ 0 narrows the valuation cut (${valBefore} -> ${valAfter})`);
  await page.locator('.fnl-crit[data-fnl-idx="0"] [data-fnl-field="enabled"]').uncheck();
  await page.waitForTimeout(300);
  pass(`valuation DCF cut: enabling DCF upside ≥ 0 narrows ${valBefore} -> ${valAfter}`);

  // 5c) F1 (client call): the Framework filter offers each criterion with its own minimum score;
  //     unticking two leaves the total out of 6, and "Must be 2" on one narrows the cut.
  await page.click('[data-fnl-stage="qualitative"]');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-fnl-qual-crit]').count(), 5, 'one tick box per Framework criterion');
  await page.locator('[data-fnl-qual-enable]').check(); await page.waitForTimeout(400);
  const qualAll = await count(page, 'qualitative');
  const keys = await page.locator('[data-fnl-qual-crit]').evaluateAll((els) => els.map((e) => e.dataset.fnlQualCrit));
  await page.locator(`[data-fnl-qual-crit="${keys[3]}"]`).uncheck(); await page.waitForTimeout(300);
  await page.locator(`[data-fnl-qual-crit="${keys[4]}"]`).uncheck(); await page.waitForTimeout(300);
  assert.match(await page.locator('.fnl-ed .fnl-range-single').textContent(), /out of 6/, 'the minimum total is out of the ticked criteria');
  assert.ok(await page.locator(`[data-fnl-qual-crit-min="${keys[3]}"]`).isDisabled(), 'an unticked criterion has no minimum');
  await page.locator(`[data-fnl-qual-crit-min="${keys[0]}"]`).selectOption('2'); await page.waitForTimeout(400);
  const qualMin2 = await count(page, 'qualitative');
  assert.ok(qualMin2 <= qualAll, `"Must be 2" on one criterion never widens the cut (${qualAll} -> ${qualMin2})`);
  await page.reload(); await page.waitForTimeout(800);
  await page.click('[data-fnl-stage="qualitative"]'); await page.waitForTimeout(300);
  assert.equal(await page.locator(`[data-fnl-qual-crit-min="${keys[0]}"]`).inputValue(), '2', 'the choice is remembered');
  assert.equal(await page.locator(`[data-fnl-qual-crit="${keys[3]}"]`).isChecked(), false);
  // Put the default back for the rest of the suite.
  for (const k of keys) await page.locator(`[data-fnl-qual-crit="${k}"]`).check().then(() => page.waitForTimeout(150));
  await page.locator(`[data-fnl-qual-crit-min="${keys[0]}"]`).selectOption('0'); await page.waitForTimeout(200);
  await page.locator('[data-fnl-qual-enable]').uncheck(); await page.waitForTimeout(400);
  pass(`F1 per-criterion Framework filter: ${qualAll} -> ${qualMin2} with business ≥ 2 on three criteria`);

  // 5d) J1 (client call): save the filters as a named framework, change them, switch back.
  await page.click('[data-fnl-stage="marketCap"]'); await page.waitForTimeout(300);
  const finalBefore = await count(page, 'valuation');
  await page.click('[data-fnl-saved-act="new"]');
  await page.fill('[data-fnl-saved-name]', 'Construction companies');
  await page.click('[data-fnl-saved-act="confirm"]'); await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-fnl-saved] option:checked').textContent(), 'Construction companies', 'the save is selected under its name');
  await page.locator('[data-fnl-mc-enable]').setChecked(!(await page.locator('[data-fnl-mc-enable]').isChecked())); await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-fnl-saved-act="update"]').count(), 1, 'a change offers "Save changes"');
  const finalChanged = await count(page, 'valuation');
  await page.click('[data-fnl-saved-act="new"]'); await page.fill('[data-fnl-saved-name]', 'Second'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-fnl-saved] option').count(), 3, 'two saved frameworks plus "Unsaved"');
  const firstId = await page.locator('[data-fnl-saved] option', { hasText: 'Construction companies' }).getAttribute('value');
  await page.selectOption('[data-fnl-saved]', firstId); await page.waitForTimeout(500);
  assert.equal(await count(page, 'valuation'), finalBefore, 'switching back restores that framework\'s result');
  await page.reload(); await page.waitForTimeout(800);
  assert.equal(await page.locator('[data-fnl-saved] option:checked').textContent(), 'Construction companies', 'saves and the choice survive a reload');
  // Shared with the team: a second, separate browser sees the same saved frameworks.
  const other = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const otherPage = await other.newPage();
  await otherPage.goto(`${origin}/#/research/funnel?scope=universe`);
  await otherPage.waitForFunction(() => document.querySelectorAll('[data-fnl-saved] option').length >= 3, null, { timeout: 30000 });
  const seen = await otherPage.locator('[data-fnl-saved] option').allTextContents();
  assert.ok(seen.includes('Construction companies') && seen.includes('Second'), `another browser sees the team's saves (${seen.join(', ')})`);
  await other.close();
  page.once('dialog', (d) => d.accept());
  await page.click('[data-fnl-saved-act="delete"]'); await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-fnl-saved] option').count(), 2, 'delete removes one');
  pass(`J1 saved frameworks: save, edit (${finalBefore} -> ${finalChanged}), save as new, switch back, reload, delete`);

  // 5d-ii) A save that finishes while the reader is typing the next name must not wipe that name.
  sfSlowMs = 1500;
  await page.click('[data-fnl-saved-act="new"]'); await page.fill('[data-fnl-saved-name]', 'Slow save');
  await page.click('[data-fnl-saved-act="confirm"]'); await page.waitForTimeout(200);
  await page.click('[data-fnl-saved-act="new"]'); await page.fill('[data-fnl-saved-name]', 'Draft being typed');
  await page.waitForTimeout(2200);
  sfSlowMs = 0;
  assert.equal(await page.locator('[data-fnl-saved-name]').inputValue(), 'Draft being typed', 'a finishing save keeps the name being typed');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  page.once('dialog', (d) => d.accept());
  await page.click('[data-fnl-saved-act="delete"]'); await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-fnl-saved] option').count(), 2, 'the extra save is deleted again');
  pass('J1 saved frameworks: a save finishing mid-typing keeps the new name');

  // 5e) H5 (client call): 👍 "idea found via the system" from the company popup, then the 👍 Ideas filter.
  await page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await page.locator('.fwd-hero [data-idea-act="mark"]').waitFor({ timeout: 8000 });
  await page.click('.fwd-hero [data-idea-act="mark"]');
  await page.fill('.fwd-hero [data-idea-name]', 'Test Analyst');
  await page.click('.fwd-hero .idea-thumb-go');
  await page.locator('.fwd-hero .idea-thumb-on').waitFor({ timeout: 4000 });
  assert.match(await page.locator('.fwd-hero .idea-thumb-on').textContent(), /👍 Idea · Test Analyst/, 'the mark names who made it');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('[data-fnl-ideas]'); await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-table-scroll] tbody tr[data-row-key]').count(), 1, 'the 👍 Ideas filter shows the one marked company');
  assert.match(await page.locator('[data-fnl-ideas]').textContent(), /\(1\)/, 'the filter button counts the marked companies');
  await page.locator('[data-table-scroll] tbody tr[data-row-key]').first().click();
  await page.locator('.fwd-hero .idea-thumb-on').waitFor({ timeout: 4000 });
  await page.click('.fwd-hero .idea-thumb-on'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.fwd-hero [data-idea-act="mark"]').count(), 1, 'one click removes the mark; the next mark needs no name');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-table-scroll] tbody tr[data-row-key]').count(), 0, 'with no 👍 left the filtered list is empty');
  await page.click('[data-fnl-ideas]'); await page.waitForTimeout(400);
  pass('H5 👍 idea: marked with a name from the popup, filtered on the table, removed in one click');

  // 6) A row opens the deep-dive drill with the Framework | 5-Minute Idea toggle; the Idea view
  //    carries the detailed-report block (no placeholder before Generate); Generate falls back gracefully
  //    when the AI writer is not configured (the /api stub here), revealing the quick read as the fallback.
  await page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  assert.equal(await page.locator('.fwd-switch [data-fwd-view]').count(), 2, 'the drill has a two-way view toggle');
  await page.click('[data-fwd-view="idea"]');
  await page.waitForTimeout(300);
  // The block opens on "Looking for a saved copy…" and offers a button only once the shared read has
  // answered (here the /api stub's `{}` is not a readable answer, so it is "Generate anyway").
  await page.locator('[data-fwd-report] [data-fwd-run]').waitFor({ state: 'visible', timeout: 8000 });
  assert.ok(await page.locator('[data-fwd-report] [data-fwd-run]').isVisible(), 'the 5-Minute Idea view offers a Generate report button');
  // F3 (client call, Dec 2026): no placeholder before Generate — the quick read waits as a fallback.
  assert.ok((await page.locator('[data-fwd-quick]').getAttribute('hidden')) !== null, 'no placeholder quick read is shown before a report is generated');
  await page.click('[data-fwd-run]');
  await page.waitForTimeout(1200);
  assert.ok(!(await page.locator('[data-fwd-quick]').getAttribute('hidden')), 'an unconfigured AI writer reveals the quick read as the fallback');
  assert.match(await page.locator('[data-fwd-report]').textContent(), /switched on|Could/i, 'the report block degrades to an honest message');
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
    const sections = [...document.querySelectorAll('.fwd [data-fwd-crit]')].map((s) => ({ key: s.dataset.fwdCrit, tone: s.dataset.tone, dot: dotTone(s.querySelector('.fwd-crit-mark .fwd-dot')) }));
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

  // 9) The drill scrolls while a report is still streaming in, and the next chunks leave the reader
  //    where they scrolled to. Preparing a report once ran every evidence source in one 10-second
  //    task and, mid-stream, a 15-second ranking nobody was waiting for, so the popup could not be
  //    scrolled until generation finished; and the card was taller than its overlay, so a wheel past
  //    the end moved the whole card. A fresh page, because the writer's configuration is cached.
  streamResearch = true;
  const streamPage = await context.newPage();
  const streamErrors = [];
  streamPage.on('pageerror', (e) => streamErrors.push(e.message));
  await streamPage.goto(`${origin}/#/research/funnel?scope=universe`);
  await streamPage.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().waitFor({ timeout: 30000 });
  await streamPage.waitForTimeout(800);
  await streamPage.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await streamPage.locator('.fwd-switch').waitFor({ timeout: 8000 });
  await streamPage.click('[data-fwd-view="idea"]');
  await streamPage.evaluate(() => {
    window.__fwdLongTasks = [];
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__fwdLongTasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask' });
  });
  await streamPage.click('[data-fwd-run]');
  // Wait for the stream to have filled the body past its height, while it is still arriving.
  await streamPage.waitForFunction(() => {
    const body = document.querySelector('.fwd-body');
    const out = document.querySelector('[data-fwd-report-out]');
    return out.textContent.length > 300 && body.scrollHeight > body.clientHeight + 400;
  }, null, { timeout: 120000 });
  const streamStart = await streamPage.evaluate(() => performance.now());
  const state = () => streamPage.evaluate(() => ({
    top: document.querySelector('.fwd-body').scrollTop,
    text: document.querySelector('[data-fwd-report-out]').textContent.length,
    // The report block names its phase on data-state: 'writing' while the stream is arriving.
    busy: document.querySelector('[data-fwd-report]')?.dataset.state === 'writing',
    overlay: document.getElementById('modal-overlay').scrollTop,
    card: Math.round(document.getElementById('modal-container').getBoundingClientRect().top),
  }));
  const atStart = await state();
  assert.ok(atStart.busy, 'the report is still streaming when the reader scrolls');
  const box = await streamPage.locator('.fwd-body').boundingBox();
  await streamPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await streamPage.mouse.wheel(0, 320);
  await streamPage.waitForFunction((top) => document.querySelector('.fwd-body').scrollTop > top + 100, atStart.top, { timeout: 5000 });
  const scrolled = await state();
  // Let further chunks land, then check nothing pulled the reader back.
  await streamPage.waitForFunction((len) => document.querySelector('[data-fwd-report-out]').textContent.length > len + 2 * 48, scrolled.text, { timeout: 15000 });
  const later = await state();
  assert.ok(later.busy, 'chunks were still arriving after the scroll');
  assert.ok(Math.abs(later.top - scrolled.top) <= 2, `the next chunks leave the scroll where the reader put it (${scrolled.top} -> ${later.top})`);
  assert.equal(later.overlay, 0, 'the overlay behind the card does not scroll');
  assert.equal(later.card, atStart.card, 'the card itself does not move');
  // Wheeling past the end keeps the scroll in the card.
  for (let i = 0; i < 8; i++) await streamPage.mouse.wheel(0, 600);
  await streamPage.waitForTimeout(200);
  const atEnd = await state();
  assert.equal(atEnd.overlay, 0, 'a wheel past the end of the body does not scroll the overlay');
  assert.equal(atEnd.card, atStart.card, 'a wheel past the end of the body does not move the card');
  // Finished: saved for the desk, or (this stub has no shared store) kept on the device as unsaved.
  await streamPage.waitForFunction(() => /^(saved|unsaved)$/.test(document.querySelector('[data-fwd-report]')?.dataset.state || ''), null, { timeout: 60000 });
  assert.ok((await streamPage.locator('[data-fwd-report-out]').textContent()).includes(STREAM_END), 'the whole streamed report is drawn once it finishes');
  // No task ran long while the answer streamed: a generous bound, far below the 15-second ranking
  // that used to land here, so a slow runner does not fail it.
  const longest = await streamPage.evaluate((from) => Math.max(0, ...window.__fwdLongTasks.filter((t) => t.at >= from).map((t) => t.ms)), streamStart);
  assert.ok(longest < 5000, `no task over 5s while the report streamed (longest ${Math.round(longest)}ms)`);
  assert.deepEqual(streamErrors, [], `no page errors while streaming: ${streamErrors.join(' | ')}`);
  // G4: the company's Screener KPI table reached the writer as its own block (Data Patterns is in the focus file).
  const streamedTicker = (/\(([A-Z0-9&-]+)\) for a professional investor/.exec(lastResearchBody) || [])[1] || '';
  const focusKeys = JSON.parse(readFileSync(resolve(root, 'data/screener-kpi-focus.json'), 'utf8')).companies.map((c) => c.companyKey);
  if (focusKeys.includes(streamedTicker)) assert.match(lastResearchBody, /SECTOR KPIs/, `the writer was given ${streamedTicker}'s KPI table`);
  console.log(`  INFO  writer KPI block for ${streamedTicker || '?'}: ${focusKeys.includes(streamedTicker) ? (/SECTOR KPIs/.test(lastResearchBody) ? 'present' : 'MISSING') : 'not in focus file'}`);
  await streamPage.close();
  pass(`drill scrolls mid-stream (${atStart.top} -> ${scrolled.top}, held at ${later.top} after more chunks; longest task ${Math.round(longest)}ms)`);
  // 10) A page that stays open picks up a rebuilt file (Codex reviews on #1654 / #1655; hard rule 6).
  //     The first check takes its baseline from a FRESH read (the initial bodies may be the service
  //     worker's held copy); an unchanged check reads nothing; a failed DCF read keeps the figures on screen
  //     and is retried; a change that lands while the reader types waits for them to stop; and the
  //     repaint keeps the table's scroll position.
  const freshPage = await context.newPage();
  const freshErrors = [];
  freshPage.on('pageerror', (e) => freshErrors.push(e.message));
  await freshPage.addInitScript(() => localStorage.setItem('glow:funnel:cols:v1', JSON.stringify(['marketCapCr', 'dcfDashUpsidePct'])));
  await freshPage.clock.install();
  const dataReads = [];
  freshPage.on('request', (r) => { if (r.method() === 'GET' && /\/data\/(dcf-dash|funnel-fundamentals|framework|framework-answers)\.json/.test(r.url())) dataReads.push(r.url()); });
  await freshPage.goto(`${origin}/#/research/funnel?scope=universe`);
  await freshPage.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().waitFor({ timeout: 30000 });
  await freshPage.waitForTimeout(1500);
  const marker = '+777.7%';
  const dashCells = () => freshPage.evaluate(() => {
    const ths = [...document.querySelectorAll('.fnl-right [data-table-scroll] thead th')];
    const i = ths.findIndex((t) => /DCF dash upside/i.test(t.textContent));
    return [...document.querySelectorAll('.fnl-right [data-table-scroll] tbody tr:not([aria-hidden="true"])')].map((tr) => tr.children[i]?.textContent.trim() || '');
  });
  const hasMarker = async () => (await dashCells()).includes(marker);
  const check = async () => {
    await freshPage.clock.fastForward('02:00');
    await freshPage.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await freshPage.waitForTimeout(1500);
  };
  const filledBefore = (await dashCells()).filter((t) => /%$/.test(t)).length;
  assert.ok(filledBefore > 0, `DCF dashboard figures on screen (${filledBefore})`);
  assert.equal(await hasMarker(), false, 'the marker figure is not on screen before the file changes');
  // a) the first check re-reads every file fresh, to set its baseline
  let mark = dataReads.length;
  await check();
  assert.ok(dataReads.length - mark >= 4, `the first check reads all four files fresh (${dataReads.length - mark})`);
  // b) an unchanged check reads nothing
  mark = dataReads.length;
  await check();
  assert.equal(dataReads.length, mark, `an unchanged check re-reads no data file (${dataReads.slice(mark).join(', ')})`);
  // c) the DCF file changes but cannot be read: the figures on screen stay, and the next check tries again
  dcfFail = true;
  mark = dataReads.length;
  await check();
  assert.ok(dataReads.slice(mark).some((u) => u.includes('dcf-dash.json')), 'the changed DCF file was asked for');
  const filledAfterFail = (await dashCells()).filter((t) => /%$/.test(t)).length;
  assert.equal(filledAfterFail, filledBefore, `a failed DCF read keeps the dashboard figures (${filledBefore} -> ${filledAfterFail})`);
  mark = dataReads.length;
  await check();
  assert.ok(dataReads.slice(mark).some((u) => u.includes('dcf-dash.json')), 'a failed read is retried at the next check');
  dcfFail = false;
  await check();   // back to v1: re-read, baseline restored
  // d + e) a change while the reader types waits for them to stop, and keeps the scroll position
  const tableTop = await freshPage.evaluate(() => { const sc = document.querySelector('.fnl-right [data-table-scroll]'); sc.scrollTop = 240; return sc.scrollTop; });
  await freshPage.locator('.fnl-right [data-table-search]').focus();
  const dash = JSON.parse(readFileSync(resolve(root, 'data/dcf-dash.json'), 'utf8'));
  for (const c of Object.values(dash.companies)) c.upsidePct = 777.7;
  dcfOverride = JSON.stringify(dash);
  mark = dataReads.length;
  await check();
  assert.ok(dataReads.slice(mark).some((u) => u.includes('dcf-dash.json')), 'the changed file was read again');
  assert.ok(!dataReads.slice(mark).some((u) => /framework(-answers)?\.json/.test(u)), 'the unchanged framework files were not read again');
  assert.equal(await hasMarker(), false, 'no repaint while the reader is typing in the search box');
  await freshPage.evaluate(() => document.activeElement?.blur());
  await freshPage.waitForFunction((m) => [...document.querySelectorAll('.fnl-right [data-table-scroll] tbody td')].some((td) => td.textContent.trim() === m), marker, { timeout: 15000 });
  await freshPage.waitForTimeout(300);
  const scrollAfter = await freshPage.evaluate(() => document.querySelector('.fnl-right [data-table-scroll]').scrollTop);
  if (tableTop > 0) assert.ok(Math.abs(scrollAfter - tableTop) <= 2, `the repaint keeps the table's scroll position (${tableTop} -> ${scrollAfter})`);
  assert.deepEqual(freshErrors, [], `no page errors on the freshness check: ${freshErrors.join(' | ')}`);
  dcfOverride = null;
  await freshPage.close();
  pass(`an open Framework tab picks up a rebuilt file without a reload (fresh baseline, failed read kept, waits for typing, scroll ${tableTop} -> ${scrollAfter})`);
  // 11) G4: the 5-Minute Idea shows Screener's sector-KPI table — quarterly and yearly, every figure linked
  //     to the document Screener cites — from the committed focus file, even with no /api capture.
  const kpiPage = await context.newPage();
  const kpiErrors = [];
  kpiPage.on('pageerror', (e) => kpiErrors.push(e.message));
  await kpiPage.goto(`${origin}/#/research/funnel?scope=universe`);
  await kpiPage.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().waitFor({ timeout: 30000 });
  await kpiPage.locator('.fnl-right [data-table-search]').fill('Data Pattern');
  await kpiPage.waitForTimeout(800);
  await kpiPage.locator('.fnl-right [data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await kpiPage.locator('.fwd-switch').waitFor({ timeout: 8000 });
  await kpiPage.click('[data-fwd-view="idea"]');
  await kpiPage.waitForFunction(() => document.querySelector('[data-fwd-kpis-body] table'), null, { timeout: 20000 });
  const kpi = await kpiPage.evaluate(() => {
    const s = document.querySelector('[data-fwd-kpis]');
    return { heading: s.querySelector('.fwd-sh')?.textContent, meta: s.querySelector('[data-fwk-meta]')?.textContent || '',
      kinds: [...s.querySelectorAll('[data-fwk-kind]')].map((b) => b.dataset.fwkKind),
      rows: s.querySelectorAll('tbody tr').length, links: s.querySelectorAll('td a[href^="http"]').length,
      zeroForMissing: [...s.querySelectorAll('td.fwk-empty')].some((td) => td.textContent.trim() !== '—') };
  });
  assert.equal(kpi.heading, 'Company KPIs', 'the company’s own KPIs, not sector-level numbers (client call, 10 Dec 2026)');
  assert.deepEqual(kpi.kinds, ['quarterly', 'yearly'], 'both the quarterly and the yearly table');
  assert.ok(kpi.rows >= 5 && kpi.links >= 10, `metric rows (${kpi.rows}) with source links (${kpi.links})`);
  assert.match(kpi.meta, /read \d{1,2} \w+ \d{4}/, 'the table states when it was read');
  assert.equal(kpi.zeroForMissing, false, 'a period with no value is a dash, never a number');
  assert.deepEqual(kpiErrors, [], `no page errors on the KPI table: ${kpiErrors.join(' | ')}`);
  await kpiPage.close();
  // A premium check that failed AFTER the held copy was read keeps the table and says the check failed.
  const focusDoc = JSON.parse(readFileSync(resolve(root, 'data/screener-kpi-focus.json'), 'utf8'));
  focusDoc.failed = [{ ticker: 'DATAPATTNS', reason: 'access-denied', at: new Date().toISOString() }];
  const failPage = await context.newPage();
  await failPage.route('**/data/screener-kpi-focus.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(focusDoc) }));
  await failPage.goto(`${origin}/#/research/funnel?scope=universe`);
  await failPage.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().waitFor({ timeout: 30000 });
  await failPage.locator('.fnl-right [data-table-search]').fill('Data Pattern');
  await failPage.waitForTimeout(800);
  await failPage.locator('.fnl-right [data-table-scroll] tbody tr:not([aria-hidden="true"])').first().click();
  await failPage.locator('.fwd-switch').waitFor({ timeout: 8000 });
  await failPage.click('[data-fwd-view="idea"]');
  await failPage.waitForFunction(() => document.querySelector('[data-fwd-kpis-body] table'), null, { timeout: 20000 });
  const failMeta = await failPage.locator('[data-fwk-meta]').textContent();
  assert.match(failMeta, /latest check could not be read/, 'a later failed check is said, over the retained table');
  assert.match(failMeta, /read \d{1,2} \w+ \d{4}/, 'the retained table keeps its own read date');
  await failPage.close();
  pass(`G4 KPI table in the 5-Minute Idea (${kpi.rows} metric rows, ${kpi.links} source links; a later failed check is stated)`);
} catch (e) {
  failed = 1;
  console.error('  FAIL  ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-funnel-ui: FAILED' : '\nverify-funnel-ui: OK');
process.exit(failed);
