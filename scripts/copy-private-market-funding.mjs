#!/usr/bin/env node
// GLOW-OWNED. Copies the Inc42 "Funding Galore" capture that Sattva publishes as a public GitHub release
// (the shared public funding release, tag private-market-news-data; see lib/private-market-release.mjs) into public/data/private-market-news.json.
//
// Glow never scrapes Inc42 itself (docs/PRIVATE-MARKETS-INTELLIGENCE.md): Sattva's job reads the source,
// and this copy job only reads Sattva's published, hash-checked capture. Until this job existed nothing
// in Glow refreshed the file, so the Inc42 table stood at 21 October 2026 while Sattva's moved on.
//
// Rules: the download is size-capped and checked against the SHA-256 in its asset name (the shared
// transport does both); the capture must pass validateCapture; only a NEWER capture is written; a
// capture still mid-walk (the reservation phase) is not copied, because its completion is not yet
// confirmed; and a capture with fewer retained deals than the one on disk is refused rather than
// written, because the source retains history and a shrink means something went wrong upstream.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { privateMarketRelease } from './lib/private-market-release.mjs';
import { validateCapture, RESERVATION_ERROR } from './lib/private-market-news.mjs';

export const FUNDING_FILE = 'public/data/private-market-news.json';
const at = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };

export async function copyFunding({
  transport = privateMarketRelease(),
  read = () => JSON.parse(fs.readFileSync(FUNDING_FILE, 'utf8')),
  write = (value) => fs.writeFileSync(FUNDING_FILE, JSON.stringify(value)),
} = {}) {
  const current = validateCapture(read());
  const latest = await transport.latest();
  if (!latest) return { status: 'no-release', current: current.generatedAt };
  const next = await transport.download(latest);
  if (next.error === RESERVATION_ERROR) return { status: 'walk-in-progress', current: current.generatedAt, release: next.generatedAt };
  if (at(next.generatedAt) <= at(current.generatedAt)) return { status: 'unchanged', current: current.generatedAt, release: next.generatedAt };
  if (next.deals.length < current.deals.length) throw Error(`Refusing a smaller funding capture: ${next.deals.length} deals against ${current.deals.length} on disk`);
  write(next);
  return { status: 'copied', from: current.generatedAt, to: next.generatedAt, deals: next.deals.length, added: next.deals.length - current.deals.length,
    sourceCheckedAt: next.sourceCheckedAt, error: next.error || null };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const result = await copyFunding();
  console.log(JSON.stringify(result));
}
