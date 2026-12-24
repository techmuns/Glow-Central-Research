// verify-call-guidance-ui.mjs — Management guidance read from the company's con-call transcript, in the
// 5-Minute Idea popup, driven in a real browser. GLOW-OWNED. Serves public/ itself; the transcript reader
// and the report writer are stubbed at their routes, so it boots offline and spends nothing. Asserts:
//   - opening the popup only LOOKS for a saved reading (no POST) and offers one button;
//   - pressing it shows guidance with and without numbers, for which year, with the page and the words;
//   - writing the 5-Minute Idea reads the transcript, and starts and waits for the company research (annual
//     report, presentation, earlier calls, news), then hands all of it to the writer; every filing and
//     article the report cites opens the document it came from;
//   - "No guidance given" and a failed read are different sentences, and a static origin shows no box;
//   - the new report draws its growth engines and debate, in light, dark and on a phone.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FrameworkIdeaStore } from '../worker/framework-idea-store.mjs';
import { handleFrameworkIdea } from '../worker/framework-idea.mjs';
import { parseCallReading } from '../public/js/data/call-reading-shared.js';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const SHOTS = process.env.SHOTS_DIR || null;
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const read = (p) => readFileSync(new URL(`./fixtures/five-minute-idea/${p}`, import.meta.url), 'utf8');
// A real report: written from the prompt this dashboard sends, with the saved research for KFin beside it.
const REPORT = read('kfin-researched.md');
const RESEARCH = JSON.parse(readFileSync(resolve('public/data/company-research/KFINTECH.json'), 'utf8'));
const READING = parseCallReading(read('kfin-call-answer.json')).reading;
const TRANSCRIPT = 'https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=c4d03bf1-11d1-4073-98e0-33eff7d6300d.pdf';
const row = (date, documents) => ({ companyKey: 'screener:KFINTECH', companyId: 'NSE:KFINTECH', ticker: 'KFINTECH', exchange: 'NSE', name: 'KFin Technolog.', industry: null, when: `${date}T00:00:00+05:30`, date, publishedDate: date,
  ssUrl: null, pptSsUrl: null, src: null, notesReady: false, resultScore: null, sentimentTier: null, tags: [], analysisTracked: false, documents });
const CONCALLS = { ok: true, degraded: false, upcoming: [], portfolioUpcoming: [], today: { day: '2026-12-24', rows: [] }, meta: { fetchedAt: '2026-12-24T02:40:05.005Z', screener: { status: 'ok' } },
  rows: [row('2026-11-03', [{ type: 'Transcript', url: TRANSCRIPT }]), row('2026-10-27', [{ type: 'Recording', url: 'https://investor.kfintech.com/a.mp3' }])] };

// 'saved' | 'unread' | 'none-given' | 'failed' | 'no-worker'
let mode = 'unread', saved = null, gets = 0;
const order = [], questions = [];
let research = 'saved', looks = 0;   // 'none' -> POST -> 'running' -> 'saved'
const ideaStore = () => {
  const db = new DatabaseSync(':memory:');
  const store = new FrameworkIdeaStore({ sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } } });
  return { FRAMEWORK_IDEA_LIMITER: { limit: async () => ({ success: true }) }, FRAMEWORK_IDEA: { getByName: () => ({
    frameworkIdeaState: (t) => store.state(t), frameworkIdeaList: () => store.list(),
    frameworkIdeaWrite: (kind, t, p) => store[kind](t, p) }) } };
};
const env = ideaStore();
const answerOf = () => (mode === 'saved' ? { ok: true, state: 'ready', reading: READING, sourceUrl: TRANSCRIPT, readAt: Date.now() }
  : mode === 'none-given' ? { ok: true, state: 'ready', reading: { ...READING, guidance: { quantitative: [], qualitative: [] } } }
  : mode === 'failed' ? { ok: true, state: 'failed', reason: 'access-limited', retryAt: null } : null);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const json = (body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const body = async () => { const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks); };
  res.setHeader('cache-control', 'no-cache');
  if (url.pathname === '/api/concalls') return json(CONCALLS);
  if (url.pathname === '/api/call-reading') {
    if (mode === 'no-worker') return json({}, 404);
    if (req.method === 'GET') { gets++; assert.equal(url.searchParams.get('url'), TRANSCRIPT); assert.equal(url.searchParams.get('ticker'), 'KFINTECH'); return json(saved || answerOf() || { ok: true, state: 'none', inProgress: false }); }
    order.push('call'); await body();
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    res.write('{"type":"waiting"}\n'); await new Promise((r) => setTimeout(r, 400));
    const result = answerOf() || { ok: true, state: 'ready', reading: READING };
    if (result.state === 'ready') saved = result;
    res.end(`${JSON.stringify({ type: 'result', ...result })}\n`);
    return undefined;
  }
  if (url.pathname === '/api/company-research') {
    if (req.method === 'POST') { assert.deepEqual(JSON.parse((await body()).toString('utf8')), { ticker: 'KFINTECH', filedSince: '2026-11-03' }); order.push('research'); research = 'running'; looks = 0; return json({ ok: true, state: 'running', research: null }); }
    if (research === 'running' && (looks += 1) >= 3) { research = 'saved'; order.push('researched'); }
    return json(research === 'saved' ? { ok: true, state: 'ready', research: { ...RESEARCH, updatedAt: new Date().toISOString() } } : { ok: true, state: research, research: null });
  }
  if (url.pathname === '/api/research') {
    if (req.method === 'GET') return json({ configured: true });
    order.push('report'); questions.push(JSON.parse((await body()).toString('utf8')));
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    for (const p of REPORT.match(/[\s\S]{1,400}/g)) res.write(`${JSON.stringify({ type: 'text', text: p })}\n`);
    res.end(`${JSON.stringify({ type: 'done' })}\n`);
    return undefined;
  }
  if (url.pathname === '/api/framework-idea') {
    const answer = await handleFrameworkIdea(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : await body() }), env);
    res.writeHead(answer.status, Object.fromEntries(answer.headers)); res.end(Buffer.from(await answer.arrayBuffer()));
    return undefined;
  }
  if (url.pathname.startsWith('/api/')) return json({});
  if (url.pathname === '/data/framework-ideas/index.json') return json({ ideas: {} });
  try {
    const file = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad path');
    const bytes = readFileSync(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(bytes);
  } catch { res.writeHead(404); res.end(); }
  return undefined;
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];
const pass = (m) => console.log('  PASS ', m);

async function openKfin(options = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 950 }, ...options });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route((u) => u.origin !== origin, (r) => r.abort());
  // The research is looked for every 12 seconds; the test does not need to wait that long.
  await page.addInitScript(() => { const real = window.setTimeout; window.setTimeout = (fn, ms, ...rest) => real(fn, ms === 12000 ? 500 : ms, ...rest); });
  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  const box = page.locator('[data-table-scroll]').first();
  await box.waitFor({ timeout: 30000 });
  await page.locator('input[type="search"]:visible, [data-table-search]:visible').last().fill('KFin');
  await page.locator('tbody tr:visible', { hasText: /KFin/i }).first().click();
  await page.locator('[data-fwd-report]').waitFor({ state: 'attached', timeout: 15000 });
  const tab = page.getByRole('tab', { name: /5-Minute/i }); if (await tab.count()) await tab.first().click();
  return { page, context, call: page.locator('[data-fwd-call]') };
}
const until = (call, state) => call.and(call.page().locator(`[data-state="${state}"]`)).waitFor({ timeout: 15000 });

try {
  // 1) Not read yet: one look, one button, nothing spent.
  let { page, context, call } = await openKfin();
  await until(call, 'unread');
  assert.match(await call.innerText(), /filed on 3 Nov 2026\. It has not been read yet/);
  assert.deepEqual(order, [], 'opening the popup never starts a paid reading');
  assert.ok(gets >= 1);
  pass('opening the popup only looks for a saved reading and offers one button');

  // 2) One press reads it.
  await call.locator('[data-fwd-call-read]').click();
  await until(call, 'reading');
  await until(call, 'ready');
  const text = await call.innerText();
  assert.match(text, /Q2 FY27 con-call, 27 Oct 2026/);
  assert.match(text, /Revenue growth[\s\S]*18% to 20%/);
  assert.match(text, /FY28 \(said as next fiscal year\)/);
  assert.match(text, /quantitative guidance[\s\S]*qualitative guidance/i);
  assert.equal(await call.locator('tbody tr').count(), READING.guidance.quantitative.length);
  assert.equal(await call.locator('li').count(), READING.guidance.qualitative.length);
  assert.equal(await call.locator('.fwd-call-page').first().getAttribute('href'), `${TRANSCRIPT}#page=${READING.guidance.quantitative[0].page}`);
  assert.equal(await call.locator('.fwd-call-words').first().isVisible(), false);
  await call.getByRole('button', { name: /Show management/ }).click();
  assert.equal(await call.locator('.fwd-call-words').first().isVisible(), true);
  assert.deepEqual(order, ['call']);
  if (SHOTS) { await call.scrollIntoViewIfNeeded(); await call.screenshot({ path: `${SHOTS}/guidance-words.png` }); await call.getByRole('button', { name: /Hide management/ }).click(); await call.screenshot({ path: `${SHOTS}/guidance.png` }); }
  pass('one press shows guidance with and without numbers, its year, its page and management’s words');
  await context.close();

  // 3) Writing the report reads the call first and hands it over.
  saved = null; research = 'none'; order.length = 0;
  ({ page, context, call } = await openKfin());
  await until(call, 'unread');
  assert.deepEqual(order, [], 'looking at the popup starts no research');
  await page.locator('[data-fwd-run]').click();
  await page.getByText(/Reading first: con-calls, presentation, annual report and news/).first().waitFor({ timeout: 10000 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/reading.png` });
  await page.locator('[data-fwd-report][data-state="saved"]').waitFor({ timeout: 60000 });
  assert.deepEqual([...order].sort(), ['call', 'report', 'research', 'researched'], 'everything is read once');
  assert.equal(order.at(-1), 'report', 'and all of it before the report is written');
  const q = questions.at(-1);
  assert.equal(q.deepDive, true);
  assert.match(q.question, /MANAGEMENT ON THE LATEST CON-CALL \(KFin[^)]*Q2 FY27, 2026-10-27\)/);
  assert.match(q.question, /Guidance with numbers:\n- Revenue growth: 18% to 20%/);
  assert.match(q.question, /THE COMPANY'S OWN ANNUAL REPORT \(KFin[^)]*FY26\)/);
  assert.match(q.question, /THE COMPANY'S OWN RESULTS PRESENTATION \(KFin/);
  assert.match(q.question, /WHAT MANAGEMENT PROMISED ON EARLIER CON-CALLS, AND WHAT HAPPENED/);
  assert.match(q.question, /\[Web: Livemint, 8 May 2026\]/);
  assert.match(q.question, /RIVALS \(Screener, same listed industry/);
  assert.ok(!/Compounded|Annual by year|, yearly:/.test(q.question.slice(q.question.indexOf('Before you finish'))), 'past growth is not handed over');
  assert.ok(q.question.length < 84000, `inside the request bound (${q.question.length})`);
  await until(call, 'ready');
  pass('the 5-Minute Idea waits for the annual report, presentation, earlier calls and news, and is written from them');

  const sheet = page.locator('.fwi-sheet').first();
  assert.deepEqual(await sheet.locator('.fwi-growth .fwi-stage').allTextContents(), [...REPORT.matchAll(/^- \*\*(Proven|Early|Hope)\b/gm)].map((m) => m[1].toLowerCase()));
  assert.deepEqual((await sheet.locator('.fwi-promises [data-fwi-belief]').allTextContents()).map((t) => t.toLowerCase()), REPORT.split('\n').map((l) => l.match(/^\|.*\|\s*\**(Yes|Partly|Doubtful)\b[^|]*\|\s*$/)?.[1].toLowerCase()).filter(Boolean));
  assert.ok(await sheet.locator('.fwi-promises [data-fwi-belief]').count() >= 3 && await sheet.locator('.fwi-growth .fwi-stage').count() >= 3);
  const prose = await sheet.innerText();
  assert.ok(!/\[(?:Web|Filing|Dashboard|Background)|\]\(|https:\/\//.test(prose), 'no bracket or address is left in the text');
  const mint = RESEARCH.web.reading.facts.find((f) => f.publisher === 'Livemint').url;
  for (const [name, href] of [['Livemint, 8 May 2026', mint], ['Annual report FY26', RESEARCH.annual.url], ['Presentation Nov 2026', RESEARCH.deck.url]]) {
    const link = page.locator('.fwi-sources a:visible', { hasText: name });
    assert.equal(await link.count(), 1, `${name} is listed once`);
    assert.equal(await link.getAttribute('href'), href, `${name} opens the document it was read from`);
    assert.equal(await link.getAttribute('target'), '_blank');
  }
  // The AI Insights one-pager and Ask Research draw model text through one small renderer: it knows these links too.
  const drawn = await page.evaluate(async () => {
    const { renderResearchAnswer } = await import('/js/research/renderer.js');
    const div = document.createElement('div');
    renderResearchAnswer(div, 'KFin cut fees [Web: Livemint, 8 May 2026](https://m.in/a). Bad one [Web: X](javascript:alert(1)).', { cite: null });
    return [div.textContent.trim(), [...div.querySelectorAll('a')].map((n) => [n.textContent, n.getAttribute('href'), n.rel])];
  });
  assert.deepEqual(drawn[1], [['Livemint, 8 May 2026', 'https://m.in/a', 'noopener noreferrer']]);
  assert.ok(!drawn[0].includes('https://m.in'), drawn[0]);
  pass('every filing and article in the report opens the document it came from');
  assert.match(await sheet.locator('.fwi-debate').innerText(), /Bull case:[\s\S]*Bear case:[\s\S]*What the market may be missing:/);
  const y = async (sel) => (await sheet.locator(sel).first().boundingBox()).y;
  assert.ok(await y('.fwi-business') < await y('.fwi-rivals') && await y('.fwi-rivals') < await y('.fwi-growth') && await y('.fwi-growth') < await y('.fwi-promises') && await y('.fwi-promises') < await y('.fwi-debate') && await y('.fwi-debate') < await y('.fwi-cols'));
  if (SHOTS) { await page.setViewportSize({ width: 1440, height: 7600 }); await page.waitForTimeout(300); await sheet.screenshot({ path: `${SHOTS}/report.png` }); await page.setViewportSize({ width: 1440, height: 950 }); }
  // The PDF carries the public reading (never the paid copy, which prints nothing).
  await page.evaluate(() => { window.print = () => {}; });
  await page.locator('[data-fwd-pdf]').click();
  assert.match(await page.locator('#fwi-print').evaluate((n) => n.textContent), /Management guidance[\s\S]*18% to 20%/);
  pass('the report opens on the business, growth engines and the debate, and the PDF carries the guidance');
  await context.close();

  // 4) Dark and phone.
  ({ page, context, call } = await openKfin({ colorScheme: 'dark' }));
  await until(call, 'ready');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  const over = await page.evaluate(() => ({ body: document.documentElement.scrollWidth - innerWidth, box: (() => { const n = document.querySelector('[data-fwd-call]'); return n.scrollWidth - n.clientWidth; })() }));
  assert.ok(over.body <= 0 && over.box <= 1, `nothing runs off a phone (${JSON.stringify(over)})`);
  if (SHOTS) { await call.scrollIntoViewIfNeeded(); await call.screenshot({ path: `${SHOTS}/guidance-phone-dark.png` }); for (const c of ['growth', 'promises', 'business']) await page.locator(`.fwi-${c}`).first().screenshot({ path: `${SHOTS}/${c}-phone-dark.png` }); }
  pass('it holds on a phone and in dark');
  await context.close();

  // 5) None given, a failed read and no Worker are three different answers.
  saved = null; mode = 'none-given';
  ({ page, context, call } = await openKfin()); await until(call, 'ready');
  assert.match(await call.innerText(), /No guidance given[\s\S]*The whole transcript was read/); await context.close();
  mode = 'failed';
  ({ page, context, call } = await openKfin()); await until(call, 'failed');
  assert.ok(!/No guidance given/.test(await call.innerText())); assert.match(await call.innerText(), /The exchange refused the document just now/);
  assert.equal(await call.getByRole('button', { name: 'Try again' }).count(), 1); await context.close();
  mode = 'no-worker';
  ({ page, context, call } = await openKfin()); await page.waitForTimeout(1500);
  assert.equal(await call.isVisible(), false); await context.close();
  pass('"No guidance given", a failed read and a site with no reader are three different answers');

  assert.deepEqual(errors, []);
  console.log('verify-call-guidance-ui: OK');
} finally { await browser.close(); server.close(); }
