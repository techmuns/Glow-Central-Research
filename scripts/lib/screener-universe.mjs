// scripts/lib/screener-universe.mjs — the PURE half of the live universe discovery. GLOW-OWNED.
//
// WHAT THIS IS FOR
//   scripts/fixtures/tracked-universe.csv was a ONE-TIME hand export from Screener, so the tracking
//   universe — and the funnel's ₹1,000–25,000 Cr band derived from it — could never grow with the
//   market. scripts/scrape-screener-universe.mjs now re-exports a live Screener market-cap screen each
//   run; this module parses that export and MERGES it onto the committed CSV. No number is invented:
//   membership and the current market cap come from Screener's export, every other column (sector,
//   the base ratios) is carried forward verbatim for a company that persists, and a brand-new entrant
//   gets identity + market cap only (its metrics fill in when the authenticated per-company walk
//   reaches it, exactly as they do for every other company).
//
// THE MERGE RULE (replace membership, preserve enrichment):
//   • a company in the fresh export KEEPS its existing CSV row's columns, with its market cap (and CMP,
//     when the export carries one) overwritten to the current figure;
//   • a company in the export but NOT in the old CSV is ADDED (identity + market cap; other columns blank);
//   • a company in the old CSV but NOT in the export has fallen below the export floor or delisted, so it
//     LEAVES — but only when the export is healthy (see assertHealthy), so a short/failed export can
//     never silently empty the universe.
//
// Everything here is pure and offline-testable (scripts/verify-screener-universe.mjs). The browser login
// and the screen download live in scripts/scrape-screener-universe.mjs.

import { readWorkbook } from './xlsx-read.mjs';

const cell = (v) => String(v ?? '').trim();
const headerKey = (v) => cell(v).toLowerCase().replace(/[^a-z0-9]/g, '');
const num = (v) => {
  const s = cell(v).replace(/,/g, '');
  if (s === '' || s === '-' || s.toLowerCase() === 'na') return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
};

// ── CSV (RFC-4180) ───────────────────────────────────────────────────────────────────────────────────
// A tolerant parser that honours double-quoted fields and "" escapes, including a comma or newline inside
// a quoted field. Returns an array of rows, each an array of string cells.
export function parseCsvTable(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  const str = String(text).replace(/^﻿/, '');
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quoted) {
      if (ch === '"' && str[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\n') { row.push(value.replace(/\r$/, '')); if (row.some(cell)) rows.push(row); row = []; value = ''; }
    else value += ch;
  }
  row.push(value.replace(/\r$/, ''));
  if (row.some(cell)) rows.push(row);
  if (quoted) throw new Error('tracked-universe CSV has an unclosed quote');
  return rows;
}

// Serialize one field: a value with a comma, quote or newline is double-quoted; everything else is plain.
function csvField(v) {
  const s = cell(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function serializeCsvTable(rows) {
  return rows.map((r) => r.map(csvField).join(',')).join('\n') + '\n';
}

// ── the Screener export → records ──────────────────────────────────────────────────────────────────────
// The export is an .xlsx (PK zip) or a CSV. Flatten to rows either way.
function rowsFromExport(buffer) {
  if (Buffer.isBuffer(buffer) && buffer.subarray(0, 2).toString('ascii') === 'PK') {
    return Object.values(readWorkbook(buffer)).flatMap((rows) => rows);
  }
  return parseCsvTable(Buffer.isBuffer(buffer) ? buffer.toString('utf8') : String(buffer));
}

const NAME_KEYS = ['name', 'company', 'companyname'];
const NSE_KEYS = ['nsecode', 'nsesymbol', 'nse'];
const BSE_KEYS = ['bsecode', 'bsesymbol', 'bse'];
const ISIN_KEYS = ['isincode', 'isin'];
const MCAP_KEYS = ['marketcapitalization', 'marketcap', 'marcap', 'mcap'];
const CMP_KEYS = ['currentprice', 'cmp', 'price'];

/** Parse a Screener screen export (xlsx or CSV) into universe records. Throws if it carries no Name or
 *  no Market Capitalization column, or no usable rows — a malformed/empty export must never look like a
 *  real (shrunken) universe. Dedupes by NSE code (else ISIN, else name), keeping the larger market cap. */
export function parseUniverseExport(buffer) {
  const rows = rowsFromExport(buffer);
  const headerIndex = rows.findIndex((row, i) => i < 25 && row.some((v) => MCAP_KEYS.includes(headerKey(v))));
  if (headerIndex < 0) throw new Error('Screener universe export has no Market Capitalization column');
  const header = rows[headerIndex].map(headerKey);
  const find = (keys) => header.findIndex((h) => keys.includes(h));
  const iName = find(NAME_KEYS);
  const iNse = find(NSE_KEYS);
  const iBse = find(BSE_KEYS);
  const iIsin = find(ISIN_KEYS);
  const iMcap = find(MCAP_KEYS);
  const iCmp = find(CMP_KEYS);
  if (iName < 0) throw new Error('Screener universe export has no Name column');

  const byKey = new Map();
  for (const row of rows.slice(headerIndex + 1)) {
    const name = cell(row[iName]);
    const marketCapCr = num(row[iMcap]);
    if (!name || marketCapCr == null || marketCapCr <= 0) continue;         // a row with no cap is not a company
    const nseCode = iNse >= 0 ? cell(row[iNse]).toUpperCase() : '';
    const bseCode = iBse >= 0 ? cell(row[iBse]).toUpperCase() : '';
    const isin = iIsin >= 0 ? cell(row[iIsin]).toUpperCase() : '';
    const cmp = iCmp >= 0 ? num(row[iCmp]) : null;
    const key = nseCode || isin || name.toLowerCase();
    const prev = byKey.get(key);
    if (prev && prev.marketCapCr >= marketCapCr) continue;                  // keep the larger; a smaller dupe is stale
    byKey.set(key, { name, nseCode, bseCode, isin, marketCapCr, cmp });
  }
  if (!byKey.size) throw new Error('Screener universe export yielded no usable company rows');
  return [...byKey.values()];
}

// ── health gate ────────────────────────────────────────────────────────────────────────────────────────
/** A healthy export covers at least a floor count AND most of what the committed CSV already held, so a
 *  truncated or partly-failed export can never replace a good universe with a short one. Returns a reason
 *  string when UNHEALTHY, or null when the export may be trusted as authoritative for membership. */
export function assertHealthy(discoveredCount, existingCount, { minRows = 1500, minFraction = 0.8 } = {}) {
  if (discoveredCount < minRows) return `only ${discoveredCount} companies discovered (floor ${minRows})`;
  if (existingCount > 0 && discoveredCount < existingCount * minFraction) {
    return `only ${discoveredCount} discovered vs ${existingCount} already held (needs ≥ ${Math.round(existingCount * minFraction)})`;
  }
  return null;
}

const IN_BAND = (cap, lo, hi) => cap != null && cap >= lo && cap <= hi;

/** Merge the fresh export onto the committed CSV text. Returns { csv, stats }. The export is authoritative
 *  for membership and market cap; every other column of a surviving company is carried forward verbatim.
 *  New companies get identity + market cap (+ CMP) with other columns blank. `assertHealthy` is the caller's
 *  responsibility — pass only a trusted export here. */
export function mergeUniverse(existingCsvText, discovered, { bandLo = 1000, bandHi = 25000 } = {}) {
  const table = parseCsvTable(existingCsvText);
  if (!table.length) throw new Error('existing tracked-universe CSV is empty');
  const header = table[0];
  const keyOf = (label, keys) => {
    const i = header.findIndex((h) => keys.includes(headerKey(h)));
    if (i < 0) throw new Error(`tracked-universe CSV header is missing a ${label} column`);
    return i;
  };
  const iName = keyOf('Name', NAME_KEYS);
  const iNse = keyOf('NSE Code', NSE_KEYS);
  const iMcap = keyOf('Market Capitalization', MCAP_KEYS);
  const iBse = header.findIndex((h) => BSE_KEYS.includes(headerKey(h)));
  const iIsin = header.findIndex((h) => ISIN_KEYS.includes(headerKey(h)));
  const iCmp = header.findIndex((h) => CMP_KEYS.includes(headerKey(h)));

  // Identity for a company: its NSE symbol if it has one, else its BSE code, else its ISIN. Keying on
  // THIS (not NSE alone) is what keeps the BSE-only companies — the ~2,300 names that trade only on BSE
  // and have no NSE symbol — instead of dropping them, so the funnel covers the full listed market. The
  // export carries all of them with their BSE code and ISIN; the funnel marks each company's exchange.
  const identOf = (nse, bse, isin) =>
    (String(nse || '').trim() || String(bse || '').trim() || String(isin || '').trim()).toUpperCase();
  const existingByIdent = new Map();
  for (const row of table.slice(1)) {
    const id = identOf(cell(row[iNse]), iBse >= 0 ? cell(row[iBse]) : '', iIsin >= 0 ? cell(row[iIsin]) : '');
    if (id) existingByIdent.set(id, row);
  }

  const width = header.length;
  const blankRow = () => Array.from({ length: width }, () => '');
  // Sanitize a NEW company's free-text cell so a stray comma/quote/newline can never misalign the row.
  const plain = (v) => cell(v).replace(/[",\n\r]+/g, ' ').replace(/\s+/g, ' ').trim();

  let kept = 0;
  let added = 0;
  const seen = new Set();
  const out = [header];
  for (const d of discovered) {
    const id = identOf(d.nseCode, d.bseCode, d.isin);
    if (!id || seen.has(id)) continue;                // need some identity; list a company at most once
    seen.add(id);
    const prev = existingByIdent.get(id);
    if (prev) {
      const row = prev.slice();
      row[iMcap] = String(d.marketCapCr);             // the one figure the export refreshes
      if (iCmp >= 0 && d.cmp != null) row[iCmp] = String(d.cmp);
      out.push(row);
      kept++;
    } else {
      const row = blankRow();
      row[iName] = plain(d.name);
      if (d.nseCode) row[iNse] = d.nseCode;
      if (iBse >= 0 && d.bseCode) row[iBse] = plain(d.bseCode);
      if (iIsin >= 0 && d.isin) row[iIsin] = plain(d.isin);
      row[iMcap] = String(d.marketCapCr);
      if (iCmp >= 0 && d.cmp != null) row[iCmp] = String(d.cmp);
      out.push(row);
      added++;
    }
  }

  const dropped = existingByIdent.size - kept;
  const withNse = discovered.filter((d) => d.nseCode).length;
  const bseOnly = discovered.filter((d) => !d.nseCode && (d.bseCode || d.isin)).length;
  const inBand = discovered.filter((d) => IN_BAND(d.marketCapCr, bandLo, bandHi)).length;
  return {
    csv: serializeCsvTable(out),
    stats: { discovered: discovered.length, withNse, bseOnly, inBand, kept, added, dropped },
  };
}
