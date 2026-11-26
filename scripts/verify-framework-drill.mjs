#!/usr/bin/env node
// verify-framework-drill.mjs — what the Framework deep-dive popup colours and bolds, tested where it is
// decided (public/js/ui/framework-drill-tone.js). Offline: no server, no browser, no egress.
// Run: `node scripts/verify-framework-drill.mjs`.
//
// Three promises are held here: (1) the bolding of figures inside model-produced reasons can never
// let a character of that text reach the DOM as markup; (2) a number chip is green or red only where
// the 5-Minute Idea's own quick-read thresholds already said so — the same boundaries, unchanged; and
// (3) a score's colour and words are the score's and the desk rubric's own, nothing invented.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emphasizeFigures, fundTone, isGood, isBad, scoreTone, gateTone, totalTone, levelWords, FUND_RULES } from '../public/js/ui/framework-drill-tone.js';

let failures = 0, count = 0;
function test(name, fn) {
  count++;
  try { fn(); console.log(`  PASS  ${name}`); }
  catch (error) { failures++; console.log(`  FAIL  ${name}\n        ${error.message}`); }
}

const OPEN = '<b class="fwd-fig">';
const bolded = (html) => [...html.matchAll(/<b class="fwd-fig">(.*?)<\/b>/g)].map((m) => m[1]);
const withoutOurTags = (html) => html.replaceAll(OPEN, '').replaceAll('</b>', '');

// ---- 1) Safety ----------------------------------------------------------------------------------
test('model text never reaches the DOM as markup — only our <b> wrapper is unescaped', () => {
  const hostile = `<img src=x onerror=alert(1)> 42% <script>alert('x')</script> & "50+" </b><b>`;
  const html = emphasizeFigures(hostile);
  assert.ok(!/[<>]/.test(withoutOurTags(html).replace(/&lt;|&gt;/g, '')), `no raw angle bracket survives: ${html}`);
  assert.ok(html.includes('&lt;script&gt;') && html.includes('&amp;') && html.includes('&quot;'), 'the rest is escaped');
  assert.deepEqual(bolded(html), ['42%', '50+'], 'figures are still found');
});

test('bolding is decided on the raw text, so an escaped entity is never split', () => {
  const html = emphasizeFigures("Company's ROCE is 42% & rising");
  assert.ok(html.includes('&#39;'), 'the apostrophe entity is intact');
  assert.ok(!html.includes(`&#${OPEN}`), 'the 39 inside &#39; is not bolded');
  assert.deepEqual(bolded(html), ['42%']);
});

test('null, undefined and plain text pass through escaped and unbolded', () => {
  assert.equal(emphasizeFigures(null), '');
  assert.equal(emphasizeFigures(undefined), '');
  assert.equal(emphasizeFigures('No figures <here>'), 'No figures &lt;here&gt;');
});

// ---- 2) Which tokens are key figures --------------------------------------------------------------
test('figures with units, signs, currencies, ranges and ratios are bolded whole', () => {
  const html = emphasizeFigures('ROCE (42.4%), 50+ outlets, from ~388 to ~1794, a -100bps decline, ROCE/ROE (12.6%/11.6%), +66%, 0.36×, 10/10, ₹2,600 Cr, Rs 1,20,000 crore, 5-10 yr, 12.5-15% margin, PAT 13 to 536');
  assert.deepEqual(bolded(html), ['42.4%', '50+', '~388', '~1794', '-100bps', '12.6%', '11.6%', '+66%', '0.36×', '10/10', '₹2,600 Cr', 'Rs 1,20,000 crore', '5-10', '12.5-15%', '13', '536']);
});

test('names, periods, dates, years and bare single digits are left plain', () => {
  const html = emphasizeFigures('Delhi T3 tender, FY26, Q2FY26, COVID-19, a 3-yr view, 3y sales, in 2026, on 2026-08-14, on 14/08/2026, 3 players');
  assert.deepEqual(bolded(html), []);
});

// ---- 3) Number chips: the quick read's own thresholds, at their boundaries -------------------------
test('every rule boundary is the one the 5-Minute Idea already used', () => {
  const cases = [
    ['roce', 15, 'positive'], ['roce', 14.99, null],
    ['roe', 15, 'positive'], ['roe', 14.99, null],
    ['salesGrowth3y', 12, 'positive'], ['salesGrowth3y', 0, null], ['salesGrowth3y', -0.1, 'negative'],
    ['profitVar3y', 12, 'positive'], ['profitVar3y', 11.9, null], ['profitVar3y', -9, 'negative'],
    ['debtToEquity', 0.4, 'positive'], ['debtToEquity', 0.41, null], ['debtToEquity', 1.49, null], ['debtToEquity', 1.5, 'negative'],
    ['cashConversionPct', 80, 'positive'], ['cashConversionPct', 40, null], ['cashConversionPct', 39.9, 'negative'],
    ['divYieldPct', 2.5, 'positive'], ['divYieldPct', 2.49, null],
    ['pe', 54.9, null], ['pe', 55, 'negative'],
  ];
  for (const [key, v, tone] of cases) assert.equal(fundTone(key, v).tone, tone, `${key} ${v}`);
});

test('a metric with no rule, or no value, stays neutral — no threshold is invented', () => {
  for (const key of ['marketCapCr', 'pb', 'cmp', 'opmPct', 'pledgedPct']) assert.equal(fundTone(key, 999).tone, null, key);
  for (const v of [null, undefined, NaN, '42']) assert.equal(fundTone('roce', v).tone, null, String(v));
  assert.deepEqual(Object.keys(FUND_RULES).sort(), ['cashConversionPct', 'debtToEquity', 'divYieldPct', 'pe', 'profitVar3y', 'roce', 'roe', 'salesGrowth3y']);
});

test('a toned figure names the rule that coloured it', () => {
  assert.match(fundTone('roce', 22).rule, /15%/);
  assert.match(fundTone('debtToEquity', 2).rule, /1\.5×/);
  assert.ok(isGood('roce', 22) && !isBad('roce', 22) && isBad('pe', 60) && !isGood('pe', 60));
});

// ---- 4) Scores, gate and total: their own colours and the rubric's own words -----------------------
test('a score is its own tone, and a missing score is never red', () => {
  assert.deepEqual([2, 1, 0, null, undefined].map(scoreTone), ['positive', 'caution', 'negative', 'na', 'na']);
  assert.deepEqual(['pass', 'fail', null, 'unknown'].map(gateTone), ['positive', 'negative', 'na', 'na']);
});

test('the total follows the total badge bands, and a gate fail is red whatever the total', () => {
  assert.equal(totalTone(null), 'na');
  assert.equal(totalTone({ scoredCount: 0, gate: null }), 'na');
  assert.equal(totalTone({ scoredCount: 5, total: 10, gate: 'fail' }), 'negative');
  assert.equal(totalTone({ scoredCount: 5, total: 7 }), 'positive');
  assert.equal(totalTone({ scoredCount: 5, total: 4 }), 'caution');
  assert.equal(totalTone({ scoredCount: 5, total: 3 }), 'na');
});

test("the words beside a score are the desk rubric's own, for every shipped criterion", () => {
  const fw = JSON.parse(readFileSync(new URL('../public/data/framework.json', import.meta.url), 'utf8'));
  assert.ok(fw.criteria.length >= 5, 'the rubric ships its criteria');
  for (const c of fw.criteria) {
    for (const v of [0, 1, 2]) {
      const words = levelWords(c, v);
      const level = c.levels.find((l) => String(l).trim().startsWith(String(v)));
      assert.ok(words, `${c.key} ${v} has words`);
      assert.equal(words.toLowerCase(), level.replace(/^\s*\d\s*[-–—:.)]\s*/, '').trim().toLowerCase(), `${c.key} ${v} reproduces the rubric`);
    }
    assert.equal(levelWords(c, null), '', `${c.key}: no score, no words`);
  }
  assert.equal(levelWords({ levels: [] }, 2), '');
  assert.equal(levelWords(null, 2), '');
});

console.log(`\n${count - failures}/${count} passed`);
if (failures) { console.log('verify-framework-drill: FAILED'); process.exit(1); }
console.log('verify-framework-drill: OK');
