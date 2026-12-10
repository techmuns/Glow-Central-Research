#!/usr/bin/env node
// AUTOMATIC SECTOR LOOKUP FOR NEW PRIVATE-MARKET DEALS (GLOW-OWNED, 10 December 2026; the founder:
// "automate" — deals arriving every hour from headlines carry no sector, sub-sector or business model).
//
// Each hourly run (.github/workflows/private-company-sectors.yml):
//   1. finds the companies whose deals still have a blank field after the company's own other deals and
//      public/data/private-company-sectors.json have been applied (the same rule the table uses);
//   2. for up to MAX_PER_RUN of them, newest deal first, reads the company's own pages, Wikipedia, Google
//      News and a web search (worker/private-company-ai.mjs gatherSources — the popup's own reader);
//   3. asks Claude on Bedrock to file it under ONE of the dashboard's existing sector names and to COPY the
//      words that show what the company does from one numbered source;
//   4. keeps the answer only if those words are found, verbatim, in that source's own text and the source
//      has a link — otherwise nothing is written and the company is tried again in RETRY_DAYS.
// An answer is written into the same research file, marked `method: 'auto'` with the page, its words and
// the time; the table shows it exactly like the hand research (gold dot, source on hover) and fills only a
// blank. "Not a startup deal" / "not found" answers are recorded too, so the same company is not paid for
// again every hour. No key, nothing to do, or a failed call never empties anything.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { consolidateDeals, fromInc42Row, companyKey } from '../public/js/data/private-deals-shared.js';
import { withCanonicalSectors, canonicalSector } from '../public/js/data/private-sectors.js';
import { withResearchedFields, FILLABLE } from '../public/js/data/private-company-research.js';
import { parseModelJson } from '../public/js/data/private-company-ai-shared.js';

export const MAX_PER_RUN = 12;
export const MAX_PER_DAY = 60;
export const RETRY_DAYS = 7;
const DAY = 86_400_000;
const MODEL = /^(?:B2B2C|B2B|B2C|B2G|D2C)(?:-(?:B2B2C|B2B|B2C|B2G|D2C))?$/;
const blank = (v) => !v || /^[-–—_\s]*$/.test(String(v));
const norm = (s) => String(s || '').normalize('NFKC').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

/** The dashboard's sector names (the ones its own deals use) with their common sub-sectors, most used first. */
export function vocabulary(rows) {
  const by = new Map();
  for (const r of rows) {
    if (blank(r.sector)) continue;
    const e = by.get(r.sector) || { n: 0, subs: new Map() };
    e.n++; if (!blank(r.subsector)) e.subs.set(r.subsector, (e.subs.get(r.subsector) || 0) + 1);
    by.set(r.sector, e);
  }
  return Object.fromEntries([...by].filter(([, e]) => e.n >= 3).sort((a, b) => b[1].n - a[1].n)
    .map(([s, e]) => [s, [...e.subs].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k]) => k)]));
}

/** Companies still blank after every fill, newest deal first, not tried inside the retry window. */
export function worklist(rows, research, now = Date.now()) {
  const filled = withResearchedFields(rows, research);
  const known = new Set([...Object.keys(research.companies || {}), ...Object.keys(research.notStartup || {})]);
  const tried = research.auto?.attempts || {};
  const by = new Map();
  for (const r of filled) {
    if (!FILLABLE.some((f) => blank(r[f])) || r.notStartup || r.notFound) continue;
    const k = companyKey(r.company); if (!k || known.has(k)) continue;
    const last = Date.parse(tried[k]?.at || '');
    if (Number.isFinite(last) && now - last < RETRY_DAYS * DAY) continue;
    const e = by.get(k) || { key: k, name: r.company, deals: [], latest: '' };
    e.deals.push({ date: r.dateISO || r.date || '', kind: r.kind || 'funding', round: r.round || '', amount: r.amount || '', investors: r.investors || '', title: r.sourceTitle || r.title || '', publisher: r.publisher || '' });
    if ((r.dateISO || r.date || '') > e.latest) e.latest = r.dateISO || r.date || '';
    by.set(k, e);
  }
  return [...by.values()].sort((a, b) => b.latest.localeCompare(a.latest));
}

export const INSTRUCTIONS = `You file an Indian private company under a sector for a funding table.
You get the company name, its captured deals, the allowed SECTORS (with common sub-sectors for each) and numbered SOURCES the server just read.
Use ONLY the sources. Several sources may describe DIFFERENT companies with a similar name: use the ones that match the deal headline (its round, investors, what it builds).
Answer with JSON only:
{"status":"found"|"not-a-startup-deal"|"not-found",
 "sector": one name from SECTORS, copied exactly,
 "subsector": a short sub-sector, preferably one listed for that sector,
 "businessModel": "B2B"|"B2C"|"B2B2C"|"B2G"|"D2C", or two joined by "-" (e.g. "B2B-B2C"),
 "what": one plain line on what the company does,
 "source": the number of the source the quote is copied from,
 "quote": 20-300 characters copied EXACTLY, word for word, from that source's text or title, that show what the company does,
 "why": for not-a-startup-deal or not-found, one short line}
"not-a-startup-deal": the sources show a listed company, a government body, a property or asset sale, or a headline that names no startup round.
"not-found": the sources do not say what this company does. Never guess.`;

/** Keep an answer only if it is checkable: a known sector, an allowed model, and the quote in the cited page. */
export function verifyAnswer(answer, sources, sectors) {
  if (!answer || typeof answer !== 'object') return { ok: false, why: 'unreadable' };
  if (answer.status === 'not-a-startup-deal' || answer.status === 'not-found') return { ok: true, kind: answer.status, why: String(answer.why || '').slice(0, 300) };
  if (answer.status !== 'found') return { ok: false, why: 'unreadable' };
  const sector = canonicalSector(String(answer.sector || '').trim());
  if (!sectors.includes(sector)) return { ok: false, why: `sector not on the list (${answer.sector})` };
  const model = String(answer.businessModel || '').toUpperCase().replace(/\s*[,/]\s*/g, '-').trim();
  if (model && !MODEL.test(model)) return { ok: false, why: `business model not readable (${answer.businessModel})` };
  const src = sources.find((s) => s.n === Number(answer.source));
  if (!src || !/^https?:\/\//.test(src.url || '')) return { ok: false, why: 'the quote cites no linked page' };
  const quote = String(answer.quote || '').trim();
  if (quote.length < 20 || quote.length > 300) return { ok: false, why: 'quote length' };
  if (!norm(`${src.title} ${src.text}`).includes(norm(quote))) return { ok: false, why: 'the quote is not in the cited page' };
  const subsector = String(answer.subsector || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { ok: true, kind: 'found', entry: { sector, ...(subsector ? { subsector } : {}), ...(model ? { businessModel: model } : {}),
    what: String(answer.what || '').replace(/\s+/g, ' ').trim().slice(0, 240), url: src.url, publisher: src.publisher || src.kind, quote, confidence: 'medium' } };
}

async function askModel(env, payload, fetcher) {
  const { bedrockConfig, claudeCredential } = await import('../worker/research-claude.mjs');
  const config = bedrockConfig(env);
  const res = await fetcher(config.url, {
    method: 'POST', redirect: 'manual',
    headers: { 'x-api-key': claudeCredential(env), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.model, max_tokens: 800, thinking: { type: 'disabled' },
      system: [{ type: 'text', text: INSTRUCTIONS, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: JSON.stringify(payload) }] }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) { await res.body?.cancel?.(); throw Error(`model HTTP ${res.status}`); }
  const body = await res.json();
  if (body.stop_reason !== 'end_turn') throw Error('model incomplete');
  return parseModelJson((body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
}

/** One run. Pure over its inputs apart from the network calls it is handed; returns the new research file. */
export async function fillSectors({ rows, research, env = process.env, fetcher = fetch, gather, ask = askModel, now = () => new Date(), log = console.log }) {
  const out = structuredClone(research);
  out.auto ||= { attempts: {} }; out.auto.attempts ||= {};
  const at = now(), ms = at.getTime();
  const recent = Object.values(out.auto.attempts).filter((a) => ms - Date.parse(a.at || '') < DAY).length;
  const room = Math.max(0, Math.min(MAX_PER_RUN, MAX_PER_DAY - recent));
  const list = worklist(rows, out, ms);
  const vocab = vocabulary(rows), sectors = Object.keys(vocab);
  const summary = { waiting: list.length, tried: 0, found: 0, notStartup: 0, notFound: 0, refused: 0, failed: 0 };
  for (const c of list.slice(0, room)) {
    summary.tried++;
    let result;
    try {
      const sources = await gather(c.name, { deals: c.deals }, { fetcher });
      const answer = await ask(env, { company: c.name, deals: c.deals, SECTORS: vocab, sources: sources.map(({ n, kind, title, text, publisher }) => ({ n, kind, title, text, publisher })) }, fetcher);
      result = verifyAnswer(answer, sources, sectors);
    } catch (e) { result = { ok: false, why: String(e?.message || 'failed').slice(0, 120), failed: true }; }
    const stamp = at.toISOString();
    if (result.ok && result.kind === 'found') {
      out.companies[c.key] = { name: c.name, ...result.entry, method: 'auto', checkedAt: stamp };
      out.auto.attempts[c.key] = { name: c.name, at: stamp, result: 'found' }; summary.found++;
    } else if (result.ok && result.kind === 'not-a-startup-deal') {
      (out.notStartup ||= {})[c.key] = { name: c.name, why: result.why || 'Not a startup round, by an automatic web lookup.', method: 'auto', checkedAt: stamp };
      out.auto.attempts[c.key] = { name: c.name, at: stamp, result: 'not-a-startup-deal' }; summary.notStartup++;
    } else if (result.ok) {
      out.auto.attempts[c.key] = { name: c.name, at: stamp, result: 'not-found', why: result.why }; summary.notFound++;
    } else {
      out.auto.attempts[c.key] = { name: c.name, at: stamp, result: result.failed ? 'failed' : 'refused', why: result.why };
      result.failed ? summary.failed++ : summary.refused++;
    }
    log(`${c.name}: ${out.auto.attempts[c.key].result}${result.why ? ` (${result.why})` : ''}`);
  }
  out.auto.lastRunAt = at.toISOString();
  out.companies = Object.fromEntries(Object.entries(out.companies).sort(([a], [b]) => a.localeCompare(b)));
  return { research: out, summary };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { bedrockConfigured } = await import('../worker/research-claude.mjs');
  if (!bedrockConfigured(process.env)) { console.log('::warning::No Bedrock key (CLAUDE_KEY) — the automatic sector lookup did not run.'); process.exit(0); }
  const { gatherSources } = await import('../worker/private-company-ai.mjs');
  const file = 'public/data/private-company-sectors.json';
  const inc = JSON.parse(fs.readFileSync('public/data/private-market-news.json', 'utf8'));
  const pd = JSON.parse(fs.readFileSync('public/data/private-deals.json', 'utf8'));
  const rows = withCanonicalSectors(consolidateDeals([...inc.deals.map(fromInc42Row), ...pd.observations]));
  const research = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { research: next, summary } = await fillSectors({ rows, research, gather: gatherSources });
  console.log(JSON.stringify(summary));
  if (summary.tried) { fs.writeFileSync(`${file}.tmp`, JSON.stringify(next, null, 1)); fs.renameSync(`${file}.tmp`, file); }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Automatic sector lookup\n\n\`\`\`json\n${JSON.stringify(summary, null, 2)}\n\`\`\`\n`);
}
