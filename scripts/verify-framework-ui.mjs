// verify-framework-ui.mjs — the Framework tab in a real browser, against the real shared store.
// GLOW-OWNED. Serves public/ and stands up /api/framework backed by the actual FrameworkStore on
// node:sqlite, then drives two devices: one scores a company, the other sees it. No egress.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FrameworkStore } from '../worker/framework-store.mjs';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff' };

// A7b: a crafted AI-answers file (framework-answers.json) for ONE real company, so the test drives the
// AI-read layer in the real tab. Every criterion reads 2 from a cited concall; one citation carries a
// url (a link); the gate reads a cited Pass. The company is not Tips Music (which the test types into).
const fwJson = JSON.parse(readFileSync(resolve(root, 'data/framework.json'), 'utf8'));
const aiTarget = fwJson.companies.find((c) => c.ticker && c.key !== 'TIPSMUSIC');
const aiTargetName = aiTarget?.name || '';
const aiFirstKey = fwJson.criteria[0].key;
const aiFixture = {
  version: 1, answerVersion: 1, model: 'gpt-6-luna', generatedAt: new Date().toISOString(),
  companies: aiTarget ? {
    [aiTarget.key]: {
      ticker: aiTarget.ticker, name: aiTarget.name, answeredAt: new Date().toISOString(), model: 'gpt-6-luna', answerVersion: 1,
      answers: Object.fromEntries(fwJson.criteria.map((c, i) => [c.key, {
        score: 2, confidence: 'high',
        rationale: `Reads 2 on ${c.label} from the Q2 FY27 concall.`,
        citations: [{ kind: 'concall', label: 'Q2 FY27 concall', url: i === 0 ? `https://www.screener.in/company/${aiTarget.ticker}/` : null, date: '2026-10-20' }]
          // two sources on one answer: the drill must draw them as separate items, never run together
          .concat(i === 1 ? [{ kind: 'financials', label: 'Screener fundamentals', url: `https://www.screener.in/company/${aiTarget.ticker}/`, date: null }] : []),
      }])),
      gate: { value: 'pass', rationale: 'Clean governance per the annual report.', citations: [{ kind: 'announcement', label: 'Annual report FY27', url: null, date: '2026-07-01' }] },
      evidenceKinds: ['concall', 'announcement'], sourceCount: 2,
    },
  } : {},
};

const db = new DatabaseSync(':memory:');
let clock = 0;
const store = new FrameworkStore({
  sql: { exec: (sql, ...a) => { const rows = db.prepare(sql).all(...a); return { toArray: () => rows }; } },
  transactionSync: (fn) => { db.exec('BEGIN'); try { const o = fn(); db.exec('COMMIT'); return o; } catch (e) { db.exec('ROLLBACK'); throw e; } },
}, { now: () => (clock += 1000) });

const readBody = (req) => new Promise((done) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => done(b)); });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  res.setHeader('cache-control', 'no-cache');
  if (url.pathname === '/api/framework') {
    try {
      if (req.method === 'POST') {
        const input = JSON.parse(await readBody(req));
        const result = store.apply(input?.intents);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ ok: true, ...result.snapshot, outcomes: result.outcomes, checkedAt: new Date().toISOString() }));
        return;
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true, ...store.snapshot() }));
    } catch (e) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, reason: String(e?.message || e) })); }
    return;
  }
  if (url.pathname.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); return; }
  if (url.pathname === '/data/framework-answers.json') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(aiFixture)); return; }
  try {
    const file = resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
    if (file !== resolve(root, 'index.html') && !file.startsWith(root + sep)) throw Error('bad');
    const body = readFileSync(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const pass = (m) => console.log('  PASS ', m);
const ROW = '[data-table-scroll] tbody tr:not([aria-hidden="true"])';

async function openTab(colorScheme = 'light') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The standalone Framework scoring grid is folded into the unified Framework tab (id 'funnel') and
  // hidden from the tab bar, but its route still resolves — so wait for its own content, not a tab chip.
  await page.goto(`${origin}/#/research/framework`, { waitUntil: 'domcontentloaded' });
  await page.locator('.fw-howto').waitFor({ timeout: 30000 });
  await page.locator(ROW).first().waitFor({ timeout: 30000 });
  return { ctx, page, errors };
}

const scoreOne = async (page, name) => {
  await page.locator('[data-table-search]').fill(name);
  await page.waitForTimeout(400);
  await page.locator(ROW).first().click();
  await page.locator('.fw-drill').waitFor({ timeout: 8000 });
};

try {
  const a = await openTab('light');

  // 1) renders the whole worksheet
  const rows = await a.page.locator(ROW).count();
  assert.ok(rows >= 40, `the worksheet renders the company list (${rows} rows on first paint)`);
  pass(`the worksheet renders (${rows} rows painted)`);
  assert.ok(/five criteria/i.test(await a.page.locator('#content-host').innerText()), 'the rubric is described in the head');
  pass('the rubric and scope note are shown');

  // 2) score a company in the rubric-guided drill
  await scoreOne(a.page, 'Tips Music');
  const crits = await a.page.locator('.fw-crit').count();
  assert.ok(crits >= 6, `the drill shows every criterion plus the gate (${crits} blocks)`);
  pass(`the drill is rubric-guided (${crits} blocks incl. the gate)`);
  await a.page.locator('.fw-crit .fw-score-btn[data-fw-value="2"]').first().click();
  await a.page.locator('.fw-crit').nth(1).locator('.fw-score-btn[data-fw-value="1"]').click();
  await a.page.locator('.fw-gate-btn-pass').click();
  await a.page.locator('.fw-why').first().fill('Durable catalogue, pricing power.');
  await a.page.locator('.fw-why').first().blur();
  await a.page.waitForTimeout(400);
  pass('scores, gate and a rationale are entered');

  // 3) the shared store received them
  const snap = store.snapshot();
  assert.equal(snap.values.TIPSMUSIC['score:business-quality'].value, 2, 'the score reached the shared store');
  assert.equal(snap.values.TIPSMUSIC.gate.value, 'pass', 'the gate reached the shared store');
  assert.ok(snap.values.TIPSMUSIC['why:business-quality'].value.includes('pricing power'), 'the rationale reached the shared store');
  pass('every edit reached the shared store');

  // 4) the table reflects them after the drill closes
  await a.page.keyboard.press('Escape');
  await a.page.waitForTimeout(500);
  await a.page.locator('[data-table-search]').fill('Tips Music');
  await a.page.waitForTimeout(400);
  const rowText = (await a.page.locator(ROW).first().innerText()).replace(/\s+/g, ' ');
  // The two typed criteria (business-quality 2, catalyst 1) reach the table; the AUTO-SCORE fills the
  // untyped criteria, so the displayed total is the typed sum PLUS whatever the live fundamentals
  // auto-score — never a fixed 3/10. Assert what the test actually means: a total that is at least the
  // typed sum, and the Pass gate, not a hardcoded number the daily funnel refresh invalidates.
  const total = Number(rowText.match(/(\d+)\/10\b/)?.[1]);
  assert.ok(total >= 3 && rowText.includes('Pass'), `the row shows the derived total and gate — "${rowText.slice(0, 80)}"`);
  pass('the overview row shows the derived total and the gate');

  // 5) a reload keeps them (shared store, not just this paint)
  await a.page.reload();
  await a.page.locator(ROW).first().waitFor({ timeout: 30000 });
  await scoreOne(a.page, 'Tips Music');
  assert.equal(await a.page.locator('.fw-crit .fw-score-btn[data-fw-value="2"]').first().getAttribute('aria-pressed'), 'true', 'the score survives a reload');
  pass('a reload keeps the scores (shared store)');

  // 5b) the AI-read layer (A7b): a company answered from its own documents shows AI-sourced cells in
  //     the overview, and the drill carries the reason + a linked source — and the desk still overrides.
  assert.ok(aiTarget, 'framework.json has a resolvable company to answer');
  await a.page.keyboard.press('Escape');
  await a.page.waitForTimeout(300);
  await a.page.locator('[data-table-search]').fill(aiTargetName);
  await a.page.waitForTimeout(400);
  const aiRowHtml = await a.page.locator(ROW).first().innerHTML();
  assert.ok(aiRowHtml.includes('fw-pill-ai'), 'an AI-read company shows AI-sourced score pills in the overview');
  assert.ok(aiRowHtml.includes('fw-gate-ai'), 'the AI governance read is marked in the overview');
  const aiRowText = (await a.page.locator(ROW).first().innerText()).replace(/\s+/g, ' ');
  assert.ok(/10\/10/.test(aiRowText) && aiRowText.includes('Pass'), `the AI answers drive the total + gate — "${aiRowText.slice(0, 80)}"`);
  pass('AI-read cells, total and gate show in the overview');

  await a.page.locator(ROW).first().click();
  await a.page.locator('.fw-drill').waitFor({ timeout: 8000 });
  const aiNote = a.page.locator('.fw-ai-note').first();
  await aiNote.waitFor({ timeout: 8000 });
  assert.ok(/AI read/i.test(await aiNote.innerText()), 'the drill shows the AI read with its one-line reason');
  assert.ok((await a.page.locator('a.fw-cite').count()) >= 1, 'the AI read links its cited source');
  // sources are separate items: two cited sources carry a separator between them, and a source with
  // nowhere to open is plain text — never link-coloured text that goes nowhere
  assert.ok((await a.page.locator('.fw-drill .fw-cites .fw-cite-sep').count()) >= 1, 'two cited sources are separated, not run together');
  assert.equal(await a.page.locator('.fw-drill span.fw-cite:not(.fw-cite-plain)').count(), 0, 'an unlinkable source is plain text');
  pass('the drill shows the AI reason and a linked source');

  // the desk's own score wins over the AI read (typed > AI > proxy), all the way to the shared store
  await a.page.locator('.fw-crit .fw-score-btn[data-fw-value="0"]').first().click();
  await a.page.waitForTimeout(400);
  assert.equal(store.snapshot().values[aiTarget.ticker][`score:${aiFirstKey}`].value, 0, 'a desk 0 overrides the AI read in the shared store');
  pass('the desk override wins over the AI read (typed > AI)');
  await a.page.keyboard.press('Escape');
  await a.page.waitForTimeout(300);

  // 5c) the Screener best-stocks view (A8): the title-row switch lists the funnel survivors on the same
  //     rubric, and switching back returns to the client list — no page errors either way.
  await a.page.keyboard.press('Escape');
  await a.page.waitForTimeout(200);
  await a.page.locator('[data-fw-view="screener"]').click();
  await a.page.waitForTimeout(500);
  assert.equal(await a.page.locator('[data-fw-view="screener"]').getAttribute('aria-pressed'), 'true', 'the Screener best-stocks view is active');
  assert.ok(/best stocks/i.test(await a.page.locator('#content-host').innerText()), 'the Screener view explains it is the screener best stocks');
  const screenerRows = await a.page.locator(ROW).count();
  assert.ok(screenerRows >= 1, `the Screener view lists the funnel survivors (${screenerRows} rows)`);
  await a.page.locator('[data-fw-view="client"]').click();
  await a.page.waitForTimeout(400);
  assert.equal(await a.page.locator('[data-fw-view="client"]').getAttribute('aria-pressed'), 'true', 'switching back returns to the client list');
  pass('the Framework switches between the client list and the Screener best stocks');

  // 6) a SECOND device sees the first device's scores
  const b = await openTab('dark');
  await scoreOne(b.page, 'Tips Music');
  assert.equal(await b.page.locator('.fw-gate-btn-pass').getAttribute('aria-pressed'), 'true', 'the second device sees the shared gate');
  assert.equal(await b.page.locator('.fw-crit .fw-score-btn[data-fw-value="2"]').first().getAttribute('aria-pressed'), 'true', 'the second device sees the shared score');
  pass('a second device sees the same shared scores');

  assert.deepEqual(a.errors, [], `no page errors on device A (${a.errors.join(' | ')})`);
  assert.deepEqual(b.errors, [], `no page errors on device B (${b.errors.join(' | ')})`);
  pass('zero page errors on both devices');
} finally {
  await browser.close();
  server.close();
}
console.log('\nAll framework UI checks passed');
