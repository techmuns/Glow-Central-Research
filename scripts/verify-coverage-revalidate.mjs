#!/usr/bin/env node
// coverage.revalidateBook — the returning-reader freshness check for the COMMITTED portfolio book.
// Pure logic, offline (the fetch is injected). Run: `node scripts/verify-coverage-revalidate.mjs`
//
// It refreshes only the committed fallback layer: a changed book is adopted and repaints; an unchanged
// one is a no-op; a failed read never changes the book; and while a live Family overlay is present it is
// never overridden (holdings() stays the family book, no needless repaint).

import assert from 'node:assert/strict';
import * as coverage from '../public/js/data/coverage.js';

let failures = 0, count = 0;
async function test(name, fn) {
  count++;
  try { await fn(); console.log(`  PASS  ${name}`); }
  catch (error) { failures++; console.log(`  FAIL  ${name}\n        ${error.message}`); }
}

const book = (tickers) => ({
  holdings: tickers.map((t) => ({ isin: `INE${t}0`, ticker: t, name: `${t} Ltd`, sector: 'Health', holdingCategories: ['Direct Equity'] })),
  asOf: '2026-08-29', source: 'techmuns/GlowVentures', sourceRevision: tickers.join(','),
});
const res = (payload, status = 200) => async () => new Response(payload == null ? '' : JSON.stringify(payload), { status });

coverage.prime(book(['AAA', 'BBB']));
let changes = 0;
coverage.onChange(() => { changes += 1; });

await test('a changed committed book is adopted and repaints scoped tabs', async () => {
  const r = await coverage.revalidateBook({ fetchImpl: res(book(['AAA', 'BBB', 'CCC'])) });
  assert.equal(r, true);
  assert.equal(coverage.tracked().length, 3);
  assert.ok(changes >= 1, 'onChange fired');
});

await test('an unchanged committed book is a no-op — no repaint', async () => {
  const before = changes;
  const r = await coverage.revalidateBook({ fetchImpl: res(book(['AAA', 'BBB', 'CCC'])) });
  assert.equal(r, false);
  assert.equal(changes, before, 'no repaint on an unchanged book');
});

await test('a failed read never changes the book (HTTP error or a throw)', async () => {
  const before = changes;
  assert.equal(await coverage.revalidateBook({ fetchImpl: res(null, 503) }), false);
  assert.equal(await coverage.revalidateBook({ fetchImpl: async () => { throw new Error('network'); } }), false);
  assert.equal(coverage.tracked().length, 3, 'book unchanged after failures');
  assert.equal(changes, before, 'no repaint on a failed read');
});

await test('an empty or malformed payload is refused, never an empty book', async () => {
  assert.equal(await coverage.revalidateBook({ fetchImpl: res({ holdings: [] }) }), false);
  assert.equal(await coverage.revalidateBook({ fetchImpl: res({ notABook: true }) }), false);
  assert.equal(coverage.tracked().length, 3);
});

await test('a live Family overlay is never overridden by the committed re-read', async () => {
  coverage.useFamilyBook(book(['AAA', 'BBB', 'CCC', 'DDD']).holdings, '2026-08-29');
  assert.equal(coverage.tracked().length, 4, 'family overlay is authoritative');
  const before = changes;
  const r = await coverage.revalidateBook({ fetchImpl: res(book(['ZZZ'])) });
  assert.equal(r, false, 'committed re-read does not change the effective scope while family is present');
  assert.equal(coverage.tracked().length, 4, 'family book still drives the scope');
  assert.equal(changes, before, 'no needless repaint while the family overlay is present');
});

console.log(`\nverify-coverage-revalidate: ${count - failures}/${count} passed`);
process.exit(failures ? 1 : 0);
