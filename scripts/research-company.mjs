#!/usr/bin/env node
// scripts/research-company.mjs — READ WHAT A GOOD ANALYST READS BEFORE WRITING ABOUT A COMPANY.
// GLOW-OWNED, 24 December 2026 (.github/workflows/company-research.yml).
//
//   RESEARCH_TICKERS=KFINTECH node scripts/research-company.mjs
//
// For each company: its latest annual report (MD&A, letters, commitments, the auditor's points), its latest
// results presentation, what management promised on earlier con-calls against the latest one, and the news
// found with and without keywords, each article opened and read, beside brokers' notes published whole, the
// newest credit-rating note and the main rival's own presentation and con-call. The rules an
// answer must pass are public/js/data/company-research-shared.js; the documents come from
// scripts/lib/company-documents.mjs. Written to public/data/company-research/<TICKER>.json: our own one-line
// statements, each with a short quote and its address — never a document's or an article's body.
//
// It runs on a runner because an annual report is 5-30 MB, which neither a browser nor a Worker can open.
// EACH RUN COSTS MODEL MONEY, so: a part whose document has not changed is not read again; the web part is
// read again only after RESEARCH_MAX_AGE_DAYS.web; and at most RESEARCH_PER_DAY companies are read in a day.
// A part that could not be read keeps its last good reading, with the reason beside it, and never becomes an
// empty one.
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  RESEARCH_VERSION, WEB_READING_VERSION, RESEARCH_MAX_AGE_DAYS, TICKER_RE, researchFile, ANNUAL_INSTRUCTIONS, PROMISES_INSTRUCTIONS, PICK_INSTRUCTIONS, WEB_INSTRUCTIONS,
  parseAnnual, parsePromises, parsePick, parseRivals, parseWeb,
} from '../public/js/data/company-research-shared.js';
import { DECK_READING_INSTRUCTIONS, DECK_READING_VERSION, parseDeckReading } from '../public/js/data/deck-reading-shared.js';
import { curl, companyDocuments, readPdf, annualPages, newsQueries, findNews, resolveNewsLink, articleText, publicHttps, brokerNotes, pageOrPdf, rivalDocuments, nameWords } from './lib/company-documents.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'public/data/company-research');
const DAY = 86_400_000;
export const RESEARCH_PER_DAY = 40;

const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();
// What the checks refused, in our own words, so a good fact lost to a rule can be seen in the run.
const refusalsLog = (label, answer) => { for (const line of (answer.refusals || []).slice(0, 12)) console.log(`    ${label} refused ${line}`); return answer; };
const pagesText = (pages) => pages.map((p) => `[[page ${p.page}]]\n${p.text}`).join('\n');

/**
 * One question to Claude on Bedrock. Throws with a `reason`; never returns a cut-off answer. The answer is
 * streamed: a reading of a whole annual report can take longer than an idle connection is kept open.
 *
 * `max_tokens` holds the thinking AND the answer. On CEAT the thinking alone filled 20,000 for the annual
 * report and for the promises, so both were lost. The readings pick and quote, they do not need long thought:
 * the effort is medium, the room is larger, and an answer that still runs out is asked for once more without
 * thinking, because a plain reading is worth more than none.
 */
export async function bedrockCall({ system, user, maxTokens = 32_000, think = true, env = process.env, usage = null, timeoutMs = 300_000, fetchImpl = fetch }) {
  const { bedrockConfig, claudeCredential } = await import('../worker/research-claude.mjs');
  const config = bedrockConfig(env);
  const request = (thinking) => JSON.stringify({ model: config.model, max_tokens: maxTokens, stream: true, thinking: { type: thinking ? 'adaptive' : 'disabled' }, ...(thinking ? { output_config: { effort: 'medium' } } : {}), system, messages: [{ role: 'user', content: user }] });
  let thinking = think;
  for (let attempt = 1; ; attempt++) {
    const res = await fetchImpl(config.url, { method: 'POST', redirect: 'manual', headers: { 'x-api-key': claudeCredential(env), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: request(thinking), signal: AbortSignal.timeout(timeoutMs) });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) { await res.body?.cancel?.(); await new Promise((r) => setTimeout(r, attempt * 15_000)); continue; }
    if (res.status === 400 && thinking) { await res.body?.cancel?.(); thinking = false; continue; }
    if (!res.ok) { await res.body?.cancel?.(); throw Object.assign(new Error(`model http ${res.status}`), { reason: res.status === 429 ? 'model-busy' : 'model-unavailable' }); }
    const got = await readStream(res.body);
    if (usage) { usage.in += got.in; usage.out += got.out; }
    if (got.stop === 'max_tokens' && thinking) { thinking = false; continue; }
    if (got.stop !== 'end_turn') throw Object.assign(new Error(`stopped: ${got.stop}`), { reason: 'model-incomplete' });
    return got.text;
  }
}

/** The text, the stop reason and the tokens of one streamed answer; `stop` stays null when it was cut off. */
export async function readStream(body) {
  const out = { text: '', stop: null, in: 0, out: 0 };
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      let event; try { event = JSON.parse(line.slice(5)); } catch { continue; }
      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') out.text += event.delta.text;
      else if (event.type === 'message_start') out.in += event.message?.usage?.input_tokens || 0;
      else if (event.type === 'message_delta') { out.stop = event.delta?.stop_reason || out.stop; out.out = event.usage?.output_tokens || out.out; }
      else if (event.type === 'error') out.stop = event.error?.type || 'error';
    }
  }
  return out;
}

const failed = (previous, reason, now) => ({ ...(previous || {}), failedAt: new Date(now).toISOString(), reason });
const fresh = (part) => { const { failedAt, reason, ...rest } = part; return rest; };

// ------------------------------------------------------------------ the four readings

/** The report itself, when the exchange filing is only a covering letter: the company's own annual-report page. */
export async function reportBehindLetter(pages, year, { get = curl } = {}) {
  const text = pages.map((p) => p.text).join(' ');
  // A printed address may break across two lines at a slash or a hyphen: the joined form is tried second.
  const found = [text, text.replace(/(https?:\/\/\S*[-/])\s+/g, '$1')].flatMap((t) => t.match(/https?:\/\/[^\s)>\]]+/g) || []);
  const links = [...new Set(found)].map((u) => publicHttps(u.replace(/[.,;]+$/, ''))).filter((u) => u && !/bseindia|nseindia|sebi\.gov|evoting|cdslindia|\.nsdl\./i.test(u)).slice(0, 6);
  for (const link of links) {
    if (/\.pdf(?:$|\?)/i.test(link)) return link;
    try {
      const page = await get(link, { seconds: 25 });
      const pdfs = [...new Set([...String(page.body).matchAll(/href=["']([^"']+\.pdf[^"']*)["']/gi)].map((m) => publicHttps(m[1].replace(/&amp;/g, '&'), page.url)).filter(Boolean))];
      const fy = [`${year - 1}-${String(year).slice(2)}`, `${year - 1}_${String(year).slice(2)}`, `${year - 1}-${year}`, `${year - 1}${String(year).slice(2)}`, `FY${String(year).slice(2)}`, `FY-${year - 1}`];
      const hit = pdfs.find((u) => /annual|report|_ar_|\bAR\b/i.test(u) && fy.some((f) => u.includes(f)));
      if (hit) return hit;
    } catch { /* the next link */ }
  }
  return null;
}

export async function readAnnual(company, docs, previous, { ask, now, read = readPdf, get = curl }) {
  const doc = docs.annual[0];
  if (!doc) return failed(previous, 'none-listed', now);
  if (previous?.reading && previous.version === RESEARCH_VERSION && previous.filed === doc.url) return fresh(previous);
  let got = await read(doc.url);
  if (got.pages.length && got.pages.length < 25) {
    const behind = await reportBehindLetter(got.pages, doc.year, { get });
    if (behind) got = await read(behind);
  }
  if (got.pages.length < 25) return failed(previous, got.reason || 'covering-letter-only', now);
  const pages = annualPages(got.pages);
  const answer = refusalsLog('annual', parseAnnual(await ask({ system: ANNUAL_INSTRUCTIONS, user: `COMPANY: ${company.name} (${company.ticker}). ANNUAL REPORT ${doc.year}, selected pages.\n\n${pagesText(pages)}`, label: 'annual' }), { pages }));
  if (!answer.ok) return failed(previous, answer.reason, now);
  return { version: RESEARCH_VERSION, readAt: new Date(now).toISOString(), filed: doc.url, url: got.url, year: doc.year, pagesInReport: got.pages.length, pagesRead: pages.length, searches: answer.searches, reading: answer.reading };
}

export async function readDeck(company, docs, previous, { ask, now, read = readPdf }) {
  // The results presentation is the newest one filed beside a call. A presentation filed on its own since
  // then (an acquisition, a strategy day) is read as well: it is news the results deck cannot hold.
  const results = docs.calls.find((c) => c.deck && c.transcript) || docs.calls.find((c) => c.deck);
  if (!results) return failed(previous, 'none-listed', now);
  const since = docs.calls.find((c) => c.deck && !c.transcript && c.month >= results.month && c !== results);
  const one = async (doc, label, held) => {
    if (held?.reading && held.version === DECK_READING_VERSION && held.filed === doc.deck) return fresh(held);
    const got = await read(doc.deck, { layout: true, maxBytes: 60_000_000 });
    if (got.pages.length < 4) return failed(held, got.reason || 'too-short', now);
    let used = 0;
    const pages = got.pages.filter((p) => (used += p.text.replace(/ {2,}/g, ' ').length) <= 130_000);
    const answer = parseDeckReading(await ask({ system: DECK_READING_INSTRUCTIONS, user: `CONTEXT: ${JSON.stringify({ company: company.name, ticker: company.ticker, listed: doc.month })}\n\nTHE DOCUMENT, page by page:\n${pagesText(pages)}`, label }), { pages });
    if (!answer.ok) return failed(held, answer.reason, now);
    return { version: DECK_READING_VERSION, readAt: new Date(now).toISOString(), filed: doc.deck, url: got.url, filedOn: doc.month, reading: answer.reading };
  };
  const { since: heldSince, ...heldMain } = previous || {};
  const [main, extra] = await Promise.all([one(results, 'deck', previous ? heldMain : null), since ? one(since, 'deck-since', heldSince).catch((e) => failed(heldSince, e.reason || 'unreachable', now)) : null]);
  return { ...main, ...(extra ? { since: extra } : {}) };
}

export async function readPromises(company, docs, previous, { ask, now, read = readPdf }) {
  const calls = docs.calls.filter((c) => c.transcript).slice(0, 4);
  if (calls.length < 2) return failed(previous, 'one-call-only', now);
  if (previous?.reading && previous.version === RESEARCH_VERSION && previous.filed === calls[0].transcript) return fresh(previous);
  const got = await Promise.all(calls.map((c) => read(c.transcript, { maxBytes: 30_000_000 })));
  if (got[0].pages.length < 3) return failed(previous, got[0].reason || 'latest-unreadable', now);
  const held = calls.map((c, i) => ({ id: 'LABCD'[i], date: c.month, url: got[i].url, latest: i === 0, ...trimCall(got[i].pages, i === 0 ? 150_000 : 72_000) })).filter((d) => d.pages.length >= 3);
  if (held.length < 2) return failed(previous, 'earlier-unreadable', now);
  const text = [...held].reverse().map((d) => `[[document ${d.id}, ${d.date}${d.latest ? `, the LATEST call${d.cut ? '; its last pages are not shown, so never answer "dropped"' : ''}` : ', an EARLIER call'}]]\n${pagesText(d.pages)}`).join('\n\n');
  const answer = refusalsLog('promises', parsePromises(await ask({ system: PROMISES_INSTRUCTIONS, user: `COMPANY: ${company.name} (${company.ticker}).\n\n${text}`, label: 'promises' }), { docs: held }));
  if (!answer.ok) return failed(previous, answer.reason, now);
  return { version: RESEARCH_VERSION, readAt: new Date(now).toISOString(), filed: calls[0].transcript, latest: held.find((d) => d.latest).date, calls: held.length - 1, reading: answer.reading };
}
// The covering letter says nothing. The latest call is read whole, because "management no longer mentions it" is
// a claim about all of it; an earlier one may lose its last pages, which can only cost a promise.
const trimCall = (all, max) => {
  const said = all.filter((p, i) => !(i < 2 && /(?:scrip code|listing department|dear sir)/i.test(p.text)));
  let used = 0;
  const pages = said.filter((p) => (used += p.text.length) <= max);
  return { pages, cut: pages.length < said.length };
};

// A link to the broker's own PDF on the newsroom's page: named after the company, never the page's other PDFs.
const notePdf = (html, name) => [...new Set(String(html || '').match(/https:\/\/[^"'\\\s<>]+\.pdf/gi) || [])].find((u) => nameWords(name).some((w) => u.split('/').pop().toLowerCase().includes(w.toLowerCase())));

/** Whole documents to read beside the news: brokers' notes, the newest rating note, and the main rival's own papers. */
export async function documentsBeside(company, docs, rivals, { now, get = curl, read = readPdf }) {
  const quiet = (job, fallback) => job.catch(() => fallback);
  const year = new Date(now).getUTCFullYear(), rating = (docs?.ratings || [])[0];
  const notes = quiet((async () => (await Promise.all((await brokerNotes(company.name, { get, now })).map((n) => quiet((async () => {
    const url = await resolveNewsLink(n.link, { get });
    const page = url ? await get(url, { seconds: 25 }) : null;
    const pdf = notePdf(page?.body, company.name);
    const got = pdf ? await read(pdf, { maxBytes: 20_000_000 }) : null;
    const text = got?.pages.length ? got.pages.map((p) => p.text).join('\n').slice(0, 20_000) : articleText(page?.body);
    return text.length > 350 ? { title: n.title, publisher: n.publisher, date: n.date, url: got?.pages.length ? got.url : url, text, kind: 'a broker’s note' } : null;
  })(), null)))).filter(Boolean))(), []);
  const agency = rating && (rating.year ?? year) >= year - 2 ? quiet((async () => { const got = await pageOrPdf(rating.url, { get, read }); const [m, d] = rating.day.split('-').map(Number); return got.text.length > 800 ? [{ title: `${rating.agency} rating note`, publisher: `${rating.agency} rating note`, date: `${rating.year ?? year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, url: got.url, text: got.text, kind: 'a rating agency’s note' }] : []; })(), []) : [];
  const papers = quiet((async () => { for (const r of rivals.slice(0, 3)) { if (String(r.symbol).toUpperCase() === company.ticker) continue; const got = await rivalDocuments(r, { get, read }); if (got.length) return got.map((d) => ({ ...d, kind: 'a RIVAL’s own document' })); } return []; })(), []);
  return (await Promise.all([notes, agency, papers])).flat();
}

export async function readWeb(company, previous, { ask, now, searches = [], get = curl, read: readDoc = readPdf, docs = null }) {
  const age = previous?.reading ? (now - Date.parse(previous.readAt)) / DAY : Infinity;
  if (previous?.version === WEB_READING_VERSION && age < RESEARCH_MAX_AGE_DAYS.web) return fresh(previous);
  const found = await findNews(newsQueries(company.name, searches, now), company.name, { get });
  if (!found.rows.length) return failed(previous, found.failed ? 'news-unreachable' : 'nothing-found', now);
  const list = found.rows;
  const pick = await ask({ system: PICK_INSTRUCTIONS, user: `COMPANY: ${company.name} (${company.ticker})\n\n${list.map((r, i) => `${i + 1}. ${r.title} — ${r.publisher}, ${r.date || 'undated'}`).join('\n')}`, maxTokens: 900, think: false, label: 'pick' });
  const picked = parsePick(pick, list.length), beside = documentsBeside(company, docs, parseRivals(pick), { now, get, read: readDoc });
  const chosen = (picked.length ? picked : list.slice(0, 14).map((_, i) => i + 1)).map((n) => list[n - 1]);
  const articles = [];
  for (let i = 0; i < chosen.length; i += 4) {
    articles.push(...await Promise.all(chosen.slice(i, i + 4).map(async (row) => {
      const url = await resolveNewsLink(row.link, { get });
      if (!url) return null;
      try { const page = await get(url, { seconds: 25 }); const text = page.status === 200 ? articleText(page.body) : ''; return text.length > 350 ? { ...row, url, text } : null; } catch { return null; }
    })));
  }
  const documents = await beside;
  // A broker's note read whole replaces the newsroom's page about it.
  const whole = new Set(documents.map((d) => d.title));
  const read = [...articles.filter((a) => a && !whole.has(a.title)), ...documents].map((a, i) => ({ n: i + 1, title: a.title, publisher: a.publisher, date: a.date, url: a.url, text: a.text, kind: a.kind || null }));
  if (!read.length) return failed(previous, 'articles-unreadable', now);
  const answer = refusalsLog('web', parseWeb(await ask({ system: WEB_INSTRUCTIONS, user: `COMPANY: ${company.name} (${company.ticker}). Today is ${new Date(now).toISOString().slice(0, 10)}.\n\n${read.map((a) => `[[article ${a.n}, ${a.publisher}, ${a.date || 'undated'}${a.kind ? `, ${a.kind}` : ''}]]\n${a.title}\n${a.text}`).join('\n\n')}`, label: 'web' }), { articles: read }));
  if (!answer.ok) return failed(previous, answer.reason, now);
  return { version: WEB_READING_VERSION, readAt: new Date(now).toISOString(), searched: found.asked, unanswered: found.failed, headlines: found.rows.length, opened: read.length, documents: documents.map((d) => d.publisher), reading: answer.reading };
}

// ------------------------------------------------------------------ one company

export async function researchCompany(ticker, previous, { ask, now = Date.now(), get = curl, read = readPdf, log = console.log } = {}) {
  let page = null;
  for (const path of ['consolidated/', '']) {
    const res = await get(`https://www.screener.in/company/${encodeURIComponent(ticker)}/${path}`, { seconds: 30 });
    if (res.status === 200 && /<h1/.test(res.body)) { page = res.body; if (companyDocuments(page).annual.length) break; }
  }
  if (!page) throw Object.assign(new Error('company page unreadable'), { reason: 'company-page' });
  const name = one(page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')).replace(/\s+(?:Ltd|Limited)\.?$/i, '') || ticker;
  const company = { ticker, name }, docs = companyDocuments(page), ctx = { ask, now, get, read };
  const part = async (key, job) => {
    try { const value = await job(); log(`  ${key}: ${value.reason ? `not read (${value.reason})` : 'ok'}${value.reading?.dropped ? `, refused ${value.reading.dropped} ${JSON.stringify(value.reading.refused || {})}` : ''}`); return value; }
    catch (error) { log(`  ${key}: failed (${error.reason || error.message})`); return failed(previous?.[key], error.reason || 'unreachable', now); }
  };
  const [annual, deck, promises] = await Promise.all([
    part('annual', () => readAnnual(company, docs, previous?.annual, ctx)),
    part('deck', () => readDeck(company, docs, previous?.deck, ctx)),
    part('promises', () => readPromises(company, docs, previous?.promises, ctx)),
  ]);
  const web = await part('web', () => readWeb(company, previous?.web, { ...ctx, docs, searches: annual.searches || [] }));
  return { schema: RESEARCH_VERSION, ticker, name, updatedAt: new Date(now).toISOString(), annual, deck, promises, web };
}

/** Every company the dashboard itself lists. A reading costs money, so any other symbol is refused before one starts. */
export function knownCompany(ticker, dir = resolve(OUT, '..')) {
  const read = (file) => { try { return JSON.parse(readFileSync(resolve(dir, file), 'utf8')); } catch { return null; } };
  const screen = read('funnel-fundamentals.json')?.companies, classes = read('company-classification.json')?.companies;
  if (!Array.isArray(screen) && !classes) throw new Error('the lists of companies could not be read');
  return !!screen?.some((r) => r.ticker === ticker) || Object.hasOwn(classes || {}, ticker);
}
const load = (ticker) => { try { return JSON.parse(readFileSync(resolve(OUT, researchFile(ticker)), 'utf8')); } catch { return null; } };

async function main() {
  const { bedrockConfigured } = await import('../worker/research-claude.mjs');
  if (!bedrockConfigured(process.env)) { console.log('::warning::No Bedrock key (CLAUDE_KEY) is set, so no company research was read.'); return; }
  const tickers = [...new Set(String(process.env.RESEARCH_TICKERS || '').toUpperCase().split(/[\s,]+/).filter((t) => TICKER_RE.test(t)))].slice(0, 12);
  if (!tickers.length) { console.log('No company was named.'); return; }
  mkdirSync(OUT, { recursive: true });
  const now = Date.now();
  const today = readdirSync(OUT).filter((f) => { try { return now - Date.parse(JSON.parse(readFileSync(resolve(OUT, f), 'utf8')).updatedAt) < DAY; } catch { return false; } }).length;
  let left = RESEARCH_PER_DAY - today, bad = 0;
  for (const ticker of tickers) {
    if (!knownCompany(ticker)) { bad += 1; console.log(`::warning::${ticker} is not a company this dashboard lists, so nothing was read.`); continue; }
    if (left-- <= 0) { console.log(`::warning::Today's limit of ${RESEARCH_PER_DAY} companies is used; ${ticker} was not read.`); break; }
    const usage = { in: 0, out: 0 };
    console.log(`${ticker}:`);
    try {
      const result = await researchCompany(ticker, load(ticker), { ask: (q) => bedrockCall({ ...q, usage }) });
      if (!['annual', 'deck', 'promises', 'web'].some((k) => result[k].reading)) throw new Error('nothing could be read');
      writeFileSync(resolve(OUT, researchFile(ticker)), `${JSON.stringify(result, null, 1)}\n`);
    } catch (error) { bad += 1; console.log(`::warning::${ticker}: ${error.message}`); }
    console.log(`  tokens: ${usage.in} in, ${usage.out} out`);
  }
  if (bad === tickers.length) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
