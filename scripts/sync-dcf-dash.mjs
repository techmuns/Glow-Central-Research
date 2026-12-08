#!/usr/bin/env node
// E1 — copy the desk's DCF dashboard (ceekay-munshot/dcfdash, a public repository refreshed weekly)
// into public/data/dcf-dash.json, the file the Framework's "DCF dashboard" columns and chips read.
// No credential: the repository is public. A failed read or an implausibly small answer keeps the
// copy already committed (exit 1, so the run shows red) rather than replacing it with less.
import { readFile, writeFile } from 'node:fs/promises';
import { DCF_DASH_SOURCE_URL, normaliseDcfDash } from './lib/dcf-dash.mjs';

const OUT = new URL('../public/data/dcf-dash.json', import.meta.url);
const MIN_COMPANIES = 500;

async function main() {
  const res = await fetch(process.env.DCF_DASH_URL || DCF_DASH_SOURCE_URL, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`DCF dashboard index answered HTTP ${res.status}`);
  const next = normaliseDcfDash(await res.json());
  let held = null;
  try { held = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first sync */ }
  if (next.count < MIN_COMPANIES || (held?.count && next.count < held.count * 0.5)) {
    throw new Error(`DCF dashboard index has ${next.count} usable companies (held ${held?.count ?? 0}); keeping the held copy`);
  }
  if (held && held.sourceGeneratedAt === next.sourceGeneratedAt && JSON.stringify(held.companies) === JSON.stringify(next.companies)) {
    console.log(`DCF dashboard unchanged (built ${next.sourceGeneratedAt}); nothing to write.`);
    return;
  }
  await writeFile(OUT, `${JSON.stringify(next)}\n`);
  console.log(`DCF dashboard: ${next.count} companies (built ${next.sourceGeneratedAt}; ${next.negativeFair} with a negative fair value and ${next.skipped} unusable rows left out).`);
}

main().catch((error) => { console.error(`sync-dcf-dash: ${error.message}`); process.exit(1); });
