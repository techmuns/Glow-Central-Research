#!/usr/bin/env node
// SECTOR NEWS FOR THE PRIVATE MARKET (GLOW-OWNED, B5) → public/data/private-sector-news.json
//
// The client: "company is easy … what about sector — anything that's happening in the sector." For
// each private-market sector, the newest headlines in the committed market-news capture that carry one
// of that sector's reviewed words (public/js/data/private-sector-terms.js). Done here, once per news
// capture, because the archive is far too large for the browser. Nothing is fetched.
//
// A headline in a sector is a TOPIC reading on the headline's words: not a verified event, not about
// any one company, and never a direction. Stock-market chatter is left out (see MARKET_CHATTER).
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEverything } from './lib/news-store.mjs';
import { sectorsOfHeadline, SECTOR_TERMS } from '../public/js/data/private-sector-terms.js';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = process.env.PRIVATE_SECTOR_NEWS_OUT || resolve(ROOT, 'public/data/private-sector-news.json');
const DAYS = Number(process.env.PRIVATE_SECTOR_NEWS_DAYS || 30);
const KEEP = Number(process.env.PRIVATE_SECTOR_NEWS_KEEP || 30);

const { head, all } = loadEverything();
const now = Date.now(), floor = now - DAYS * 86400000;
const bySector = new Map(Object.keys(SECTOR_TERMS).map((s) => [s, { count: 0, items: [] }]));
const seenTitle = new Map(Object.keys(SECTOR_TERMS).map((s) => [s, new Set()]));
const stamp = (a) => a.publishedAt || a.firstSeenAt || '';

for (const article of [...all.values()].sort((a, b) => stamp(b).localeCompare(stamp(a)))) {
  const t = Date.parse(stamp(article));
  if (!Number.isFinite(t) || t < floor || t > now + 600000) continue;
  const title = String(article.title || '').trim();
  for (const { sector, term } of sectorsOfHeadline(title)) {
    // The same story syndicated under one headline is one item.
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seenTitle.get(sector).has(key)) continue;
    seenTitle.get(sector).add(key);
    const bucket = bySector.get(sector);
    bucket.count += 1;
    if (bucket.items.length < KEEP) {
      bucket.items.push({ id: String(article.id || article.url || key), title: title.slice(0, 300), url: article.url || null,
        publisher: article.publisher || article.source || null, at: article.publishedAt || null,
        firstSeenAt: article.firstSeenAt || null, term });
    }
  }
}

const out = {
  _provenance: 'Headlines from the committed market-news capture that carry one of a private-market sector’s reviewed words (public/js/data/private-sector-terms.js), matched in the headline only; stock-market chatter left out. A topic reading on the headline, not a verified event and not about any one company. Built by scripts/build-private-sector-news.mjs; read by the Private Market tab.',
  version: 1,
  newsCapturedAt: head.capturedAt || null,
  windowDays: DAYS,
  keepPerSector: KEEP,
  sectors: Object.fromEntries(bySector),
};
const content = (value) => JSON.stringify({ ...value, generatedAt: undefined });
const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const total = [...bySector.values()].reduce((n, b) => n + b.count, 0);
if (previous && content(previous) === content(out)) {
  console.log(`private-sector-news.json unchanged: ${total} sector headline(s) across ${bySector.size} sectors`);
} else {
  writeFileSync(`${OUT}.tmp`, `${JSON.stringify({ ...out, generatedAt: new Date(now).toISOString() }, null, 1)}\n`);
  renameSync(`${OUT}.tmp`, OUT);
  console.log(`private-sector-news.json: ${total} sector headline(s) across ${bySector.size} sectors, last ${DAYS} days → ${OUT}`);
}
