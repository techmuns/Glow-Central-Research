import { join } from 'node:path';
import { readJson, writeJson } from './company-capture.mjs';
import { nseRequestHeaders } from './exchange-deals.mjs';

// Linked by NSE's securities-available-for-trading directory; both lists include ISINs.
export const NSE_DIRECTORIES = {
  equity: 'https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv',
  sme: 'https://nsearchives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv',
};
export function parseNseIdentities(csv, kind) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (c === '"') {
      if (quoted && csv[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(field.trim()); field = '';
      if (c === '\n') { if (row.some(Boolean)) rows.push(row); row = []; }
    } else field += c;
  }
  if (quoted) throw new Error('Unterminated NSE directory field');
  if (field || row.length) { row.push(field.trim()); if (row.some(Boolean)) rows.push(row); }
  const headers = (rows.shift() || []).map(h => h.replace(/^\uFEFF/, '').replace(/[\s_]+/g, '').toUpperCase());
  const columns = ['SYMBOL', 'NAMEOFCOMPANY', 'ISINNUMBER', 'SERIES'].map(key => headers.indexOf(key));
  if (columns.some(c => c < 0)) throw new Error('NSE directory columns changed');
  const isins = new Set(), symbols = new Set();
  return rows.map(row => {
    const [ticker, name, isin, series] = columns.map(c => row[c]);
    if (!/^[A-Z0-9&._-]{1,50}$/.test(ticker || '') || !/^IN[A-Z0-9]{10}$/.test(isin || '') || !name || isins.has(isin) || symbols.has(ticker)) throw new Error('Invalid or ambiguous NSE directory identity');
    isins.add(isin); symbols.add(ticker);
    return { isin, ticker, name, ...(kind === 'sme' && ['SM', 'ST'].includes(series) ? { aliases: [`${ticker}-SM`] } : {}) };
  });
}

// THE DIRECTORY IS ASKED UP TO THREE TIMES, AND A FAILURE SAYS WHY. From GitHub's runners NSE now and
// then drops one of the two directory files (the SME list on 18 and 19 Dec 2026, while it answered from
// anywhere else within a second), and one dropped read made the whole filings run critical. A short
// second and third try closes that; a directory that still cannot be read keeps its last verified copy
// and the reason (status, timeout, size or a short list) is written beside it instead of being thrown away.
const DIRECTORY_ATTEMPTS = 3;
const directoryCause = (error) => error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'NSE did not answer within 20s'
  : String(error?.message || 'unknown error').replace(/https?:\/\/\S+/g, '[address]').slice(0, 120);

export async function refreshNseIdentities(dataDir, { fetcher = fetch, now = Date.now, sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const path = join(dataDir, 'filing-capture/nse-identities.json');
  const saved = readJson(path, { version: 1, directories: {} });
  const previousIdentities = new Map(Object.values(saved.directories || {}).flatMap(d => d.entries || []).map(e => [e.isin, e]));
  const directories = {};
  await Promise.all(Object.entries(NSE_DIRECTORIES).map(async ([kind, url]) => {
    const previous = saved.directories?.[kind];
    let lastError = null;
    for (let attempt = 1; attempt <= DIRECTORY_ATTEMPTS; attempt++) {
    try {
      // A desktop browser's headers, as every other NSE reader here sends: NSE refuses a request with
      // no user agent from GitHub's runners (the shareholding reader hit the same wall on 13 November),
      // so both directories read "could not be checked" on every run while they answered from elsewhere.
      // NSE's own move to .in is followed for this one host only, and nowhere else.
      let response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'manual', headers: nseRequestHeaders(now()) });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const next = new URL(response.headers.get('location') || '', url);
        if (next.protocol !== 'https:' || next.hostname !== new URL(url).hostname.replace(/\.com$/, '.in')) throw new Error('Unexpected NSE directory redirect');
        await response.body?.cancel();
        response = await fetcher(next.href, { signal: AbortSignal.timeout(20000), redirect: 'error', headers: nseRequestHeaders(now()) });
      }
      if (!response.ok) { await response.body?.cancel(); throw new Error(`NSE directory unavailable (HTTP ${response.status})`); }
      const reader = response.body.getReader(), parts = []; let bytes = 0;
      try {
        while (true) {
          const { value, done } = await reader.read(); if (done) break;
          bytes += value.length;
          if (bytes > 2 * 1024 * 1024) throw new Error('NSE directory exceeds size limit');
          parts.push(value);
        }
      } finally { await reader.cancel().catch(() => {}); }
      const entries = parseNseIdentities(Buffer.concat(parts).toString('utf8'), kind);
      if (entries.length < (kind === 'equity' ? 1000 : 100) || entries.length < (previous?.entries?.length || 0) * 0.8) throw new Error('Incomplete NSE directory');
      for (const entry of entries) {
        const prior = previousIdentities.get(entry.isin);
        // A rename or SME-to-main-board migration must not detach older saved filings.
        const aliases = [...new Set([...(entry.aliases || []), ...(prior?.aliases || []), prior?.ticker].filter(symbol => symbol && symbol !== entry.ticker))];
        if (aliases.length) entry.aliases = aliases;
      }
      directories[kind] = { url, checkedAt: new Date(now()).toISOString(), entries, error: null };
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      // A redirect off NSE's own hosts is refused at once: asking again cannot make it safe.
      if (/Unexpected NSE directory redirect/.test(error?.message || '') || attempt === DIRECTORY_ATTEMPTS) break;
      await sleep(attempt * 4000);
    }
    }
    if (lastError) directories[kind] = { ...previous, url,
      error: `NSE ${kind} company identities could not be checked (${directoryCause(lastError)}); retaining the last verified directory.` };
  }));
  const result = { version: 1, attemptedAt: new Date(now()).toISOString(), directories };
  writeJson(path, result);
  return result;
}
