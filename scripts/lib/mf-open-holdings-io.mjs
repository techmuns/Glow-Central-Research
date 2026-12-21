// File and network I/O for the open-data mutual fund holdings feed. The pure rules live in
// mf-open-holdings.mjs; this file only reads compressed assets, AmfiBeas's final copy and the
// reviewed fixtures, and downloads release assets that changed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { holdingsCollector, RESOLVE_FROM } from './mf-open-holdings.mjs';

// Streams a .csv.zst through the parser: memory holds the window's rows, never the whole file.
export async function readAsset(file, { from = RESOLVE_FROM } = {}) {
  const collector = holdingsCollector({ from });
  const decoder = new TextDecoder('utf-8');
  await pipeline(fs.createReadStream(file), zlib.createZstdDecompress(), async function* (source) {
    for await (const chunk of source) collector.push(decoder.decode(chunk, { stream: true }));
    collector.push(decoder.decode());
  });
  return collector.end();
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const legacyMonth = value => /^20\d\d-\d\d$/.test(value || '') ? value
  : (m => m ? `20${m[2]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}` : null)(/^([A-Za-z]{3})-(\d{2})$/.exec(value || ''));

// AmfiBeas's final copy (techmuns/AmfiBeas, 26 Nov 2026): every fund-month it published, by slug.
export function readLegacyCopy(root) {
  const dir = path.join(root, 'public/amc-holdings');
  const coverage = JSON.parse(fs.readFileSync(path.join(dir, 'coverage.json')));
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json')));
  const out = new Map();
  for (const c of coverage.amcs) {
    const entry = index.amcs.find(a => a.slug === c.slug) || {};
    const file = path.join(dir, `${c.slug}.json`);
    const snapshot = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
    const buckets = snapshot ? [{ asOfMonth: snapshot.asOfMonth, schemes: snapshot.schemes }, ...(snapshot.history || [])] : [];
    out.set(c.slug, { check: c, entry, buckets: buckets.map(b => ({ month: legacyMonth(b.asOfMonth), schemes: b.schemes || [] })).filter(b => b.month) });
  }
  return { coverage, out };
}

export const readJson = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : fallback;
export function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 1) + '\n');
  fs.renameSync(tmp, file);
}
