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
export function selectDue(withTicker, prior, announcements, now, concalls, brokers, news) {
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
  return withTicker.map((c) => ({ c, r: rank(c) })).filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || (a.c.book ? 0 : 1) - (b.c.book ? 0 : 1) || String(a.c.ticker).localeCompare(String(b.c.ticker))).map((x) => x.c);
}

/** The pure orchestration — `modelCall` is injectable so it is testable offline with no key/network. Returns
 *  { store, summary }. A model/contract failure for one company is logged and skipped, never fatal. */
export async function runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements, concalls = [], brokers = [], news = [], prior = {}, modelCall = answerModelCall, webEvidence = async () => [], now = Date.now(), limit = 40, apiKey } = {}) {
  const schema = buildResponseSchema(criteria);
  const kept = { ...(prior.companies || {}) };
  const due = selectDue(companies.filter((c) => c.ticker), kept, announcements, now, concalls, brokers, news).slice(0, limit);
  let answered = 0, skippedNoEvidence = 0, failed = 0;
  const failures = [];
  for (const c of due) {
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
    } catch (e) {
      failed++;
      failures.push({ ticker: c.ticker, reason: e.reason || e.message });
    }
  }
  const store = {
    version: 1, generatedAt: new Date(now).toISOString(), answerVersion: FA_ANSWER_VERSION, model: FRAMEWORK_MODEL,
    counts: { companies: Object.keys(kept).length, answeredThisRun: answered, skippedNoEvidence, failed },
    companies: kept,
  };
  return { store, summary: { answered, skippedNoEvidence, failed, failures, due: due.length } };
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
    .map((h) => ({ key: String(h.ticker).toUpperCase(), name: h.name || h.ticker, ticker: String(h.ticker).toUpperCase(), sector: h.sector || null, book: true }));
  const bookKeys = new Set(book.map((b) => b.key));
  const merged = [...(fw.companies || []).map((c) => (bookKeys.has(c.key) ? { ...c, book: true } : c))];
  const seen = new Set(merged.map((c) => c.key));
  for (const c of [...book, ...survivors]) if (!seen.has(c.key)) { seen.add(c.key); merged.push(c); }
  const companies = merged;
  const ann = readJson(data('screener-announcements.json'), { rows: [] });
  const announcements = ann.rows || ann.announcements || (Array.isArray(ann) ? ann : []);
  const scans = readJson(data('concall-scans.json'), { rows: [] });
  const concalls = scans.rows || scans.scans || (Array.isArray(scans) ? scans : []);
  const brk = readJson(data('broker-reports.json'), { reports: [] });
  const brokers = brk.reports || brk.rows || (Array.isArray(brk) ? brk : []);
  // Recent company news — the two most recent committed monthly archives (same window the on-demand
  // worker route reads), flattened to one articles array. A missing month contributes nothing.
  const newsMonths = (() => { const d = new Date(); const o = []; for (let i = 0; i < 2; i++) { o.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); d.setUTCMonth(d.getUTCMonth() - 1); } return o; })();
  const news = newsMonths.flatMap((m) => { const mm = readJson(data(`company-news/${m}.json`)); return Array.isArray(mm?.articles) ? mm.articles : []; });
  const prior = readJson(data('framework-answers.json'), {});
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
  });
  writeFileSync(data('framework-answers.json'), JSON.stringify(store, null, 2) + '\n');
  console.log(`[framework-answers] answered ${summary.answered}, skipped(no-evidence) ${summary.skippedNoEvidence}, failed ${summary.failed} of ${summary.due} due; store now ${store.counts.companies} companies.`);
  if (summary.failures.length) console.log('[framework-answers] failures:', JSON.stringify(summary.failures.slice(0, 20)));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error('[framework-answers] fatal', e.message); process.exit(1); });
