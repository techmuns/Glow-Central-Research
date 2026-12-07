#!/usr/bin/env node
// GLOW-OWNED. Small gaps found on the live dashboard (7 Dec 2026), held fixed offline:
//  - All Alerts' source chips print each feed's as-of time; the Earnings chip once printed "Source as of
//    1796645580542". asOfText gives a readable IST date-time, a bare date a date, a label its own words.
//  - Private Market's Business models filter listed one mix up to a dozen times ("B2B-B2C", "B2C/B2B"…);
//    businessModelsOf reads the models a source names, once each, B2B2C kept whole.
import assert from 'node:assert/strict';

const { asOfText } = await import('../public/js/tabs/daily-alerts.js');
const { businessModelsOf } = await import('../public/js/tabs/private-market-news.js');
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log(`✓ ${name}`); };

ok('epoch milliseconds read as an IST date and time, never a raw number', () => {
  const s = asOfText(1796645580542);
  assert.equal(s, '07 Dec 2026, 05:43 pm IST');
  assert.ok(!/\d{13}/.test(s));
});
ok('an ISO timestamp reads in IST whatever the reader\'s own zone', () => assert.equal(asOfText('2026-12-07T04:00:00Z'), '07 Dec 2026, 09:30 am IST'));
ok('a bare date stays a date, with no invented clock', () => assert.equal(asOfText('2026-12-07'), '07 Dec 2026'));
ok('anything else is printed as the source wrote it', () => assert.equal(asOfText('Q2 FY27'), 'Q2 FY27'));
ok('one business model is one filter choice however the source spells the mix', () => {
  for (const v of ['B2B-B2C', 'B2B, B2C', 'B2C/B2B', 'B2B – B2C', 'B2C-B2B', 'B2B B2C']) assert.deepEqual(businessModelsOf(v), ['B2B', 'B2C'], v);
  assert.deepEqual(businessModelsOf('B2B2C, B2G'), ['B2B2C', 'B2G']); // B2B2C is its own model, not B2B + B2C
  assert.deepEqual(businessModelsOf('–'), []);                        // a dash is no model
});
console.log(`verify-live-gap-fixes: ${passed} passed`);
