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
