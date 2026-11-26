// verify-framework-cites.mjs — the Framework popups' cited-sources line (public/js/ui/framework-cites.js).
// GLOW-OWNED. Offline, no server. Asserts the three rules the renderer exists for, against fixtures and
// against the shipped AI answers + con-call feed:
//   1. every source is its own item (never two labels run together);
//   2. only a source that opens something is a link — a con-call citation opens the SAME call's
//      document (company and date exactly), and one that cannot be matched is plain text, not a
//      link-coloured dead end;
//   3. labels are kept as written, minus a call date they repeat; duplicates are dropped; all escaped.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { citeLabel, citeListHtml, citesLine, concallDocUrl, resolveConcallDoc } = await import(resolve('public/js/ui/framework-cites.js'));

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log(`  ok  ${name}`); };

const FEED = [
  { ticker: 'TRAVELFOOD', date: '2026-08-14', when: '2026-08-14T14:00:00+05:30', ssUrl: 'call-aug.pdf', transcriptUrl: 'https://example.test/document/call-aug.pdf', pptUrl: 'https://example.test/document/deck-aug.pdf' },
  { ticker: 'TRAVELFOOD', date: '2026-08-14', when: '2026-08-14T14:00:00+05:30', ssUrl: 'call-aug.pdf', transcriptUrl: 'https://example.test/document/call-aug.pdf' }, // the same document twice is one document
  { ticker: 'TRAVELFOOD', date: '2026-05-20', when: '2026-05-20T14:00:00+05:30', ssUrl: 'call-may.pdf', transcriptUrl: 'https://example.test/document/call-may.pdf' },
  { ticker: 'DECKONLY', date: '2026-08-01', ssUrl: null, pptSsUrl: 'deck-only.pdf', transcriptUrl: null, pptUrl: 'https://example.test/document/deck-only.pdf' },
  { ticker: 'NODOC', date: '2026-08-02', transcriptUrl: null, pptUrl: null },
  // two analyses of one call under two document keys (the shape SUPRIYA's 14 Aug 2026 call has)
  { ticker: 'TWICE', date: '2026-08-14', ssUrl: 'twice-a.pdf', transcriptUrl: 'https://example.test/document/twice-a.pdf' },
  { ticker: 'TWICE', date: '2026-08-14', ssUrl: 'twice-b.pdf', transcriptUrl: 'https://example.test/document/twice-b.pdf' },
];

ok('citeLabel drops a call date the label repeats, in every spelling the answers use', () => {
  const cases = [
    ['Earnings-call highlights 2026-07-24', '2026-07-24', 'Earnings-call highlights'],
    ['Earnings-call highlights — 2026-08-14', '2026-08-14', 'Earnings-call highlights'],
    ['Earnings-call highlights 12 Aug 2026', '2026-08-12', 'Earnings-call highlights'],
    ['Earnings-call highlights 7-Aug-2026', '2026-08-07', 'Earnings-call highlights'],
    ['Earnings-call highlights 07-Aug-2026', '2026-08-07', 'Earnings-call highlights'],
    ['Earnings-call highlights (2026-08-07)', '2026-08-07', 'Earnings-call highlights'],
    ['Earnings-call highlights 2026-08-07 - ₹2,600cr GDV added', '2026-08-07', 'Earnings-call highlights - ₹2,600cr GDV added'],
    ['Earnings-call highlights — 2026-08-14 — guidance raised', '2026-08-14', 'Earnings-call highlights — guidance raised'],
    ['Earnings-call highlights (new CFO Ketan Pendse)', '2026-08-06', 'Earnings-call highlights (new CFO Ketan Pendse)'],
    ['Rated AA-', '2026-08-07', 'Rated AA-'],
    ['Screener fundamentals', null, 'Screener fundamentals'],
  ];
  for (const [label, date, want] of cases) assert.equal(citeLabel({ kind: 'concall', label, date }), want, label);
});

ok('concallDocUrl opens the same call only — company AND date — preferring the transcript', () => {
  assert.equal(concallDocUrl('travelfood', '2026-08-14', FEED), 'https://example.test/document/call-aug.pdf');
  assert.equal(concallDocUrl('TRAVELFOOD', '2026-05-20', FEED), 'https://example.test/document/call-may.pdf');
  assert.equal(concallDocUrl('TRAVELFOOD', '2026-08-15', FEED), null, 'a different date is never a nearest call');
  assert.equal(concallDocUrl('OTHERCO', '2026-08-14', FEED), null, 'a different company is never matched');
  assert.equal(concallDocUrl('DECKONLY', '2026-08-01', FEED), 'https://example.test/document/deck-only.pdf', 'the deck when the call has no transcript');
  assert.equal(concallDocUrl('NODOC', '2026-08-02', FEED), null, 'no document, no link');
  assert.equal(concallDocUrl('', '2026-08-14', FEED), null);
  assert.equal(concallDocUrl('TRAVELFOOD', null, FEED), null);
});

ok('a date naming two documents links neither, unless the citation names its document exactly', () => {
  assert.deepEqual(resolveConcallDoc('TWICE', '2026-08-14', { rows: FEED }), { url: null, status: 'ambiguous' }, 'no guess between two documents');
  assert.equal(concallDocUrl('TWICE', '2026-08-14', FEED, 'twice-b.pdf'), 'https://example.test/document/twice-b.pdf', 'the named document, not the first');
  assert.equal(concallDocUrl('TWICE', '2026-08-14', FEED, 'twice-a'), 'https://example.test/document/twice-a.pdf', 'the key matches with or without .pdf');
  assert.deepEqual(resolveConcallDoc('TWICE', '2026-08-14', { rows: FEED, doc: 'twice-c.pdf' }), { url: null, status: 'missing' }, 'a named document the feed lacks is never swapped for another');
  assert.equal(concallDocUrl('TRAVELFOOD', '2026-08-14', FEED, 'call-may.pdf'), null, 'a key from another call date never matches');
  assert.equal(concallDocUrl('TRAVELFOOD', '2026-08-14', FEED), 'https://example.test/document/call-aug.pdf', 'one document repeated is still one document');
  const withKeyless = [...FEED, { ticker: 'TRAVELFOOD', date: '2026-08-14', ssUrl: null, pptSsUrl: null, transcriptUrl: null }];
  assert.deepEqual(resolveConcallDoc('TRAVELFOOD', '2026-08-14', { rows: withKeyless }), { url: null, status: 'ambiguous' }, 'a keyless same-date row could be the cited one: no guess');
  assert.equal(concallDocUrl('TRAVELFOOD', '2026-08-14', withKeyless, 'call-aug.pdf'), 'https://example.test/document/call-aug.pdf', 'an exact key still opens its document');
  assert.equal(concallDocUrl('DECKONLY', '2026-08-01', FEED, 'deck-only.pdf'), 'https://example.test/document/deck-only.pdf', 'a deck-only call matches on its presentation key');
});

ok('citeListHtml draws each source as its own item with a separator — never run together', () => {
  const html = citeListHtml([
    { kind: 'concall', label: 'Earnings-call highlights', url: null, date: '2026-08-14' },
    { kind: 'financials', label: 'Screener fundamentals', url: 'https://www.screener.in/company/TRAVELFOOD/', date: null },
  ], { ticker: 'TRAVELFOOD' });
  assert.equal((html.match(/class="fw-cite-sep"/g) || []).length, 1, 'one separator between two sources');
  const items = (html.match(/class="fw-cite(?: fw-cite-plain)?"/g) || []).length;
  assert.equal(items, 2, 'two items');
  // between every pair of items sits exactly one separator: item, sep, item
  const order = (html.match(/class="fw-cite(?: fw-cite-plain)?"|class="fw-cite-sep"/g) || []).map((m) => (m.includes('sep') ? 'sep' : 'item'));
  assert.deepEqual(order, ['item', 'sep', 'item'], 'no two sources are adjacent without a separator');
  assert.ok(html.includes('href="https://www.screener.in/company/TRAVELFOOD/"'), 'an http(s) url is linked as given');
});

ok('an http(s) url is a link; anything else is plain muted text, never a link-coloured dead end', () => {
  const html = citeListHtml([
    { kind: 'announcement', label: 'Annual report', url: 'javascript:alert(1)', date: '2026-07-01' },
    { kind: 'broker', label: 'Some broker', url: null, date: null },
  ]);
  assert.ok(!/<a /.test(html), 'no link without an http(s) destination');
  assert.equal((html.match(/fw-cite fw-cite-plain/g) || []).length, 2, 'both are plain');
  assert.ok(!html.includes('javascript:'), 'a non-http url never reaches the markup');
});

ok('duplicates are dropped and every string is escaped', () => {
  const dup = { kind: 'financials', label: 'Screener fundamentals', url: 'https://www.screener.in/company/X/', date: null };
  const html = citeListHtml([dup, { ...dup }, { kind: 'broker', label: '<img src=x onerror=1>', url: null, date: '2026-01-01"><b>' }]);
  assert.equal((html.match(/<a /g) || []).length, 1, 'the same source once');
  assert.ok(!html.includes('<img') && !html.includes('"><b>'), 'model text is escaped');
  assert.equal(citesLine([]), '', 'no sources, no line');
  assert.ok(citesLine([dup]).startsWith('<p class="fwd-cites"><span class="fw-cites-k">Sources:</span>'), 'the line carries its label');
  assert.ok(citesLine([dup], { cls: 'fw-cites' }).startsWith('<p class="fw-cites">'), 'the scoring drill keeps its own class');
});

ok('a con-call citation drawn before the feed is held is marked for an in-place upgrade', () => {
  // In node the module's feed is never loaded, so the citation cannot resolve yet.
  const html = citeListHtml([{ kind: 'concall', label: 'Earnings-call highlights', url: null, date: '2026-08-14' }], { ticker: 'TRAVELFOOD' });
  assert.ok(html.includes('data-fw-cite-call="TRAVELFOOD|2026-08-14|"'), 'marked with the exact company and call');
  assert.ok(html.includes('fw-cite-plain'), 'plain until it resolves');
  const keyed = citeListHtml([{ kind: 'concall', label: 'Earnings-call highlights', url: null, date: '2026-08-14', doc: 'as-1.pdf' }], { ticker: 'TRAVELFOOD' });
  assert.ok(keyed.includes('data-fw-cite-call="TRAVELFOOD|2026-08-14|as-1"'), 'and with the document it names');
});

ok('the shipped AI answers: con-call citations resolve against the shipped feed (reported, not a floor)', () => {
  const answers = JSON.parse(readFileSync(resolve('public/data/framework-answers.json'), 'utf8'));
  const feed = JSON.parse(readFileSync(resolve('public/data/concall-scans.json'), 'utf8')).rows || [];
  // The feed decorates `ssUrl` into `transcriptUrl` in the browser; mirror that for the committed rows.
  const rows = feed.map((r) => ({ ...r, transcriptUrl: r.ssUrl ? `https://www.stockscans.in/document/${encodeURIComponent(r.ssUrl.endsWith('.pdf') ? r.ssUrl : `${r.ssUrl}.pdf`)}` : null }));
  let total = 0, resolved = 0, ambiguous = 0;
  const missing = [];
  for (const rec of Object.values(answers.companies || {})) {
    const all = [...Object.values(rec.answers || {}), rec.gate].filter(Boolean).flatMap((a) => a.citations || []);
    for (const c of all) {
      if (c.kind !== 'concall' || c.url) continue;
      total++;
      const { url, status } = resolveConcallDoc(rec.ticker, c.date, { rows, doc: c.doc || null });
      if (url) resolved++;
      else if (status === 'ambiguous') ambiguous++;
      else missing.push(`${rec.ticker} ${c.date}`);
    }
  }
  // Reported, never asserted as a floor: the feed is a rolling capture, so a call can leave it with
  // nothing wrong (the rule the announcement-types floor broke). An unmatched citation is plain text —
  // asserted above — never a dead link.
  console.log(`      ${resolved} of ${total} con-call citations open their call document; ${ambiguous} name a date with two documents and link neither${missing.length ? `; unmatched: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}` : ''}`);
});

console.log(`verify-framework-cites: ${n} checks passed`);
