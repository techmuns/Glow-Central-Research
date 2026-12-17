#!/usr/bin/env node
// archive-framework-ideas.mjs — commit every shared Framework "5-Minute Idea" report to the repository.
// GLOW-OWNED. Run by .github/workflows/framework-ideas-archive.yml, which the Worker starts after
// each save (and a six-hourly fallback starts regardless).
//
// The Worker's durable store (/api/framework-idea, framework-idea:v1) is where a report is saved the
// moment it is written; this is the BACKSTOP the user asked for: every saved report also lives in
// git, under public/data/framework-ideas/, one file per company plus an index. The browser reads the
// committed copy whenever the live store cannot answer, or answers that it has nothing — so a report
// generated once is never asked for again, even if the store were ever lost.
//
// THREE RULES, and each is one this repository already runs on:
//   1. NOTHING IS DELETED. A company the live list lacks keeps its committed file: the store losing a
//      row must never take the archive with it. (The browser seeds a committed copy back.)
//   2. A FAILED READ WRITES NOTHING. If the list cannot be read the run fails loudly and changes no
//      file; an unreadable report is named and skipped, never written empty.
//   3. NEWER WINS, BY THE STORE'S OWN DATE. A report is rewritten only when the store's generatedAt is
//      later than the archived one — the store stamps it, so both sides compare one clock.
//
// Usage: node scripts/archive-framework-ideas.mjs   (FRAMEWORK_IDEA_ORIGIN overrides the site)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ORIGIN = 'https://glow-central-research.tech-441.workers.dev';
export const ARCHIVE_DIR = 'public/data/framework-ideas';
// Same rule as worker/framework-idea-store.mjs — it names a file here, so it is checked again.
export const TICKER = /^[A-Z0-9][A-Z0-9&._-]{0,39}$/;
export const MAX_BYTES = 1_000_000; // = FRAMEWORK_IDEA_MAX_BYTES in worker/framework-idea-store.mjs
const PASSES = 3;

export const emptyIndex = () => ({ schema: 1, updatedAt: null, ideas: {} });

/** Which listed reports the archive does not yet hold at their current date. Pure. */
export function planArchive(index, listed) {
  const have = index?.ideas || {};
  const out = [];
  for (const row of listed || []) {
    const t = String(row?.ticker || '');
    const at = Date.parse(row?.generatedAt || '');
    if (!TICKER.test(t) || !Number.isFinite(at)) continue;
    const prior = Date.parse(have[t]?.generatedAt || '');
    if (!Number.isFinite(prior) || at > prior) out.push({ ticker: t, generatedAt: row.generatedAt });
  }
  return out;
}

/** A report as the route served it, checked before it may become a file. Pure. */
export function archivedReport(ticker, idea) {
  if (!idea || typeof idea.text !== 'string') return null;
  const text = idea.text.trim();
  if (!text || Buffer.byteLength(text, 'utf8') > MAX_BYTES) return null;
  if (String(idea.ticker || ticker) !== ticker || !Number.isFinite(Date.parse(idea.generatedAt || ''))) return null;
  return { ticker, text, model: idea.model || null, generatedAt: idea.generatedAt };
}

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': 'glow-framework-ideas-archive' } });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  const body = await res.json();
  if (!body || body.ok !== true) throw new Error(`${url} answered ok:${body?.ok} (${body?.reason || 'no reason'})`);
  return body;
}

async function readIndex(dir) {
  try {
    const j = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
    return j && typeof j.ideas === 'object' && j.ideas ? j : emptyIndex();
  } catch (err) {
    if (err.code === 'ENOENT') return emptyIndex();
    throw err;   // a corrupt index is a fault to look at, never a reason to start over
  }
}

/** One pass: read the list, fetch what is new, write files + index. Returns the tickers written. */
export async function archiveOnce({ origin = DEFAULT_ORIGIN, dir = ARCHIVE_DIR, fetchImpl = fetch, now = () => new Date() } = {}) {
  const index = await readIndex(dir);
  const { ideas: listed } = await getJson(fetchImpl, `${origin}/api/framework-idea?list=1`);
  if (!Array.isArray(listed)) throw new Error('the list carried no ideas array');
  const todo = planArchive(index, listed);
  const written = [], skipped = [];
  await mkdir(dir, { recursive: true });
  for (const { ticker } of todo) {
    let report = null;
    try {
      const { idea } = await getJson(fetchImpl, `${origin}/api/framework-idea?ticker=${encodeURIComponent(ticker)}`);
      report = archivedReport(ticker, idea);
    } catch (err) { skipped.push(`${ticker} (${err.message})`); continue; }
    if (!report) { skipped.push(`${ticker} (not a usable report)`); continue; }
    await writeFile(join(dir, `${ticker}.json`), `${JSON.stringify(report, null, 2)}\n`);
    index.ideas[ticker] = { generatedAt: report.generatedAt, model: report.model };
    written.push(ticker);
  }
  if (written.length) {
    index.schema = 1;
    index.updatedAt = now().toISOString();
    index.ideas = Object.fromEntries(Object.entries(index.ideas).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    await writeFile(join(dir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  }
  return { listed: listed.length, written, skipped };
}

async function main() {
  const origin = (process.env.FRAMEWORK_IDEA_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '');
  const dir = resolve(process.env.FRAMEWORK_IDEA_ARCHIVE_DIR || ARCHIVE_DIR);
  let total = 0;
  // A report saved while this run is writing is picked up by the next pass rather than the next run.
  for (let pass = 1; pass <= PASSES; pass++) {
    const out = await archiveOnce({ origin, dir });
    console.log(`pass ${pass}: ${out.listed} saved in the store, ${out.written.length} archived${out.written.length ? ` (${out.written.join(', ')})` : ''}${out.skipped.length ? `; skipped ${out.skipped.join('; ')}` : ''}`);
    total += out.written.length;
    if (!out.written.length) break;
  }
  console.log(`archived ${total} report(s) this run`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(`archive-framework-ideas: ${err.message}`); process.exit(1); });
}
