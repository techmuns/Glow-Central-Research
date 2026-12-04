#!/usr/bin/env node
// THE SHARED 5-MINUTE IDEA, DRIVEN THROUGH THE REAL FRAMEWORK POPUP ACROSS SEPARATE DEVICES. GLOW-OWNED.
//
// The fixture server implements /api/framework-idea with the Worker's own handler over the Worker's
// own store class (node:sqlite) — the deployed rules, not a copy that could drift — and counts every
// generation call. The AI writer module is replaced by a small stand-in that streams a canned report
// through POST /api/research exactly as the real one does, so "a generation call" is one counted
// request and nothing here spends anything.
//
// Asserted, each across fresh browser contexts (separate devices, separate storage, one server):
//   1. the block opens on "Looking for a saved copy…", never on a Generate button;
//   2. with nothing saved, Generate writes the report once and saves it for everyone;
//   3. a second device opening the same company sees that copy and its date at once — no Generate
//      button, no generation call; Regenerate is two-step, and its first press spends nothing;
//   4. a store that cannot be read says so ("Couldn't check…", Check again) — not "No report yet";
//   5. a reader who closes the popup mid-run still gets the report saved for the desk;
//   6. a company another reader is writing waits for their run instead of paying again;
//   7. no uncaught page error.
// Run: PLAYWRIGHT_ROOT=… node scripts/verify-framework-idea-ui.mjs

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { FrameworkIdeaStore, FRAMEWORK_IDEA_OBJECT } from '../worker/framework-idea-store.mjs';
import { handleFrameworkIdea } from '../worker/framework-idea.mjs';

const PW_ROOT = process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright';
const { chromium } = await import(`${PW_ROOT}/index.mjs`);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };

let failures = 0, checks = 0;
const ok = (name, pass, detail = '') => {
  checks++;
  if (!pass) failures++;
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

// ---- the stand-in Worker -------------------------------------------------------------------
const db = new DatabaseSync(':memory:');
const store = new FrameworkIdeaStore({ sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } } });
const env = {
  FRAMEWORK_IDEA: { getByName: (name) => {
    if (name !== FRAMEWORK_IDEA_OBJECT) throw new Error(`unexpected object ${name}`);
    return {
      frameworkIdeaState: (t) => store.state(t),
      frameworkIdeaList: () => store.list(),
      frameworkIdeaWrite: (mode, t, p) => (mode === 'set' ? store.set(t, p) : mode === 'seed' ? store.seed(t, p) : mode === 'claim' ? store.claim(t, p) : mode === 'release' ? store.release(t, p) : { ok: false, reason: 'mode' }),
    };
  } },
  FRAMEWORK_IDEA_LIMITER: { limit: async () => ({ success: true }) },
};

let storeDown = false;      // the shared store answers 503
let readDelayMs = 0;        // hold the GET so the "checking" state can be seen
let writeDelayMs = 300;     // how long a generation takes
let generations = 0;        // POST /api/research — every one is a (would-be) paid model call
const REPORT = 'VERDICT: Watch — a fixture report.\n\n## What we like\n- **Margins** — OPM held at 46.9% [KPI: Operating margin]\n\n## What to watch\n- The Delhi T3 tender outcome.';

// The AI writer, replaced: streams the canned report through POST /api/research, as writeIdea does.
const WRITER_STUB = `
export async function writeIdea({ ticker, onText } = {}) {
  const res = await fetch('api/research', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticker }) });
  const reader = res.body.getReader(); const dec = new TextDecoder(); let text = '', buf = '';
  for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true });
    const lines = buf.split('\\n'); buf = lines.pop() || '';
    for (const ln of lines) { if (!ln.trim()) continue; const ev = JSON.parse(ln); if (ev.type === 'text') { text += ev.text; onText && onText(text); } } }
  return text ? { status: 'ok', text } : { status: 'error', message: 'empty' };
}
export function prewarm() {} export function invalidateReports() {} export async function cardFor() { return null; }
export function updatesFromCard() { return []; } export async function sectorProfileFor() { return null; }
`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  res.setHeader('cache-control', 'no-cache');
  if (url.pathname === '/api/framework-idea') {
    if (storeDown) { res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"ok":false,"reason":"framework-idea-unavailable"}'); return; }
    if (req.method === 'GET' && readDelayMs) await new Promise((r) => setTimeout(r, readDelayMs));
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const answer = await handleFrameworkIdea(request, env);
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
    return;
  }
  if (url.pathname === '/api/research') {
    if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"configured":true}'); return; }
    generations++;
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    const parts = REPORT.match(/[\s\S]{1,40}/g);
    for (const p of parts) { res.write(`${JSON.stringify({ type: 'text', text: p })}\n`); await new Promise((r) => setTimeout(r, writeDelayMs / parts.length)); }
    res.end();
    return;
  }
  if (url.pathname.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  // This suite drives the shared STORE; the committed archive (data/framework-ideas/) is a separate
  // fallback layer that would mask a down store (an archived company reads as a saved copy, not
  // "unreadable"). Serve an empty archive index so the store is the only source the checks exercise.
  if (url.pathname === '/data/framework-ideas/index.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ideas":{}}'); return; }
  if (url.pathname === '/js/data/ai-insights-live.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(WRITER_STUB); return; }
  try {
    const file = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad path');
    const body = readFileSync(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];

async function device() {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/#/research/funnel?scope=universe`);
  await page.locator('.fnl-grid').waitFor({ timeout: 30000 });
  await page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').first().waitFor({ timeout: 30000 });
  return { context, page };
}
// Open the popup on the n-th row and switch to the 5-Minute Idea view. Returns the ticker.
async function openIdea(page, n = 0) {
  await page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').nth(n).click();
  await page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  await page.click('[data-fwd-view="idea"]');
  const sub = await page.locator('.fwd-hero-id p').textContent();
  return String(sub || '').split('·')[0].trim();
}
const status = (page) => page.locator('[data-fwd-status]').textContent();
const stateOf = (page) => page.locator('[data-fwd-report]').getAttribute('data-state');
const waitState = (page, s, timeout = 8000) => page.waitForFunction((want) => document.querySelector('[data-fwd-report]')?.dataset.state === want, s, { timeout });
// SHOTS=<dir> saves the report block in each state, for a by-eye review in both themes.
const SHOTS = process.env.SHOTS || '';
const shot = async (page, name) => {
  if (!SHOTS) return;
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await page.locator('[data-fwd-report]').screenshot({ path: `${SHOTS}/${name}-${theme}.png` }).catch(() => {});
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
};
const closePopup = async (page) => { await page.keyboard.press('Escape'); await page.locator('.fwd-switch').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {}); };

try {
  // 1 + 2. Device A: nothing saved. The block opens checking, then offers Generate; Generate writes once.
  readDelayMs = 900;
  const A = await device();
  const tickerA = await openIdea(A.page, 0);
  ok('the block opens on "Looking for a saved copy…", not on a button',
    (await shot(A.page, '1-checking'), true) && (await stateOf(A.page)) === 'checking' && /Looking for a saved copy/.test(await status(A.page)) && (await A.page.locator('[data-fwd-report] [data-fwd-run]').count()) === 0);
  // The "What the Street says" broker valuation table in the 5-Minute Idea panel renders either the
  // table (with the client's columns) or a NAMED absence — it never silently vanishes, which is what
  // a company with no captured brokers used to do. Company-agnostic: the first funnel row may or may
  // not carry broker reports, and the mount refills the block once the feed lands.
  {
    const body = A.page.locator('[data-fwd-street-body]');
    await body.waitFor({ timeout: 8000 });
    await A.page.waitForFunction(() => {
      const el = document.querySelector('[data-fwd-street-body]');
      return el && !/Reading broker reports/.test(el.textContent || '');
    }, { timeout: 9000 }).catch(() => {});
    if (await body.locator('.fwd-brk-tbl').count()) {
      const heads = (await body.locator('.fwd-brk-tbl thead th').allInnerTexts()).map((h) => h.toLowerCase().trim());
      ok(`Street table carries the client's columns (${heads.join(' | ')})`,
        heads.includes('recommendation') && heads.includes('target') && heads.includes('revenue growth') && heads.some((h) => h.includes('eps')));
      ok('every Street <th> carries scope=col', (await body.locator('.fwd-brk-tbl thead th:not([scope="col"])').count()) === 0);
    } else {
      const note = (await body.locator('[data-fwd-street-note]').textContent().catch(() => '')) || '';
      ok(`Street block names the absence rather than vanishing — ${note.slice(0, 54)}`, /No broker report naming/i.test(note));
    }
  }
  await waitState(A.page, 'none');
  readDelayMs = 0;
  ok('with nothing saved, the reader is told so and offered Generate',
    /No report yet/.test(await status(A.page)) && await A.page.locator('[data-fwd-report] [data-fwd-run]').isVisible(), tickerA);
  await shot(A.page, '2-none');
  writeDelayMs = SHOTS ? 2500 : 300;
  await A.page.click('[data-fwd-report] [data-fwd-run]');
  if (SHOTS) { await A.page.waitForTimeout(1200); await shot(A.page, '3-writing'); }
  await waitState(A.page, 'saved', 10000);
  writeDelayMs = 300;
  await shot(A.page, '4-saved-generated');
  ok('Generate makes exactly one generation call and saves the report for everyone',
    generations === 1 && store.get(tickerA)?.text === REPORT && /Saved for everyone/.test(await status(A.page)), `generations=${generations}`);
  ok('the written report replaces the quick read', /Delhi T3 tender/.test(await A.page.locator('[data-fwd-report-out]').textContent()) && (await A.page.locator('[data-fwd-quick]').getAttribute('hidden')) !== null);
  await closePopup(A.page);

  // 3. Device B: a different reader, fresh storage. The saved copy is there at once; nothing is spent.
  const B = await device();
  const tickerB = await openIdea(B.page, 0);
  await waitState(B.page, 'saved');
  const statusB = await status(B.page);
  ok('a second device sees the saved copy and the date it was generated', tickerB === tickerA && /Saved copy · generated \d{1,2} \w{3} \d{4} · shared with the desk/.test(statusB), statusB);
  ok('…with the report itself on screen', /Delhi T3 tender/.test(await B.page.locator('[data-fwd-report-out]').textContent()));
  ok('…and no Generate button, and no generation call', (await B.page.locator('[data-fwd-report] [data-fwd-run]').count()) === 0 && generations === 1, `generations=${generations}`);
  await shot(B.page, '5-saved-second-device');
  const regen = B.page.locator('[data-fwd-regen]');
  await regen.click();
  await shot(B.page, '6-regenerate-armed');
  ok('Regenerate is deliberate: the first press only asks, and spends nothing',
    /Replace for everyone\?/.test(await regen.textContent()) && (await regen.getAttribute('data-armed')) === 'true' && generations === 1);
  await closePopup(B.page);

  // 4. Device C, store down: a different company. The failure is named; it is not "No report yet".
  storeDown = true;
  const C = await device();
  const tickerC = await openIdea(C.page, 1);
  await waitState(C.page, 'unreadable');
  await shot(C.page, '7-unreadable');
  const statusC = await status(C.page);
  ok('an unreadable store says it could not check — never "No report yet"', /Couldn’t check for a saved copy/.test(statusC) && !/No report yet/.test(statusC), statusC);
  ok('…offering Check again first, and generating only as "Generate anyway"',
    await C.page.locator('[data-fwd-recheck]').isVisible() && (await C.page.locator('[data-fwd-report] [data-fwd-run]').textContent()).includes('Generate anyway'));
  storeDown = false;
  await C.page.click('[data-fwd-recheck]');
  await waitState(C.page, 'none');
  ok('Check again, with the store back, gives the real answer', /No report yet/.test(await status(C.page)), tickerC);

  // 5. Still device C: generate, then close the popup at once. The report is still saved for the desk.
  writeDelayMs = 1500;
  await C.page.click('[data-fwd-report] [data-fwd-run]');
  await C.page.waitForFunction(() => document.querySelector('[data-fwd-report]')?.dataset.state === 'writing', null, { timeout: 5000 });
  await closePopup(C.page);
  const deadline = Date.now() + 10000;
  while (!store.get(tickerC) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
  ok('closing the popup mid-run no longer throws the report away — it is saved for the desk', store.get(tickerC)?.text === REPORT, tickerC);
  writeDelayMs = 300;
  const D = await device();
  await openIdea(D.page, 1);
  await waitState(D.page, 'saved');
  ok('…and the next reader reads it free', /shared with the desk/.test(await status(D.page)) && generations === 2, `generations=${generations}`);

  // 6. Device E opens a company another reader is writing right now: it waits, spends nothing, and
  //    paints their report when it lands (the claim is the Worker's own, taken by "someone else").
  const E = await device();
  await E.page.locator('[data-table-scroll] tbody tr:not([aria-hidden="true"])').nth(2).click();
  await E.page.locator('.fwd-switch').waitFor({ timeout: 8000 });
  const tickerE = String(await E.page.locator('.fwd-hero-id p').textContent()).split('·')[0].trim();
  await closePopup(E.page);   // the block reads as the popup opens, so the claim must exist first
  store.claim(tickerE, { id: 'another-reader' });
  await openIdea(E.page, 2);
  await waitState(E.page, 'waiting');
  ok('a company someone else is writing says so, and offers only "Generate anyway"',
    /Someone on the desk is writing this report now/.test(await status(E.page)) &&
    (await E.page.locator('[data-fwd-report] [data-fwd-run]').textContent()).includes('Generate anyway') && generations === 2, tickerE);
  store.set(tickerE, { text: REPORT });
  await waitState(E.page, 'saved', 15000);
  ok('…and paints their report when it lands, without a generation call', /shared with the desk/.test(await status(E.page)) && generations === 2, `generations=${generations}`);

  ok('no uncaught page errors', errors.length === 0, errors.join(' | '));
  for (const d of [A, B, C, D, E]) await d.context.close();
} catch (error) {
  failures++;
  console.log(`  FAIL  ${error.message}`);
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${failures ? 'FAILED' : 'PASSED'} — ${Math.max(0, checks - failures)}/${checks} checks`);
process.exit(failures ? 1 : 0);
