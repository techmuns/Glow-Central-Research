#!/usr/bin/env node
// B5 (client call, Dec 2026): sector news for the Private Market. Offline.
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
// Built now by this builder from the committed news capture: main's job rewrites the shipped file after
// every capture with main's word lists, so a change to the lists is checked on its own output.
const freshOut = join(mkdtempSync(join(tmpdir(), 'sector-news-')), 'private-sector-news.json');
execFileSync(process.execPath, ['scripts/build-private-sector-news.mjs'], { env: { ...process.env, PRIVATE_SECTOR_NEWS_OUT: freshOut }, stdio: 'ignore' });
const file = JSON.parse(readFileSync(freshOut, 'utf8'));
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

// B3: every family private company is placed in a sector — its own deal's sector first, else the
// reviewed list — and a company on neither is named, never guessed.
const { familySectors, reviewedSectorOf, FAMILY_PRIVATE_SECTORS, FAMILY_PRIVATE_UNPLACED, unplacedWhy } = await import('../public/js/data/family-private-sectors.js');
assert(FAMILY_PRIVATE_SECTORS.every((x) => SECTORS_WITH_TERMS.includes(x.sector) && x.basis), 'every reviewed sector is a sector with a word list, with its reason');
const book = JSON.parse(readFileSync('public/data/portfolio-companies.json', 'utf8')).privateCompanies;
const bookNames = new Set(book.map((c) => c.name));
assert(FAMILY_PRIVATE_SECTORS.every((x) => bookNames.has(x.name)), 'every reviewed name is a company in the book');
assert.equal(reviewedSectorOf({ name: 'Perplexity' })?.sector, 'AI');
assert.equal(reviewedSectorOf({ name: 'Perplexity Pvt Ltd' })?.sector, 'AI', 'legal suffixes do not matter');
assert.equal(reviewedSectorOf({ name: 'A K Enterprises' }), null, 'a trading firm is not given a sector');
const placed = familySectors([{ id: 'a', name: 'Perplexity' }, { id: 'b', name: 'Zepto' }, { id: 'c', name: 'A K Enterprises' }],
  (c) => (c.id === 'b' ? 'Consumer Services' : c.id === 'a' ? 'Enterprise Tech' : null));
assert.deepEqual(placed.bySector.get('Enterprise Tech'), [{ name: 'Perplexity', from: 'deal', basis: null, source: null }], 'a captured deal\'s sector wins over the reviewed list');
assert.deepEqual(placed.bySector.get('Consumer Services').map((x) => x.name), ['Zepto']);
assert.deepEqual(placed.unknown, ['A K Enterprises']);
assert(FAMILY_PRIVATE_SECTORS.every((x) => !x.source || /^https:\/\//.test(x.source)), 'a web-search source is an https link');
assert(FAMILY_PRIVATE_UNPLACED.every((x) => bookNames.has(x.name) && x.why && !reviewedSectorOf(x)), 'an unplaced company is in the book, says why, and has no sector');
const real = familySectors(book);
assert(real.unknown.every((n) => unplacedWhy(n)), 'every company with no sector says what the search found');
assert.equal(real.unknown.length, FAMILY_PRIVATE_UNPLACED.length);
assert(real.bySector.size >= 8 && real.unknown.length + [...real.bySector.values()].flat().length === book.length, 'the shipped book: every company either placed or named');
console.log(`PASS family private sectors: ${book.length - real.unknown.length} of ${book.length} placed (deal sector or a web-sourced reviewed list); ${real.unknown.length} named with what the search found`);
