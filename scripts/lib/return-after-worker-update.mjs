// Exercise a real release handoff without clearing site storage or forcing a waiting
// worker to activate. Navigating away also releases this page's controlled iframes.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export async function returnAfterWorkerUpdate(page, { alreadyChecking = false, whileWaiting } = {}) {
  const url = page.url();
  const { started, script } = await page.evaluate(() => ({
    started: performance.timeOrigin, script: navigator.serviceWorker.controller.scriptURL,
  }));
  if (!alreadyChecking) await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state === 'installed', null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => performance.timeOrigin), started, 'app installation kept the same document');
  await whileWaiting?.();
  await page.goto('about:blank');
  // A new visit must use the same storage partition. Wait from the running workers
  // themselves so observing activation doesn't open a client that would prevent it.
  const deadline = Date.now() + 30000;
  while (true) {
    const workers = page.context().serviceWorkers().filter(w => w.url() === script);
    if ((await Promise.all(workers.map(w => w.evaluate(() =>
      self.registration.active?.state === 'activated' && !self.registration.waiting && !self.registration.installing
    ).catch(() => false)))).some(Boolean)) break;
    if (Date.now() >= deadline) throw Error('Prepared dashboard worker did not activate after its last reader left');
    await delay(50);
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
}
