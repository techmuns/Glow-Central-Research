#!/usr/bin/env node
// Builds scripts/fixtures/mf-holdings/legacy-amfibeas.json ONCE from AmfiBeas's final copy
// (techmuns/AmfiBeas at 6ad26a1, published 26 Nov 2026) and the open-data holdings files.
//
// It records, per fund house, what the open-data collector needs so the retained store keeps one
// history line per fund and is never counted twice:
//   1. `month`: the last month AmfiBeas stored. The collector adds only months after it, so a month
//      the store already holds is never sent again under another spelling of a fund's name;
//   2. `names`: for AmfiBeas's last two months, the name AmfiBeas filed each open-data fund under,
//      matched on the fund's actual holdings (identical share counts), then on the cleaned name,
//      then on the sheet code, so the first new month compares like with like;
//   3. the second fund count (`recentFundCount`) the collector compares each house against.
// Fund names are public scheme names; nothing private is read or written.
//
//   AMFIBEAS_COPY=/path/to/AmfiBeas OPEN_DATA_DIR=/path/to/assets node scripts/build-mf-legacy-crosswalk.mjs
import fs from 'node:fs';
import path from 'node:path';
import { readAsset, readLegacyCopy, writeJsonAtomic } from './lib/mf-open-holdings-io.mjs';
import { canonical, sheetKey, slugOf, schemeRecord } from './lib/mf-open-holdings.mjs';

const copy = process.env.AMFIBEAS_COPY, dir = process.env.OPEN_DATA_DIR;
if (!copy || !dir) throw Error('AMFIBEAS_COPY and OPEN_DATA_DIR are required');
const revision = process.env.AMFIBEAS_REVISION || null;
const { coverage, out: legacy } = readLegacyCopy(copy);
const result = { source: { repository: 'techmuns/AmfiBeas', revision, publishedAt: coverage.generatedAt, targetMonth: coverage.targetMonth },
  note: 'Per fund house: the last month AmfiBeas stored, the names it filed funds under in its last two months (matched on holdings), and its fund count. Built once by scripts/build-mf-legacy-crosswalk.mjs.',
  amcs: {} };
const qtyKey = h => `${h.isin}|${h.quantity}`;
const openAssets = new Map(fs.readdirSync(dir).filter(f => f.endsWith('.csv.zst')).map(f => [slugOf(f.replace('.csv.zst', '')), path.join(dir, f)]));
const report = [];
const NAME_MONTHS = 2;
for (const [slug, l] of [...legacy].sort()) {
  const name = l.check.name || l.entry.amc || slug;
  const stored = [...new Set(l.buckets.filter(b => b.schemes.length).map(b => b.month))].sort();
  const entry = { name, amfiId: l.entry.amfiId || null, disclosureUrl: l.entry.monthlyDisclosureUrl || null,
    month: stored.at(-1) || l.check.month || null, status: l.check.status, schemeCount: l.check.schemeCount ?? null,
    // The second count of a house's funds: the largest single month among AmfiBeas's last three,
    // counting a fund once however it was spelt (AmfiBeas filed some funds under two spellings).
    recentFundCount: Math.max(0, ...stored.slice(-3)
      .map(m => new Set(l.buckets.filter(b => b.month === m).flatMap(b => b.schemes.map(s => canonical(s.schemeName, name)))).size)),
    recentMonths: stored.slice(-3), names: {}, byCanon: {} };
  result.amcs[slug] = entry;
  const file = openAssets.get(slug);
  if (!file) { report.push({ slug, matched: 0, legacyFunds: 0, open: false }); continue; }
  const { months } = await readAsset(file, { from: '2025-11' });
  const canonVotes = new Map();
  let matched = 0, legacyFunds = 0;
  for (const month of stored.slice(-NAME_MONTHS)) {
    const open = [...(months.get(month)?.values() || [])].map(s => ({ ...s, canon: canonical(s.scheme, name), sk: sheetKey(s.sheet),
      // The lines as the collector writes them (a share printed in two sections is one line).
      keys: new Set(schemeRecord({ ...s, name: s.scheme }, { checkedAt: null, sourceUrl: null }).holdings.filter(h => h.isin && h.quantity > 0).map(qtyKey)) }));
    const held = l.buckets.filter(b => b.month === month).flatMap(b => b.schemes).filter(s => s.schemeName)
      .map(s => ({ name: s.schemeName, canon: canonical(s.schemeName, name), sk: sheetKey(s.schemeCode),
        keys: new Set((s.holdings || []).filter(h => h.isin && Number(h.quantity) > 0).map(qtyKey)) }));
    legacyFunds += held.length;
    if (!open.length) continue;
    // Holdings first: every pair scored by identical (ISIN, share count) lines, best pairs taken first.
    const pairs = [];
    for (const h of held) for (const o of open) {
      if (!h.keys.size || !o.keys.size) continue;
      let shared = 0; for (const k of h.keys) if (o.keys.has(k)) shared++;
      const score = shared / Math.max(h.keys.size, o.keys.size);
      if (score >= 0.5) pairs.push({ h, o, score });
    }
    pairs.sort((a, b) => b.score - a.score);
    const usedH = new Set(), usedO = new Set(), link = (h, o) => { usedH.add(h); usedO.add(o); entry.names[`${month}|${o.scheme}|${o.sheet}`] = h.name; matched++;
      const m = canonVotes.get(o.canon) || new Map(); m.set(h.name, (m.get(h.name) || 0) + 1); canonVotes.set(o.canon, m); };
    for (const { h, o } of pairs) if (!usedH.has(h) && !usedO.has(o)) link(h, o);
    // Then a fund with nothing to compare (no share counts): the same cleaned name, then the same code.
    for (const h of held.filter(h => !usedH.has(h))) { const o = open.find(o => !usedO.has(o) && o.canon === h.canon); if (o) link(h, o); }
    for (const h of held.filter(h => !usedH.has(h) && h.sk)) { const o = open.find(o => !usedO.has(o) && o.sk === h.sk); if (o) link(h, o); }
  }
  // A cleaned name that pointed at two AmfiBeas funds is left out rather than guessed.
  entry.byCanon = Object.fromEntries([...canonVotes].filter(([, m]) => m.size === 1).map(([k, m]) => [k, [...m.keys()][0]]).sort());
  entry.names = Object.fromEntries(Object.entries(entry.names).sort());
  report.push({ slug, matched, legacyFunds, open: true });
}
const target = path.resolve('scripts/fixtures/mf-holdings/legacy-amfibeas.json');
writeJsonAtomic(target, JSON.stringify(result) + '\n');
console.log(JSON.stringify({ written: path.relative(process.cwd(), target), bytes: fs.statSync(target).size, amcs: report.length,
  matchedFunds: report.reduce((s, r) => s + r.matched, 0), legacyFunds: report.reduce((s, r) => s + r.legacyFunds, 0) }));
for (const r of report.filter(r => r.open && r.matched < r.legacyFunds)) console.log(`  ${r.slug}: ${r.matched}/${r.legacyFunds} AmfiBeas fund-months matched in its last two months`);
for (const r of report.filter(r => !r.open)) console.log(`  ${r.slug}: not in the open data (kept as stored)`);
