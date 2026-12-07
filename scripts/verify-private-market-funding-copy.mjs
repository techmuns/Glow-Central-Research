#!/usr/bin/env node
// The Inc42 copy job (scripts/copy-private-market-funding.mjs): only a newer, complete, no-smaller
// capture from Sattva's release is written. Offline: a stub transport stands in for the release.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copyFunding } from './copy-private-market-funding.mjs';
import { RESERVATION_ERROR } from './lib/private-market-news.mjs';

const disk = JSON.parse(readFileSync('public/data/private-market-news.json', 'utf8'));
const later = (v, ms = 86400000) => new Date(Date.parse(v) + ms).toISOString();
const run = async (release, { onDisk = disk } = {}) => {
  let written = null;
  const transport = { latest: async () => (release ? { asset: {} } : null), download: async () => structuredClone(release) };
  const result = await copyFunding({ transport, read: () => structuredClone(onDisk), write: (v) => { written = v; } });
  return { result, written };
};

// No release published yet: nothing is written.
let r = await run(null); assert.equal(r.result.status, 'no-release'); assert.equal(r.written, null);
// The same capture again: unchanged, nothing written.
r = await run(disk); assert.equal(r.result.status, 'unchanged'); assert.equal(r.written, null);
// A newer, complete capture is copied whole.
const newer = { ...structuredClone(disk), generatedAt: later(disk.generatedAt), sourceCheckedAt: later(disk.sourceCheckedAt), attemptedAt: later(disk.attemptedAt || disk.generatedAt) };
r = await run(newer); assert.equal(r.result.status, 'copied'); assert.equal(r.written.generatedAt, newer.generatedAt); assert.equal(r.written.deals.length, disk.deals.length);
// A capture still mid-walk (reservation phase) is not copied.
r = await run({ ...newer, error: RESERVATION_ERROR }); assert.equal(r.result.status, 'walk-in-progress'); assert.equal(r.written, null);
// An OLDER capture never replaces a newer one on disk.
r = await run(disk, { onDisk: newer }); assert.equal(r.result.status, 'unchanged'); assert.equal(r.written, null);
// A newer capture holding fewer deals is refused, not written.
await assert.rejects(run({ ...newer, deals: newer.deals.slice(1) }), /Refusing a smaller funding capture/);
console.log('PASS private market funding copy: no release, unchanged, newer copied whole, mid-walk skipped, older never replaces newer, smaller refused');
