// scripts/lib/company-documents.mjs — the documents and articles behind one company's research, fetched and
// turned into text on a runner. GLOW-OWNED, 24 December 2026. Used by scripts/research-company.mjs.
//
//   companyDocuments(html)      the links on Screener's PUBLIC company page: annual reports, transcripts, decks
//   pdfPages(file)              a PDF as [{ page, text }], through poppler's pdftotext
//   annualPages(pages)          the pages of an annual report worth reading, inside a character budget
//   newsQueries / findNews      Google News, with and without keywords
//   articleText(html)           an article's own words
//
// The page is read only for its LINKS, which point at the filings the company sent the exchange. Screener's
// own "AI Summary" text is paid and is never opened. Everything here goes through curl: BSE and several
// publishers refuse node's fetch by its TLS fingerprint and answer curl (see CLAUDE.md).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGoogleNewsRss, googleNewsUrl } from '../../worker/free-news.mjs';

const run = promisify(execFile);
export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const publicHttps = (value, base) => {
  try {
    const u = new URL(String(value || ''), base);
    if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && u.hostname.includes('.') && !/^[\d.]+$|(?:^|\.)(?:localhost|local|internal)$/i.test(u.hostname) ? u.href : null;
  } catch { return null; }
};

/** One GET through curl: { status, type, url, body|file }. Throws only when curl itself could not finish. */
export async function curl(url, { seconds = 30, maxBytes = 6_000_000, file = null, headers = [], data = null } = {}) {
  const target = publicHttps(url);
  if (!target) throw new Error('not a public https address');
  const args = ['-sS', '-g', '-L', '--max-redirs', '5', '--proto', '=https', '--proto-redir', '=https', '--compressed', '-m', String(seconds), '--max-filesize', String(maxBytes), '-A', UA,
    '-H', 'accept-language: en-IN,en;q=0.8', ...headers.flatMap((h) => ['-H', h]), ...(data ? ['--data', data] : []), '-w', '\n%{http_code}\t%{content_type}\t%{url_effective}', ...(file ? ['-o', file] : []), target];
  const { stdout } = await run('curl', args, { maxBuffer: maxBytes + 100_000, encoding: 'utf8' });
  const cut = stdout.lastIndexOf('\n');
  const [status, type, effective] = stdout.slice(cut + 1).split('\t');
  if (!publicHttps(effective)) throw new Error('led to an address that is not public https');
  return { status: Number(status), type: type || '', url: effective, body: file ? null : stdout.slice(0, cut), file };
}

const decodeHtml = (s) => String(s || '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&(?:rsquo|lsquo|apos);/g, "'").replace(/&(?:ldquo|rdquo);/g, '"').replace(/&(?:ndash|mdash);/g, '-').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const strip = (html) => decodeHtml(String(html || '').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\r]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** The filings Screener's public page links to, newest first. */
export function companyDocuments(html) {
  const s = String(html || '');
  const annual = [...s.matchAll(/<a[^>]+href="([^"]+)"[^>]*>\s*(?:Financial Year|Annual Report)\s+(20\d\d)/g)]
    .map((m) => ({ year: Number(m[2]), url: publicHttps(decodeHtml(m[1])) })).filter((d) => d.url).sort((a, b) => b.year - a.year);
  const at = s.indexOf('Concalls</h3>');
  const calls = (at < 0 ? '' : s.slice(at)).split('<li class="flex').slice(1).map((li) => {
    const when = li.match(/>\s*([A-Z][a-z]{2}) (20\d\d)\s*</);
    const link = (label) => publicHttps(decodeHtml(li.match(new RegExp(`href="([^"]+)"[^>]*>\\s*${label}\\s*<`))?.[1]));
    const month = when ? MONTH.indexOf(when[1].toLowerCase()) : -1;
    return month < 0 ? null : { month: `${when[2]}-${String(month + 1).padStart(2, '0')}`, transcript: link('Transcript'), deck: link('PPT') };
  }).filter((c) => c && (c.transcript || c.deck)).sort((a, b) => b.month.localeCompare(a.month));
  // The rating agencies' own public notes: what they say weakens the business, and what would change the rating.
  const from = s.indexOf('Credit ratings</h3>'), box = from < 0 ? '' : s.slice(from, s.indexOf('</ul>', from) + 5);
  const ratings = [...box.matchAll(/href="([^"]+)"[\s\S]*?ink-600[^>]*>\s*(\d{1,2}) ([A-Z][a-z]{2})(?: (20\d\d))?\s+from (\w+)/g)]
    .map((m) => ({ url: publicHttps(decodeHtml(m[1])), day: `${MONTH.indexOf(m[3].toLowerCase()) + 1}-${m[2]}`, year: m[4] ? Number(m[4]) : null, agency: m[5].toUpperCase() })).filter((r) => r.url);
  return { annual, calls, ratings };
}

/**
 * Which label each lone percentage on a slide belongs to, read from where they are printed.
 *
 * A mix slide draws its parts as pictures in two staggered rows: the names in one line, their shares lines below,
 * and between them the names of the other row. Read as plain lines, CEAT's October 2026 slide gave two-wheelers the
 * 23% of passenger cars, and its report then said the right source was the wrong one. Only a row of nothing but
 * percentages is paired, each with the one name printed straight above it; anything less certain is left alone.
 */
export function figurePairs(raw) {
  const rows = String(raw || '').split('\n').map((line) => [...line.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ text: m[0], mid: m.index + m[0].length / 2, end: m.index + m[0].length })));
  const share = /^\(?\d{1,3}(?:\.\d+)?%\)?(?: ?\(\d{1,3}(?:\.\d+)?%\))?$/;
  const name = (c) => /[a-z]{2}|\d\/\d?[A-Z]|[A-Z]{2}/i.test(c.text) && c.text.length <= 32 && !/%/.test(c.text) && !/^[\d.,\s]+$/.test(c.text);
  const period = (text) => /^(?:[QH][1-4]|9M|FY|CY|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i.test(text);   // a chart over years is not a mix
  const near = (y, step, mid) => { for (let k = 1; k <= 12; k++) { const hit = (rows[y + step * k] || []).filter((c) => name(c) && Math.abs(c.mid - mid) <= 4); if (hit.length) return { ...hit[0], away: k, key: `${y + step * k}:${hit[0].mid}` }; } return null; };
  const out = [], used = new Set();
  rows.forEach((row, y) => {
    const shares = row.filter((c) => share.test(c.text));
    if (shares.length < 2) return;
    const first = shares[0], before = row.filter((c) => !share.test(c.text) && c.mid < first.mid).at(-1);
    if (row.some((c) => !share.test(c.text) && c.mid > first.mid) || (before && first.mid - before.end < 30)) return;   // a table row, not a picture chart
    const pairs = shares.map((c) => ({ c, up: near(y, -1, c.mid), down: near(y, 1, c.mid) }));
    if (pairs.some(({ up, down }) => !up || (down && down.away <= up.away) || period(up.text) || used.has(up.key)) || new Set(pairs.map((p) => p.up.key)).size < pairs.length) return;
    pairs.forEach((p) => used.add(p.up.key));
    out.push(`[[by position on the slide: ${pairs.map((p) => `${p.up.text} ${p.c.text}`).join('; ')}]]`);
  });
  return out.slice(0, 8);
}

/** A slide as printed: the spacing that puts a figure under its heading stays, the empty lines and the margin go. */
export function asPrinted(raw) {
  const lines = String(raw || '').replace(/\t/g, '    ').split('\n').map((l) => l.trimEnd()).filter(Boolean);
  const margin = Math.min(...lines.map((l) => l.search(/\S/)));
  return lines.map((l) => l.slice(margin)).join('\n');
}

/** A PDF as pages of text. `layout` keeps tables in columns (decks); the default reads in sentence order. */
export async function pdfPages(file, { layout = false } = {}) {
  const { stdout } = await run('pdftotext', ['-enc', 'UTF-8', ...(layout ? ['-layout'] : []), file, '-'], { maxBuffer: 60_000_000, encoding: 'utf8', timeout: 90_000 });
  return stdout.split('\f').map((text, i) => ({ page: i + 1, text: layout ? [asPrinted(text), ...figurePairs(text)].filter(Boolean).join('\n') : text.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim() })).filter((p) => p.text);
}

/** Download one PDF and read it. `{ pages, url }`, or a named failure. */
export async function readPdf(url, { layout = false, maxBytes = 90_000_000, seconds = 120 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'research-'));
  try {
    const file = join(dir, 'doc.pdf');
    const got = await curl(url, { file, maxBytes, seconds });
    const head = got.status === 200 && (await stat(file).catch(() => null))?.size > 1000 ? (await readFile(file)).subarray(0, 1024).toString('latin1') : '';
    if (!head.includes('%PDF')) return { pages: [], url: got.url, reason: got.status === 200 ? 'not-a-pdf' : `http-${got.status}` };
    const pages = await pdfPages(file, { layout });
    return { pages, url: got.url, reason: pages.length ? null : 'no-text' };
  } catch (error) { return { pages: [], url, reason: /filesize|maxBuffer/i.test(String(error?.message)) ? 'too-large' : 'unreachable' }; } finally { await rm(dir, { recursive: true, force: true }); }
}

// ------------------------------------------------------------------ the annual report's useful pages

const one = (t) => t.replace(/\s+/g, ' ');
const MDA = /management.{0,12}discussion|\bMD\s?&\s?A\b/i;
// The pages of an MD&A that describe the world's economy say nothing about the company.
const MACRO = /\b(?:global (?:economy|economic|growth|GDP)|world economic|IMF|World Bank|GDP|inflation|repo rate|monetary policy|fiscal deficit|monsoon|geopolitic\w*|private consumption|crude|RBI|forex reserves|tariffs?)\b/gi;
const OWN = /\b(?:we|our|us|the company|your company|the group|the bank)\b/gi;
const SECTION_END = /^(?:.{0,160})(?:independent auditor|board['’]?s report|directors['’]? report|report on corporate governance|corporate governance report|business responsibility|notice of the)/i;
// What an analyst looks for outside the MD&A: money owed later, claims, concentration, the auditor's points.
const NOTES = [
  [/\b(?:put (?:and|or|\/) ?call|call (?:and|or|\/) ?put|put option|call option|contingent consideration|deferred consideration|earn[- ]?out|anticipated acquisition)\b/i, 5],
  [/\bemphasis of matter\b|\bqualified opinion\b|\bmaterial uncertainty\b/i, 6],
  [/\bkey audit matters?\b/i, 3],
  [/\bcontingent liabilit(?:y|ies)\b[\s\S]{0,400}(?:tax|claim|guarantee|dispute|demand)/i, 3],
  [/\b(?:single|one|major|largest) (?:external )?customers?\b[\s\S]{0,200}\b(?:10|ten)\s?(?:%|per ?cent)|\bconcentration (?:of (?:credit )?)?risk\b/i, 3],
  [/\bcapital commitments?\b|\bestimated amount of contracts remaining to be executed\b/i, 2],
];
const LETTER = /\b(?:dear shareholders|dear stakeholders|dear members|message from|chairman['’]?s (?:message|letter|statement)|(?:managing director|MD|CEO)(?: (?:and|&) (?:CEO|MD))?['’]?s? (?:message|letter|communique|review))\b/i;

/**
 * The pages worth an analyst's time: the MD&A without its economy pages, the letters to shareholders, and
 * windows of the notes that hold commitments, claims, concentration and the auditor's points.
 * Returns [{ page, text, why }] in page order, at most `budget` characters.
 */
export function annualPages(pages, { budget = 120_000 } = {}) {
  const heads = pages.filter((p) => MDA.test(one(p.text).slice(0, 260)) || MDA.test(one(p.text).slice(-220)));
  const mdaSet = new Set();
  if (heads.length >= 3) heads.forEach((p) => mdaSet.add(p.page));
  // A report with no running header: from the page that carries the title as a heading, to the next section.
  const starts = pages.filter((p) => p.page > 6 && /(?:^|\n)\s*management(?:['’]s)?\s*(?:\n\s*)?discussion\s*(?:and|&)\s*analysis/i.test(p.text));
  for (const s of starts.slice(-2)) {
    for (const p of pages) if (p.page >= s.page && p.page < s.page + 26) { if (p.page > s.page && SECTION_END.test(one(p.text).slice(0, 200)) && !MDA.test(one(p.text).slice(0, 260))) break; mdaSet.add(p.page); }
  }
  // Fewer than three pages found: the business pages that talk about the company itself stand in.
  const density = (t) => (t.match(OWN) || []).length - 2 * (t.match(MACRO) || []).length;
  if (mdaSet.size < 3) pages.filter((p) => p.page <= pages.length * 0.45 && p.text.length > 900).map((p) => [density(p.text), p.page]).sort((a, b) => b[0] - a[0]).slice(0, 16).forEach(([, n]) => mdaSet.add(n));
  const mda = pages.filter((p) => mdaSet.has(p.page) && p.text.length > 300).filter((p) => { const macro = (p.text.match(MACRO) || []).length; return !(macro >= 6 && macro > (p.text.match(OWN) || []).length); });
  const letters = pages.filter((p) => p.page > 2 && p.page <= Math.min(70, pages.length * 0.4) && !mdaSet.has(p.page) && LETTER.test(p.text) && p.text.length > 900).slice(0, 5);
  const taken = new Set([...mda, ...letters].map((p) => p.page));
  const notes = [];
  for (const p of pages) {
    if (taken.has(p.page) || p.page < 8) continue;
    let weight = 0, first = -1;
    for (const [re, w] of NOTES) { const m = p.text.match(re); if (m) { weight += w; if (first < 0 || m.index < first) first = m.index; } }
    if (weight >= 3) notes.push({ page: p.page, weight, text: p.text.slice(Math.max(0, first - 500), first + 2600) });
  }
  notes.sort((a, b) => b.weight - a.weight || a.page - b.page);
  const out = [];
  let used = 0;
  const add = (list, share, why, cap = 9_000) => { let left = share; for (const p of list) { const text = p.text.slice(0, cap); if (text.length > left || used + text.length > budget) continue; out.push({ page: p.page, text, why }); left -= text.length; used += text.length; } };
  // The company's own pages first when the MD&A is longer than its share.
  add([...mda].sort((a, b) => density(b.text) - density(a.text)), budget * 0.68, 'mda', 14_000);
  add(letters, budget * 0.14, 'letter');
  add(notes, budget - used, 'note');
  return out.sort((a, b) => a.page - b.page);
}

// ------------------------------------------------------------------ news, with and without keywords

/** Two plain searches, then the desk's keyword sets, then the searches the annual report suggested. */
export function newsQueries(name, extra = [], now = Date.now()) {
  const day = (days) => new Date(now - days * 86_400_000).toISOString().slice(0, 10);
  const q = `"${name}"`;
  const year = day(400), sets = [
    ['', day(120)], ['', year],
    ['(competition OR rival OR "market share" OR pricing OR discount OR "price cut")', year],
    ['(order OR contract OR client OR customer OR partnership OR launch)', year],
    ['(SEBI OR RBI OR penalty OR notice OR tax OR court OR investigation OR outage OR breach)', year],
    ['(interview OR CEO OR CFO OR "managing director" OR resigns OR appoints)', year],
    ['(brokerage OR "target price" OR initiates OR downgrade OR upgrade OR analysts)', year],
    ['(acquisition OR stake OR "block deal" OR expansion OR plant OR capacity)', year],
  ];
  return [...sets.map(([words, from]) => ({ query: words ? `${q} ${words}` : q, fromDate: from, keywords: !!words })),
    ...extra.slice(0, 8).map((s) => ({ query: s, fromDate: year, keywords: true, suggested: true }))];
}

const SKIP_TITLE = /\b(?:share price (?:live|today|target)|stock price|share price,|market cap\b.*tradingview|live updates?|stocks? to (?:watch|buy|trade)|top stocks|technical (?:call|analysis|view|signs)|trade spotlight|stock radar|trader analysis|stock forecast|price target 20\d\d|intraday|allotment (?:status|today|finali[sz]ed)|allotment: how|IPO allotment|GMP|trade setup|top gainers|top losers|buzzing stocks|52[- ]week|circuit stocks|multibagger|dividend stocks|ex-dividend|market wrap|closing bell|opening bell|in focus today|earnings date|seasonal returns|(?:shifts?|change[sd]?|changing|relocat\w*|moves?)\b.{0,40}\b(?:office|address)|(?:office|address)\b.{0,30}\b(?:shifts?|change|relocation))\b/i;
const titleKey = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 90);
// Words many companies share: "Karur Vysya Bank" is identified by Karur and Vysya, not by Bank.
const COMMON = /^(?:limited|ltd|private|pvt|india|indian|bharat|national|state|new|industries|industrial|technologies|technology|company|corporation|corp|enterprises|group|holdings?|international|global|bank|finance|financial|capital|insurance|life|services|solutions|systems|engineering|engineers|steel|steels|power|energy|pharma|pharmaceuticals?|chemicals?|cement|cements|auto|motors|foods|hotels?|hospitals?|healthcare|labs|laboratories|infra|infrastructure|projects|products|electronics|textiles|paper|plastics|metals|mills|and|the|of)$/i;
/** Words of the company's name that identify it ("KFin", not "Technologies"); [] when it has none of its own. */
export const nameWords = (name) => String(name || '').split(/[^A-Za-z0-9]+/).filter((w) => w.length > 2 && !COMMON.test(w));
// Newsrooms that report for themselves are opened before sites that restate filings and prices.
const NEWSROOM = /\b(?:mint|economic times|business standard|businessline|hindu|moneycontrol|cnbc|financial express|reuters|bloomberg|forbes|fortune|the ken|morning context|value research|business today|businessworld|ndtv profit|indian express|times of india|outlook|entrackr|inc42|yourstory|techcrunch|etcfo|ethealthworld|etauto|autocar|et ?now|zee business|rediff|cafemutual|asia ?asset|citywire|pti|ani|telegraph|deccan|hindustan times|bw |construction world|nikkei|wsj|ft\b|scroll|the wire|news18)/i;
const RESTATER = /\b(?:scanx|kalkine|multibagg|sahi|marketsmojo|univest|tradingview|simply wall|flipitmoney|howl|stockiq|traders union|dailyhunt|psu connect|newsbytes|udaipur|upstox|hdfc sky|5paisa|angel one|groww|whalesbook|devdiscourse|medianews4u)\b/i;
const wordsOf = (t, drop) => new Set(titleKey(t).split(' ').filter((w) => w.length > 3 && !drop.has(w)));
const alike = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n += 1; return n >= 3 && n / Math.min(a.size, b.size) >= 0.6; };

/**
 * Headlines for one company: junk removed, one per event, and every search given its turn, so ten weeks of
 * routine notices cannot push out the one article that explains the business. `[{ title, publisher, date, link }]`.
 */
export async function findNews(queries, name, { get = curl, pause = 400, max = 130 } = {}) {
  const own = nameWords(name).map((w) => w.toLowerCase()), drop = new Set(own);
  // A name made only of common words ("State Bank of India") is recognised by the whole of it.
  const words = own.length ? own : [String(name).toLowerCase()];
  const lists = queries.map(() => []);
  let failed = 0;
  for (let i = 0; i < queries.length; i += 4) {
    await Promise.all(queries.slice(i, i + 4).map(async (q, k) => {
      try {
        const res = await get(googleNewsUrl({ query: q.query, country: 'IN', fromDate: q.fromDate }), { seconds: 25 });
        if (res.status !== 200) throw new Error(`http ${res.status}`);
        for (const row of parseGoogleNewsRss(res.body)) {
          // A suggested search may answer with a rival or a regulator: that headline need not name the company.
          const named = words.some((w) => row.title.toLowerCase().includes(w));
          if (SKIP_TITLE.test(row.title) || (!named && !q.suggested)) continue;
          const at = Date.parse(row.pubDate), publisher = row.source || '';
          lists[i + k].push({ title: row.title, publisher, date: Number.isFinite(at) ? new Date(at).toISOString().slice(0, 10) : null, link: row.link, named, rank: (NEWSROOM.test(publisher) ? 2 : RESTATER.test(publisher) ? 0 : 1) });
        }
      } catch { failed += 1; }
    }));
    if (i + 4 < queries.length) await wait(pause);
  }
  for (const list of lists) list.sort((a, b) => b.rank - a.rank || String(b.date).localeCompare(String(a.date)));
  const rows = [], keys = new Set();
  for (let turn = 0; rows.length < max && lists.some((l) => l.length > turn); turn++) {
    for (const list of lists) {
      const row = list[turn];
      if (!row || rows.length >= max || keys.has(titleKey(row.title))) continue;
      keys.add(titleKey(row.title));
      const bag = wordsOf(row.title, drop);
      const same = rows.filter((r) => alike(bag, r.bag));
      // Two reports of one event are enough: the second publisher may be the one that opens.
      if (same.length >= 2) continue;
      rows.push({ ...row, bag });
    }
  }
  return { rows: rows.map(({ bag, rank, ...row }) => row), failed, asked: queries.length };
}

/** The publisher's own address behind a Google News link, or null. */
export async function resolveNewsLink(link, { get = curl } = {}) {
  const id = String(link || '').match(/\/articles\/([A-Za-z0-9_-]+)/)?.[1];
  if (!id) return publicHttps(link);
  try {
    const page = (await get(`https://news.google.com/rss/articles/${id}?hl=en-IN&gl=IN&ceid=IN:en`, { seconds: 20 })).body;
    const sig = page.match(/data-n-a-sg="([^"]+)"/)?.[1], ts = page.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sig || !ts) return null;
    const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sig]);
    const body = `f.req=${encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]))}`;
    const res = await get('https://news.google.com/_/DotsSplashUi/data/batchexecute', { seconds: 20, data: body, headers: ['content-type: application/x-www-form-urlencoded;charset=UTF-8'] });
    const found = res.body.match(/garturlres\\",\\"(http.*?)\\"/)?.[1];
    return found ? publicHttps(JSON.parse(`"${found.replace(/\\\\u/g, '\\u').replace(/\\(?!u)/g, '')}"`)) : null;
  } catch { return null; }
}

/** Brokers' notes a newsroom has published whole: `[{ broker, call, target, title, publisher, date, link }]`, newest per broker. */
export async function brokerNotes(company, { get = curl, now = Date.now(), days = 200, max = 3 } = {}) {
  const name = String(company).replace(/\s*\([^)]*\)/g, '').trim();   // a headline says "Dixon Technologies", never "(India)"
  const from = new Date(now - days * 86_400_000).toISOString().slice(0, 10), words = nameWords(name).map((w) => w.toLowerCase());
  const res = await get(googleNewsUrl({ query: `"${name}" "target of" site:moneycontrol.com`, country: 'IN', fromDate: from }), { seconds: 25 });
  if (res.status !== 200) return [];
  const out = new Map();
  for (const row of parseGoogleNewsRss(res.body)) {
    const m = row.title.match(/^\s*(\w[\w ]{2,18}?)\s+(.+?)\s*[;:,]\s*target of (?:Rs\.?|₹)\s?([\d,]+)\s*:\s*(.+?)\s*$/i), at = Date.parse(row.pubDate);
    // The headline must name this company: the search also answers with other companies' notes.
    if (!m || !Number.isFinite(at) || !(words.length ? words.every((w) => m[2].toLowerCase().includes(w)) : m[2].toLowerCase().includes(String(name).toLowerCase()))) continue;
    const note = { broker: m[4], call: m[1], target: m[3], title: row.title, publisher: `${m[4]} note`, date: new Date(at).toISOString().slice(0, 10), link: row.link };
    if (!out.has(note.broker) || out.get(note.broker).date < note.date) out.set(note.broker, note);
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}

/** A public address as text, whether it answers with a PDF or a page: `{ url, text, html }`, text '' when unreadable. */
export async function pageOrPdf(url, { get = curl, read = readPdf, max = 14_000 } = {}) {
  const page = await get(url, { seconds: 30, maxBytes: 12_000_000 });
  if (page.status !== 200) return { url: page.url || url, text: '' };
  if (/pdf/i.test(page.type || '') || String(page.body).startsWith('%PDF')) { const got = await read(url, { maxBytes: 20_000_000 }); return { url: got.url, text: got.pages.map((p) => p.text).join('\n').slice(0, max) }; }
  return { url: page.url || url, html: page.body, text: strip(String(page.body).replace(/<(header|footer|nav|aside|form)\b[\s\S]*?<\/\1>/gi, ' ')).slice(0, max) };
}

// What a rival's own call says that bears on the company: prices, share, clients and the industry.
const RIVAL_TALK = /\b(?:pric\w*|yields?|realis\w*|discount\w*|market share|compet\w*|peers?|industry|clients? (?:won|added|wins?)|customers?|demand|regulat\w*|capacity)\b/gi;
/** The newest results deck and con-call of one listed rival, each as text; [] when the symbol is not that company. */
export async function rivalDocuments(rival, { get = curl, read = readPdf } = {}) {
  const symbol = String(rival?.symbol || '').toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{1,19}$/.test(symbol)) return [];
  const page = await get(`https://www.screener.in/company/${encodeURIComponent(symbol)}/`, { seconds: 30 });
  const title = page.status === 200 ? strip(page.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]) : '';
  const named = nameWords(rival.name).map((w) => w.toLowerCase()), short = title.replace(/\s+(?:Ltd|Limited)\.?$/i, '');
  if (!title || !named.length || !named.some((w) => title.toLowerCase().includes(w) || symbol.toLowerCase().includes(w))) return [];
  const calls = companyDocuments(page.body).calls, deck = calls.find((c) => c.deck && c.transcript) || calls.find((c) => c.deck), call = calls.find((c) => c.transcript);
  const [d, c] = await Promise.all([deck ? read(deck.deck, { maxBytes: 40_000_000 }) : null, call ? read(call.transcript, { maxBytes: 30_000_000 }) : null]);
  const out = [];
  if (d?.pages.length >= 4) out.push({ title: `${short} investor presentation`, publisher: `${short} presentation`, date: deck.month, url: d.url, text: d.pages.map((p) => p.text).join('\n').slice(0, 20_000) });
  if (c?.pages.length >= 4) {
    let left = 24_000;
    const best = c.pages.map((p) => [(p.text.match(RIVAL_TALK) || []).length, p]).sort((a, b) => b[0] - a[0]).filter(([, p]) => (left -= p.text.length) > 0).map(([, p]) => p).sort((a, b) => a.page - b.page);
    out.push({ title: `${short} earnings call`, publisher: `${short} con-call`, date: call.month, url: c.url, text: best.map((p) => p.text).join('\n') });
  }
  return out;
}

/** The article's own words: the publisher's structured body where it is the fuller one, else its paragraphs. */
export function articleText(html, max = 7_000) {
  const page = String(html || '');
  let body = '';
  for (const m of page.matchAll(/"articleBody"\s*:\s*("(?:[^"\\]|\\.)*")/g)) { try { const t = strip(JSON.parse(m[1])); if (t.length > body.length) body = t; } catch { /* not JSON */ } }
  const paragraphs = [...page.replace(/<(script|style|noscript|header|footer|nav|aside|form)\b[\s\S]*?<\/\1>/gi, ' ').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => strip(m[1])).filter((t) => t.length > 40 && !/^(?:also read|read more|subscribe|follow us|disclaimer|copyright|catch all|download the)/i.test(t));
  const joined = [...new Set(paragraphs)].join('\n');
  return (body.length > joined.length * 0.6 ? body : joined).slice(0, max).trim();
}
