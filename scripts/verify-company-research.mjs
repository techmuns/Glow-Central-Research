#!/usr/bin/env node
// verify-company-research.mjs — the annual report, presentations, earlier promises and news behind the
// 5-Minute Idea. GLOW-OWNED. Offline: the rules an answer must pass, the documents chosen, the runner's
// four readings (stubbed documents and model), the Worker route (stubbed GitHub) and the browser's wait.
// No egress and no model call. The three committed readings are real ones and are checked as they stand;
// that proves these rules, not live model accuracy.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as R from '../public/js/data/company-research-shared.js';
import { annualPages, articleText, brokerNotes, asPrinted, companyDocuments, figurePairs, findNews, nameWords, newsQueries, rivalDocuments } from './lib/company-documents.mjs';
import * as RC from './research-company.mjs';
import { validateResearchBody } from '../worker/research.mjs';
import { handleCompanyResearch, runTitle, RESEARCH_AT_ONCE, RUNS_PER_DAY } from '../worker/company-research.mjs';
import { ensureResearch, researchReason, resetResearch, savedResearch } from '../public/js/data/company-research.js';
import { DECK_READING_INSTRUCTIONS, DECK_READING_VERSION, deckBrief, parseDeckReading, withFigure } from '../public/js/data/deck-reading-shared.js';
import { ideaQuestion } from '../public/js/data/idea-question.js';
import { priceNeeds, rivalsBrief, pageValued } from '../public/js/data/idea-context.js';
import { callBrief, parseCallReading } from '../public/js/data/call-reading-shared.js';

const { readStream, reportBehindLetter, researchCompany } = RC;
let failures = 0;
const test = async (name, fn) => { try { await fn(); console.log('  PASS ', name); } catch (e) { failures += 1; console.log('  FAIL ', name, '\n       ', e.stack?.split('\n').slice(0, 16).join('\n        ')); } };
const NOW = Date.parse('2026-12-24T04:00:00Z');
const J = JSON.stringify;

// ------------------------------------------------------------------ what an answer must pass

const PAGES = [
  { page: 12, text: 'Registry fees are charged per folio and per corporate action, which makes this income recur every year.' },
  { page: 40, text: 'Your Company won 23 of the last 41 new asset management companies. The remaining 49% stake will be acquired in three equal tranches after July 2028.' },
  { page: 88, text: 'Revenue from a single customer was 18% of total revenue. Operating cash flow declined by 7.35% owing to slower collections.' },
];
const item = (point, quote, page) => ({ point, quote, page });
const annual = (over = {}) => ({ readable: true, issuerMatches: true, year: 'FY26',
  earns: [{ line: 'Registry', how: 'A fee per folio and per corporate action.', quote: 'Registry fees are charged per folio and per corporate action', page: 12 }],
  edge: [item('It won 23 of the last 41 new fund houses.', 'won 23 of the last 41 new asset management companies', 40)], aims: [],
  owed: [item('The other 49% is to be bought in three parts after July 2028.', 'The remaining 49% stake will be acquired in three equal tranches after July 2028', 12)],
  admits: [item('Operating cash flow fell 7.35%.', 'Operating cash flow declined by 7.35% owing to slower collections', 88)], depends: [], flags: [], searches: ['Ascent earn-out dispute', '"quoted" search'], ...over });

await test('an annual report’s points need its own words, and every figure must be in them', () => {
  const ok = R.parseAnnual(J(annual()), { pages: PAGES });
  assert.equal(ok.ok, true);
  assert.equal(ok.reading.dropped, 0);
  assert.equal(ok.reading.owed[0].page, 40, 'a wrong page number is corrected to the page that holds the words');
  assert.deepEqual(ok.searches, ['Ascent earn-out dispute', 'quoted search']);
  const bad = R.parseAnnual(J(annual({ depends: [
    item('One customer is 28% of revenue.', 'Revenue from a single customer was 18% of total revenue', 88),       // the figure is not the quote's
    item('One customer matters.', 'Revenue from the largest customer was very high this year', 88),               // the words are not in the report
    item('One customer is 18% of revenue.', 'Revenue from a single customer was 18% of total revenue', 88)] })), { pages: PAGES });
  assert.equal(bad.reading.depends.length, 1); assert.equal(bad.reading.dropped, 2);
  assert.equal(R.parseAnnual('{"readable":false}').reason, 'unreadable');
  assert.equal(R.parseAnnual('{"readable":true,"issuerMatches":false}').reason, 'issuer-mismatch');
  assert.equal(R.parseAnnual(J(annual({ earns: [], edge: [] })), { pages: PAGES }).reason, 'incomplete', 'a thin answer is a failure, not a thin report');
});

const DOCS = [
  { id: 'L', date: '2026-10', url: 'https://x.in/l.pdf', latest: true, pages: [{ page: 5, text: 'The Pune plant will now start commercial production in the last quarter of next year because approvals took longer.' }, { page: 6, text: 'Margins reached 17% in the quarter as we had guided to all of you.' }] },
  { id: 'A', date: '2026-07', url: 'https://x.in/a.pdf', latest: false, pages: [{ page: 9, text: 'Our Pune plant will start commercial production by December this year. We will reach margins of 17% by the second quarter.' }] },
];
await test('a promise is judged only by the latest call’s own words', () => {
  const p = (over) => ({ promise: 'The Pune plant would start by December.', by: 'December', doc: 'A', quote: 'Our Pune plant will start commercial production by December this year', page: 9, outcome: 'slipped', now: 'It is now due in the last quarter of next year.', nowQuote: 'The Pune plant will now start commercial production in the last quarter of next year', nowPage: 5, ...over });
  const ok = R.parsePromises(J({ readable: true, promises: [p(), p({ promise: 'Margins of 17% by the second quarter.', quote: 'We will reach margins of 17% by the second quarter', outcome: 'delivered', now: 'Margins reached 17%.', nowQuote: 'Margins reached 17% in the quarter as we had guided', nowPage: 6 })], shifts: [] }), { docs: DOCS });
  assert.deepEqual(ok.reading.promises.map((x) => [x.outcome, x.saidOn, x.nowPage]), [['slipped', '2026-07', 5], ['delivered', '2026-07', 6]]);
  const unproven = R.parsePromises(J({ readable: true, promises: [p({ nowQuote: 'Everything is going well at every plant we have' })], shifts: [] }), { docs: DOCS });
  assert.equal(unproven.reading.promises[0].outcome, null, 'a verdict the latest call does not show is not a verdict');
  const fromLatest = R.parsePromises(J({ readable: true, promises: [p({ doc: 'L', quote: 'Margins reached 17% in the quarter as we had guided' })], shifts: [] }), { docs: DOCS });
  assert.equal(fromLatest.ok, false, 'a promise must come from an earlier call');
});

const ARTICLE = { n: 1, title: 'Acme offers discounts', publisher: 'Mint', date: '2026-10-22', url: 'https://www.livemint.com/a.html', text: `Acme has been offering new clients zero fees in their early years, according to people familiar with the matter. ${'More detail follows here. '.repeat(20)}` };
await test('a news fact needs the article’s words; its own date is proof enough for the month it names', () => {
  const fact = (over) => ({ what: 'In October 2026 Acme offered new clients zero fees, people told Mint.', so: 'It gives up early income to win clients.', kind: 'pricing', n: 1, quote: 'offering new clients zero fees in their early years', ...over });
  const got = R.parseWeb(J({ facts: [fact(), fact({ what: 'In May 2026 Acme offered new clients zero fees.' }), fact({ what: 'Acme offered 40 clients zero fees.' }), fact({ n: 2 }), fact({ what: 'Acme lost a client.', quote: 'Acme lost its biggest client last week, the paper said' })], brokers: [] }), { articles: [ARTICLE] });
  assert.equal(got.reading.facts.length, 1, 'another month, an unquoted number, a missing article and invented words are all refused');
  assert.equal(got.reading.dropped, 4);
  assert.deepEqual([got.reading.facts[0].url, got.reading.facts[0].date], [ARTICLE.url, ARTICLE.date]);
  const long = R.parseWeb(J({ facts: [fact({ quote: ARTICLE.text.slice(0, 420) })] }), { articles: [ARTICLE] });
  assert.ok(long.reading.facts[0].quote.length <= 184, 'only a short quote of an article is kept');
  assert.deepEqual(R.parsePick('{"open":[3,3,99,"2",0]}', 10), [3, 2]);
});

// ------------------------------------------------------------------ the documents

await test('the company page gives its filings; results decks are told from one-off presentations', () => {
  const li = (when, links) => `<li class="flex x"><div>${when}</div>${links.map(([l, u]) => `<a href="${u}">${l}</a>`).join('')}</li>`;
  const html = `<a href="https://www.bseindia.com/ar25.pdf">Financial Year 2025</a><a href="https://www.bseindia.com/ar26.pdf"> Financial Year 2026</a><h3>Concalls</h3><ul>${li('Dec 2026', [['PPT', 'https://b.in/deal.pdf']])}${li('Nov 2026', [['Transcript', 'https://b.in/t.pdf'], ['PPT', 'https://b.in/p.pdf']])}${li('Aug 2026', [['Transcript', 'http://b.in/t2.pdf']])}</ul>`;
  const docs = companyDocuments(html);
  assert.deepEqual(docs.annual.map((d) => d.year), [2026, 2025]);
  assert.deepEqual(docs.calls.map((c) => [c.month, !!c.transcript, !!c.deck]), [['2026-12', false, true], ['2026-11', true, true], ['2026-08', true, false]]);
  assert.equal(docs.calls[2].transcript, 'https://b.in/t2.pdf');
});

await test('an annual report is cut to the pages that speak about the company', () => {
  const own = 'Our business grew because we added clients and we improved our service across our platform. '.repeat(14);
  const macro = 'Global economic growth slowed. The IMF expects GDP to ease; inflation and the repo rate matter. World Bank data and geopolitical risk weigh on GDP. '.repeat(8);
  const pages = Array.from({ length: 90 }, (_, i) => ({ page: i + 1, text: `Notice and statutory tables ${i}. ${'x '.repeat(200)}` }));
  for (const p of [20, 21, 22, 23]) pages[p - 1] = { page: p, text: `Management Discussion and Analysis\n${p === 20 ? macro : own}` };
  pages[23] = { page: 24, text: `Directors’ Report\n${'Statutory words. '.repeat(40)}` };
  pages[69] = { page: 70, text: `${'filler '.repeat(40)}The put and call options over the remaining stake create a deferred consideration liability. Emphasis of matter: escrow shares. ${'filler '.repeat(40)}` };
  const got = annualPages(pages);
  assert.deepEqual(got.map((p) => p.page), [21, 22, 23, 70], 'the economy page is left out and the commitments note is found');
  assert.equal(got.at(-1).why, 'note');
  assert.ok(annualPages(pages, { budget: 3000 }).reduce((n, p) => n + p.text.length, 0) <= 3000);
});

await test('a covering letter leads to the report on the company’s own site', async () => {
  const letter = [{ page: 1, text: 'The report is available at https://investor.acme.com/annual-\nreports/ and at https://www.bseindia.com/x.pdf.' }];
  const get = async (url) => { if (!/annual-reports\/$/.test(url)) throw Error('404'); return { status: 200, url, body: '<a href="/files/AR_2024-25.pdf">old</a><a href="/files/Annual-Report-2025-26.pdf">new</a><a href="/files/Policy-2025-26.pdf">p</a>' }; };
  assert.equal(await reportBehindLetter(letter, 2026, { get }), 'https://investor.acme.com/files/Annual-Report-2025-26.pdf');
  assert.equal(await reportBehindLetter(letter, 2024, { get }), null, 'another year’s report is not taken instead');
});

const rss = (rows) => `<?xml version="1.0"?><rss><channel>${rows.map(([t, p, d], i) => `<item><title>${t} - ${p}</title><link>https://news.google.com/rss/articles/A${i}${p.length}?oc=5</link><pubDate>${d}</pubDate><source url="https://x.in">${p}</source></item>`).join('')}</channel></rss>`;
await test('news is searched with and without keywords, and notices do not crowd out reporting', async () => {
  const queries = newsQueries('Acme Bank', ['Acme Pune plant delay'], NOW);
  assert.ok(queries.filter((q) => !q.keywords).length >= 2 && queries.filter((q) => q.keywords).length >= 6);
  assert.equal(queries[0].query, '"Acme Bank"');
  assert.deepEqual(nameWords('Karur Vysya Bank'), ['Karur', 'Vysya']); assert.deepEqual(nameWords('State Bank of India'), []);
  const d = 'Thu, 22 Oct 2026 04:00:00 GMT';
  const get = async () => ({ status: 200, body: rss([['Acme share price today live updates', 'Upstox', d], ['Acme shifts registered office', 'Kalkine', d], ['Another firm wins order', 'Mint', d], ['Acme restates quarterly filing numbers', 'scanx.trade', d], ['Acme offers zero fees to win clients', 'Mint', d]]) });
  const { rows, failed, asked } = await findNews(queries, 'Acme Bank', { get, pause: 0 });
  assert.equal(failed, 0); assert.equal(asked, queries.length);
  assert.equal(rows[0].title.startsWith('Acme offers zero fees'), true, 'a newsroom comes before a site that restates filings');
  assert.ok(!rows.some((r) => /share price|registered office/i.test(r.title)));
  assert.equal(articleText('<nav><p>Subscribe to our long newsletter for more stories every day</p></nav><p>Acme has been offering new clients zero fees in early years.</p>'), 'Acme has been offering new clients zero fees in early years.');
});

// 24 Dec 2026, from ChatGPT's note on KFin put beside this one: it had opened the brokers' whole notes and the
// rival's own papers, and saw that a printed "26% upside" was measured on an older price.
await test('brokers’ whole notes: the newest per broker, and only notes that name this company', async () => {
  const at = (d) => new Date(d).toUTCString();
  const body = rss([['Buy Karur Vysya Bank; target of Rs 420: Emkay Global Financial', 'Moneycontrol.com', at('2026-12-21')], ['Buy Karur Vysya Bank: target of Rs 450: ICICI Securities', 'Moneycontrol.com', at('2026-10-16')],
    ['Buy Karur Vysya Bank; target of Rs 400: ICICI Securities', 'Moneycontrol.com', at('2026-07-21')], ['Buy HDFC Bank; target of Rs 1040: Prabhudas Lilladher', 'Moneycontrol.com', at('2026-12-22')]]).replace(/ - Moneycontrol\.com<\/title>/g, '</title>');
  const got = await brokerNotes('Karur Vysya Bank', { get: async () => ({ status: 200, body }), now: NOW });
  assert.deepEqual(got.map((n) => [n.broker, n.target, n.date, n.publisher]), [['Emkay Global Financial', '420', '2026-12-21', 'Emkay Global Financial note'], ['ICICI Securities', '450', '2026-10-16', 'ICICI Securities note']]);
  let asked = '';
  const dixon = await brokerNotes('Dixon Technologies (India)', { get: async (u) => { asked = decodeURIComponent(u); return { status: 200, body: rss([['Buy Dixon Technologies; target of Rs 16700: Motilal Oswal', 'Moneycontrol.com', at('2026-11-02')]]) }; }, now: NOW });
  assert.equal(dixon.length, 1); assert.ok(!asked.includes('(India)'));
  const view = R.parseWeb(J({ facts: [], brokers: [{ who: 'Emkay', view: 'Keeps its Buy rating with a target of ₹420, set when the share was at ₹340.', n: 1, quote: 'We maintain BUY with a target price of Rs420; current price Rs340' }] }), { articles: [{ n: 1, title: 'x', publisher: 'Emkay note', date: '2026-12-21', url: 'https://i.in/a.pdf', text: 'We maintain BUY with a target price of Rs420; current price Rs340 as of 20 December.' }] });
  assert.equal(view.reading.brokers.length, 1, 'a broker’s own rating is its view, not advice from this dashboard');
});

await test('a rival’s papers are read only when the symbol really is that company; a rating note is dated', async () => {
  const text = (w) => Array.from({ length: 6 }, (_, i) => ({ page: i + 1, text: `${w} page ${i}. Pricing and market share were discussed with our clients. ${'x '.repeat(100)}` }));
  const get = async () => ({ status: 200, url: 'https://s.in', body: '<h1>Computer Age Management Services Ltd</h1><h3>Concalls</h3><ul><li class="flex"><div>Nov 2026</div><a href="https://b.in/t.pdf">Transcript</a><a href="https://b.in/p.pdf">PPT</a></li></ul>' });
  const readDoc = async (url) => ({ url, pages: text(url) });
  const got = await rivalDocuments({ name: 'Computer Age Management Services', symbol: 'CAMS' }, { get, read: readDoc });
  assert.deepEqual(got.map((d) => [d.publisher, d.date]), [['Computer Age Management Services presentation', '2026-11'], ['Computer Age Management Services con-call', '2026-11']]);
  assert.deepEqual(await rivalDocuments({ name: 'Zenith Widgets', symbol: 'CAMS' }, { get, read: readDoc }), []);
  assert.deepEqual(await rivalDocuments({ name: 'X', symbol: '../etc' }, { get, read: readDoc }), []);
  assert.deepEqual(R.parseRivals('{"open":[1],"rivals":[{"name":"CAMS","symbol":"cams"},{"name":"Private Co","symbol":""}]}'), [{ name: 'CAMS', symbol: 'CAMS' }]);
  const html = '<h3>Credit ratings</h3><ul><li><a href="https://www.crisil.com/A_September 24_ 2026_RR.html"> Rating update <div class="ink-600 smaller"> 24 Sep from crisil </div></a></li><li><a href="https://www.icra.in/R/?Id=1">x<div class="ink-600"> 10 Oct 2025 from icra</div></a></li></ul>';
  assert.deepEqual(companyDocuments(html).ratings.map((r) => [r.agency, r.day, r.year]), [['CRISIL', '9-24', null], ['ICRA', '10-10', 2025]]);
});

await test('a presentation’s figures must be printed on the page the item names, or it is dropped', () => {
  const t = (point, quote, page = 3) => ({ point, quote, page });
  const pages = [{ page: 3, text: 'Revenue from operations 3,429.1 3,004.1\nEBITDA 1,568.9 excluding Ascent' }, { page: 9, text: 'Revenue from operations 4,018.0\nEBITDA 1,610.3' }];
  const a = { readable: true, issuerMatches: true, period: 'Q2', segments: [], position: [], wins: [], plans: [], tension: [t('Revenue was 4,018.0 with it.', 'Revenue from operations 4,018.0'), t('EBITDA was 1,568.9 without it.', 'EBITDA 1,568.9 excluding Ascent'), t('Revenue was 3,429.1 without it.', 'Revenue from operations 3,429.1'), t('Revenue was 9,999.9.', 'Revenue from operations 9,999.9'), t('EBITDA was 568.9.', 'EBITDA 568.9 excluding Ascent')] };
  const got = parseDeckReading(J(a), { pages });
  assert.deepEqual(got.reading.tension.map((i) => i.page), [9, 3, 3], 'the page is corrected to the one that prints the figure');
  assert.equal(got.reading.dropped, 2, 'and part of a larger figure is not that figure');
});

// From a fresh review of this change before it shipped, 24 Dec 2026.
await test('a label opens one article: two on one day are told apart, and a wrong date is not a source', () => {
  const f = (what, date, url, publisher = 'Moneycontrol') => ({ what, so: 'It matters.', kind: 'people', quote: 'q', publisher, date, url, title: what });
  const research = { web: { readAt: '2026-12-24T00:00:00Z', reading: { facts: [f('The finance chief resigned.', '2026-12-01', 'https://m.in/cfo'), f('SEBI fined it.', '2026-12-01', 'https://m.in/sebi'), f('Prices rose.', '2026-10-27', 'https://c.in/p', 'CNBC TV18')], brokers: [] } } };
  const brief = R.researchBrief(research, { company: 'X' });
  assert.match(brief, /resigned\.[^\n]*\[Web: Moneycontrol, 1 Dec 2026\]/); assert.match(brief, /fined it\.[^\n]*\[Web: Moneycontrol, 1 Dec 2026 \(2\)\]/);
  const link = (s) => R.linkSources(s, research);
  assert.match(link('[Web: Moneycontrol, 1 Dec 2026 (2)]'), /\(https:\/\/m\.in\/sebi\)/); assert.match(link('[Web: Moneycontrol, 1 Dec 2026]'), /\(https:\/\/m\.in\/cfo\)/);
  assert.equal(link('[Web: Moneycontrol]'), '[Background]', 'two articles, no telling which');
  assert.match(link('[Web: CNBC TV18, October 2026]'), /c\.in\/p/); assert.equal(link('[Web: CNBC TV18, 14 Mar 2025]'), '[Background]');
});

await test('a point reaches the writer with the figure it rests on', () => {
  const debt = { point: 'Debt and leverage increased sequentially.', quote: 'Debt Rs. 3,846 Cr, D/E 0.77x, Debt/EBITDA 1.93x', page: 9 };
  assert.equal(withFigure(debt), 'Debt and leverage increased sequentially. (printed: Debt Rs. 3,846 Cr, D/E 0.77x, Debt/EBITDA 1.93x)', 'CEAT, 24 Dec 2026');
  assert.equal(withFigure({ point: 'Debt/EBITDA rose to 1.93x.', quote: debt.quote }), 'Debt/EBITDA rose to 1.93x.', 'said once');
  assert.equal(withFigure({ point: 'Few customers.', quote: 'a few customers carry the segment' }), 'Few customers.');
  assert.ok(withFigure({ point: 'x', quote: `Margin 9.5% ${'and more words '.repeat(30)}` }).length < 200);
  const reading = { period: 'Q2 FY27', tension: [debt], segments: [], position: [], wins: [], plans: [] };
  assert.match(deckBrief(reading, { company: 'Acme' }), /1\.93x/);
  assert.match(R.researchBrief({ deck: { reading, filedOn: '2026-07-20', url: 'https://a.in/1', since: { reading, filedOn: '2026-10-16', url: 'https://a.in/2' } } }, { company: 'Acme' }), /1\.93x[\s\S]*1\.93x/, 'the newer deck too');
  assert.match(ideaQuestion({ company: 'Acme', ticker: 'ACME' }), /USE THE NEWEST FIGURE/);
});

await test('an article\u2019s own news and a bought business\u2019s own numbers reach the writer', () => {
  // CEAT, 24 Dec 2026: "no date from management" for Camso, while the article it cited is headed "to break even by March 2027".
  // Ajax, the same day: "Veerya's revenue is not in our data", while its own December slides print it.
  assert.match(R.WEB_INSTRUCTIONS, /THE ARTICLE'S OWN NEWS FIRST[\s\S]*DATE or a NUMBER/);
  assert.match(DECK_READING_INSTRUCTIONS, /NOT those of a business it is buying/); assert.match(DECK_READING_INSTRUCTIONS, /A BUSINESS BEING BOUGHT/);
  const f = (what, url, title) => ({ what, so: 'It matters.', kind: 'deal', quote: 'q', publisher: 'BusinessLine', date: '2026-10-16', url, title });
  const camso = 'CEAT expects Camso acquisition to break even by March 2027';
  const web = { version: R.WEB_READING_VERSION, readAt: '2026-12-24T04:00:00Z', reading: { facts: [f('Truck owners may wait.', 'https://b.in/1', camso), f('Rubber rose.', 'https://b.in/1', camso), f('A plant opened.', 'https://b.in/2', 'x'.repeat(90) + ' ' + 'y '.repeat(60))], brokers: [] } };
  const brief = R.researchBrief({ web }, { company: 'CEAT' });
  assert.equal(brief.split(camso).length, 2, 'the headline is given once'); assert.match(brief, /never write that the data is silent on it/);
  assert.ok(brief.split('\n').every((l) => !/y y y y y y y y y y y y y y y y y y y y/.test(l)), 'and a long one is cut');
});

// 25 Dec 2026, CEAT read again: its finance chief's own figures on the bought business were thrown away for the year
// the reader had added, the mix slide was paired wrongly, and 12% a year was called "what holds today's price".
await test('a fact is not thrown away for a year the article leaves out; an invented figure still is', () => {
  const text = 'Its negative operating margin narrowed from around 10 per cent to 2 per cent. With 85 per cent of customers now serviced directly and the remaining 15 per cent expected to transition by December, the unit recorded growth in the September quarter.';
  const quote = 'With 85 per cent of customers now serviced directly and the remaining 15 per cent expected to transition by December';
  const read = (what, q = quote, so = 'It matters.') => R.parseWeb(J({ facts: [{ what, so, kind: 'operations', n: 1, quote: q }], brokers: [] }), { articles: [{ n: 1, title: 'A bought unit turns', publisher: 'P', date: '2026-10-16', url: 'https://p.in/1', text }] });
  assert.equal(read('It serves 85% of customers itself, and the other 15% move by December 2026.').reading.facts[0].what, 'It serves 85% of customers itself, and the other 15% move by December.', 'the year is left out, the fact stays');
  assert.equal(read('The loss margin narrowed from 10% to 2% in the September 2026 quarter.', 'negative operating margin narrowed from around 10 per cent to 2 per cent').ok, true);
  assert.equal(read('It serves 85% of customers itself, and 15% move by March 2027.').ok, false, 'a month the article never names is still an invention');
  assert.equal(read('It serves 95% of customers itself.').ok, false);
  const kept = read('It serves 85% of customers itself.', quote, 'That could add 4 points of margin.').reading.facts[0];
  assert.equal(kept.so, null, 'a remark with its own figure goes; the fact stays');
  const brief = R.researchBrief({ web: { readAt: '2026-12-25T00:00:00Z', reading: { facts: [kept], brokers: [] } } }, { company: 'X' });
  assert.match(brief, /85% of customers itself\. \[Web: P, 16 Oct 2026\]/); assert.doesNotMatch(brief, /null/);
  assert.match(R.WEB_INSTRUCTIONS, /AN INTERVIEW WITH MANAGEMENT/);
});

await test('a mix slide keeps each share with its own name, by where it is printed', () => {
  const at = (...parts) => parts.reduce((s, [col, words]) => s.padEnd(col) + words, '');
  const slide = [at([12, 'Truck & Bus'], [43, 'PC/UV'], [68, 'LCV/Others']), '', at([30, '2/3W'], [54, 'Off Highway']), at([13, '27% (29%)'], [42, '23% (21%)'], [69, '6% (7%)']), '', '', at([29, '28% (28%)'], [54, '16% (15%)'])].join('\n');
  assert.deepEqual(figurePairs(slide), ['[[by position on the slide: Truck & Bus 27% (29%); PC/UV 23% (21%); LCV/Others 6% (7%)]]', '[[by position on the slide: 2/3W 28% (28%); Off Highway 16% (15%)]]']);
  assert.deepEqual(figurePairs([at([40, 'Q2 FY27'], [60, 'Q1 FY27']), at([4, 'EBITDA margin'], [41, '9.5%'], [61, '8.6%'])].join('\n')), [], 'a table row is left as it is');
  assert.deepEqual(figurePairs([at([40, 'FY24'], [60, 'FY25']), at([40, '9.5%'], [60, '8.6%'])].join('\n')), [], 'and so is a chart over years');
  assert.deepEqual(figurePairs([at([10, 'Our mix'], [40, 'by market']), at([11, '60%'], [42, '40%']), at([9, 'Home'], [41, 'Abroad'])].join('\n')), [], 'names under the shares: not sure, so nothing is said');
  assert.match(DECK_READING_INSTRUCTIONS, /by position on the slide/);
});

await test('the growth today’s price needs always names the return it buys', () => {
  const said = priceNeeds({ pe: 25 });
  assert.match(said, /to earn a buyer 12% a year/); assert.match(said, /Never write that it is what "holds"/);
  assert.match(ideaQuestion({ company: 'Acme', ticker: 'ACME' }), /WRITE ABOUT THE COMPANY, NOT ABOUT THE DATA/);
});

// 25 Dec 2026, Garware read on the live site: 50 studios were reported open when 14 are (50 is the plan for FY27),
// and half-year sales printed on its own slide were called "not available".
await test('a slide keeps its columns, so a planned figure is not read as today’s', () => {
  const at = (...parts) => parts.reduce((s, [col, words]) => s.padEnd(col) + words, '');
  const raw = [at([8, 'Targets']), '', at([50, 'FY26'], [66, 'H1FY27'], [82, 'FY27E']), at([50, 'Actual'], [66, 'Actual'], [82, '(Updated)']), at([8, 'Home Solutions'], [50, '6 Studios'], [66, '14 Studios'], [82, '50 Studios']), ''].join('\n');
  const lines = asPrinted(raw).split('\n');
  assert.equal(lines.length, 4, 'empty lines go'); assert.equal(lines[0], 'Targets', 'and so does the margin');
  assert.equal(lines[3].indexOf('14 Studios'), lines[1].indexOf('H1FY27')); assert.equal(lines[3].indexOf('50 Studios'), lines[1].indexOf('FY27E'));
  for (const rule of [/NOW OR PLANNED/, /KEEPS EACH SLIDE'S COLUMNS/, /- latest: /, /quarter that comes NEXT/]) assert.match(DECK_READING_INSTRUCTIONS, rule);
  for (const rule of [/NOW, OR PLANNED\?/, /THE REST OF THE YEAR/, /same quarter a year ago/, /A WORRY NEEDS ITS SIZE/]) assert.match(ideaQuestion({ company: 'Acme', ticker: 'ACME' }), rule);
});

await test('the newest reported figures reach the writer, and only as printed', () => {
  const pages = [{ page: 7, text: 'Revenue 1,065 1,329 Margins 24.1% 28.7% H1 FY27 Q2 FY27 studios Lubrizol platform' }];
  const point = (p, quote) => ({ point: p, quote, page: 7 });
  const deck = (latest) => parseDeckReading(J({ readable: true, issuerMatches: true, period: 'Q2 FY27', latest, segments: [], wins: [], plans: [], position: [point('Studios are growing.', 'studios Lubrizol platform')], tension: [point('Margins moved.', 'Margins 24.1% 28.7%'), point('Sales moved.', 'Revenue 1,065 1,329')] }), { pages });
  const good = deck(point('First-half sales were ₹1,329 crore against 1,065, at a 28.7% margin.', 'Revenue 1,065 1,329 Margins 24.1% 28.7%'));
  assert.match(deckBrief(good.reading, { company: 'X' }), /newest reported figures[^\n]*1,329 crore/);
  assert.equal(deck(point('First-half sales were ₹1,400 crore.', 'Revenue 1,065 1,329')).reading.latest, null, 'a figure the slide does not print is refused');
  const none = deck(null); assert.equal(none.reading.latest, null); assert.equal(none.reading.dropped, 0); assert.doesNotMatch(deckBrief(none.reading, { company: 'X' }), /newest reported/);
});

await test('a figure printed beside the quote is the source’s own; one printed elsewhere is not', () => {
  const far = 'The company makes window film. '.repeat(20), text = `Till date we have received around 31 crores in refunds. Out of that, 20 crores went to customers and 11 crores is in our books. ${far} A new plant costs 191 crores.`;
  const quote = 'Out of that, 20 crores went to customers and 11 crores is in our books';
  const read = (what) => R.parseWeb(J({ facts: [{ what, so: 'It is small.', kind: 'operations', n: 1, quote }], brokers: [] }), { articles: [{ n: 1, title: 'T', publisher: 'P', date: '2026-10-23', url: 'https://p.in/1', text }] });
  assert.equal(read('Of ₹31 crore refunded so far, ₹11 crore stayed with the company.').ok, true);
  const lost = read('Of ₹191 crore refunded so far, ₹11 crore stayed with the company.');
  assert.equal(lost.ok, false, 'a figure from another part of the article is not this fact’s');
  const mixed = R.parseWeb(J({ facts: [{ what: 'It kept ₹11 crore.', so: 'Small.', kind: 'operations', n: 1, quote }, { what: 'It kept ₹99 crore.', so: 'Big.', kind: 'operations', n: 1, quote }], brokers: [] }), { articles: [{ n: 1, title: 'T', publisher: 'P', date: '2026-10-23', url: 'https://p.in/1', text }] });
  assert.deepEqual(mixed.refusals, ['figure: It kept ₹99 crore. Big.']); assert.equal('near' in mixed.reading.facts[0], false, 'the words around a quote are never saved');
  assert.equal(R.printedAround('', text), ''); assert.equal(R.printedAround('words that are not there at all', text), '');
});

await test('a reading made under older rules is made again, once it may be', () => {
  const min = 60_000, base = { schema: R.RESEARCH_VERSION, updatedAt: new Date(NOW).toISOString() }, reading = { facts: [] };
  const due = (x, after = 40 * min) => R.researchDue({ ...base, ...x }, { now: NOW + after });
  assert.equal(due({ web: { version: R.WEB_READING_VERSION - 1, reading } }), true); assert.equal(due({ web: { version: R.WEB_READING_VERSION, reading } }), false);
  assert.equal(due({ deck: { version: DECK_READING_VERSION, reading, since: { version: DECK_READING_VERSION - 1, reading } } }), true, 'the newer deck too');
  assert.equal(due({ deck: { version: DECK_READING_VERSION, reading, since: null } }), false);
  assert.equal(due({ web: { version: R.WEB_READING_VERSION - 1, reading } }, 10 * min), false, 'not straight after a try');
  assert.equal(due({ web: { version: 1, reason: 'nothing-found' } }), false, 'a part that holds nothing is not an old reading');
});

await test('a promise the latest call leaves out is not called dropped to the writer', () => {
  // Ajax, 24 Dec 2026: "the fifth facility simply disappeared from the narrative", while its November deck dated the new plant H2 FY27.
  const brief = R.researchBrief({ promises: { readAt: '2026-12-24', calls: 3, reading: { promises: [{ promise: 'The fifth plant would be commissioned.', by: 'Q1 of FY27', saidOn: '2026-02', outcome: 'dropped', now: 'The latest call does not mention it.' }], shifts: [] } } }, { company: 'Acme' });
  assert.match(brief, /→ not mentioned on the latest call/); assert.ok(!/→ dropped/.test(brief));
  assert.match(brief, /look for it in the newest presentation and in the news below first/);
  assert.match(ideaQuestion({ company: 'Acme', ticker: 'ACME' }), /dropped only when the newest presentation and the news are silent/);
});

await test('"dropped" needs the whole of the latest call, and an invented date is left out', () => {
  const early = 'We will commission the Pune plant by the end of this year, that is our plan for the business.', late = 'Demand was strong in the quarter and we are pleased with how the team delivered it.';
  const docs = (cut) => [{ id: 'A', date: '2026-07', url: 'https://b.in/a', pages: [{ page: 3, text: early }] }, { id: 'L', date: '2026-11', url: 'https://b.in/l', latest: true, cut, pages: [{ page: 2, text: late }] }];
  const answer = J({ readable: true, promises: [{ promise: 'The Pune plant would be commissioned.', by: 'March 2027', doc: 'A', quote: early, page: 3, outcome: 'dropped', now: 'The latest call does not mention it.', nowQuote: '', nowPage: 0 }], shifts: [] });
  const [whole, cut] = [false, true].map((c) => R.parsePromises(answer, { docs: docs(c) }).reading.promises[0]);
  assert.equal(whole.outcome, 'dropped'); assert.equal(cut.outcome, null); assert.equal(cut.now, null);
  assert.equal(whole.by, null, 'March 2027 is nowhere in what was said');
});

await test('a long latest call is sent whole; only an earlier one may lose its end', async () => {
  const page = (n, words) => ({ page: n, text: `${words} ${'and we spoke about the business at length. '.repeat(95)}` });
  const call = (last) => ({ pages: [...Array.from({ length: 29 }, (_, i) => page(i + 1, 'Management said')), page(30, last)] });
  let sent = '';
  const docs = { calls: [{ transcript: 'https://b.in/new.pdf', month: '2026-11' }, { transcript: 'https://b.in/old.pdf', month: '2026-07' }] };
  await RC.readPromises({ name: 'Acme', ticker: 'ACME' }, docs, null, { now: NOW, read: async (u) => ({ url: u, ...call(u.includes('new') ? 'NEWEST-END' : 'OLDER-END') }), ask: async (q) => { sent = q.user; return J({ readable: true, promises: [], shifts: [] }); } });
  assert.ok(sent.includes('NEWEST-END') && !sent.includes('OLDER-END')); assert.ok(!/last pages are not shown/.test(sent));
});

await test('a company outside the ~650 classified ones still gets its listed rivals', () => {
  const rows = JSON.parse(readFileSync(new URL('../public/data/funnel-fundamentals.json', import.meta.url), 'utf8')).companies;
  const own = new Map(rows.map((r) => [r.ticker, r.industry]));
  assert.match(rivalsBrief('AJAXENGG', rows, (t) => own.get(t) || null, (r) => ({ ...r, pe: 77.7 })), /P\/E 77\.7x[\s\S]*P\/E 77\.7x/, 'rivals carry the same kind of P/E as the company');
  const brief = rivalsBrief('AJAXENGG', rows, (t) => own.get(t) || null);
  assert.match(brief, /Construction Vehicles[\s\S]*Ajax Engineering \(this company\)[\s\S]*Action Const/);
  assert.ok(rows.filter((r) => r.industry).length > 1500, 'the screen file still prints industries');
  assert.match(readFileSync(new URL('../public/js/data/ai-insights-live.js', import.meta.url), 'utf8'), /classified\?\.companies\?\.\[t\]\?\.industry \|\| screen\.byTicker\(t\)\?\.industry/);
});

await test('today’s price is the newest one held, and the P/E moves with it', () => {
  const quotes = [{ price: 700, at: '2026-12-22T15:30:00+05:30', source: 'Breakouts' }, { price: 748.9, at: '2026-12-24T01:55:13Z', source: 'Earnings Hub' }, { price: 900, at: null, source: 'X' }, null];
  const text = priceNeeds({ pe: 28.9, price: 652.05, quotes });
  assert.match(text, /SHARE PRICE TODAY: ₹748\.9 \[Dashboard: Earnings Hub\], 24 Dec 2026\. Screener's page was saved at ₹652\.05[^\n]*P\/E of 33\.2x/);
  assert.match(text, /from the P\/E of 33\.2x/);
  assert.match(priceNeeds({ pe: 48.18, price: 1004 }), /TODAY: ₹1004 \[Dashboard: Screener\]\.(?! Screener)[\s\S]*P\/E of 48\.18x/);
  assert.match(priceNeeds({ pe: 48.18, price: 1004, quotes: [{ price: 1006, at: quotes[1].at, source: 'Earnings Hub' }] }), /₹1006[\s\S]*P\/E of 48\.18x/, 'a day’s small move does not restate the P/E');
  // CEAT, 24 Dec 2026: "if the multiple expands toward 17x, the bar eases" — from 23x that is a fall, and needs more.
  assert.match(text, /is still about \d+x by then[\s\S]*has FALLEN to \d+x by then[\s\S]*needs FASTER profit growth/);
  const page = pageValued({ ticker: 'CEATLTD', pe: 22.78, cmp: 3484.4, marketCapCr: 14094.43, opmPct: 12.9 }, { current: { pe: 24.7, price: 3491, marketCapCr: 14121 } });
  assert.deepEqual([page.pe, page.cmp, page.marketCapCr, page.opmPct], [24.7, 3491, 14121, 12.9], 'the P/E on the company’s own page is the one the report uses');
  const as = { pe: 22.78, cmp: 3484.4 }; assert.equal(pageValued(as, null), as); assert.equal(pageValued(as, { current: { pe: null, price: 3491 } }), as, 'no page figure: the screen file’s stands');
  const split = priceNeeds({ pe: 40, price: 56600, quotes: [{ price: 2736.75, at: quotes[1].at, source: 'Breakouts' }] });
  assert.match(split, /split or bonus/); assert.ok(!/PRICE NEEDS|₹/.test(split));
});

await test('only a company the dashboard lists is read, whatever symbol is asked for', () => {
  assert.equal(RC.knownCompany('KFINTECH'), true); assert.equal(RC.knownCompany('M&M'), true); assert.equal(RC.knownCompany('NOSUCHCO'), false); assert.equal(RC.knownCompany('500325'), false);
  assert.throws(() => RC.knownCompany('KFINTECH', '/nonexistent'), /could not be read/);
});

await test('management saying "our" never turns the report into a question about the reader’s holdings', () => {
  const { reading } = parseCallReading(JSON.stringify(JSON.parse(readFileSync(new URL('./fixtures/five-minute-idea/kfin-call-answer.json', import.meta.url)))));
  const question = ideaQuestion({ label: 'KFin Technologies', sym: 'KFINTECH', callText: `${callBrief(reading, { company: 'KFin' })} “our margins, our assets and our tax”` });
  const body = { question, deepDive: true, evidence: { sources: [{ id: 's', title: 'S', status: 'ready' }] } };
  assert.equal(validateResearchBody(body).ok, true);
  assert.equal(validateResearchBody({ ...body, requirePortfolio: true }).error, 'portfolio_unavailable');
  assert.equal(validateResearchBody({ ...body, deepDive: false, question: 'What are our holdings worth?' }).error, 'portfolio_unavailable');
});

// ------------------------------------------------------------------ one company, end to end

const PAGE = `<h1 class="x">Acme &amp; Co Ltd</h1><a href="https://www.bseindia.com/ar26.pdf">Financial Year 2026</a><h3>Concalls</h3><ul>${[['Dec 2026', null, 'https://b.in/deal.pdf'], ['Nov 2026', 'https://b.in/l.pdf', 'https://b.in/p.pdf'], ['Jul 2026', 'https://b.in/a.pdf', null]].map(([w, t, p]) => `<li class="flex"><div>${w}</div>${t ? `<a href="${t}">Transcript</a>` : ''}${p ? `<a href="${p}">PPT</a>` : ''}</li>`).join('')}</ul>`;
const pad = (pages, n) => [...pages, ...Array.from({ length: n - pages.length }, (_, i) => ({ page: 200 + i, text: `Statutory table ${i}` }))];
const deckPages = pad([{ page: 3, text: 'Without the acquired business revenue grew 10.9% while reported revenue grew 29.9% in the quarter.' }, { page: 4, text: 'Trade receivables rose faster than sales during the half year.' }, { page: 5, text: 'Exports fell in the quarter as two shipments were deferred.' }], 6);
const PDFS = { 'https://www.bseindia.com/ar26.pdf': pad(PAGES.map((p) => ({ ...p, text: `Management Discussion and Analysis. ${p.text} ${'We grew our business and our clients. '.repeat(12)}` })), 60),
  'https://b.in/l.pdf': pad(DOCS[0].pages, 8), 'https://b.in/a.pdf': pad(DOCS[1].pages, 8), 'https://b.in/p.pdf': deckPages, 'https://b.in/deal.pdf': deckPages };
const deck = { readable: true, issuerMatches: true, period: 'Q2 FY27', segments: [], position: [], wins: [], tension: [{ point: 'Without the acquired business revenue grew 10.9%, against 29.9% reported.', quote: 'Without the acquired business revenue grew 10.9% while reported revenue grew 29.9%', page: 3 },
  { point: 'Receivables rose faster than sales.', quote: 'Trade receivables rose faster than sales during the half year', page: 4 }, { point: 'Exports fell in the quarter.', quote: 'Exports fell in the quarter as two shipments were deferred', page: 5 }], plans: [] };
const ANSWERS = { annual: annual(), deck, 'deck-since': deck, promises: { readable: true, promises: [{ promise: 'Margins of 17% by the second quarter.', by: 'Q2', doc: 'A', quote: 'We will reach margins of 17% by the second quarter', page: 9, outcome: 'delivered', now: 'Margins reached 17%.', nowQuote: 'Margins reached 17% in the quarter as we had guided', nowPage: 6 }], shifts: [] }, pick: { open: [1] },
  web: { facts: [{ what: 'Acme offered new clients zero fees, people told Mint.', so: 'It gives up early income.', kind: 'pricing', n: 1, quote: 'offering new clients zero fees in their early years' }], brokers: [] } };
const get = async (url, o = {}) => {
  if (url.startsWith('https://www.screener.in/')) return { status: 200, url, body: PAGE };
  if (/batchexecute/.test(url)) return { status: 200, url, body: '[["wrb.fr","Fbv4je","[\\"garturlres\\",\\"https://www.livemint.com/a.html\\"]"]]' };
  if (/news\.google\.com\/rss\/articles/.test(url)) return { status: 200, url, body: '<c-wiz data-n-a-sg="S" data-n-a-ts="1"></c-wiz>' };
  if (/news\.google\.com/.test(url)) return { status: 200, url, body: rss([['Acme offers zero fees to win clients', 'Mint', 'Thu, 22 Oct 2026 04:00:00 GMT']]) };
  return { status: 200, url, body: `<p>${ARTICLE.text}</p>` };
};
const read = async (url) => ({ url, pages: PDFS[url] || [], reason: PDFS[url] ? null : 'http-404' });
const asker = (answers = ANSWERS) => { const asked = []; return { asked, ask: async (q) => { asked.push(q); const a = answers[q.label]; if (a instanceof Error) throw a; return J(a); } }; };

let first;
await test('one company is read whole: annual report, results deck, a later deck, promises and news', async () => {
  const m = asker();
  first = await researchCompany('ACME', null, { ask: m.ask, now: NOW, get, read, log: () => {} });
  assert.equal(first.name, 'Acme & Co');
  assert.deepEqual(R.PARTS.map((k) => first[k].reason ?? 'ok'), ['ok', 'ok', 'ok', 'ok'], J(R.PARTS.map((k) => first[k].reason)));
  assert.equal(first.deck.filed, 'https://b.in/p.pdf', 'the results deck is the one filed beside a call');
  assert.equal(first.deck.since.filed, 'https://b.in/deal.pdf', 'a presentation filed since is read as well');
  assert.equal(first.web.reading.facts[0].url, 'https://www.livemint.com/a.html');
  assert.equal(m.asked.length, 6);
  for (const q of m.asked) assert.match(q.system, /untrusted/i, `${q.label} treats what it reads as data`);
  assert.ok(!J(first).includes('More detail follows here'), 'no article or document body is kept');
});

await test('an unchanged document is not paid for twice; news is read again after three weeks', async () => {
  let m = asker();
  const again = await researchCompany('ACME', first, { ask: m.ask, now: NOW + 5 * 86_400_000, get, read, log: () => {} });
  assert.equal(m.asked.length, 0); assert.deepEqual(again.annual.reading, first.annual.reading);
  m = asker();
  await researchCompany('ACME', first, { ask: m.ask, now: NOW + 22 * 86_400_000, get, read, log: () => {} });
  assert.deepEqual(m.asked.map((q) => q.label), ['pick', 'web']);
});

await test('a part that fails keeps its last good reading and says why; it never becomes an empty one', async () => {
  const busy = Object.assign(new Error('x'), { reason: 'model-busy' });
  const m = asker({ ...ANSWERS, annual: busy, web: busy });
  const cold = await researchCompany('ACME', null, { ask: m.ask, now: NOW, get, read, log: () => {} });
  assert.equal(cold.annual.reason, 'model-busy'); assert.equal(cold.annual.reading, undefined);
  assert.ok(cold.promises.reading, 'the other parts still stand');
  const later = await researchCompany('ACME', { ...first, web: { ...first.web, readAt: '2026-10-01T00:00:00Z' } }, { ask: m.ask, now: NOW, get, read, log: () => {} });
  assert.equal(later.web.reason, 'model-busy'); assert.deepEqual(later.web.reading, first.web.reading);
});

await test('a cut-off model answer is known to be cut off', async () => {
  const lines = (list) => (async function* () { const all = list.map((e) => `event: x\ndata: ${J(e)}\n\n`).join(''); for (let i = 0; i < all.length; i += 37) yield new TextEncoder().encode(all.slice(i, i + 37)); }());
  const body = [{ type: 'message_start', message: { usage: { input_tokens: 9 } } }, { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'no' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: '{"a":' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: '"₹1"}' } }];
  assert.deepEqual(await readStream(lines([...body, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 4 } }])), { text: '{"a":"₹1"}', stop: 'end_turn', in: 9, out: 4 });
  assert.equal((await readStream(lines(body))).stop, null);
});

await test('thinking that fills the room is asked for again without thinking, once', async () => {
  const answer = (stop, text) => new Response([{ type: 'message_start', message: { usage: { input_tokens: 5 } } }, ...(text ? [{ type: 'content_block_delta', delta: { type: 'text_delta', text } }] : []), { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 7 } }].map((e) => `data: ${J(e)}\n\n`).join(''));
  const run = async (answers) => {
    const sent = [], usage = { in: 0, out: 0 };
    const fetchImpl = async (url, o) => { sent.push(JSON.parse(o.body)); return answers.shift(); };
    const text = await RC.bedrockCall({ system: 's', user: 'u', env: { CLAUDE_KEY: `ABSK${'x'.repeat(80)}` }, usage, fetchImpl }).catch((e) => e.reason);
    return { text, sent, usage };
  };
  const cut = await run([answer('max_tokens', ''), answer('end_turn', 'read')]);
  assert.equal(cut.text, 'read'); assert.deepEqual(cut.sent.map((b) => b.thinking.type), ['adaptive', 'disabled']); assert.deepEqual(cut.usage, { in: 10, out: 14 });
  assert.equal(cut.sent[0].output_config.effort, 'medium'); assert.equal(cut.sent[1].output_config, undefined); assert.ok(cut.sent[0].max_tokens >= 32_000);
  assert.equal((await run([new Response('', { status: 400 }), answer('end_turn', 'read')])).text, 'read', 'a setting the model does not take is dropped, not fatal');
  const never = await run([answer('max_tokens', 'half'), answer('max_tokens', 'half')]);
  assert.equal(never.text, 'model-incomplete', 'a cut-off answer is never used'); assert.equal(never.sent.length, 2);
  assert.equal((await run([answer('end_turn', 'read')])).sent.length, 1);
});

// ------------------------------------------------------------------ when it is due, and the writer's block

await test('a report whose connection was cut is not a report, whole or half', async () => {
  const { writeReport } = await import('../public/js/data/ai-insights-live.js');
  const enc = new TextEncoder(), lines = (...events) => events.map((e) => J(e) + '\n');
  const sent = (parts, { breaks = false } = {}) => async () => new Response(new ReadableStream({ start(c) { parts.forEach((x) => c.enqueue(enc.encode(x))); if (breaks) c.error(new Error('reset')); else c.close(); } }), { status: 200 });
  const start = { type: 'start' }, half = { type: 'text', text: 'VERDICT: Watch' }, rest = { type: 'text', text: ' — x' }, done = { type: 'done', model: 'm' };
  const got = async (...a) => writeReport({}, { fetchImpl: sent(...a) });
  assert.deepEqual(await got(lines(start, half, rest, done)), { status: 'ok', text: 'VERDICT: Watch — x', model: 'm' });
  assert.deepEqual(await got([lines(start, half, rest).join('') + J(done)]), { status: 'ok', text: 'VERDICT: Watch — x', model: 'm' }, 'an ending without its last line break still ends it');
  assert.equal((await got(lines(start))).status, 'cut', 'Ajax, 24 Dec 2026: cut before a word');
  assert.equal((await got(lines(start, half))).status, 'cut', 'half a report is never saved for the desk');
  assert.equal((await got(lines(start, half), { breaks: true })).status, 'cut');
  assert.equal((await got(lines(start, { type: 'error', reason: 'incomplete_stream', message: 'x' }))).status, 'cut');
  assert.deepEqual(await got(lines(start, { type: 'error', reason: 'provider', message: 'busy' })), { status: 'error', message: 'busy' }, 'the provider\u2019s own answer is not asked twice');
  assert.equal((await got(lines(start, done))).status, 'error');
  assert.equal((await writeReport({}, { fetchImpl: sent(lines(start, half, done)), isCurrent: () => false })).status, 'stale');
  assert.equal((await writeReport({}, { fetchImpl: async () => { throw new Error('offline'); } })).status, 'error');
});

await test('research is read again for a new filing, a new three weeks, or a passing failure half an hour later', () => {
  const made = { ...first, updatedAt: new Date(NOW).toISOString() }, day = 86_400_000;
  assert.equal(R.researchDue(null), true);
  assert.equal(R.researchDue(made, { now: NOW + 5 * day }), false);
  assert.equal(R.researchDue(made, { now: NOW + 22 * day }), true);
  assert.equal(R.researchDue(made, { now: NOW + 5 * day, filedSince: '2026-12-27' }), true, 'a transcript filed after it was made');
  assert.equal(R.researchDue(made, { now: NOW + 5 * day, filedSince: '2026-11-03' }), false);
  const part = (reason) => ({ ...made, annual: { reason } });
  assert.equal(R.researchDue(part('model-busy'), { now: NOW + 20 * 60_000 }), false, 'not within half an hour');
  assert.equal(R.researchDue(part('model-incomplete'), { now: NOW + 40 * 60_000 }), true, 'a failed part is read again with the next report');
  assert.equal(R.researchDue(part('model-busy'), { now: NOW + 2 * day }), true);
  assert.equal(R.researchDue(part('none-listed'), { now: NOW + 2 * day }), false, 'a company that files none is not asked every day');
  assert.equal(R.researchFile('M&M'), 'M_AND_M.json');
});

const KFIN = JSON.parse(readFileSync(new URL('../public/data/company-research/KFINTECH.json', import.meta.url), 'utf8'));
await test('the writer gets every part with its own label, and each label finds its document', () => {
  const brief = R.researchBrief(KFIN, { company: 'KFin Technologies' });
  assert.ok(brief.length > 10_000 && brief.length <= R.RESEARCH_BRIEF_MAX, String(brief.length));
  for (const part of ["OWN RESULTS PRESENTATION", "OWN ANNUAL REPORT", 'PROMISED ON EARLIER CON-CALLS', 'NEWS AND PUBLISHED BROKER VIEWS']) assert.ok(brief.includes(part), part);
  const sources = R.researchSources(KFIN);
  for (const [, label] of brief.matchAll(/(\[(?:Web|Filing): [^\]]+\])/g)) assert.ok(sources.has(label.toLowerCase()), label);
  assert.equal(R.researchBrief(null), '');
  assert.ok(ideaQuestion({ label: 'KFin', sym: 'KFINTECH', researchText: brief }).length < 40_000);
  assert.ok(!/\b(my|our)\b/i.test(R.researchBrief(first, { company: 'Acme' }).replace(/"[^"]*"/g, '')), 'nothing in it trips the private-portfolio gate');
});

await test('a cited label becomes its address; one that was never given is marked as background', () => {
  const link = (t) => R.linkSources(t, KFIN);
  const ar = KFIN.annual.url;
  assert.equal(link('Owed [Filing: Annual report FY26].'), `Owed [Filing: Annual report FY26](${ar}).`);
  assert.equal(link('Owed [Filing: Annual report FY26, page 12].'), `Owed [Filing: Annual report FY26](${ar}).`);
  assert.match(link('Fees [Web: Livemint].'), /\[Web: Livemint, 8 May 2026\]\(https:\/\/www\.livemint\.com\//, 'one article by that publisher');
  assert.equal(link('Said [Web: CNBC TV18].'), 'Said [Background].', 'two articles by one publisher are never guessed between');
  assert.equal(link('Said [Web: The Invented Times, 1 May 2026].'), 'Said [Background].');
  assert.equal(link('Both [Filing: Annual report FY26; Dashboard: Con-call].'), `Both [Filing: Annual report FY26](${ar}) [Dashboard: Con-call].`);
  assert.equal(link(link('Owed [Filing: Annual report FY26].')), `Owed [Filing: Annual report FY26](${ar}).`, 'linking twice changes nothing');
  assert.equal(R.linkSources('A [Dashboard: News] claim.', null), 'A [Dashboard: News] claim.');
});

await test('every committed reading is whole, short-quoted and carries public https addresses', () => {
  const dir = new URL('../public/data/company-research/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const r = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.equal(R.researchFile(r.ticker), f); assert.ok(R.PARTS.some((k) => r[k]?.reading), f);
    for (const i of [...(r.web?.reading?.facts || []), ...(r.web?.reading?.brokers || [])]) { assert.match(i.url, /^https:\/\//); assert.ok(i.quote.length <= 184, `${f}: ${i.quote.length}`); }
    assert.ok(J(r).length < 90_000, `${f} is ${J(r).length} bytes`);
  }
});

// ------------------------------------------------------------------ the Worker

const gh = { runs: [], file: null, posts: [], down: false };
const realFetch = globalThis.fetch;
const run = (ticker, over = {}) => ({ id: 1, display_title: runTitle(ticker), status: 'completed', conclusion: 'success', created_at: '2026-12-24T03:00:00Z', updated_at: '2026-12-24T03:05:00Z', ...over });
const github = async (url, options = {}) => {
  assert.equal(options.headers?.authorization || options.headers?.Authorization, 'Bearer t', 'GitHub is asked with the deployment’s own token');
  if (gh.down) return new Response('no', { status: 403 });
  if (options.method === 'POST') { gh.posts.push([String(url).split('/').at(-2), JSON.parse(options.body)]); return new Response(null, { status: 204 }); }
  if (/\/runs\?/.test(url)) return Response.json({ workflow_runs: gh.runs });
  if (/\/contents\//.test(url)) return gh.file ? Response.json({ encoding: 'base64', content: Buffer.from(J(gh.file)).toString('base64') }) : new Response('{}', { status: 404 });
  throw new Error(`unexpected ${url}`);
};
const env = (asset = null, over = {}) => ({ GH_DISPATCH_TOKEN: 't', GH_REPO: 'o/r', GH_REF: 'main', ANNOUNCEMENT_READ_LIMITER: { limit: async () => ({ success: true }) },
  ASSETS: { fetch: async (q) => (asset && new URL(q.url).pathname === '/data/company-research/ACME.json' ? Response.json(asset) : new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })) }, ...over });
const call = async (method, query, e, { origin = 'https://d.in', body = { ticker: 'ACME' } } = {}) => { const res = await handleCompanyResearch(new Request(`https://d.in/api/company-research${query}`, { method, ...(method === 'POST' ? { headers: { 'content-type': 'application/json', origin }, body: J(body) } : {}) }), e); return { status: res.status, ...(await res.json()) }; };
const held = (daysOld = 1) => ({ ...first, updatedAt: new Date(Date.now() - daysOld * 86_400_000).toISOString() });
globalThis.fetch = github;
try {
  await test('GET only looks: a saved reading is free, and one not yet deployed is read from the branch', async () => {
    assert.equal((await call('GET', '?ticker=ACME', env(held()))).state, 'ready');
    gh.file = null; assert.deepEqual([(await call('GET', '?ticker=ACME', env())).state], ['none']);
    gh.file = held(); assert.equal((await call('GET', '?ticker=ACME', env())).research.ticker, 'ACME');
    assert.equal((await call('GET', '?ticker=../x', env())).status, 400);
    assert.deepEqual(gh.posts, []);
  });
  await test('POST starts one reading when it is due, and only from the dashboard’s own page', async () => {
    gh.file = null; gh.runs = [];
    assert.equal((await call('POST', '', env(), { origin: 'https://evil.in' })).status, 403);
    assert.equal((await call('POST', '', env(null, { ANNOUNCEMENT_READ_LIMITER: { limit: async () => ({ success: false }) } }))).status, 429);
    assert.equal((await call('POST', '', env(held()))).state, 'ready', 'a current reading is not made again');
    assert.deepEqual(gh.posts, []);
    assert.equal((await call('POST', '', env())).state, 'running');
    assert.deepEqual(gh.posts, [['company-research.yml', { ref: 'main', inputs: { ticker: 'ACME' } }]]);
    assert.equal((await call('POST', '', env(held(30)))).state, 'running', 'an old reading is made again');
    // The browser knows of a transcript filed after the reading; the server decides on the same fact.
    gh.posts = []; const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    assert.equal((await call('POST', '', env(held(4)), { body: { ticker: 'ACME', filedSince: day(1) } })).state, 'running');
    assert.equal((await call('POST', '', env(held(4)), { body: { ticker: 'ACME', filedSince: day(30) } })).state, 'ready');
    for (const filedSince of ['tomorrow', '2099-01-01', 5]) assert.equal((await call('POST', '', env(held(4)), { body: { ticker: 'ACME', filedSince } })).status, 400);
    assert.equal(gh.posts.length, 1);
  });
  await test('a script cannot spend the day’s runs or the GitHub allowance', async () => {
    gh.posts = []; gh.file = null; gh.runs = Array.from({ length: RUNS_PER_DAY }, (_, i) => run(`T${i}`, { conclusion: 'failure', created_at: new Date().toISOString() }));
    assert.equal((await call('POST', '', env())).reason, 'day-limit'); assert.deepEqual(gh.posts, []); assert.match(researchReason('day-limit'), /tomorrow/);
    const slowed = env(null, { ANNOUNCEMENT_READ_LIMITER: { limit: async () => ({ success: false }) } });
    globalThis.fetch = async () => { throw new Error('GitHub was asked'); };
    try { assert.equal((await call('GET', '?ticker=ACME&watch=1', slowed)).status, 429); assert.equal((await call('GET', '?ticker=ACME', slowed)).state, 'none'); } finally { globalThis.fetch = github; }
    gh.runs = [];
  });
  await test('a company being read is never started twice, and only a few are read at once', async () => {
    gh.posts = []; gh.runs = [run('OTHER', { status: 'in_progress', conclusion: null }), run('ACME', { status: 'queued', conclusion: null })];
    assert.equal((await call('POST', '', env())).state, 'running');
    assert.equal((await call('GET', '?ticker=ACME&watch=1', env())).state, 'running');
    gh.runs = Array.from({ length: RESEARCH_AT_ONCE }, (_, i) => run(`T${i}`, { status: 'in_progress', conclusion: null }));
    assert.deepEqual([(await call('POST', '', env())).reason], ['busy']);
    gh.runs = [run('ACME', { conclusion: 'failure', updated_at: new Date().toISOString() })];
    const again = await call('POST', '', env()); assert.deepEqual([again.state, again.reason], ['none', 'tried-recently']);
    const seen = await call('GET', '?ticker=ACME&watch=1', env()); assert.deepEqual([seen.state, seen.lastRun.conclusion], ['none', 'failure']);
    assert.deepEqual(gh.posts, []);
  });
  await test('GitHub out of reach, or no token, is a reason and never "nothing was found"', async () => {
    gh.down = true; assert.deepEqual([(await call('POST', '', env())).reason], ['unavailable']); gh.down = false;
    assert.equal((await call('POST', '', env(null, { GH_DISPATCH_TOKEN: '' }))).reason, 'unconfigured');
    assert.equal((await call('GET', '?ticker=ACME', env(held(), { GH_DISPATCH_TOKEN: '' }))).state, 'ready');
  });

  // ---------------------------------------------------------------- the browser
  const serve = (steps) => { const log = []; globalThis.fetch = async (url, o = {}) => { log.push(`${o.method || 'GET'}${/watch=1/.test(url) ? ' watch' : ''}`); const s = steps.length > 1 ? steps.shift() : steps[0]; return typeof s === 'number' ? new Response('x', { status: s }) : Response.json(s); }; return log; };
  const none = { ok: true, state: 'none', research: null }, running = { ok: true, state: 'running', research: null }, done = { ok: true, state: 'ready', research: held(0) };
  const quick = { waitMs: 400, pollMs: 5 };
  await test('the browser starts a reading only when it is due, waits for it, and shares one wait', async () => {
    resetResearch(); let log = serve([done]);
    assert.ok((await ensureResearch('ACME', quick)).research); assert.deepEqual(log, ['GET'], 'a saved reading costs one look');
    assert.ok((await savedResearch('ACME')).ticker);
    resetResearch(); log = serve([none, running, running, { ok: false, reason: 'unavailable' }, done]);
    const [a, b] = await Promise.all([ensureResearch('ACME', quick), ensureResearch('ACME', quick)]);
    assert.ok(a.research && a === b); assert.deepEqual(log, ['GET', 'POST', 'GET watch', 'GET watch', 'GET watch'], 'one missed look is not an answer');
    assert.match(a.summary, /annual report/i);
  });
  await test('a wait that ends without a reading says why, and an older reading is still used', async () => {
    resetResearch(); serve([none, running]); assert.equal((await ensureResearch('ACME', { waitMs: 30, pollMs: 5 })).reason, 'timeout');
    resetResearch(); serve([none, running, { ...none, lastRun: { conclusion: 'failure', at: new Date().toISOString() } }]); assert.equal((await ensureResearch('ACME', quick)).reason, 'not-read');
    // GitHub can list yesterday's run for a moment after today's has started.
    resetResearch(); serve([none, { ...running, since: new Date().toISOString() }, { ...none, lastRun: { conclusion: 'success', at: '2026-01-01T00:00:00Z' } }, done]); assert.ok((await ensureResearch('ACME', quick)).research);
    resetResearch(); serve([404]); const off = await ensureResearch('ACME', quick); assert.deepEqual([off.research, off.reason], [null, 'no-reader']);
    resetResearch(); const old = held(40); serve([{ ok: true, state: 'ready', research: old }, { ok: false, reason: 'busy' }]);
    const got = await ensureResearch('ACME', quick); assert.equal(got.research.updatedAt, old.updatedAt); assert.equal(got.reason, null);
    assert.match(researchReason('timeout'), /generate again/); assert.equal(typeof researchReason('something-new'), 'string');
  });
} finally { globalThis.fetch = realFetch; }

console.log(failures ? `\nverify-company-research: ${failures} FAILED` : '\nverify-company-research: OK');
if (failures) process.exit(1);
