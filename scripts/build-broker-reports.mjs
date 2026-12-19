#!/usr/bin/env node
// scripts/build-broker-reports.mjs — the broker reports behind AI Alerts, read out of the retained
// Telegram research channel capture and resolved to NSE symbols.
//
//   node scripts/build-broker-reports.mjs [telegram-posts.json] [out.json]
//
// The Telegram archive is ~10 MB and AI Alerts is the landing tab, so the browser is never asked to
// read it for this. The runner parses every post once (public/js/data/broker-reports-shared.js),
// keeps the reports of the last BROKER_WINDOW_DAYS, and attaches each broker's previous rated report
// on the same company from the WHOLE archive — that is what lets an alert say "BUY → HOLD".
//
// Names resolve through scripts/lib/company-index.mjs, the collision-guarded index the other
// imports use, or by an exact NSE symbol ("BHEL", "M&M"). A name that fits two companies, or none,
// stays UNRESOLVED and is counted in `unresolved`: a wrong symbol would put one company's broker
// view on another's alert, which is worse than a missing one.
//
// A capture that cannot be read, or that yields no report at all while the previous file had
// some, leaves the committed file untouched.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIndex, resolveTicker, tokenise, matchStrength } from './lib/company-index.mjs';
import { parseBrokerPost, mergeReports, BROKER_WINDOW_DAYS, BROKER_RECENT_DAYS, BROKER_OLDER_FILE, STANCE_OF } from '../public/js/data/broker-reports-shared.js';
import { perCompanyFigures, GROUP_SUFFIX } from './lib/broker-sections.mjs';
import { telegramReadHealth } from '../public/js/data/telegram-health.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = (file) => resolve(root, 'public/data', file);
const readJson = (path, fallback = undefined) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (error) { if (fallback !== undefined) return fallback; throw error; }
};

const input = process.argv[2] ? resolve(process.argv[2]) : data('telegram-posts.json');
const output = process.argv[3] ? resolve(process.argv[3]) : data('broker-reports.json');
// Days 31-60 of the window, beside the landing file (see BROKER_RECENT_DAYS).
const olderOutput = resolve(dirname(output), BROKER_OLDER_FILE);
const now = Number(process.env.BROKER_NOW_MS) || Date.now();

const capture = readJson(input);
if (!Array.isArray(capture?.posts) || !capture.posts.length) throw new Error(`${input} carries no Telegram posts`);

// A9 multi-channel — additional reviewed broker-research channels, each its own capture under
// public/data/broker-channels/<channel>.json (the workflow runs the collector once per channel). Their
// posts join the primary researchreportss capture before parsing; a report cross-posted to more than one
// channel is deduped by mergeReports (broker, company, day). Every post carries its own channel in its
// url, so attribution stays correct. A missing directory or file is simply skipped — the primary channel
// alone still builds the feed.
const brokerChannelsDir = process.env.BROKER_CHANNELS_DIR ? resolve(process.env.BROKER_CHANNELS_DIR) : data('broker-channels');
const extraPosts = [];
try {
  for (const file of readdirSync(brokerChannelsDir)) {
    if (!file.endsWith('.json')) continue;
    const extra = readJson(resolve(brokerChannelsDir, file), null);
    if (Array.isArray(extra?.posts)) extraPosts.push(...extra.posts);
  }
} catch { /* no extra broker channels captured yet */ }
const allPosts = extraPosts.length ? capture.posts.concat(extraPosts) : capture.posts;

const tech = readJson(data('technicals.json'));
const mc = readJson(data('mc-ticker-map.json'));
const book = readJson(data('portfolio-companies.json'));
const index = buildIndex({ mc, tech, book });

// Display names: the book's own, else the technicals capture's, else Moneycontrol's full name.
const names = new Map();
for (const e of Object.values(mc?.map || {})) if (e?.ticker && e.fullName) names.set(String(e.ticker).toUpperCase(), e.fullName);
for (const c of tech?.companies || []) if (c?.ticker && c.name) names.set(String(c.ticker).toUpperCase(), c.name);
for (const h of book?.holdings || []) if (h?.ticker && h.name) names.set(String(h.ticker).toUpperCase(), h.name);
const symbols = new Set(names.keys());

// A SHORTER INDEX NAME IS NOT THE SAME COMPANY WHEN THE BROKER'S NAME GOES ON TO NAME A GROUP
// COMPANY. The index accepts "Mahindra & Mahindra" for a longer query because Moneycontrol cuts
// names short — and so, with no M&M Financial in the index, "Mahindra & Mahindra Financial
// Services" resolved to M&M. A trailing word that names a distinct group business refuses it.
// GROUP_SUFFIX lives in ./lib/broker-sections.mjs, so the resolver and the PDF-section filing share one list.
function groupCompanyGuard(named, ticker) {
  const tokens = tokenise(named);
  const best = index.entries.filter((e) => e.ticker === ticker).map((e) => ({ e, s: matchStrength(e, tokens) })).sort((a, b) => b.s - a.s)[0]?.e;
  if (!best || best.tokens.length >= tokens.length) return null;
  const extra = tokens.slice(best.tokens.length).filter((t) => GROUP_SUFFIX.has(t));
  return extra.length ? `"${named}" names more than ${ticker} (${extra.join(', ')}); left unresolved rather than guessed` : null;
}
const resolved = new Map();
function resolveName(named) {
  const key = String(named || '').trim().toLowerCase();
  if (resolved.has(key)) return resolved.get(key);
  let bare = String(named || '').replace(/\b(?:ltd|limited)\.?$/i, '').replace(/[.\s]+$/, '').trim().toUpperCase();
  if (/^(?:[A-Z&] )+[A-Z&]$/.test(bare)) bare = bare.replace(/ /g, ''); // "B P C L"
  let out = symbols.has(bare) ? { ticker: bare, reason: null } : resolveTicker(index, named);
  if (out.ticker && !symbols.has(bare)) {
    const refusal = groupCompanyGuard(named, out.ticker);
    if (refusal) out = { ticker: null, reason: refusal };
  }
  resolved.set(key, out);
  return out;
}

const all = [];
let parsedPosts = 0;
let sectionFilled = 0;
for (const post of allPosts) {
  const reports = parseBrokerPost(post);
  if (reports.length) parsedPosts += 1;
  // A9 — a broker research PDF the post carried, read on the runner (scripts/lib/broker_pdf.py). Its
  // figures belong to the post's own company, so they are applied only when the post names ONE report
  // (the "<broker> sees X% in <company>" PDF). Revenue growth and EPS come from the PDF where it stated
  // them (the post title rarely does); a target or upside the post did not print is filled from the PDF;
  // the rating/stance stays the post's, since the PDF rating would need its own stance re-derivation.
  const pdf = reports.length === 1 && post.brokerFigures && typeof post.brokerFigures === 'object' ? post.brokerFigures : null;
  // Client call (10 Dec 2026) — a MULTI-company PDF (a morning note, a sector review) gives each company
  // its own figures: its own page, or its row of a sector rating table, filed under the report only where
  // the PDF itself names that company (scripts/lib/broker-sections.mjs). Fills blanks only.
  const perCompany = post.brokerFigures && typeof post.brokerFigures === 'object'
    ? perCompanyFigures(reports, post.brokerFigures, resolveName) : new Map();
  for (const [index, r] of reports.entries()) {
    const { ticker } = resolveName(r.named);
    let withPdf = r;
    if (pdf) {
      // The rating/stance may also come from the PDF (broker_pdf.py read the rating word), but only
      // where the post itself printed none — the same "a stance needs a printed rating word" rule,
      // with the word printed in the PDF rather than in the caption.
      const word = pdf.rating ? String(pdf.rating).toUpperCase().replace('EQUAL-WEIGHT', 'EQUAL WEIGHT') : null;
      const rating = r.rating || (word && STANCE_OF[word] ? word : null);
      withPdf = {
        ...r,
        rating,
        stance: rating ? STANCE_OF[rating] : r.stance,
        revGrowth: pdf.revGrowth ?? r.revGrowth,
        eps: pdf.eps ?? r.eps,
        // G6 — the forward EPS series + CAGR the broker printed in its PDF (verbatim / derived). Only the
        // PDF carries these; the post caption never does, so there is nothing on `r` to fall back to.
        epsSeries: pdf.epsSeries && Object.keys(pdf.epsSeries).length ? pdf.epsSeries : undefined,
        epsCagr: pdf.epsCagr || undefined,
        epsLine: pdf.epsLine || undefined,
        target: r.target ?? (typeof pdf.target === 'number' ? pdf.target : null),
        upsidePct: r.upsidePct ?? (typeof pdf.upsidePct === 'number' ? pdf.upsidePct : null),
        figuresFromPdf: (pdf.revGrowth != null || pdf.eps != null || pdf.epsCagr != null) ? true : undefined,
      };
    }
    const own = perCompany.get(index);
    if (own) {
      const word = own.rating && STANCE_OF[own.rating] ? own.rating : null;
      const rating = withPdf.rating || word;
      const filled = {
        ...withPdf,
        rating,
        stance: rating ? STANCE_OF[rating] : withPdf.stance,
        target: withPdf.target ?? own.target,
        upsidePct: withPdf.upsidePct ?? own.upsidePct,
        revGrowth: withPdf.revGrowth ?? own.revGrowth,
        eps: withPdf.eps ?? own.eps,
      };
      const changed = ['rating', 'target', 'upsidePct', 'revGrowth', 'eps'].some((k) => filled[k] != null && withPdf[k] == null);
      if (changed) {
        withPdf = { ...filled, figuresFrom: own.from };
        if ((own.revGrowth && !r.revGrowth) || (own.eps && !r.eps)) withPdf.figuresFromPdf = true;
        sectionFilled += 1;
      }
    }
    all.push({ ...withPdf, ticker: ticker || null, company: ticker ? names.get(ticker) || r.named : r.named });
  }
}
const merged = mergeReports(all);

// Each broker's previous RATED report on the same company, from the whole archive.
const byPair = new Map();
for (const r of merged) {
  if (!r.ticker) continue;
  const key = `${r.broker.toLowerCase()}|${r.ticker}`;
  if (!byPair.has(key)) byPair.set(key, []);
  byPair.get(key).push(r);
}
for (const list of byPair.values()) {
  list.sort((a, b) => String(a.publishedAt).localeCompare(String(b.publishedAt)));
  let prior = null;
  for (const r of list) {
    if (prior) r.previous = { rating: prior.rating, target: prior.target, publishedAt: prior.publishedAt, url: prior.url };
    if (r.rating) prior = r;
  }
}

// The window starts at an IST midnight, so the file's own bounds move once a day, not every run.
const istMidnight = (ms) => Date.parse(`${new Date(ms + 19800000).toISOString().slice(0, 10)}T00:00:00+05:30`);
const from = new Date(istMidnight(now) - (BROKER_WINDOW_DAYS - 1) * 864e5).toISOString();
const recent = merged.filter((r) => r.publishedAt && r.publishedAt >= from && Date.parse(r.publishedAt) <= now + 3600e3)
  .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) || b.postId - a.postId);
const unresolved = new Map();
for (const r of recent) if (!r.ticker) unresolved.set(r.named, (unresolved.get(r.named) || 0) + 1);

const recentFrom = new Date(istMidnight(now) - (BROKER_RECENT_DAYS - 1) * 864e5).toISOString();
const landing = recent.filter((r) => r.publishedAt >= recentFrom);
const olderReports = recent.filter((r) => r.publishedAt < recentFrom);

const previousFile = existsSync(output) ? readJson(output, null) : null;
const previousOlder = existsSync(olderOutput) ? readJson(olderOutput, null) : null;
if (!recent.length && previousFile?.reports?.length) {
  console.log(`No broker report in the last ${BROKER_WINDOW_DAYS} days of ${input}; the previous file is kept.`);
  process.exit(0);
}

const compact = (r) => Object.fromEntries(Object.entries({
  id: `${r.postId}:${r.ticker || r.named}`.replace(/\s+/g, ' '), broker: r.broker, ticker: r.ticker, company: r.company, named: r.named,
  kind: r.kind, upsidePct: r.upsidePct, rating: r.rating, stance: r.stance, target: r.target,
  revGrowth: r.revGrowth, eps: r.eps, epsCagr: r.epsCagr || undefined, epsSeries: r.epsSeries || undefined, epsLine: r.epsLine || undefined,
  figuresFromPdf: r.figuresFromPdf || undefined, figuresFrom: r.figuresFrom || undefined, points: r.points, reportTitle: r.reportTitle,
  targetRevision: r.targetRevision || undefined, ratingChangeWords: r.ratingChangeWords || undefined,
  publishedAt: r.publishedAt, url: r.url, urls: r.urls.length > 1 ? r.urls : undefined,
  previous: r.previous?.rating ? r.previous : undefined,
}).filter(([, v]) => v !== undefined && v !== null));

const out = {
  schemaVersion: 1,
  source: `Telegram public channel @${capture.channel || 'researchreportss'}`,
  channel: capture.channel || 'researchreportss',
  generatedAt: new Date(now).toISOString(),
  // The capture's own check time, kept apart from when this file was built.
  captureCheckedAt: capture.lastCheckedAt || capture.capturedAt || null,
  // THE COLLECTOR'S OWN HEALTH, CARRIED THROUGH. A retained checkpoint can say the latest run
  // failed; reading this file successfully must not turn that into complete broker coverage. The
  // reports stay — they are the last good read — and the feed reports the failure beside them.
  captureHealth: (({ state, failed, partial, paused }) => ({ state, failed, partial, paused,
    lastRunStatus: capture.lastRun?.status || null, lastRunAt: capture.lastRun?.at || null,
    error: capture.lastRun?.error || capture.reason || null }))(telegramReadHealth(capture, now)),
  // The window and counts describe both files together; `reports` here is the last BROKER_RECENT_DAYS,
  // and the rest of the window is in `olderFile`.
  windowDays: BROKER_WINDOW_DAYS,
  from,
  fileFrom: recentFrom,
  olderFile: BROKER_OLDER_FILE,
  olderReports: olderReports.length,
  counts: { archivedPosts: allPosts.length, brokerPosts: parsedPosts, reports: recent.length,
    resolved: recent.filter((r) => r.ticker).length, unresolved: recent.filter((r) => !r.ticker).length },
  unresolvedNames: [...unresolved].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([name, count]) => ({ name, count })),
  note: 'Report titles, ratings and targets as the channel printed them — in the post, or for channels that post the report as an uncaptioned PDF, read from that PDF on the runner. A stance exists only where a rating word was printed, and no target is derived from an upside.',
  reports: landing.map(compact),
};
const olderOut = { schemaVersion: 1, generatedAt: out.generatedAt, windowDays: BROKER_WINDOW_DAYS, from, to: recentFrom,
  note: 'Days 31-60 of the broker window; the most recent 30 days are in broker-reports.json.',
  reports: olderReports.map(compact) };

const json = `${JSON.stringify(out)}\n`;
const olderJson = `${JSON.stringify(olderOut)}\n`;
// COMMIT WHEN THE REPORTS MOVE, AND KEEP THE CHECK TIME HONEST WITHIN AN HOUR OTHERWISE. The
// collector checks the channel every ten minutes; rewriting the file for each new check time would
// be a commit per check. An unchanged file is still rewritten once its check time is an hour old,
// so a quiet weekend never reads as a channel nobody looked at.
const strip = (f) => JSON.stringify({ ...f, generatedAt: null, captureCheckedAt: null });
const stripOlder = (f) => JSON.stringify({ ...f, generatedAt: null });
const sameReports = previousFile && strip(previousFile) === strip(out) && previousOlder && stripOlder(previousOlder) === stripOlder(olderOut);
const checkAge = previousFile?.captureCheckedAt && out.captureCheckedAt ? Date.parse(out.captureCheckedAt) - Date.parse(previousFile.captureCheckedAt) : Infinity;
if (sameReports && checkAge < 3600e3) console.log('Broker reports unchanged; the check time moved less than an hour.');
else {
  // The older file first: a reader that sees the new landing file always finds its matching older part.
  writeFileSync(olderOutput, olderJson);
  writeFileSync(output, json);
}
console.log(`${out.counts.reports} broker reports in ${BROKER_WINDOW_DAYS} days (${out.counts.resolved} resolved, ${out.counts.unresolved} unresolved) from ${out.counts.brokerPosts} of ${out.counts.archivedPosts} posts · ${sectionFilled} filled from a multi-company PDF · last ${BROKER_RECENT_DAYS} days ${(json.length / 1024).toFixed(0)} KB, older ${(olderJson.length / 1024).toFixed(0)} KB`);
