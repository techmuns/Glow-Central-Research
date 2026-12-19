#!/usr/bin/env node
// Local representation migration only. No collection, timestamp updates or article filtering.
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { readNewsJson, writeNewsJson } from './lib/news-json-storage.mjs';
import { JSON_SHARD_BYTES, JSON_ASSET_LIMIT } from '../public/js/core/json-shards.js';

// A MUNSHOT LAUNCHER COPY HOLDS ONLY PART OF MAIN (19 December 2026). The launcher checks out the
// files a job needs, names the rest in GLOW_SPARSE_MISSING_FILE, and its read guard fails any read of
// those. The checks below then run on what git knows instead of on a folder walk, which in such a copy
// would quietly see a fraction of the site: the file count is every file main tracks under public/
// plus any new one, and every file on disk under public/ (which includes all this run can have
// changed) is measured and its shards verified. A file left out is main's own copy, unchanged by this
// run and measured by the run that wrote it. Outside the launcher nothing here changes.
export function sparseCheckout(dir) {
  if (!process.env.GLOW_SPARSE_MISSING_FILE) return null;
  const git = (args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', maxBuffer: 256 << 20 });
  const root = git(['rev-parse', '--show-toplevel']).trim();
  const scope = relative(root, resolve(dir)).split(sep).join('/') || '.';
  const present = [], leftOut = [];
  for (const line of git(['-C', root, 'ls-files', '-t', '-z', '--', scope]).split('\0').filter(Boolean)) {
    const file = line.slice(2);
    if (line.startsWith('S ')) leftOut.push(file);
    else if (existsSync(join(root, file))) present.push(file);
  }
  for (const file of git(['-C', root, 'ls-files', '-z', '--others', '--exclude-standard', '--', scope]).split('\0').filter(Boolean)) present.push(file);
  const within = (file) => relative(resolve(dir), join(root, file)).split(sep).join('/');
  return { root, present: present.map(within), leftOut: leftOut.map(within) };
}

export function partitionNewsData(dataDir, { write = false } = {}) {
  const paths = ['news.json', 'tradingview-news/latest.json', 'market-news.json'];
  const families = ['company-news', 'tradingview-news', 'market-news'];
  const sparse = sparseCheckout(dataDir);
  if (sparse) {
    // Only the files this copy holds can have changed; the others are left as main has them.
    const held = new Set(sparse.present);
    for (let i = paths.length - 1; i >= 0; i--) if (!held.has(paths[i])) paths.splice(i, 1);
    for (const file of sparse.present) {
      const [family, name, extra] = file.split('/');
      if (!extra && families.includes(family) && /^(\d{4}-\d{2}|undated)\.json$/.test(name || '')) paths.push(file);
    }
  } else for (const family of families) {
    try { for (const name of readdirSync(join(dataDir, family))) {
      if (/^(\d{4}-\d{2}|undated)\.json$/.test(name)) paths.push(`${family}/${name}`);
    } } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const reports = [];
  for (const relative of paths) {
    const path = join(dataDir, relative);
    let bytes;
    try { bytes = statSync(path).size; } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (bytes <= JSON_SHARD_BYTES) continue;
    const before = readNewsJson(path);
    if (write) {
      writeNewsJson(path, before);
      if (!isDeepStrictEqual(readNewsJson(path), before)) throw Error(`Record preservation failed: ${relative}`);
    }
    reports.push({ file: relative, bytesBefore: bytes, bytesAfter: statSync(path).size,
      rows: Object.values(before.byTicker || {}).reduce((n, rows) => n + rows.length, 0) || before.articles?.length || 0,
      verified: write });
  }
  return reports;
}

export function verifyAssetSizes(publicDir) {
  publicDir = resolve(publicDir);
  let files = 0, bytes = 0, largestBytes = 0;
  let largestFile = null;
  const measure = (path, name, dir) => {
    files++;
    const size = statSync(path).size;
    bytes += size;
    if (size > largestBytes) { largestBytes = size; largestFile = path.slice(publicDir.length + 1); }
    if (size > JSON_ASSET_LIMIT) throw Error(`Static asset exceeds 25 MiB: ${path}`);
    if (name.endsWith('.json') && !dir.endsWith('.parts')) {
      const raw = JSON.parse(readFileSync(path, 'utf8'));
      if (raw?._jsonShards) readNewsJson(path, null, { verifyIndexes: true }); // missing/corrupt parts fail the build too
    }
  };
  const sparse = sparseCheckout(publicDir);
  if (sparse) {
    for (const file of sparse.present) measure(join(publicDir, file), file.split('/').pop(), join(publicDir, file, '..'));
    files += sparse.leftOut.length;
  } else walk(publicDir);
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) measure(path, entry.name, dir);
    }
  }
  if (files > 20000) throw Error('Static assets exceed the configured free-plan file budget');
  return { files, bytes, largestFile, largestBytes, fileBudget: 20000,
    remainingFiles: 20000 - files, usedPercent: Math.round(files / 20000 * 10000) / 100,
    warnings: files >= 16000 ? ['Static assets reached 80% of the conservative 20,000-file budget. Plan migration or a verified plan upgrade; do not delete history automatically.'] : [],
    ...(sparse ? { sparse: { measured: sparse.present.length, countedFromGit: sparse.leftOut.length } } : {}), ok: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
  console.log(JSON.stringify(partitionNewsData(join(publicDir, 'data'), { write: process.argv.includes('--write') })));
  console.log(JSON.stringify(verifyAssetSizes(publicDir)));
}
