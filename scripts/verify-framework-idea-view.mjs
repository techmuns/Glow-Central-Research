#!/usr/bin/env node
// The Framework popup's "5-Minute Idea" one-pager, tested where it is decided — the pure parser and
// the tree builder in public/js/ui/framework-idea-view.js. No browser, no server, no egress.
// Run: `node scripts/verify-framework-idea-view.mjs`. The browser half is verify-framework-idea-view-ui.mjs.
//
// What it holds the module to:
//  - a SAVED report in the old shape ("- **Point** — sentence [KPI: …]") is read as a one-pager without
//    regenerating it, and so is the newer "### Theme" + bullets shape and its heading variants;
//  - "[Dashboard: …]" citations and the "dated 2026-11-13" beside them become numbered markers with
//    each source listed once, "[KPI: …]" becomes a tag, and no bracket leaks into the prose;
//  - a report that is not a one-pager is reported as such (the caller falls back to the research
//    renderer), never drawn as two empty boxes;
//  - model text can never become markup or a link: every string is escaped, only constructed http(s)
//    or #/ links survive.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ideaQuestion } from '../public/js/data/idea-question.js';
import {
  parseIdeaReport, keepListsWithTheirLeadIn, buildReportSheet, quickSheetHtml, toHtml, inlineSegments, figureSegments, sectionKind, prettyDate, withStage,
} from '../public/js/ui/framework-idea-view.js';

let failures = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  PASS  ${name}`); } catch (e) { failures += 1; console.log(`  FAIL  ${name}\n        ${e.message}`); }
};
const fixture = (f) => readFileSync(new URL(`./fixtures/five-minute-idea/${f}`, import.meta.url), 'utf8');
const textOf = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const count = (s, re) => (s.match(re) || []).length;

const legacy = fixture('travelfood-legacy.md');
const themed = fixture('themed.md');

test('a saved report in the old bullet shape reads as a one-pager', () => {
  const p = parseIdeaReport(legacy);
  assert.equal(p.ok, true);
  assert.deepEqual([p.verdict.call, p.verdict.word], ['watch', 'Watch']);
  assert.match(p.thesis, /^Outlets are scaling fast/);
  const like = p.sections.find((s) => s.kind === 'like');
  const dislike = p.sections.find((s) => s.kind === 'dislike');
  assert.deepEqual(like.themes.map((t) => t.title), ['Outlet base scaling fast', 'Delhi T3 concession expansion', 'Margin resilient despite traffic dip']);
  assert.deepEqual(dislike.themes.map((t) => t.title), ['New-outlet drag on margins', 'Traffic decline is a real headwind']);
  assert.ok(like.themes.every((t) => t.points.length === 1 && !t.points[0].startsWith('—')), 'the sentence after the bold lead is the theme\'s point');
  const figs = p.sections.find((s) => s.kind === 'figures');
  assert.equal(figs.tables[0].rows.length, 3);
  const watch = p.sections.find((s) => s.kind === 'watch');
  assert.equal(watch.items.length, 2);
  assert.equal(watch.paras.length, 1, 'the closing data-gap note is kept, not dropped');
});

test('the newer themed shape: ### themes with 2-3 bullets each', () => {
  const p = parseIdeaReport(themed);
  assert.equal(p.ok, true);
  assert.deepEqual([p.verdict.call, p.verdict.word], ['buy', 'Buy'], 'a bolded verdict word is read');
  const like = p.sections.find((s) => s.kind === 'like');
  assert.deepEqual(like.themes.map((t) => [t.title, t.points.length]), [['Deep technical moat and approvals', 2], ['Q1 FY27: a genuine execution jump', 3]]);
  const dislike = p.sections.find((s) => s.kind === 'dislike');
  assert.deepEqual(dislike.themes.map((t) => t.points.length), [2, 2]);
});

test('a list stays with the sentence that introduces it, and no word is changed', () => {
  const t = ['## Management\'s promises', '| What management promised | By when |', '| --- | --- |', '| Margin | FY27 |', '',
    'The earlier calls show numbers that lapse:', '- The 23% figure is gone.', '- The May target was dropped.', '', 'To its credit, the July promise was kept.', '',
    '## The big debate', '- **Bear case:** The fee is falling in two ways:', '  - a passive mix;', '  - free offers.', '', '  Meanwhile, costs grew.', '- **What settles it:** The Q3 margin.', '',
    '## Where growth comes from', '### Overseas', '- **Early.** It adds sales.', '  - The pipeline doubled.', '', '## The business', 'It earns three ways:', '- fees', '- folios'].join('\n');
  const p = parseIdeaReport(t), by = (k) => p.sections.find((s) => s.kind === k);
  assert.deepEqual(by('promises').paras, ['The earlier calls show numbers that lapse: The 23% figure is gone. The May target was dropped.', 'To its credit, the July promise was kept.']);
  assert.deepEqual(by('debate').items, ['**Bear case:** The fee is falling in two ways: a passive mix; free offers. Meanwhile, costs grew.', '**What settles it:** The Q3 margin.']);
  assert.equal(by('growth').themes[0].points.length, 2, 'points that no colon introduces stay points');
  assert.deepEqual([by('business').paras.length, by('business').items.length], [1, 2], 'a list that ends its section stays a list');
  const words = (s) => s.replace(/^\s*[-*•]\s+/gm, '').replace(/\s+/g, ' ');
  assert.equal(words(keepListsWithTheirLeadIn(t)), words(t));
});

test('heading variants and nested bullets', () => {
  const p = parseIdeaReport([
    '**Verdict:** Avoid. Leverage is rising faster than profit.',
    '', '**What we like:**', '- **Brand strength**', '  - Gross margin 52% vs 45% for peers', '  - Repeat purchase rate 60%',
    '', '### What We Don\'t Like', '- Net debt/EBITDA 3.1x and rising', '- Promoter pledge at 18%',
    '', '## Key Numbers', '- Revenue: ₹1,240 Cr', '- ROE: 9%', '', '## Watchlist', '- Q3 refinancing',
  ].join('\n'));
  assert.equal(p.ok, true);
  assert.equal(p.verdict.call, 'avoid');
  assert.equal(p.verdict.reason, 'Leverage is rising faster than profit.');
  const like = p.sections.find((s) => s.kind === 'like');
  assert.deepEqual(like.themes.map((t) => [t.title, t.points.length]), [['Brand strength', 2]], 'nested bullets belong to their bold lead');
  const dislike = p.sections.find((s) => s.kind === 'dislike');
  assert.equal(dislike.themes.length, 1, 'plain bullets gather under one untitled theme');
  assert.equal(dislike.themes[0].points.length, 2);
  assert.equal(p.sections.find((s) => s.kind === 'figures').items.length, 2);
  assert.equal(p.sections.find((s) => s.kind === 'watch').items.length, 1);
  for (const [h, k] of [['What we like', 'like'], ['What we don’t like', 'dislike'], ['WHAT WE DO NOT LIKE', 'dislike'], ['Key financials', 'figures'], ['What to watch', 'watch'], ['Risks', 'dislike'], ['Risks to the order book', null], ['Delhi T3 expansion', null]]) {
    assert.equal(sectionKind(h), k, `"${h}"`);
  }
});

test('a report that is not a one-pager is reported for the research-renderer fallback', () => {
  assert.equal(parseIdeaReport('Travel Food is a travel F&B concessionaire.\n\n## Summary\n- It runs 518 outlets.').ok, false);
  assert.equal(parseIdeaReport('').ok, false);
  assert.equal(parseIdeaReport('## What we like\n\n## What we don\'t like\n').ok, false, 'empty sections are not a one-pager');
});

test('citations become numbered markers, each source listed once; KPI brackets become tags', () => {
  const resolve = ({ name, date }) => (name === 'Con-call' && date === '2026-11-13' ? { href: 'https://example.com/call.pdf', title: 'Opens the call' } : null);
  const html = toHtml(buildReportSheet(parseIdeaReport(legacy), { resolve }));
  const text = textOf(html);
  assert.ok(!/\[Dashboard:|\[KPI:/.test(text), 'no bracket leaks into the prose');
  assert.ok(!/dated 2026-11-13|dated 2026-08-14/.test(text), 'the "dated …" beside a citation is folded into it');
  assert.ok(text.includes('dated disclosures from 14 Aug 2026 and 13 Nov 2026'), 'prose dates are kept, printed readably');
  assert.equal(count(html, /class="fwi-ref"/g), 5, 'one marker per citation');
  assert.equal(count(html, /class="fwi-kpi"/g), 5, 'one tag per KPI');
  const sources = html.slice(html.indexOf('class="fwi-sources"'));
  assert.equal(count(sources, /<li>/g), 3, 'three distinct sources: two dated calls and an undated one');
  assert.ok(sources.includes('href="https://example.com/call.pdf"'), 'a resolvable source is a link');
  assert.ok(sources.includes('Con-call · 13 Nov 2026') && sources.includes('Con-call · 14 Aug 2026'));
  assert.ok(html.indexOf('>1<') < html.indexOf('>2<'), 'numbered in reading order');
  assert.ok(/asset<sup class="fwi-ref">/.test(html), 'the marker sits on the word it supports');
  assert.ok(/<\/sup>\. This adds/.test(html), 'no stray space before the full stop');
  assert.ok(/<\/sup> directly threatens/.test(html), 'the space after a folded date survives');
});

test('figures that matter are emphasised; counts and years are not', () => {
  const figs = (s) => figureSegments(s).filter((x) => x.type === 'fig').map((x) => x.text.trim());
  assert.deepEqual(figs('Revenue ₹2,600 Cr, margin 37.1%, traffic -4.8% and 17x earnings'), ['₹2,600 Cr', '37.1%', '-4.8%', '17x']);
  assert.deepEqual(figs('Capacity utilisation is ~55–60% after expansion'), ['~55–60%']);
  assert.deepEqual(figs('Outlets rose from 397 (Jun 2024) to 518 over 18-24 months in FY26'), []);
});

test('model text can never become markup or a link', () => {
  const evil = [
    'VERDICT: Buy — <img src=x onerror="alert(1)"> wins',
    '## What we like',
    '- **<script>alert(1)</script>** — "quoted" & <b>bold</b> [Dashboard: <i>x</i>] [KPI: <svg onload=alert(1)>]',
    '- javascript:alert(1) [Dashboard: News]',
    '## What we don\'t like',
    '- **Risk** — ](javascript:alert(1)) [link](https://evil.example)',
  ].join('\n');
  const resolve = ({ name }) => (name === 'News' ? { href: 'javascript:alert(1)' } : { href: 'https://ok.example/doc' });
  const html = toHtml(buildReportSheet(parseIdeaReport(evil), { resolve }));
  assert.ok(!/<(img|script|svg|i|b)[\s>]/i.test(html), `no model tag became an element: ${html.match(/<(img|script|svg|i|b)[\s>][^>]*>/i)?.[0]}`);
  assert.ok(!/javascript:/i.test(html.replace(/>[^<]*</g, '><')), 'no javascript: in any attribute');
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;') || html.includes('&lt;img src=x onerror="alert(1)"&gt;'), 'the text is shown, escaped');
  assert.ok(!html.includes('href="https://evil.example"'), 'a markdown link in model text is not followed');
  const quick = quickSheetHtml({ thesis: '<img src=x onerror=alert(1)>', likes: [{ title: '<b>x</b>', points: ['"a" & <i>b</i>'], score: 2 }], dislikes: [] });
  assert.ok(!/<(img|i|b)[\s>]/i.test(quick) && quick.includes('&lt;img'), 'the quick read escapes too');
});

test('a stream in progress draws placeholders where a section has not arrived', () => {
  const partial = 'VERDICT: Watch — Outlets scale.\n\n## What we like\n- **Outlet base** — 518 outlets';
  const html = toHtml(buildReportSheet(parseIdeaReport(partial), { streaming: true }));
  assert.ok(html.includes('class="fwi-box fwi-like"') && html.includes('Outlet base'));
  assert.ok(/fwi-dislike[\s\S]*fwi-pending/.test(html), 'the box still being written shows a placeholder');
  const done = toHtml(buildReportSheet(parseIdeaReport(partial), { streaming: false }));
  assert.ok(!done.includes('fwi-pending') && done.includes('The report names no concerns.'), 'a finished report says so instead');
});

test('the quick read is the same one-pager', () => {
  const html = quickSheetHtml({
    thesis: 'Travel Food scores well on the desk framework — 10/10.',
    likes: [{ title: 'Business quality', points: ['ROCE 42.4% and ROE 35.3%.'], score: 2 }, { title: 'On the numbers', points: ['Low debt — D/E 0.36×'] }],
    dislikes: [],
  });
  assert.ok(html.includes('fwi-sheet-quick') && html.includes('fwi-like') && html.includes('fwi-dislike'));
  assert.ok(html.includes('data-fwi-score="2"'), 'a criterion keeps its framework score');
  assert.ok(html.includes('No clear red flags'), 'an empty box says so');
  assert.equal(count(html, /class="fwi-fig"/g), 3);
});

test('H2: the latest announcement is weighed against the thesis, under the buy box', () => {
  assert.equal(sectionKind('## Latest announcement vs thesis'), 'thesisChange');
  assert.equal(sectionKind('Does this announcement change the thesis?'), 'thesisChange');
  assert.equal(sectionKind('Thesis'), 'thesis', 'the buy box keeps its own heading');
  const md = `VERDICT: Buy — orders are compounding.

## Investment thesis
- Order book at 3x sales.

## Latest announcement vs thesis
- Won a ₹420 Cr defence order on 2026-12-02 [Dashboard: Announcements] — Strengthens the thesis: it lifts the order book further.

## What we like
### Strong orders
- Order book 3x sales.`;
  const html = toHtml(buildReportSheet(parseIdeaReport(md)));
  assert.ok(html.includes('Latest announcement — does it change the thesis?'), 'the box is titled for the question asked');
  assert.ok(html.includes('fwi-thesis-change-pos'), '"Strengthens" tones it positive');
  assert.ok(html.indexOf('What would make us buy') < html.indexOf('does it change the thesis') && html.indexOf('does it change the thesis') < html.indexOf('fwi-cols'), 'it sits right under the buy box');
  const weak = toHtml(buildReportSheet(parseIdeaReport(md.replace('Strengthens the thesis', 'Weakens the thesis'))));
  assert.ok(weak.includes('fwi-thesis-change-neg'));
  const none = toHtml(buildReportSheet(parseIdeaReport(md.replace(/## Latest announcement vs thesis\n[^\n]+\n/, ''))));
  assert.ok(!none.includes('fwi-thesis-change'), 'an older report without the section is unchanged');
  const prompt = ideaQuestion({ label: 'Acme', sym: 'ACME' });
  assert.ok(prompt.includes('## Latest announcement vs thesis') && /Strengthens the thesis/.test(prompt), 'the writer is asked for it');
});

// Client call, Dec 2026 (Pratik): "Business numbers is secondary. It's an outcome. The first thing is
// basically whether you like the business or not"; "valuation commentary should only be there in
// valuation, not in what we like, what you don't like"; and the order book: "how many years of
// revenues will this cover". The note now opens on The business and carries a Valuation box of its own.
const businessFirst = fixture('business-first.md');

test('business first: "The business" and "Valuation" are their own sections, in reading order', () => {
  assert.equal(sectionKind('The business'), 'business');
  assert.equal(sectionKind('## Valuation'), 'valuation');
  assert.equal(sectionKind('Valuation risk from rich multiples'), null, 'a theme that merely mentions valuation stays a theme');
  const p = parseIdeaReport(businessFirst);
  assert.equal(p.ok, true);
  const kinds = p.sections.map((s) => s.kind);
  assert.deepEqual(kinds, ['summary', 'business', 'thesis', 'thesisChange', 'like', 'dislike', 'valuation', 'figures', 'watch']);
  const like = p.sections.find((s) => s.kind === 'like');
  assert.ok(!like.themes.some((t) => /valuation|p\/e|\b\d+x\b/i.test(`${t.title} ${t.points.join(' ')}`)), 'no valuation talk inside What we like');
  const html = toHtml(buildReportSheet(p));
  const at = (needle) => { const i = html.indexOf(needle); assert.ok(i >= 0, `missing: ${needle}`); return i; };
  assert.ok(at('Executive summary') < at('>The business<') && at('>The business<') < at('What would make us buy'), 'The business sits right under the summary');
  assert.ok(at('fwi-cols') < at('fwi-valuation') && at('fwi-valuation') < at('fwi-figs'), 'Valuation sits after the two columns, before the figures');
  assert.ok(textOf(html).includes('Trades at 55x earnings'), 'the valuation bullet is drawn, in its own box');
});

test('[Background] sentences are labelled as the AI’s general knowledge, listed once, never linked', () => {
  const asked = [];
  const resolve = ({ name }) => { asked.push(name); return name === 'Screener' ? { href: 'https://www.screener.in/company/KFINTECH/' } : null; };
  const html = toHtml(buildReportSheet(parseIdeaReport(businessFirst), { resolve }));
  const text = textOf(html);
  assert.ok(!/\[Background\]|\[Dashboard:/.test(text), 'no bracket leaks into the prose');
  assert.equal(count(html, /data-fwi-background="true"/g), 1, 'background is listed once in the sources, however often it is cited');
  assert.ok(text.includes('Background knowledge — the AI’s general understanding of the business, not dashboard data'), 'the source says what it is');
  assert.ok(!asked.some((n) => /background/i.test(n)), 'the resolver is never asked to link background knowledge');
  assert.ok(/clients rarely switch<sup class="fwi-ref">/.test(html), 'the marker sits on the sentence it labels');
  const seg = inlineSegments('Moving records is costly [Background]. Margins near 40% [Dashboard: Screener].').segments.filter((s) => s.type === 'cite');
  assert.deepEqual(seg.map((s) => !!s.background), [true, false]);
  const general = inlineSegments('It runs registries [General knowledge: industry].').segments.find((s) => s.type === 'cite');
  assert.equal(general.background, true, 'the "General knowledge" spelling is read the same way');
});

test('a half-written [Background tag is held back while streaming', () => {
  for (const tail of ['[B', '[Backgro', '[Background', '[General kno', '[W', '[Web: Livem', '[Fil', '[Filing: Annual rep']) {
    const md = `VERDICT: Watch — reason.\n\n## What we like\n### Sticky clients\n- Clients rarely switch ${tail}`;
    const parsed = parseIdeaReport(md.replace(/\[[BGFW][A-Za-z ]{0,17}(?:\s*[:\-–][^\]\n]*)?$/, ''));
    assert.ok(!textOf(toHtml(buildReportSheet(parsed, { streaming: true }))).includes('['), `"${tail}" does not flash on screen`);
  }
  const src = readFileSync(new URL('../public/js/ui/framework-idea-view.js', import.meta.url), 'utf8');
  assert.ok(src.includes(".replace(/\\[[BGFW][A-Za-z ]{0,17}(?:\\s*[:\\-–][^\\]\\n]*)?$/, '')"), 'renderIdeaReport strips the same partial tag');
});

test('the writer is asked to judge the business first, not to lead with a figure', () => {
  const src = readFileSync(new URL('../public/js/data/ai-insights-live.js', import.meta.url), 'utf8');
  assert.match(src, /const question = ideaQuestion\(\{ label, sym, brief, brokerText, kpiText, callText, callNote, researchText, researchNote, rivalsText, priceText \}\);/, 'the writer sends this prompt');
  const prompt = ideaQuestion({ label: 'Acme', sym: 'ACME' });
  assert.ok(!/Lead with the SPECIFIC figure/i.test(prompt), 'the old "lead with the figure" rule is gone');
  assert.ok(!/Trades at 17x earnings/.test(prompt), 'no valuation line is offered as a model "what we like" point');
  assert.match(prompt, /Judgement first, then proof\. Open each point with the view, then the evidence/);
  assert.match(prompt, /Look forward\. Every point must say what it means from here on/);
  assert.match(prompt, /NO BACK-HISTORY MATHS\. .* Never state a CAGR, a multi-year growth rate/);
  assert.match(prompt, /divide it by the last full year's revenue and state the cover in years, labelled "derived"/);
  assert.match(prompt, /one to two years gives strong visibility and is a strength; an order book that takes four to five years or more/);
  assert.match(prompt, /Valuation belongs in the Valuation section ONLY/);
  for (const h of ['## Executive summary', '## The business', '## Against its rivals', '## Where growth comes from', '## Management\'s promises', '## The big debate', '## Investment thesis', '## Latest announcement vs thesis', '## What we like', '## What we don\'t like', '## Valuation', '## Key financials', '## What to watch']) assert.ok(prompt.includes(h), `asks for ${h}`);
  assert.ok(prompt.indexOf('## What we don\'t like') < prompt.indexOf('## Valuation'), 'valuation comes after the two columns');
  assert.match(prompt, /end every sentence that rests on it with \[Background\]\. Never use background knowledge for a number, a date, an order, guidance or a recent event/);
  assert.ok(!/\b(my|our)\b/i.test(prompt) && !/we hold|do we have|i own|we own/i.test(prompt), 'nothing in it trips the private-portfolio gate');
  assert.ok(prompt.length < 18_500, `the template leaves room for what was read inside the 84,000-character deep-dive question bound (${prompt.length})`);
});

// 24 Dec 2026 (client: "too number heavy and backward looking. It's not forward looking"). The fixture is the
// KFin note this prompt produced beside the one it replaced: 13 figures before Valuation, against 89.
const forward = fixture('forward-looking.md');

test('forward-looking: growth engines and the debate are boxes of their own, each engine labelled by its proof', () => {
  assert.equal(sectionKind('## Where growth comes from'), 'growth');
  assert.equal(sectionKind('The big debate'), 'debate');
  assert.equal(sectionKind('Growth that needs little borrowing'), null, 'a theme that mentions growth stays a theme');
  const p = parseIdeaReport(forward);
  assert.equal(p.ok, true);
  const kinds = p.sections.map((s) => s.kind);
  assert.deepEqual(kinds, ['summary', 'business', 'growth', 'debate', 'thesis', 'thesisChange', 'like', 'dislike', 'valuation', 'figures', 'watch']);
  const growth = p.sections.find((s) => s.kind === 'growth');
  assert.equal(growth.themes.length, 5);
  assert.deepEqual(growth.themes.map((t) => withStage(t).stage), ['proven', 'proven', 'early', 'early', 'hope']);
  assert.ok(!/^\*\*/.test(withStage(growth.themes[0]).points[0]), 'the label is lifted out of the sentence');
  assert.equal(withStage({ title: 'x', points: ['**Strong.** Something else'] }).stage, undefined, 'any other bold lead is left alone');
  const html = toHtml(buildReportSheet(p));
  assert.equal(count(html, /class="fwi-stage"/g), 5);
  for (const words of ['Bull case:', 'Bear case:', 'What the market may be missing:']) assert.ok(textOf(html).includes(words), words);
  assert.ok(html.indexOf('fwi-business') < html.indexOf('fwi-growth') && html.indexOf('fwi-growth') < html.indexOf('fwi-debate') && html.indexOf('fwi-debate') < html.indexOf('fwi-cols'), 'they open the note, before the likes and dislikes');
});

test('the writer has a figure budget, uses management’s guidance as a claim, and may not make up a price', () => {
  const prompt = ideaQuestion({ label: 'Acme', sym: 'ACME', callNote: 'No con-call transcript is on record for this company.' });
  assert.match(prompt, /FIGURES\. In sentences, at most two in any one bullet or paragraph/);
  assert.match(prompt, /Weigh management, do not repeat it/);
  assert.match(prompt, /Never make up a price/);
  assert.match(prompt, /MANAGEMENT ON THE LATEST CON-CALL: not available for this report \(No con-call transcript is on record for this company\)/);
  const withCall = ideaQuestion({ label: 'Acme', sym: 'ACME', callText: 'MANAGEMENT ON THE LATEST CON-CALL (Acme, Q2 FY27)', brief: 'FUNDAMENTALS x' });
  assert.ok(withCall.includes('MANAGEMENT ON THE LATEST CON-CALL (Acme, Q2 FY27)') && !withCall.includes('not available for this report') && withCall.includes('FUNDAMENTALS x'));
});

// 24 Dec 2026, later: "don't limit it just to concall … MD&A … web search … we don't wanna show back history
// calculations, for example revenue CAGR … the client can see that on Screener as well".
test('the writer is told to join the sources up, and is not handed past growth to repeat', () => {
  const prompt = ideaQuestion({ label: 'Acme', sym: 'ACME', researchNote: 'the documents were still being read.' });
  assert.match(prompt, /JOIN THE SOURCES UP/);
  assert.match(prompt, /THE SWAP TEST\. Put a rival's name in place of Acme/);
  assert.match(prompt, /ANNUAL REPORT, PRESENTATIONS, EARLIER CALLS AND NEWS: not read for this report \(the documents were still being read\)/);
  const read = ideaQuestion({ label: 'Acme', sym: 'ACME', researchText: "THE COMPANY'S OWN ANNUAL REPORT (Acme, FY26)", brief: 'FUNDAMENTALS (Screener)\nRatios: P/E 48\nCompounded growth: sales 3y 20%\nAnnual by year (FY25 / FY26):\n  Sales ₹cr: 1 / 2\n  OPM %: 4 / 5\nScreener pros: Almost debt free; Good profit growth of 28.6% CAGR over last 5 years\nCash: free cash flow last year ₹3 cr', kpiText: 'SECTOR KPIs\n- Folios, quarterly: Jun 2026 4\n- Folios, yearly: FY24 1; FY25 2' });
  assert.ok(read.includes("THE COMPANY'S OWN ANNUAL REPORT (Acme, FY26)") && !read.includes('not read for this report'));
  for (const gone of ['Compounded', 'Annual by year', 'Sales ₹cr', 'OPM %', 'CAGR over last', 'yearly:']) assert.ok(!read.slice(read.indexOf('Before you finish')).includes(gone), `${gone} is on the screen beside the note, not in the note`);
  for (const kept of ['P/E 48', 'Almost debt free', 'free cash flow last year', 'Folios, quarterly']) assert.ok(read.includes(kept), kept);
});

test('a filing or an article opens the document it was read from; rivals and promises have boxes of their own', () => {
  const url = 'https://www.livemint.com/a%28b%29.html';
  const md = `VERDICT: Watch — reason [Filing: Annual report FY26](https://x.in/ar.pdf).\n\n## The business\nIt runs registries.\n\n## Against its rivals\n- **CAMS:** Offers lower fees [Web: Livemint, 8 May 2026](${url}).\n\n## Management’s promises\nThe record is mixed.\n\n| What management promised | By when | What the record says | Believe it? |\n| --- | --- | --- | --- |\n| 40% margin | FY27 | Reached once [Dashboard: Con-call] | Partly: needs markets |\n| Ascent at 20% | FY28 | Moved twice | Doubtful, slipped |\n\n## What we like\n### Sticky clients\n- Clients stay [Web: Livemint, 8 May 2026](${url}) and [Web: Unlinked, 1 May 2026].\n`;
  const p = parseIdeaReport(md);
  assert.deepEqual(p.sections.map((s) => s.kind), ['business', 'rivals', 'promises', 'like']);
  const html = toHtml(buildReportSheet(p, { resolve: ({ name }) => (/con-call/i.test(name) ? { href: '#/research/concall?company=ACME' } : null) }));
  const text = textOf(html);
  assert.ok(!/\[(?:Web|Filing)|\]\(|https:/.test(text), `no bracket or address leaks into the prose: ${text}`);
  assert.equal(count(html, new RegExp(`class="fwi-src-n"`, 'g')), 4, 'each document is listed once');
  assert.ok(html.includes(`href="${url}" target="_blank" rel="noopener noreferrer"`), 'the article opens in a new tab');
  assert.ok(text.includes('Livemint, 8 May 2026') && text.includes('Annual report FY26'));
  assert.deepEqual([...html.matchAll(/data-fwi-belief="(\w+)">(\w+)/g)].map((m) => m[2]), ['Partly', 'Doubtful']);
  assert.ok(html.indexOf('fwi-business') < html.indexOf('fwi-rivals') && html.indexOf('fwi-rivals') < html.indexOf('fwi-promises') && html.indexOf('fwi-promises') < html.indexOf('fwi-cols'));
  assert.ok(html.indexOf('fwi-table') < html.indexOf('The record is mixed'), 'the promises table comes before the comment on it');
});

test('dates print readably', () => {
  assert.equal(prettyDate('2026-11-13'), '13 Nov 2026');
  assert.equal(prettyDate('soon'), 'soon');
  assert.equal(inlineSegments('Board met (2026-08-14) [Dashboard: Corp Announcements] (2026-08-14).').segments.find((s) => s.type === 'cite').date, '2026-08-14');
});

test('a table under The business or Valuation is kept, with its figures and citations', () => {
  const md = ['VERDICT: WATCH — Good franchise.', '## Executive summary', 'A summary line.', '## The business', 'It runs registry services.',
    '| Segment | Share |', '| --- | --- |', '| Mutual funds | 70% |', '| Corporates | 30% |',
    '## Valuation', '| Measure | KFin | Peer |', '| --- | --- | --- |', '| P/E | 52x [Dashboard: Framework] | 40x |', '## What to watch', '- A watch item.'].join('\n');
  const html = toHtml(buildReportSheet(parseIdeaReport(md)));
  assert.match(textOf(html), /Mutual funds\s*70%/, 'the business table survives');
  assert.match(textOf(html), /P\/E\s*52x/, 'the valuation table survives');
  assert.equal(count(html, /class="fwi-table"/g), 2);
  assert.match(html, /fwi-valuation[\s\S]*fwi-table/, 'inside the Valuation box');
});

console.log(failures ? `\nverify-framework-idea-view: ${failures} FAILED` : '\nverify-framework-idea-view: OK');
process.exit(failures ? 1 : 0);
