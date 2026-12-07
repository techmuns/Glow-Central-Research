#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { watchAppUpdates } from '../public/js/core/app-updates.js';

const doc = new EventTarget(), win = new EventTarget();
doc.visibilityState = 'visible';
for (const unavailable of [undefined, null, {}]) {
  watchAppUpdates(unavailable, { doc, win, schedule: () => assert.fail('unavailable worker started a timer') })();
}
let clock = 0, callback, cancelled = 0, calls = 0, resolve;
const registration = { update: () => { calls++; return new Promise(done => { resolve = done; }); } };
const stop = watchAppUpdates(registration, { doc, win, now: () => clock, intervalMs: 300000,
  schedule: fn => { callback = fn; return 7; }, cancel: id => { assert.equal(id, 7); cancelled++; } });
win.dispatchEvent(new Event('focus')); assert.equal(calls, 0);
clock = 300000; doc.visibilityState = 'hidden'; await callback(); assert.equal(calls, 0);
doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange'));
assert.equal(calls, 1);
clock = 600000; win.dispatchEvent(new Event('online')); assert.equal(calls, 1, 'in-flight check coalesces');
resolve(); await Promise.resolve();
await Promise.resolve();
registration.update = async () => { calls++; throw Error('offline'); };
await callback(); assert.equal(calls, 2, 'offline does not reject the lifecycle callback');
clock = 900000; await callback(); assert.equal(calls, 3, 'failed check can recover at next cadence');
clock = 1200000; registration.waiting = {}; await callback(); assert.equal(calls, 3, 'a prepared release can wait for this visit to end');
stop(); clock = 1500000; await callback(); win.dispatchEvent(new Event('focus'));
assert.equal(calls, 3); assert.equal(cancelled, 1);
console.log('PASS staged worker updates, bounded visible/focus/online app-version checks, single flight, offline recovery and cleanup.');

// Run the shipped worker's install, fetch and activate handlers with an existing
// cache. Even the previous app's reload listener is safe when no takeover occurs.
const listeners = new Map(), buckets = new Map([['sattva-dashboard-previous', new Map()]]);
const url = key => new URL(key.url || key, 'https://fixture.test').href;
const caches = {
  keys: async () => [...buckets.keys()], delete: async key => buckets.delete(key),
  open: async key => {
    if (!buckets.has(key)) buckets.set(key, new Map());
    const data = buckets.get(key);
    return { put: async (k, v) => data.set(url(k), v), match: async k => data.get(url(k))?.clone() };
  },
};
let claims = 0, skipped = 0, revision = 1, failGraph = true;
const self = { location: new URL('https://fixture.test'), clients: { claim: async () => { claims++; } },
  skipWaiting: async () => { skipped++; }, addEventListener: (name, fn) => listeners.set(name, fn) };
vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
  self, caches, URL, Request, Response, AbortController, setTimeout, clearTimeout,
  fetch: async input => url(input).endsWith('/js/app.js') && failGraph ? new Response('', { status: 503 }) :
    new Response(url(input).endsWith('.json') ? JSON.stringify({ revision }) : '// fixture module'),
});
async function lifecycle(name) {
  const work = [];
  listeners.get(name)({ waitUntil: promise => work.push(promise) });
  await Promise.all(work);
}
await assert.rejects(lifecycle('install'), /Required app asset unavailable/);
assert(buckets.has('sattva-dashboard-previous'));
failGraph = false;
await lifecycle('install');
assert.equal(skipped, 0, 'installing cannot displace an open tab or frame');
assert.equal(claims, 0, 'a staged release must not claim a reader');
assert(buckets.has('sattva-dashboard-previous'), 'keep the old lazy module graph while waiting');
await lifecycle('activate');
assert.equal(claims, 1);
assert(!buckets.has('sattva-dashboard-previous'), 'retire the prior cache on activation');
revision++;
let reply;
listeners.get('fetch')({ request: new Request(url('/data/quotes.json'), { cache: 'reload' }),
  respondWith: promise => { reply = promise; } });
assert.deepEqual(await (await reply).json(), { revision: 2 });
console.log('PASS failed/successful installs preserve the open reader, cache handoff on activation, network-first data refresh');

// A8: a waiting release is offered as a notice, and only the reader's press moves it forward.
{
  const { offerAppUpdate } = await import('../public/js/core/app-updates.js');
  const made = [];
  const node = () => { const n = new EventTarget(); n.children = []; n.attrs = {}; n.style = {};
    n.setAttribute = (k, v) => { n.attrs[k] = v; }; n.append = (...c) => n.children.push(...c);
    n.appendChild = c => { n.children.push(c); return c; }; n.remove = () => { n.removed = true; };
    Object.defineProperty(n, 'innerHTML', { set() { n.children = []; } }); return n; };
  const doc = { body: node(), createElement: () => { const n = node(); made.push(n); return n; } };
  let reloads = 0; const win = { location: { reload: () => { reloads++; } } };
  const posted = [];
  const sw = new EventTarget(); sw.controller = null;
  const reg = new EventTarget(); reg.waiting = { postMessage: m => posted.push(m) };
  offerAppUpdate(reg, { doc, win, sw })();
  assert.equal(doc.body.children.length, 0, 'first install (no controller) shows nothing');
  { // …and the first worker claiming the page on a first visit is not a release change: no reload.
    const swFirst = new EventTarget(); swFirst.controller = null;
    offerAppUpdate(new EventTarget(), { doc, win, sw: swFirst });
    swFirst.controller = {}; swFirst.dispatchEvent(new Event('controllerchange'));
    assert.equal(reloads, 0, 'a first visit is never reloaded when its first worker takes control');
  }
  sw.controller = {};
  const stop = offerAppUpdate(reg, { doc, win, sw });
  const bar = doc.body.children[0];
  assert(bar && 'data-app-update' in bar.attrs, 'a waiting release shows the notice');
  assert.equal(posted.length, 0, 'nothing moves until the reader presses Refresh');
  const refresh = bar.children.find(c => 'data-app-update-refresh' in c.attrs);
  refresh.dispatchEvent(new Event('click'));
  assert.deepEqual(posted, [{ type: 'skip-waiting' }]);
  sw.dispatchEvent(new Event('controllerchange'));
  assert.equal(reloads, 1, 'the tab that asked reloads into the new release');
  stop();
  // Another tab: it may not keep running the old release (its later module loads would come from
  // the new one), so it moves too — at once when idle, after the reader finishes typing otherwise.
  const sw2 = new EventTarget(); sw2.controller = {}; const reg2 = new EventTarget();
  doc.body.children = [];
  offerAppUpdate(reg2, { doc, win, sw: sw2 });
  sw2.dispatchEvent(new Event('controllerchange'));
  assert.equal(reloads, 2, 'an idle other tab moves to the new release at once');
  const typingDoc = Object.assign(new EventTarget(), { body: node(), createElement: () => node(), visibilityState: 'visible', activeElement: { tagName: 'INPUT' } });
  const sw4 = new EventTarget(); sw4.controller = {};
  offerAppUpdate(new EventTarget(), { doc: typingDoc, win, sw: sw4 });
  sw4.dispatchEvent(new Event('controllerchange'));
  assert.equal(reloads, 2, 'a tab whose reader is typing is not reloaded under them');
  assert.equal(typingDoc.body.children.length, 1, 'it is told it will refresh when they finish typing');
  typingDoc.activeElement = null;
  typingDoc.dispatchEvent(new Event('focusout'));
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(reloads, 3, 'and it moves as soon as they leave the field');
  typingDoc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(reloads, 3, 'and only once');
  // Work in flight (a paid report being written, an answer streaming) holds the move even when idle
  // or hidden, and the tab moves as soon as the work has finished.
  const { holdAppReload, appReloadHeld } = await import('../public/js/core/app-updates.js');
  let finish; const report = new Promise((r) => { finish = r; });
  holdAppReload(report);
  assert(appReloadHeld(), 'a report being written holds the reload');
  const busyDoc = Object.assign(new EventTarget(), { body: node(), createElement: () => node(), visibilityState: 'hidden', activeElement: null });
  const sw5 = new EventTarget(); sw5.controller = {};
  offerAppUpdate(new EventTarget(), { doc: busyDoc, win, sw: sw5 });
  sw5.dispatchEvent(new Event('controllerchange'));
  assert.equal(reloads, 3, 'a tab writing a report is not reloaded, even hidden');
  assert.equal(busyDoc.body.children.length, 1, 'it says it will refresh once the report is saved');
  finish();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(reloads, 4, 'and moves as soon as the report has finished');
  // An update another tab already started (installing, its updatefound already fired) is still offered.
  const sw3 = new EventTarget(); sw3.controller = {}; const reg3 = new EventTarget();
  const installing = new EventTarget(); installing.state = 'installing'; reg3.installing = installing;
  doc.body.children = [];
  offerAppUpdate(reg3, { doc, win, sw: sw3 });
  assert.equal(doc.body.children.length, 0, 'nothing to offer while it is still installing');
  installing.state = 'installed'; reg3.installing = null; reg3.waiting = { postMessage() {} };
  installing.dispatchEvent(new Event('statechange'));
  assert.equal(doc.body.children.length, 1, 'an update already installing when the tab opened is offered once it waits');
  // The worker honours the explicit request.
  listeners.get('message')({ data: { type: 'skip-waiting' } });
  listeners.get('message')({ data: { type: 'other' } });
  assert.equal(skipped, 1, 'only an explicit skip-waiting message moves the release');
  console.log('PASS new-version notice: shown only when a release waits, moves only on the reader press, other tabs move too, never under a reader who is typing');
}
