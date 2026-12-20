// A failed code download must not leave the dashboard on "Loading…" for ever (public/index.html,
// window.__glowBootFailed). On CI the embedded Framework page stayed on the loading screen for 30 s
// after `/js/ui/column-order.js` was cut off (net::ERR_ABORTED, 16-19 Dec 2026): the browser
// abandons the whole module graph and nothing retried it. This drives the real page and cuts the
// same file off: once (the page must reload by itself and boot), then every time (it must reload
// once, then show a message with a Reload button and stop, never loop). No egress: every other
// origin is answered 503, as the template suite does.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || 'playwright'}/index.mjs`).catch(() => import('playwright'));

const root = resolve('public');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  // No Worker here: /api/ and the service worker are absent, as on a plain static origin.
  if (path.startsWith('/api/') || path === '/sw.js') { res.writeHead(404); res.end(); return; }
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
  if (!file.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
  try {
    const bytes = readFileSync(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(bytes);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const CUT = '/js/ui/column-order.js';

async function visit(cutTimes) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  let cut = 0, loads = 0;
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.fulfill({ status: 503, body: '' });
    // Count page loads by the document requests: a failed graph reloads before `load` would fire.
    if (route.request().resourceType() === 'document') loads++;
    if (url.pathname === CUT && cut < cutTimes) { cut++; return route.abort('aborted'); }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/#/research/ai-alerts?scope=universe`);
  return { context, page, errors, loads: () => loads, cuts: () => cut };
}

try {
  // 1. Cut off once: one automatic reload, then the shell mounts.
  {
    const run = await visit(1);
    await run.page.locator('#tabbar-mount [data-tab-id]').first().waitFor({ timeout: 30000 });
    assert.equal(run.cuts(), 1, 'the code file was cut off once');
    assert.equal(run.loads(), 2, 'the page reloaded exactly once by itself');
    assert.equal(await run.page.locator('[data-boot-failed]').count(), 0, 'no failure message once the reload booted');
    assert.deepEqual(run.errors, [], 'the recovery throws nothing');
    await run.context.close();
    console.log('PASS a code file cut off once: the page reloads once by itself and the dashboard opens');
  }
  // 2. Cut off every time: one reload, then a message and a Reload button, and no loop.
  {
    const run = await visit(Infinity);
    const alert = run.page.locator('[data-boot-failed]');
    await alert.waitFor({ timeout: 30000 });
    await run.page.waitForTimeout(1500);
    assert.equal(run.loads(), 2, 'one automatic reload, then it stops');
    assert.match(await alert.innerText(), /could not finish loading/);
    assert.equal(await run.page.getByText('Loading Glow Central Research').count(), 0, 'the loading text is replaced');
    // The button reloads on request (and, still failing, shows the message again without looping).
    await alert.locator('button').click();
    await run.page.locator('[data-boot-failed]').waitFor({ timeout: 30000 });
    await run.page.waitForTimeout(1500);
    assert.equal(run.loads(), 3, 'Reload reloads once on request; nothing reloads by itself after it');
    assert.deepEqual(run.errors, [], 'the failure path throws nothing');
    await run.context.close();
    console.log('PASS a code file that never downloads: one automatic reload, then a message with Reload, no loop');
  }
  // 3. No failure: no reload and no message.
  {
    const run = await visit(0);
    await run.page.locator('#tabbar-mount [data-tab-id]').first().waitFor({ timeout: 30000 });
    await run.page.waitForTimeout(500);
    assert.equal(run.loads(), 1, 'a page whose code downloads is never reloaded');
    assert.equal(await run.page.locator('[data-boot-failed]').count(), 0);
    await run.context.close();
    console.log('PASS a normal visit is not reloaded');
  }
} finally {
  await browser.close();
  server.close();
}
