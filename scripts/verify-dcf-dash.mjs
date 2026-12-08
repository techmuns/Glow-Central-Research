#!/usr/bin/env node
// verify-dcf-dash.mjs — E1's DCF-dashboard copy, offline: the normaliser and the shipped file.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { normaliseDcfDash } from './lib/dcf-dash.mjs';

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS  ${name}`); };

const doc = {
  generated_at: '2026-12-06T10:35:11.548Z',
  companies: [
    { ticker: 'TCS.NS', price: 2546, fair_value: 1287.6656, upside_pct: -0.4942, method: 'dcf', is_financial: false },
    { ticker: 'AUBANK.NS', price: 963, fair_value: 497.87567, upside_pct: -0.48299515057113185, method: 'ddm', is_financial: true },
    { ticker: 'M&M.NS', price: 3000, fair_value: 3300, upside_pct: 0.1, method: 'dcf' },
    { ticker: 'NOFAIR.NS', price: 100, fair_value: null, upside_pct: 0.2, method: 'dcf' },
    { ticker: 'ZERO.NS', price: 100, fair_value: 0, upside_pct: -1, method: 'dcf' },
    { ticker: 'BSEONLY.BO', price: 10, fair_value: 12, upside_pct: 0.2, method: 'dcf' },
  ],
};
const out = normaliseDcfDash(doc, '2026-12-08T00:00:00.000Z');
ok('the fair value, price and method are reproduced', () => assert.deepEqual(out.companies.TCS, { fair: 1287.67, upsidePct: -49.4, price: 2546, method: 'dcf' }));
ok('the published upside is shown as a percentage, not recomputed', () => assert.equal(out.companies.AUBANK.upsidePct, -48.3));
ok('a financial carries its dividend-model marker', () => assert.equal(out.companies.AUBANK.method, 'ddm') || assert.equal(out.companies.AUBANK.financial, true));
ok('a symbol with an ampersand is kept', () => assert.equal(out.companies['M&M'].upsidePct, 10));
ok('a row without a fair value is dropped, never zero-filled', () => assert.equal(out.companies.NOFAIR, undefined));
ok('a zero or negative fair value is counted apart and left out', () => { assert.equal(out.companies.ZERO, undefined); assert.equal(out.negativeFair, 1); });
ok('a non-NSE row is not filed under an NSE symbol', () => assert.equal(out.companies.BSEONLY, undefined));
ok('the source build date and the sync date travel separately', () => assert.equal(out.sourceGeneratedAt, doc.generated_at) || assert.equal(out.syncedAt, '2026-12-08T00:00:00.000Z'));
ok('counts add up', () => assert.equal(out.count + out.negativeFair + out.skipped, doc.companies.length));
ok('an index with no list is refused', () => assert.throws(() => normaliseDcfDash({})));

const shipped = new URL('../public/data/dcf-dash.json', import.meta.url);
if (existsSync(shipped)) {
  const file = JSON.parse(readFileSync(shipped, 'utf8'));
  ok('the shipped copy names its source and dates', () => assert.ok(file.source && file.sourceGeneratedAt && file.syncedAt));
  ok('the shipped copy covers the NSE universe it publishes', () => assert.ok(file.count >= 500, `count ${file.count}`));
  ok('every shipped row has a positive fair value and a finite upside', () => {
    for (const [sym, r] of Object.entries(file.companies)) assert.ok(r.fair > 0 && Number.isFinite(r.upsidePct), sym);
  });
}
// The Framework tab's refresh (funnel-fundamentals.js): a dashboard re-read that drops a company clears its
// old figures, and one that fails keeps the last good ones (reviews on #1655).
{
  let dashDoc = { sourceGeneratedAt: '2026-12-06T00:00:00Z', count: 1, companies: { AAA: { fair: 100, upsidePct: 10, price: 90, method: 'dcf' } } };
  let dashFails = false;
  const screenDoc = { companies: [{ ticker: 'AAA' }, { ticker: 'BBB' }] };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (p) => {
    if (String(p).includes('dcf-dash') && dashFails) return new Response('', { status: 500 });
    return new Response(JSON.stringify(String(p).includes('dcf-dash') ? dashDoc : screenDoc), { headers: { 'content-type': 'application/json' } });
  };
  const ff = await import('../public/js/data/funnel-fundamentals.js');
  await ff.load();
  ok('the dashboard figure is joined on load', () => assert.equal(ff.byTicker('AAA').dcfDashFair, 100));
  dashFails = true;
  const failed = await ff.refresh({ screen: false, dash: true });
  ok('a failed dashboard re-read reports it and keeps the last good figures', () => {
    assert.deepEqual(failed, { screenOk: false, dashOk: false });
    assert.equal(ff.byTicker('AAA').dcfDashFair, 100);
  });
  dashFails = false;
  dashDoc = { sourceGeneratedAt: '2026-12-13T00:00:00Z', count: 0, companies: {} };
  const dropped = await ff.refresh({ screen: false, dash: true });
  ok('a company the new snapshot no longer covers loses its old figures', () => {
    assert.deepEqual(dropped, { screenOk: false, dashOk: true });
    const r = ff.byTicker('AAA');
    for (const k of ['dcfDashFair', 'dcfDashUpsidePct', 'dcfDashMethod', 'dcfDashPrice', 'dcfDashBuiltAt']) assert.equal(r[k], undefined, k);
    assert.equal(ff.meta().dcfDash.builtAt, '2026-12-13T00:00:00Z');
  });
  globalThis.fetch = realFetch;
}
console.log(`\nverify-dcf-dash: ${passed} passed, 0 failed`);
