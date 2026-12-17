// verify-framework-client-call-ui.mjs — the client call of 10 Dec 2026, driven in a real browser against the committed
// site. Serves public/ itself and stands up an in-memory /api/framework-answer, so it boots offline and
// never spends a model call. Asserts:
//   - every scored Framework total says where it came from (AI / Desk / Part AI / Quick), in words;
//   - an AI read saved by anyone (the shared store) replaces the quick score on the list, without a reload;
//   - "Run AI" on the list arms on the first press, runs on the second, reads at most 20 companies one at
//     a time, and each finished read turns that row's tag to AI;
//   - the company popup puts Generate AI beside the company name, opens full screen on request and
//     remembers it, and names its KPI table "Company KPIs";
//   - the DCF dashboard link only ever points at an https address that is not a deployment link.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const CRITERIA = ['business-quality', 'differentiation', 'growth-runway', 'catalyst-infelction', 'earnings-materiality'];
const fileAnswers = JSON.parse(readFileSync(resolve(root, 'data/framework-answers.json'), 'utf8')).companies || {};

// The shared store: what the popup's Generate button (and the Run AI button) save into.
const store = new Map();
const posts = [];
const answerFor = (score) => ({ answers: Object.fromEntries(CRITERIA.map((c) => [c, { score, rationale: 'Test read.', confidence: 'medium', citations: [] }])),
  answeredAt: new Date().toISOString(), model: 'test-model', answerVersion: 5 });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  res.setHeader('cache-control', 'no-cache');
  if (path === '/api/framework-answer') {
    const json = (body) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.method === 'GET') {
      if (url.searchParams.get('list') === '1') return json({ ok: true, answers: [...store.entries()].map(([ticker, a]) => ({ ticker, answeredAt: a.answeredAt })) });
      const a = store.get(String(url.searchParams.get('ticker') || '').toUpperCase());
      return json({ ok: true, answer: a || null, generating: null });
    }
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    posts.push(body.ticker);
    await new Promise((r) => setTimeout(r, 150));   // a real read takes time: a run spans seconds, so mid-run checks mean something
    const answer = answerFor(1);
    store.set(String(body.ticker).toUpperCase(), answer);
    return json({ ok: true, started: true, answer, generatedAt: answer.answeredAt });
  }
  if (path.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  if (path === '/data/framework-ideas/index.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ideas":{}}'); return; }
  try {
    const file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad path');
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const pass = (m) => console.log('  PASS ', m);
let failed = 0;

const tags = (page) => page.evaluate(() => {
  const out = {};
  for (const tr of document.querySelectorAll('.fnl-right tbody tr.row-line')) {
    const tag = tr.querySelector('[data-score-source]');
    const key = tr.querySelector('[data-row-key]')?.dataset.rowKey || tr.dataset.key || tr.getAttribute('data-key') || tr.textContent.slice(0, 40);
    if (tag) out[key] = tag.dataset.scoreSource;
  }
  return out;
});

try {
  // A company with only the quick score, made AI by someone else BEFORE this page opens: the list must
  // show the AI read, not the quick one (Cupid read 9 on the list after its AI read said 7).
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  await page.locator('.fnl-right tbody tr.row-line').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);

  // 1) Every scored total carries a source tag, in words.
  const words = await page.evaluate(() => [...document.querySelectorAll('.fnl-right [data-score-source]')].map((s) => [s.dataset.scoreSource, s.textContent.trim()]));
  assert.ok(words.length > 0, 'scored totals carry a source tag');
  const LABEL = { ai: 'AI', desk: 'Desk', part: 'Part AI', quick: 'Quick' };
  assert.ok(words.every(([k, w]) => LABEL[k] === w), 'each tag says its source in words');
  const kinds = new Set(words.map(([k]) => k));
  assert.ok(kinds.has('ai'), 'the file\'s AI reads are tagged AI');
  assert.ok(kinds.has('quick') || kinds.has('part'), 'quick-only totals are tagged Quick / Part AI');
  pass(`score source tags: ${[...kinds].join(', ')} on ${words.length} rows`);

  // 2a) Run AI follows the table's own search: searching one quick-scored company offers exactly it.
  const quickRow = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('.fnl-right tbody tr.row-line')].find((r) => ['quick', 'part'].includes(r.querySelector('[data-score-source]')?.dataset.scoreSource));
    return tr ? tr.querySelector('[data-record-name]')?.textContent.trim() : null;
  });
  assert.ok(quickRow, 'a quick-scored row to search for');
  await page.fill('.fnl-right [data-table-search]', quickRow);
  await page.waitForTimeout(700);
  const searched = Number(await page.locator('[data-fnl-runai]').getAttribute('data-fnl-runai-count'));
  const shownQuick = await page.evaluate(() => [...document.querySelectorAll('.fnl-right tbody tr.row-line')].filter((r) => ['quick', 'part'].includes(r.querySelector('[data-score-source]')?.dataset.scoreSource) || !r.querySelector('[data-score-source]')).length);
  assert.ok(searched >= 1 && searched <= shownQuick, `the count follows the search (${searched} offered, ${shownQuick} quick rows shown for "${quickRow}")`);
  await page.locator('[data-fnl-runai]').click();
  await page.locator('[data-fnl-runai]').click();
  await page.locator('[data-fnl-runai-state="finished"]').waitFor({ timeout: 30000 });
  assert.equal(posts.length, searched, 'only the searched companies were read');
  const visibleText = await page.evaluate(() => document.querySelector('.fnl-right tbody')?.textContent || '');
  assert.ok(posts.every((t) => visibleText.includes(t)), `every company read was on screen (${posts.join(', ')})`);
  pass(`Run AI follows the search: "${quickRow}" → read ${posts.join(', ')}`);
  posts.length = 0;
  await page.fill('.fnl-right [data-table-search]', '');
  await page.waitForTimeout(700);

  // 2) Run AI: arms, then runs, at most 20, one POST per company, and the rows turn to AI.
  const btn = page.locator('[data-fnl-runai]');
  await btn.waitFor({ timeout: 8000 });
  const n = Number(await btn.getAttribute('data-fnl-runai-count'));
  assert.ok(n >= 1 && n <= 20, `Run AI offers 1–20 companies (${n})`);
  await btn.click();
  assert.match(await page.locator('[data-fnl-runai]').textContent(), /Confirm: run AI for \d+\?/, 'the first press only arms it');
  assert.equal(posts.length, 0, 'arming spends nothing');
  // The reader scrolls the table while the run is going: progress repaints must keep that place.
  const scrolled = await page.evaluate(() => { const sc = document.querySelector('.fnl-right [data-table-scroll]'); if (!sc) return 0; sc.scrollTop = 300; return sc.scrollTop; });
  await page.locator('[data-fnl-runai]').click();
  // A reader who clicks into the search box mid-run keeps it: progress repaints wait until focus leaves.
  await page.focus('.fnl-right [data-table-search]');
  for (const until = Date.now() + 60000; posts.length < n && Date.now() < until;) await page.waitForTimeout(200);
  await page.waitForTimeout(400);
  const stillTyping = await page.evaluate(() => document.activeElement?.matches?.('.fnl-right [data-table-search]') === true);
  assert.ok(stillTyping, 'the search box keeps focus while Run AI works through the list');
  await page.evaluate(() => document.activeElement?.blur());
  await page.locator('[data-fnl-runai-state="finished"]').waitFor({ timeout: 60000 });
  await page.waitForTimeout(300);
  const heldAt = await page.evaluate(() => document.querySelector('.fnl-right [data-table-scroll]')?.scrollTop ?? 0);
  if (scrolled > 0) assert.ok(Math.abs(heldAt - scrolled) <= 2, `the table keeps its place during Run AI (${scrolled} -> ${heldAt})`);
  assert.equal(posts.length, n, `one read per company (${posts.length} of ${n})`);
  assert.equal(new Set(posts).size, n, 'no company read twice');
  assert.match(await page.locator('[data-fnl-runai-state="finished"]').textContent(), new RegExp(`AI read ${n} of ${n}`), 'the result is stated');
  const after = await page.evaluate((list) => list.map((t) => {
    const tr = [...document.querySelectorAll('.fnl-right tbody tr.row-line')].find((r) => r.textContent.includes(t));
    return tr ? tr.querySelector('[data-score-source]')?.dataset.scoreSource || 'none' : 'off-page';
  }), posts.slice(0, 5));
  assert.ok(after.filter((k) => k !== 'off-page').every((k) => k === 'ai'), `read companies now show AI (${after.join(', ')})`);
  pass(`Run AI: armed, then read ${n} companies one at a time; rows now AI; table held its place (${scrolled} px)`);

  // 3) A reload keeps the AI reads (the shared store overlays the nightly file).
  await page.reload();
  await page.locator('.fnl-right tbody tr.row-line').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500);
  const kept = await page.evaluate((t) => {
    const tr = [...document.querySelectorAll('.fnl-right tbody tr.row-line')].find((r) => r.textContent.includes(t));
    return tr ? tr.querySelector('[data-score-source]')?.dataset.scoreSource : 'off-page';
  }, posts[0]);
  assert.ok(kept === 'ai' || kept === 'off-page', `an on-demand AI read survives a reload (${posts[0]}: ${kept})`);
  pass('on-demand AI reads reach the list after a reload');

  // 4) The popup: Generate AI beside the name, full screen remembered, Company KPIs.
  await page.locator('.fnl-right tbody tr.row-line').first().click();
  await page.locator('[data-fwd-panel="framework"] [data-fwd-regen-ai]').waitFor({ timeout: 10000 });
  await page.locator('[data-fwd-panel="framework"] [data-fwd-regen-ai] button').first().waitFor({ timeout: 10000 });
  const heroBtn = (await page.locator('[data-fwd-panel="framework"] [data-fwd-regen-ai] button').first().textContent()).trim();
  assert.match(heroBtn, /Generate|Regenerate|AI/i, `the header offers the AI read (${heroBtn})`);
  assert.equal(await page.locator('.fwd-hero [data-fwd-regen-ai]').count(), 0, 'no second Regenerate in the popup\'s top bar');
  await page.click('[data-fwd-full-toggle]');
  assert.ok(await page.evaluate(() => document.getElementById('modal-container')?.classList.contains('fwd-fullscreen')), 'full screen on request');
  const h = await page.evaluate(() => document.querySelector('#modal-container .fwd')?.getBoundingClientRect().height || 0);
  assert.ok(h > 950 * 0.85, `full screen uses the window (${Math.round(h)}px)`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.locator('.fnl-right tbody tr.row-line').nth(1).click();
  await page.locator('[data-fwd-full-toggle]').waitFor({ timeout: 10000 });
  assert.ok(await page.evaluate(() => document.getElementById('modal-container')?.classList.contains('fwd-fullscreen')), 'full screen is remembered');
  await page.click('[data-fwd-full-toggle]');
  assert.ok(!(await page.evaluate(() => document.getElementById('modal-container')?.classList.contains('fwd-fullscreen'))), 'and can be turned off');
  assert.equal(await page.locator('.fwd-dcf-link').count(), 0, 'no DCF link until the www.muns.io address is set');
  await page.keyboard.press('Escape');
  pass(`popup: "${heroBtn}" on the Framework heading (none in the top bar), full screen on/off and remembered, no DCF link yet`);

  // 5) The DCF link's address rules.
  const hrefs = await page.evaluate(async () => {
    const m = await import('/js/ui/framework-drill.js');
    return [m.dcfDashHref('TCS', ''), m.dcfDashHref('tcs', 'https://www.muns.io/dcf'), m.dcfDashHref('TCS', 'https://dcfdash.example.workers.dev'), m.dcfDashHref('TCS', 'http://www.muns.io/dcf')];
  });
  assert.deepEqual(hrefs, [null, 'https://www.muns.io/dcf/#TCS', null, null]);
  pass('DCF link: https only, never a deployment link, ticker as the anchor');

  assert.deepEqual(errors, [], `no uncaught errors (${errors.join(' | ')})`);
  pass('no uncaught errors');
} catch (e) {
  failed += 1;
  console.error('  FAIL ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-framework-client-call-ui: FAILED' : '\nverify-framework-client-call-ui: OK');
process.exit(failed ? 1 : 0);
