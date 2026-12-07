#!/usr/bin/env node
// B5 (client call, Dec 2026): sector news for the Private Market. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectorsOfHeadline, SECTOR_TERMS, MARKET_CHATTER } from '../public/js/data/private-sector-terms.js';
import { SECTORS_WITH_TERMS } from '../public/js/data/private-sector-terms.js';

const sectors = (t) => sectorsOfHeadline(t).map((x) => x.sector);
assert.deepEqual(sectors('UPI transactions rise 21% in November'), ['Fintech']);
assert.deepEqual(sectorsOfHeadline('UPI transactions rise 21% in November')[0].term, 'UPI', 'the matched word travels with the reading');
assert.deepEqual(sectors('Govt plans new incentives for electric vehicles and green hydrogen'), ['Cleantech']);
assert.deepEqual(sectors('Kolkata emerges as a new GCC hotspot'), ['Enterprise Services']);
assert.deepEqual(sectors('Quick commerce firms expand dark stores'), ['Ecommerce']);
assert(sectors('India unveils AI mission phase two').includes('AI'));
// Acronyms count only in capitals; words count on whole-word boundaries.
assert.deepEqual(sectors('Chai and samosa: a love story'), [], '"ai" inside a word is not AI');
assert.deepEqual(sectors('Said the minister on Tuesday'), [], 'lower-case "ai" is not AI');
assert.deepEqual(sectors('Revenue grows at Upington'), [], '"upi" inside a word is not UPI');
assert.deepEqual(sectors('Seven new hotels open in Goa'), ['Traveltech']);
assert.deepEqual(sectors('Hotelier memoir launched'), [], 'a longer word is not "hotels"');
// Share-price chatter is not sector news.
assert.deepEqual(sectors('Fintech shares surge 8% after results'), []);
assert.deepEqual(sectors('Buy Paytm; target price Rs 900: brokerage'), []);
assert.deepEqual(sectors('Trade Spotlight: How should you trade Chalet Hotels on December 3?'), []);
assert(MARKET_CHATTER.test('Nifty ends higher'));
// One headline may carry two sectors; each is one reading.
assert.deepEqual(sectors('Food delivery platforms face new gig workers law'), ['Consumer Services', 'Foodtech']);
assert(SECTORS_WITH_TERMS.length >= 18 && Object.values(SECTOR_TERMS).every((t) => t.length >= 3), 'every sector has a reviewed word list');

// The shipped file: shape, newest first, every item carries a word of its own sector, and the
// chatter rule holds on every item.
const file = JSON.parse(readFileSync('public/data/private-sector-news.json', 'utf8'));
assert.equal(file.version, 1); assert.equal(file.windowDays, 30);
assert.deepEqual(Object.keys(file.sectors).sort(), [...SECTORS_WITH_TERMS].sort(), 'one bucket per sector with a word list');
for (const [sector, { count, items }] of Object.entries(file.sectors)) {
  assert(count >= items.length && items.length <= file.keepPerSector);
  const stamps = items.map((i) => i.at || i.firstSeenAt || '');
  assert.deepEqual(stamps, [...stamps].sort().reverse(), `${sector}: newest first`);
  for (const i of items) {
    assert(sectorsOfHeadline(i.title).some((x) => x.sector === sector), `${sector}: "${i.title}" carries the sector's words`);
    assert(!MARKET_CHATTER.test(i.title));
  }
}
console.log('PASS private sector news: one reviewed word list per sector, headline-only whole-word matches, capital acronyms, share-price chatter left out; shipped file consistent');
