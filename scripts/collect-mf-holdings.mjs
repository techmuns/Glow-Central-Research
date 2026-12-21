#!/usr/bin/env node
// OUR MUTUAL FUND HOLDINGS COLLECTOR (20 Dec 2026), in place of techmuns/AmfiBeas.
//
// Writes the feed loadSharedHoldings reads — <MF_HOLDINGS_PATH>/public/amc-holdings/
// {coverage.json,index.json,<slug>.json} — from the open data of captn3m0/india-mutual-funds-info
// (MIT, Copyright Abhay Rana): its "holdings" release carries one <amc>.csv.zst per fund house.
// A plain Node 22 script with no dependencies, so it can run on GitHub Actions or on a 4 GB
// Munshot runner unchanged.
//
//   MF_HOLDINGS_PATH   feed root to write (required)
//   MF_HOLDINGS_CACHE  downloaded assets and state between runs (default .cache/mf-holdings)
//   MF_HOLDINGS_MODE   missing (default): download only fund houses not yet at the target month
//                      full: download every asset that changed — the monthly re-read for
//                      files a fund house replaced
//                      shares: read nothing new; rebuild from the cached files so the run can
//                      refresh company share counts (the 1st of the month)
//   MF_HOLDINGS_ASSETS_DIR / MF_HOLDINGS_MANIFEST_DIR  read local copies instead (offline runs)
//   MF_HOLDINGS_DROPS  a folder where a person drops a fund house's own file (default
//                      data-drops/mutual-funds): <slug>/<YYYY-MM>/<file>.xlsx, the house's monthly
//                      portfolio workbook exactly as it publishes it (scripts/lib/mf-amc-workbook.mjs
//                      reads it), or <file>.csv in the open data's 15-column layout — for houses whose
//                      terms forbid programs (Jio BlackRock, Bandhan, and every gap house checked on
//                      21 Dec 2026). An old-format .xls is named as unread: save it as .xlsx first.
//   MF_HOLDINGS_DROPS_RELEASE / MF_HOLDINGS_DROPS_TOKEN  on GitHub, "<owner>/<repo>@<tag>" of a
//                      PRIVATE repository's release and its read-only key; this public repository,
//                      or any public one, is refused (a release here would republish the file).
//
// Rules (owner, 20 Dec 2026): nothing stored is deleted or replaced; a house whose newest month
// fails a check is held at its last good month with the date and the reason; raw files are never
// committed; no private portfolio names are read or written.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { buildAmc, feedFiles, OPEN_DATA, RESOLVE_FROM, slugOf, csvParser, holdingsCollector } from './lib/mf-open-holdings.mjs';
import { readAsset, readJson, writeJsonAtomic } from './lib/mf-open-holdings-io.mjs';
import { workbookRows, rowsCsv } from './lib/mf-amc-workbook.mjs';
import { targetMonth } from '../worker/mutual-funds-model.mjs';

const RELEASE_API = `https://api.github.com/repos/${OPEN_DATA.repository}/releases/tags/${OPEN_DATA.release}`;
const MANIFEST_URL = asset => `https://raw.githubusercontent.com/${OPEN_DATA.repository}/main/portfolio/manifest/${asset}.csv`;
const ALLOWED_HOSTS = new Set(['api.github.com', 'github.com', 'raw.githubusercontent.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const MAX_ASSET_BYTES = 512 * 1024 * 1024;
const USER_AGENT = 'GlowResearch-MFHoldings/1.0 (+https://github.com/techmuns/Glow-Central-Research)';

function guardUrl(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname)) throw Error(`Refusing to fetch ${u.hostname}`);
  return u;
}
async function get(fetcher, url, { token, accept = 'application/json', timeoutMs = 60000 } = {}) {
  const headers = { 'user-agent': USER_AGENT, accept };
  if (token && new URL(url).hostname === 'api.github.com') headers.authorization = `Bearer ${token}`;
  const res = await fetcher(guardUrl(url), { headers, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
  if (res.url) guardUrl(res.url);
  if (!res.ok) { await res.body?.cancel(); throw Object.assign(Error(`${url} answered ${res.status}`), { status: res.status }); }
  return res;
}

export async function listRelease({ fetcher = fetch, token = null } = {}) {
  const body = await (await get(fetcher, RELEASE_API, { token })).json();
  const assets = (body.assets || []).filter(a => /^[a-z0-9]+\.csv\.zst$/.test(a.name) && Number.isSafeInteger(a.size) && a.size > 0 && a.size <= MAX_ASSET_BYTES);
  if (!assets.length) throw Error('Open-data release lists no holdings files');
  return assets.map(a => ({ name: a.name, asset: a.name.replace('.csv.zst', ''), size: a.size, updatedAt: a.updated_at || null,
    digest: /^sha256:[a-f0-9]{64}$/.test(a.digest || '') ? a.digest.slice(7) : null, url: a.browser_download_url }));
}
const versionOf = a => a.digest || `${a.size}|${a.updatedAt}`;

async function download(fetcher, asset, file) {
  const res = await get(fetcher, asset.url, { accept: 'application/octet-stream', timeoutMs: 15 * 60000 });
  const tmp = `${file}.part`, hash = createHash('sha256');
  let bytes = 0;
  await pipeline(Readable.fromWeb(res.body), async function* (src) { for await (const c of src) { bytes += c.length; if (bytes > MAX_ASSET_BYTES) throw Error(`${asset.name} is too large`); hash.update(c); yield c; } }, fs.createWriteStream(tmp));
  const digest = hash.digest('hex');
  if (asset.digest && digest !== asset.digest) { fs.rmSync(tmp, { force: true }); throw Error(`${asset.name} checksum mismatch`); }
  if (bytes !== asset.size) { fs.rmSync(tmp, { force: true }); throw Error(`${asset.name} size mismatch`); }
  fs.renameSync(tmp, file);
  return digest;
}

// The open data's own manifest names each month's source file at the fund house: that is the
// disclosure a row links to.
function manifestUrls(text) {
  const out = {}; let header = null;
  const p = csvParser(r => { if (!header) { header = r; return; } const o = Object.fromEntries(header.map((k, i) => [k, r[i]])); if (/^20\d\d-\d\d$/.test(o.period) && /^https:\/\//.test(o.url || '') && !out[o.period]) out[o.period] = o.url; });
  p.push(text); p.end();
  return out;
}

// Splits and bonuses on record (public/data/corporate-actions.json), by ISIN: a share-count jump
// with one in its window is explained.
export function corporateActions(root = '.') {
  const actions = readJson(path.join(root, 'public/data/corporate-actions.json'), { rows: [] });
  const deals = readJson(path.join(root, 'public/data/exchange-deals.json'), {});
  const byBse = deals.securityMap || {}, byTicker = {};
  for (const r of Object.values(byBse)) if (r?.ticker && r?.isin) byTicker[r.ticker] = r.isin;
  const dates = new Map();
  for (const r of actions.rows || []) {
    if (!['split', 'bonus'].includes(r.actionType) || !/^\d{4}-\d{2}-\d{2}$/.test(r.exDate || '')) continue;
    const bse = /^screener:(\d{6})\|/.exec(r.id || '')?.[1] || r.bseCode || null;
    const isin = r.isin || (bse && byBse[bse]?.isin) || (r.ticker && byTicker[r.ticker]) || null;
    if (!isin) continue;
    // By issuer (the ISIN's first seven characters): a bonus or a face-value change often comes
    // with a new serial number, so the fund file and the action can carry different ISINs.
    const issuer = isin.slice(0, 7);
    (dates.get(issuer) || dates.set(issuer, []).get(issuer)).push(r.exDate);
  }
  return (isin, from, to) => (dates.get(String(isin).slice(0, 7)) || []).some(d => (!from || d > from) && (!to || d <= to));
}
// A fund that has matured by the month carries its date in its name ("… Series XII – Jan 2026",
// "Nifty SDL Apr 2027 Index Fund").
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function maturedBy(name, month) {
  const end = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10);
  for (const m of String(name).matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s'’-]*(20\d\d|\d\d)\b/gi)) {
    const year = m[2].length === 2 ? 2000 + +m[2] : +m[2], mon = MON.indexOf(m[1].toLowerCase());
    if (new Date(Date.UTC(year, mon + 1, 0)).toISOString().slice(0, 10) <= end) return true;
  }
  for (const m of String(name).matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d\d)\b/g)) {
    const d = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (d <= end) return true;
  }
  return false;
}

// A dropped file for one house and month: the house's own workbook (.xlsx), or a CSV in the open
// data's 15-column layout. Rows the reader cannot parse are counted against the folder's month
// (Codex review on #1711), and so is a scheme sheet the workbook reader refuses, so a dropped month
// with a lost row or fund is held back rather than published as complete without it. A file no
// reader can open is named in `files`, so a drop that changed nothing says why.
export async function readDrops(dir) {
  const out = new Map(), unread = new Map(), refusals = new Map(), files = [];
  if (!dir || !fs.existsSync(dir)) return { drops: out, unread, refused: refusals, files };
  const add = (map, slug, month, n) => { const u = map.get(slug) || map.set(slug, new Map()).get(slug); u.set(month, (u.get(month) || 0) + n); };
  const lose = (slug, month, n) => add(unread, slug, month, n);
  for (const slug of fs.readdirSync(dir).filter(s => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s))) {
    if (!fs.statSync(path.join(dir, slug)).isDirectory()) continue;
    for (const month of fs.readdirSync(path.join(dir, slug)).filter(m => /^20\d\d-\d\d$/.test(m)).sort()) {
      for (const f of fs.readdirSync(path.join(dir, slug, month)).sort()) {
        const file = path.join(dir, slug, month, f), note = { slug, month, file: f };
        let text = null, refused = [];
        if (/\.csv$/i.test(f)) text = fs.readFileSync(file, 'utf8');
        else if (/\.xlsx$/i.test(f)) {
          try {
            const read = workbookRows(fs.readFileSync(file), { amc: slug, month, file: f });
            text = rowsCsv(read.rows); refused = read.refused;
            Object.assign(note, { schemes: read.schemes.length, refused, shifted: read.schemes.filter(x => x.columnShift).map(x => `${x.sheet} (${x.columnShift > 0 ? '+' : ''}${x.columnShift})`) });
            if (!read.schemes.length) refused = [{ reason: 'no scheme sheet found (a sheet needs ISIN, name, market value and % to net assets columns)' }];
          } catch (error) { refused = [{ reason: `the workbook could not be read: ${error.message}` }]; }
        } else if (/\.xls$/i.test(f)) refused = [{ reason: 'an old-format .xls: open it and save it as .xlsx, then drop it again' }];
        else continue;
        // A refused sheet or file holds its month back, by name, in coverage (Codex review on #1715).
        if (refused.length) { note.refused = refused; add(refusals, slug, month, refused.length); }
        files.push(note);
        if (text === null) continue;
        // Each dropped file carries its own header and only its own month is taken from it.
        const one = holdingsCollector({ from: RESOLVE_FROM });
        one.push(text);
        const read = one.end(), schemes = read.months.get(month);
        if (schemes) out.set(slug, merge(out.get(slug), month, schemes));
        // A row whose month cannot be read, in a file filed under one month, is that month's.
        const lost = (read.badByMonth.get(month) || 0) + read.unplacedRows;
        if (lost) lose(slug, month, lost);
      }
    }
  }
  return { drops: out, unread, refused: refusals, files };
}
// On GitHub the drop folder is a release on a PRIVATE repository (MF_HOLDINGS_DROPS_RELEASE,
// "<owner>/<repo>@<tag>"), read with its own read-only key (MF_HOLDINGS_DROPS_TOKEN). A release on
// this public repository could be downloaded by anyone, so a dropped file would be republished:
// this repository, a public one, or one the key cannot see is refused and nothing is read. A person
// attaches "<slug>--<YYYY-MM>--<name>.xlsx" (or .csv) to the release in the browser. Nothing dropped
// is committed, and the files are deleted with the run's temporary folder.
export async function fetchDrops({ release, dir, fetcher = fetch, token = null, self = null }) {
  const m = /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([A-Za-z0-9_.-]+)$/.exec(release || '');
  if (!m) return { files: 0, reason: 'not-configured' };
  if (self && m[1].toLowerCase() === String(self).toLowerCase()) return { files: 0, reason: 'refused-public', detail: 'the drops release may not be on this public repository' };
  if (!token) return { files: 0, reason: 'no-token' };
  let repo;
  try { repo = await (await get(fetcher, `https://api.github.com/repos/${m[1]}`, { token })).json(); }
  catch (error) { return { files: 0, reason: error.status === 404 ? 'no-access' : 'unavailable' }; }
  if (repo.private !== true) return { files: 0, reason: 'refused-public', detail: `${m[1]} is not private` };
  let body;
  try { body = await (await get(fetcher, `https://api.github.com/repos/${m[1]}/releases/tags/${m[2]}`, { token })).json(); }
  catch (error) { return { files: 0, reason: error.status === 404 ? 'no-drops' : 'unavailable' }; }
  let files = 0;
  for (const a of body.assets || []) {
    const n = /^([a-z0-9]+(?:-[a-z0-9]+)*)--(20\d\d-\d\d)--([A-Za-z0-9_.-]+\.(?:csv|xlsx|xls))$/i.exec(a.name || '');
    if (!n || !Number.isSafeInteger(a.id) || !(a.size > 0 && a.size <= 64 * 1024 * 1024)) continue;
    const target = path.join(dir, n[1], n[2], n[3]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // A private release's file comes through the API with the key; the key goes to api.github.com only.
    const res = await get(fetcher, `https://api.github.com/repos/${m[1]}/releases/assets/${a.id}`, { token, accept: 'application/octet-stream' });
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    files++;
  }
  return { files, reason: 'read' };
}
// Keeps one house's written snapshot as bytes and drops its parsed months, so memory holds one
// fund house's rows at a time (the job stays well inside 4 GB).
function compact(b) {
  if (!b.snapshot) return { slug: b.slug, check: b.check, snapshot: null };
  const body = Buffer.from(JSON.stringify(b.snapshot));
  return { slug: b.slug, check: b.check, body, holdings: b.snapshot.schemes.reduce((n, x) => n + x.holdings.length, 0) };
}
function merge(map = new Map(), month, schemes) { const m = map.get(month) || new Map(); for (const [k, v] of schemes) m.set(k, v); map.set(month, m); return map; }

export async function collect({ env = process.env, fetcher = fetch, now = Date.now(), root = '.' } = {}) {
  const out = env.MF_HOLDINGS_PATH; if (!out) throw Error('MF_HOLDINGS_PATH is required');
  const cache = path.resolve(env.MF_HOLDINGS_CACHE || '.cache/mf-holdings'), assetsDir = path.join(cache, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  // `shares` (the 1st of the month): read nothing new from the open data. The feed is rebuilt
  // from the files this cache already holds, every house keeps its last real check, and the run
  // exists only so company share counts are refreshed between the 26th and the 5th (they expire
  // after seven days; the holdings themselves are read only from the 5th to the 26th).
  const mode = ['full', 'shares'].includes(env.MF_HOLDINGS_MODE) ? env.MF_HOLDINGS_MODE : 'missing';
  const readsSource = mode !== 'shares';
  const target = targetMonth(now), at = new Date(now).toISOString();
  const state = readJson(path.join(cache, 'state.json'), { assets: {}, checks: {}, manifests: {} });
  const legacy = readJson(path.join(root, 'scripts/fixtures/mf-holdings/legacy-amfibeas.json'), { amcs: {} });
  const exceptions = readJson(path.join(root, 'scripts/fixtures/mf-holdings/exceptions.json'), {});
  const actions = corporateActions(root);

  // 1. Which files exist, and which changed.
  let assets, directory, listFailure = null;
  // The record and the files are cached separately, so a record can name a newer file than the
  // one on disk. A file counts as held only when its size is the size the record downloaded.
  const held = a => { try { const size = fs.statSync(path.join(assetsDir, a.file)).size; return !a.size || size === a.size; } catch { return false; } };
  const cached = () => Object.values(state.assets || {}).filter(held);
  if (!readsSource) {
    assets = cached();
    if (!assets.length) throw Error('Nothing cached to rebuild from: the share-count run reads no open data');
    // A file older than its record would be shown under the record's newer check time. Refuse
    // rather than guess: the next daily run downloads it again.
    const stale = Object.values(state.assets || {}).filter(a => a.file && !held(a)).map(a => a.asset);
    if (stale.length) throw Error(`Cached files do not match the collector's record (${stale.join(', ')}); the share-count run reads no open data, so it stops here`);
    // The release list's last real reading stands; it was not asked again.
    directory = state.directory ? { ...state.directory, records: assets.map(a => ({ id: a.asset, name: legacy.amcs[slugOf(a.asset)]?.name || a.asset, url: a.url || null })) }
      : { status: 'unavailable', reason: 'not-read-this-run', checkedAt: null, source: `${OPEN_DATA.url}/releases/tag/${OPEN_DATA.release}`, records: assets.map(a => ({ id: a.asset, name: legacy.amcs[slugOf(a.asset)]?.name || a.asset })) };
  } else if (env.MF_HOLDINGS_ASSETS_DIR) {
    assets = fs.readdirSync(env.MF_HOLDINGS_ASSETS_DIR).filter(f => /^[a-z0-9]+\.csv\.zst$/.test(f)).sort().map(f => {
      const file = path.join(env.MF_HOLDINGS_ASSETS_DIR, f), size = fs.statSync(file).size;
      return { name: f, asset: f.replace('.csv.zst', ''), size, updatedAt: null, digest: null, url: null, local: file };
    });
    directory = { status: 'ok', checkedAt: at, source: 'local copy of the open-data release', records: assets.map(a => ({ id: a.asset, name: legacy.amcs[slugOf(a.asset)]?.name || a.asset })) };
  } else {
    try {
      assets = await listRelease({ fetcher, token: env.GITHUB_TOKEN || null });
      directory = { status: 'ok', checkedAt: at, source: `${OPEN_DATA.url}/releases/tag/${OPEN_DATA.release}`, records: assets.map(a => ({ id: a.asset, name: legacy.amcs[slugOf(a.asset)]?.name || a.asset, url: a.url })) };
      // The open data refreshes daily. A release nobody has updated for ten days is a stopped
      // source, which is what happened to AmfiBeas — say so rather than read it as current.
      const newest = Math.max(...assets.map(a => Date.parse(a.updatedAt) || 0));
      if (newest && now - newest > 10 * 86400000) Object.assign(directory, { status: 'stale', reason: 'open-data-not-refreshed', newestFileAt: new Date(newest).toISOString() });
      const { records: _records, ...reading } = directory;
      state.directory = reading;
    } catch (error) {
      // The list could not be read: keep building from the files this cache holds, and say so.
      assets = cached();
      if (!assets.length) throw Error(`Open-data release unavailable and nothing cached: ${error.message}`);
      listFailure = error.status ? `http-${error.status}` : 'network';
      directory = { status: 'unavailable', checkedAt: at, lastAttemptAt: at, reason: listFailure, source: `${OPEN_DATA.url}/releases/tag/${OPEN_DATA.release}`, records: assets.map(a => ({ id: a.asset, name: legacy.amcs[slugOf(a.asset)]?.name || a.asset })) };
    }
  }
  const settled = slug => { const c = state.checks?.[slug]; return c && c.status === 'ok' && c.month === target && !c.heldBack; };
  const report = { checkedAt: at, mode, target, assets: [] };
  const built = [], openData = new Map();
  for (const a of assets) {
    const slug = slugOf(a.asset), file = a.local || path.join(assetsDir, a.name), prior = state.assets?.[a.name];
    const changed = !a.local && (!prior || prior.version !== versionOf(a) || !held(prior));
    const wanted = !held(prior) || mode === 'full' || !settled(slug);
    let downloaded = false, failed = false;
    if (readsSource && changed && wanted && a.url) {
      try { const digest = await download(fetcher, a, file); state.assets[a.name] = { ...a, file: a.name, version: versionOf(a), sha256: digest, downloadedAt: at }; downloaded = true; }
      catch (error) { failed = true; report.assets.push({ asset: a.asset, error: error.message }); if (!fs.existsSync(file)) continue; }
    }
    if (!fs.existsSync(file)) continue;
    // The source counts as checked now only when this run read the file or confirmed it unchanged
    // against the release list; a skipped or failed download keeps the last real check.
    const confirmed = readsSource && (a.local || downloaded || (directory.status === 'ok' && !changed));
    const checkedAt = confirmed ? at : (state.checks?.[slug]?.checkedAt || state.checks?.[slug]?.partialCheckedAt || state.assets?.[a.name]?.downloadedAt || null);
    const pendingReplacement = (changed && !wanted && !failed) || (!readsSource && !!state.checks?.[slug]?.replacedFilePending);
    // The month-by-month source file at the fund house, from the open data's manifest.
    let urls = state.manifests?.[a.asset] || null;
    if (readsSource && (downloaded || !urls)) {
      try {
        const text = env.MF_HOLDINGS_MANIFEST_DIR ? fs.readFileSync(path.join(env.MF_HOLDINGS_MANIFEST_DIR, `${a.asset}.csv`), 'utf8')
          : await (await get(fetcher, MANIFEST_URL(a.asset), { accept: 'text/csv' })).text();
        urls = manifestUrls(text); (state.manifests ||= {})[a.asset] = urls;
      } catch { urls = urls || {}; }
    }
    const { months, badRows, badByMonth, unplacedRows } = await readAsset(file);
    const l = legacy.amcs?.[slug] || null;
    const amcName = l?.name || a.asset;
    // A changed file that could not be downloaded: the cached copy is still shown, the failed
    // attempt is named on the house's row, and the run fails at the end so recovery tries again.
    const downloadFailed = failed || (!readsSource && !!state.checks?.[slug]?.downloadFailed);
    const options = { asset: a.asset, slug, amcName, legacy: l, exceptions, target, now,
      matured: maturedBy, actions,
      expected: l?.recentFundCount ? { count: l.recentFundCount, months: l.recentMonths, source: 'AmfiBeas final copy (26 Nov 2026): funds read in its last three months' } : null,
      sourceUrlFor: m => urls?.[m] || null, disclosureUrl: l?.disclosureUrl || null,
      checkedAt: checkedAt || at, pendingReplacement, downloadFailed, attemptedAt: readsSource ? null : state.checks?.[slug]?.lastAttemptAt || null,
      unread: badRows ? { byMonth: badByMonth, unplaced: unplacedRows } : null };
    openData.set(slug, { file, options, checkedAt });
    const b = buildAmc({ ...options, months });
    if (!checkedAt) b.check.checkedAt = b.check.lastCompleteCheckedAt = null;
    if (badRows) b.check.unreadRows = badRows;
    built.push(compact(b));
    report.assets.push({ asset: a.asset, slug, downloaded, month: b.check.month, status: b.check.status, reason: b.check.reason, schemes: b.check.schemeCount,
      secondSource: b.check.secondSource || null, heldBack: b.check.heldBack || null, skippedMonths: b.check.skippedMonths || [] });
  }
  // 2. Drops: a house's own file, placed by a person. The drop and the open data are merged by
  // month, the drop winning only for the months it carries, so a December drop never hides a
  // November the open data holds (Codex review on #1711).
  const dropDir = path.resolve(env.MF_HOLDINGS_DROPS || 'data-drops/mutual-funds');
  if (env.MF_HOLDINGS_DROPS_RELEASE) {
    report.drops = await fetchDrops({ release: env.MF_HOLDINGS_DROPS_RELEASE, dir: dropDir, fetcher, token: env.MF_HOLDINGS_DROPS_TOKEN || null, self: env.GITHUB_REPOSITORY || null });
    const why = { 'no-token': 'MF_DROPS_TOKEN is not set, so the private drops release was not read', 'no-access': 'the drops key cannot see the drops repository (or it does not exist)', 'refused-public': `refused: ${report.drops.detail}`, unavailable: 'the drops release could not be read this run', 'no-drops': 'the drops repository has no mf-holdings-drops release yet' }[report.drops.reason];
    console.log(`Drops: ${report.drops.reason === 'read' ? `${report.drops.files} file(s) read from the private release` : why || report.drops.reason}.`);
    if (report.drops.reason === 'refused-public') console.log(`${env.GITHUB_ACTIONS === 'true' ? '::error::' : ''}Drops ${why}; nothing was read.`);
  }
  const { drops, unread: dropUnread, refused: dropRefused, files: dropFiles } = await readDrops(dropDir);
  report.dropFiles = dropFiles;
  // A house whose dropped file was refused in full has no dropped month, and still goes through here:
  // its refused month must hold it back, not leave the open data's month reading complete.
  for (const slug of new Set([...drops.keys(), ...dropRefused.keys(), ...dropUnread.keys()])) {
    const months = drops.get(slug) || new Map();
    // Every dropped month is merged and checked, whether or not it is newer than the open data's
    // newest: a complete dropped November must replace a half-read open-data November (Codex
    // review on #1711), and a dropped older month fills history. A drop replaces its whole month,
    // never fund by fund, so one fund under two spellings can never be counted twice.
    const prior = built.find(b => b.slug === slug), l = legacy.amcs?.[slug] || null;
    const open = openData.get(slug);
    const merged = new Map(open ? (await readAsset(open.file)).months : []);
    const fromOpen = [...merged.keys()].filter(m => !months.has(m));
    for (const [m, schemes] of months) merged.set(m, schemes);
    const b = buildAmc({ ...(open?.options || { asset: `drop:${slug}`, slug, amcName: l?.name || slug, legacy: l, exceptions, target, now, matured: maturedBy, actions,
      expected: l?.recentFundCount ? { count: l.recentFundCount, months: l.recentMonths, source: 'AmfiBeas final copy (26 Nov 2026): funds read in its last three months' } : null,
      disclosureUrl: l?.disclosureUrl || null }),
      months: merged, sourceUrlFor: m => (months.has(m) ? null : open?.options.sourceUrlFor(m) || null),
      // The open data's unread rows still count for the months the drop did not replace, and the
      // drop's own unread rows count for its months.
      unread: (() => {
        const byMonth = new Map([...(open?.options.unread?.byMonth || [])].filter(([m]) => !months.has(m)));
        for (const [m, n] of dropUnread.get(slug) || []) byMonth.set(m, (byMonth.get(m) || 0) + n);
        const unplaced = open?.options.unread?.unplaced || 0;
        return byMonth.size || unplaced ? { byMonth, unplaced } : null;
      })(), refusedDrops: dropRefused.get(slug) || null });
    if (open && !open.checkedAt) b.check.checkedAt = b.check.lastCompleteCheckedAt = null;
    b.check.source = !months.size && open ? 'open-data' : fromOpen.length && open ? 'open-data + dropped-file' : 'dropped-file';
    b.check.droppedMonths = [...months.keys()].sort();
    const refusedMonths = [...(dropRefused.get(slug)?.keys() || [])].sort();
    if (refusedMonths.length) b.check.refusedDropMonths = refusedMonths;
    if (prior) built.splice(built.indexOf(prior), 1, compact(b)); else built.push(compact(b));
  }
  // 3. Houses the open data does not carry keep AmfiBeas's last month, named as such.
  const have = new Set(built.map(b => b.slug));
  const extra = Object.entries(legacy.amcs || {}).filter(([slug]) => !have.has(slug)).map(([slug, l]) => ({ slug, name: l.name, month: l.month || null,
    status: 'unavailable', checkedAt: null, lastAttemptAt: at, lastCompleteCheckedAt: null, partialCheckedAt: null, schemeCount: 0,
    reason: 'not-in-open-data', source: 'open-data', ...(l.disclosureUrl ? { monthlyDisclosureUrl: l.disclosureUrl } : {}) }));
  const feed = feedFiles({ built, extraChecks: extra, directory, now, target });
  const dir = path.join(out, 'public/amc-holdings');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) fs.rmSync(path.join(dir, f));
  for (const f of feed.files) writeJsonAtomic(path.join(dir, f.file), f.body);
  writeJsonAtomic(path.join(dir, 'index.json'), JSON.stringify(feed.index));
  writeJsonAtomic(path.join(dir, 'coverage.json'), JSON.stringify(feed.coverage));
  state.checks = Object.fromEntries(feed.coverage.amcs.map(c => [c.slug, c]));
  writeJsonAtomic(path.join(cache, 'state.json'), state);
  report.coverage = feed.coverage.coverage;
  report.downloadFailures = report.assets.filter(a => a.error).map(a => a.asset);
  // The release list could not be read: the cached files were published, but the source was not
  // checked, so the run is failed by the workflow and recovery asks again (Codex review on #1711).
  report.listFailure = listFailure;
  report.extra = extra.map(e => ({ slug: e.slug, month: e.month, reason: e.reason }));
  return { feed, report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { feed, report } = await collect();
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync('artifacts/mf-holdings-report.json', JSON.stringify(report, null, 1));
  const held = report.assets.filter(a => a.heldBack).map(a => `${a.slug} held at ${a.month}`);
  console.log(`Open-data holdings: ${feed.coverage.coverage.current}/${feed.coverage.coverage.total} fund houses at ${report.target}; ${feed.files.length} files written (${report.mode}).${held.length ? ' ' + held.join('; ') + '.' : ''}`);
  if (feed.coverage.directory.status !== 'ok') console.warn(`${process.env.GITHUB_ACTIONS === 'true' ? '::warning::' : ''}Open-data release list unavailable (${feed.coverage.directory.reason}); built from cached files.`);
  // Not a failure of this step: the feed is still written from the cached copies, and the
  // workflow's last step fails the run so recovery tries the download again.
  for (const d of report.dropFiles || []) {
    if (d.refused?.length) console.warn(`${process.env.GITHUB_ACTIONS === 'true' ? '::warning::' : ''}Dropped file ${d.slug}/${d.month}/${d.file}: ${d.refused.map(r => (r.sheet ? `${r.sheet}: ` : '') + r.reason).join('; ')}; that month is held back.`);
    else console.log(`Dropped file ${d.slug}/${d.month}/${d.file} read${d.schemes ? ` (${d.schemes} schemes)` : ''}.${d.shifted?.length ? ` Read a column over, where its ISINs are: ${d.shifted.join(', ')}.` : ''}`);
  }
  if (report.downloadFailures.length) console.warn(`${process.env.GITHUB_ACTIONS === 'true' ? '::warning::' : ''}Could not download: ${report.downloadFailures.join(', ')}; their cached copies are shown and named on their rows.`);
}
