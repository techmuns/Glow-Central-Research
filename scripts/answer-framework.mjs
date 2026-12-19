#!/usr/bin/env node
// answer-framework.mjs — A7b RUNNER: answer each company's framework questions from the evidence, with the
// model, into public/data/framework-answers.json. Bounded + resumable (FA_PER_RUN per run) so a scheduled
// workflow fills over time and RE-SCORES a company when it files a new announcement. The committed output is
// OUR derived answers (0/1/2 + a one-line reason + citations) — NEVER the paid concall text. It runs on
// AWS Bedrock (Claude), the SAME credential Ask Research / the newsletter use (CLAUDE_KEY), so no new
// provider is introduced.
//
//   CLAUDE_KEY=ABSK… FA_PER_RUN=40 node scripts/answer-framework.mjs
//
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SYSTEM_PROMPT, buildUserPrompt, buildResponseSchema, validateAnswers, FA_ANSWER_VERSION, FA_COMPANY_LIMIT } from '../public/js/data/framework-answer-shared.js';
import { assembleEvidence, attachCallDocuments } from './lib/framework-evidence.mjs';
import { answerModelCall, FRAMEWORK_MODEL } from './lib/framework-llm.mjs';
import { screenerBestStocks } from '../public/js/data/funnel.js';
import { claudeCredential } from '../worker/research-claude.mjs';
import { webEvidenceFor } from '../worker/web-search.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const data = (f) => resolve(here, '../public/data', f);
const readJson = (p, d = null) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);

/** Which companies to (re)answer this run. Unanswered / stale-prompt-version first, then companies with
 *  NEW EVIDENCE since they were last answered — a new announcement OR a new earnings call — ordered by
 *  ticker — within each, the family's own holdings (`book: true`) first. Bounded by the caller. */
export function selectDue(withTicker, prior, announcements, now, concalls, brokers, news, { withRank = false } = {}) {
  const latest = new Map();
  const note = (list, dateOf) => {
    for (const r of list || []) {
      const t = String(r.ticker || '').toUpperCase();
      const d = dateOf(r);
      if (t && d && (!latest.has(t) || d > latest.get(t))) latest.set(t, d);
    }
  };
  note(announcements, (r) => r.date || String(r.publishedAt || '').slice(0, 10));
  note(concalls, (r) => r.date || (r.when ? String(r.when).slice(0, 10) : ''));
  note(brokers, (r) => (r.publishedAt ? String(r.publishedAt).slice(0, 10) : ''));
  note(news, (r) => (r.date ? String(r.date).slice(0, 10) : String(r.lastSeenAt || r.firstSeenAt || '').slice(0, 10)));
  const rank = (c) => {
    const p = prior[c.key];
    if (!p || p.answerVersion !== FA_ANSWER_VERSION) return 0;                     // never answered / old prompt
    // An entry that was written but carries NO usable reading (every criterion unscored and no
    // pass/fail gate) is an empty/failed answer — it must be retried, not left stuck unscored for
    // ever. Without this a company whose one answer came back empty never re-enters the due set.
    const ans = p.answers && typeof p.answers === 'object' ? p.answers : {};
    const anyScored = Object.values(ans).some((a) => a && Number.isInteger(a.score));
    const gated = p.gate && (p.gate.value === 'pass' || p.gate.value === 'fail');
    if (!anyScored && !gated) return 0;                                            // empty/failed read -> retry
    const last = latest.get(String(c.ticker).toUpperCase());
    if (last && p.answeredAt && last > String(p.answeredAt).slice(0, 10)) return 1; // new evidence -> re-score
    return -1;                                                                      // up to date -> not due
  };
  const sorted = withTicker.map((c) => ({ c, r: rank(c) })).filter((x) => x.r >= 0)
    // Within a tier the family's holdings still go first (tier 0 also holds the client's non-held list —
    // Codex review, PR #1683), then ticker order.
    .sort((a, b) => a.r - b.r || tierOf(a.c) - tierOf(b.c) || (b.c.book ? 1 : 0) - (a.c.book ? 1 : 0)
      || String(a.c.ticker).localeCompare(String(b.c.ticker)));
  return withRank ? sorted : sorted.map((x) => x.c);
}

/** Which companies are answered first (client call, 10 Dec 2026: "the numbers on this page should be the AI
 *  report's, not a simple screen … run it in batches"). 0 = the family's holdings and the client's own list,
 *  1 = the screener's best stocks, 2 = ₹5,000–50,000 Cr (the band the client screens first), 3 = above
 *  ₹50,000 Cr, 4 = ₹1,000–5,000 Cr, 5 = everything else (smaller, or no market cap held). */
export function tierOf(c) {
  if (Number.isInteger(c?.tier)) return c.tier;
  return c?.book ? 0 : 5;
}
export function bandTier(marketCapCr) {
  const m = Number(marketCapCr);
  if (!Number.isFinite(m) || m <= 0) return 5;
  if (m >= 5000 && m <= 50000) return 2;
  if (m > 50000) return 3;
  if (m >= 1000) return 4;
  return 5;
}

/** One run's batch out of the ranked due list. Never-answered companies in the first tiers go first; then a
 *  share of the run (a third) re-scores companies with NEW evidence (an announcement, call, broker note or
 *  story since they were last read — the client: "when a corporate announcement comes, refresh that one
 *  company"); the rest of the run fills the bands in order; any spare room re-scores the remainder. So the
 *  band fill cannot starve the news-driven refreshes, and a busy news day cannot stop the band fill. */
export function pickBatch(ranked, limit) {
  const firstNew = ranked.filter((x) => x.r === 0 && tierOf(x.c) <= 1);
  const rescore = ranked.filter((x) => x.r === 1);
  const fresh = ranked.filter((x) => x.r === 0 && tierOf(x.c) > 1);
  const share = Math.ceil(limit / 3);
  const out = [...firstNew, ...rescore.slice(0, share), ...fresh, ...rescore.slice(share)];
  return out.slice(0, limit).map((x) => x.c);
}

/** The pure orchestration — `modelCall` is injectable so it is testable offline with no key/network. Returns
 *  { store, summary }. A model/contract failure for one company is logged and skipped, never fatal. */
export async function runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements, concalls = [], brokers = [], news = [], prior = {}, modelCall = answerModelCall, webEvidence = async () => [], now = Date.now(), limit = 40, apiKey, deadline = Infinity, clock = Date.now, checkpoint = null } = {}) {
  const schema = buildResponseSchema(criteria);
  const kept = { ...(prior.companies || {}) };
  const due = pickBatch(selectDue(companies.filter((c) => c.ticker), kept, announcements, now, concalls, brokers, news, { withRank: true }), limit);
  let answered = 0, skippedNoEvidence = 0, failed = 0;
  const failures = [];
  const storeOf = () => ({
    version: 1, generatedAt: new Date(now).toISOString(), answerVersion: FA_ANSWER_VERSION, model: FRAMEWORK_MODEL,
    counts: { companies: Object.keys(kept).length, answeredThisRun: answered, skippedNoEvidence, failed },
    companies: kept,
  });
  let stoppedEarly = 0;
  for (const c of due) {
    // A run of ~120 model calls is bounded by the clock as well as the count: past the deadline no new
    // company is started, so the job always reaches its commit step with every answer it paid for.
    if (clock() > deadline) { stoppedEarly++; continue; }
    // An independent web-search governance pass as `extra`, OFF by default (webEvidence resolves to []),
    // so the batch and the on-demand button hand the model identical evidence unless an operator enabled it.
    const extra = await webEvidence(c).catch(() => []);
    const evidence = assembleEvidence({ ticker: c.ticker, fundamentals: fundByTicker.get(String(c.ticker).toUpperCase()), announcements, concalls, brokers, news, extra });
    if (!evidence.length) { skippedNoEvidence++; continue; }  // never spend a model call on no evidence
    try {
      const { data: raw, model } = await modelCall({ apiKey, system: SYSTEM_PROMPT, user: buildUserPrompt({ company: c.name, ticker: c.ticker, criteria, gate, evidence }), schema });
      const v = validateAnswers(raw, criteria);               // refuses a contract violation (counted failed)
      attachCallDocuments(v, evidence);                       // the exact call document each con-call cite came from
      kept[c.key] = {
        ticker: c.ticker, name: c.name, answeredAt: new Date(now).toISOString(), model, answerVersion: FA_ANSWER_VERSION,
        answers: v.answers, gate: v.gate, evidenceKinds: [...new Set(evidence.map((e) => e.kind))], sourceCount: evidence.length,
      };
      answered++;
      if (checkpoint && answered % 20 === 0) { try { checkpoint(storeOf()); } catch {} }
    } catch (e) {
      failed++;
      failures.push({ ticker: c.ticker, reason: e.reason || e.message });
    }
  }
  const store = storeOf();
  return { store, summary: { answered, skippedNoEvidence, failed, failures, due: due.length, stoppedEarly } };
}

/** Fold the Worker store's on-demand answers into the committed file: one list read, then each answer the
 *  file does not already hold at that date or later. NEWER WINS by the answer's own answeredAt; an answer
 *  that fails the contract is skipped, never written. Mutates prior.companies; returns counts. */
export async function foldStoreAnswers(prior, { origin, fetchImpl, criteria }) {
  prior.companies = prior.companies || {};
  const get = async (path) => {
    const r = await fetchImpl(`${origin.replace(/\/$/, '')}/api/framework-answer${path}`, { headers: { accept: 'application/json', 'user-agent': 'glow-framework-answers' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  const list = await get('?list=1');
  if (!list?.ok || !Array.isArray(list.answers)) throw new Error('unexpected list');
  let added = 0, skipped = 0, failed = 0;
  for (const row of list.answers) {
    const t = String(row?.ticker || '').toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9&._-]{0,39}$/.test(t)) { failed++; continue; }
    const have = Date.parse(prior.companies[t]?.answeredAt || '');
    const at = Date.parse(row.answeredAt || '');
    if (!Number.isFinite(at) || (Number.isFinite(have) && have >= at)) { skipped++; continue; }
    try {
      const b = await get(`?ticker=${encodeURIComponent(t)}`);
      const rec = storeAnswerRecord(t, b?.answer, criteria);
      if (!rec) { failed++; continue; }
      prior.companies[t] = rec; added++;
    } catch { failed++; }
  }
  return { listed: list.answers.length, added, skipped, failed };
}

/** A stored on-demand answer, as a committed record — or null when it is not one. Pure. The store checks
 *  only shape and size, so each record is re-checked against the SAME contract a generated answer passes
 *  (`validateAnswers`, lenient: a score out of 0–2, or without a rationale and citation, is kept as
 *  unscored; an uncited pass/fail gate reads unknown) before it can replace a committed reading (Codex
 *  review, PR #1683). Usable means at least one scored answer, or a cited pass/fail gate alone. */
export function storeAnswerRecord(ticker, a, criteria) {
  if (!a || !a.answers || typeof a.answers !== 'object' || !Number.isFinite(Date.parse(a.answeredAt || ''))) return null;
  const list = Array.isArray(criteria) && criteria.length ? criteria : Object.keys(a.answers).map((key) => ({ key }));
  let v;
  try {
    v = validateAnswers({ answers: Object.entries(a.answers).map(([criterion, x]) => ({ ...(x || {}), criterion })), gate: a.gate || null },
      list, { lenient: true });
  } catch { return null; }
  const gated = v.gate && (v.gate.value === 'pass' || v.gate.value === 'fail');
  if (!Object.values(v.answers).some((x) => Number.isInteger(x.score)) && !gated) return null;
  return { ticker, name: a.name || ticker, answeredAt: a.answeredAt, model: a.model || null, answerVersion: a.answerVersion ?? FA_ANSWER_VERSION,
    answers: v.answers, gate: v.gate, evidenceKinds: Array.isArray(a.evidenceKinds) ? a.evidenceKinds : [], sourceCount: a.sourceCount ?? null, from: 'on-demand' };
}

async function main() {
  const fw = readJson(data('framework.json'));
  if (!fw?.criteria?.length) throw new Error('framework.json missing criteria');
  const fund = readJson(data('funnel-fundamentals.json'), []);
  const fundArr = Array.isArray(fund) ? fund : fund.companies || fund.rows || [];
  const fundByTicker = new Map(fundArr.filter((f) => f.ticker).map((f) => [String(f.ticker).toUpperCase(), f]));
  // Answer the client's uploaded list AND the SCREENER'S best stocks (the funnel survivors) on the same
  // rubric, so the Framework tab's Screener view gets real document-read answers too. Keyed by ticker,
  // as the resolved client companies are, so framework-answers.json has one entry per company either way.
  const survivors = screenerBestStocks(fundArr).filter((s) => s.ticker)
    .map((s) => ({ key: String(s.ticker).toUpperCase(), name: s.name || s.ticker, ticker: String(s.ticker).toUpperCase(), sector: s.sector || s.broadSector || null }));
  const clientKeys = new Set((fw.companies || []).map((c) => c.key));
  // F4 (8 Dec 2026): the family's own listed holdings join the queue too — only 38 of 167 had an answer,
  // because the queue was the client's list plus the screener's survivors. Same per-run cap, so the
  // spend per run is unchanged; within each rank the book is answered first.
  const book = (readJson(data('portfolio-companies.json'), {}).holdings || []).filter((h) => h.ticker)
    .map((h) => ({ key: String(h.ticker).toUpperCase(), name: h.name || h.ticker, ticker: String(h.ticker).toUpperCase(), sector: h.sector || null, book: true, tier: 0 }));
  const bookKeys = new Set(book.map((b) => b.key));
  const merged = [...(fw.companies || []).map((c) => (bookKeys.has(c.key) ? { ...c, book: true, tier: 0 } : { ...c, tier: 0 }))];
  const seen = new Set(merged.map((c) => c.key));
  for (const c of [...book, ...survivors.map((s) => ({ ...s, tier: 1 }))]) if (!seen.has(c.key)) { seen.add(c.key); merged.push(c); }
  // 16 Dec 2026 (client call, 10 Dec): the WHOLE screener universe joins the queue, band by band, so the
  // scores on the list become AI reads rather than the quick screen — ₹5,000–50,000 Cr first, then the
  // larger companies, then ₹1,000–5,000 Cr, then the rest. The per-run cap (FA_PER_RUN) bounds the spend.
  for (const f of fundArr) {
    const key = String(f.ticker || '').toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push({ key, name: f.name || key, ticker: key, sector: f.sector || f.broadSector || null, tier: bandTier(f.marketCapCr) });
  }
  const companies = merged;
  const ann = readJson(data('screener-announcements.json'), { rows: [] });
  const announcements = ann.rows || ann.announcements || (Array.isArray(ann) ? ann : []);
  const scans = readJson(data('concall-scans.json'), { rows: [] });
  const concalls = scans.rows || scans.scans || (Array.isArray(scans) ? scans : []);
  const brk = readJson(data('broker-reports.json'), { reports: [] });
  // The last 30 days, then days 31-60 from the older file the landing file names.
  const brkOlder = brk.olderFile === 'broker-reports-older.json' ? readJson(data('broker-reports-older.json'), { reports: [] }) : { reports: [] };
  const brokers = [...(brk.reports || brk.rows || (Array.isArray(brk) ? brk : [])), ...(brkOlder.reports || [])];
  // Recent company news — the two most recent committed monthly archives (same window the on-demand
  // worker route reads), flattened to one articles array. A missing month contributes nothing.
  const newsMonths = (() => { const d = new Date(); const o = []; for (let i = 0; i < 2; i++) { o.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); d.setUTCMonth(d.getUTCMonth() - 1); } return o; })();
  const news = newsMonths.flatMap((m) => { const mm = readJson(data(`company-news/${m}.json`)); return Array.isArray(mm?.articles) ? mm.articles : []; });
  const prior = readJson(data('framework-answers.json'), {});
  // The desk's on-demand reads (the popup's Generate button, saved in the Worker's store) join the file, so
  // the list shows them too and the batch does not spend a second call on a company read this week.
  const origin = process.env.FRAMEWORK_ANSWER_ORIGIN || '';
  if (origin) {
    try {
      const folded = await foldStoreAnswers(prior, { origin, fetchImpl: fetch, criteria: fw.criteria });
      console.log(`[framework-answers] on-demand answers folded in: ${folded.added} (${folded.listed} in the store, ${folded.skipped} not newer, ${folded.failed} unreadable)`);
    } catch (e) {
      console.log(`::warning::[framework-answers] the on-demand answer store could not be read (${e.message}); the batch runs without it`);
    }
  }
  const limit = Math.min(Number(process.env.FA_PER_RUN) || 40, FA_COMPANY_LIMIT);
  const apiKey = claudeCredential(process.env);
  if (!apiKey) {
    console.error('[framework-answers] no Bedrock key (set CLAUDE_KEY / AWS_BEARER_TOKEN_BEDROCK in the workflow). Nothing written.');
    process.exit(1);
  }
  // Independent web-search governance pass (A7c), OFF unless an operator sets BOTH FRAMEWORK_WEB_SEARCH=1 and
  // MUNS_TOKEN in the workflow env. When off this is undefined (the pure default resolves to [] per company),
  // so the committed answers read the company's own documents exactly as before. Muns rejects unfamiliar
  // source IPs, so whether a GitHub runner can reach it is for the operator to confirm when enabling; a failed
  // call contributes [] and is never fatal.
  const webEvidence = process.env.FRAMEWORK_WEB_SEARCH === '1' && process.env.MUNS_TOKEN
    ? (c) => webEvidenceFor(process.env, { company: c.name, ticker: c.ticker }).then((r) => r.items)
    : undefined;
  const { store, summary } = await runFrameworkAnswers({
    criteria: fw.criteria, gate: fw.gate, companies, fundByTicker, announcements, concalls, brokers, news, prior,
    webEvidence, now: Date.now(), limit, apiKey,
    // Stop starting new companies after FA_BUDGET_MIN (default 55) minutes, and save every 20 answers, so a
    // slow model day can never lose the answers already paid for to the job's time limit.
    deadline: Date.now() + (Number(process.env.FA_BUDGET_MIN) || 55) * 60_000,
    checkpoint: (partial) => writeFileSync(data('framework-answers.json'), JSON.stringify(partial, null, 2) + '\n'),
  });
  writeFileSync(data('framework-answers.json'), JSON.stringify(store, null, 2) + '\n');
  console.log(`[framework-answers] answered ${summary.answered}, skipped(no-evidence) ${summary.skippedNoEvidence}, failed ${summary.failed} of ${summary.due} due${summary.stoppedEarly ? `, ${summary.stoppedEarly} left for the next run (time budget)` : ''}; store now ${store.counts.companies} companies.`);
  if (summary.failures.length) console.log('[framework-answers] failures:', JSON.stringify(summary.failures.slice(0, 20)));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('[framework-answers] fatal', e.message); process.exit(1); });
