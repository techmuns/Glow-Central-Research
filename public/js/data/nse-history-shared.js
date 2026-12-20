// Captured history is additive. Absence from NSE's latest RSS window is not a deletion.
import { canonicalNseUrl } from './nse-xbrl-shared.js';
export const HISTORY_DAYS = [7, 30, 90];
const DAY_MS = 86400000;
const IST_MS = 19800000;

export function filingDay(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? new Date(time + IST_MS).toISOString().slice(0, 10) : null;
}

export function firstHistoryDay(days, now = Date.now()) {
  return new Date(now + IST_MS - (days - 1) * DAY_MS).toISOString().slice(0, 10);
}

// Company, not ticker: resolving an unlinked notice later must not give it a second identity.
export const filingKey = (row) => row.url || `${row.company}|${row.publishedAt || ''}|${row.subject || ''}`;

// Observation time is not filing time. Preserve it across browser reloads and archived revisions.
export function capturedRows(payload) {
  return (Array.isArray(payload?.rows) ? payload.rows : []).filter(Boolean)
    .map((row) => ({ ...row, observedAt: row.observedAt || payload.capturedAt || null }));
}

// Ties sort by company and then key, exactly as `localeCompare` does: ECMA-402 defines it as this
// collator's compare, and one shared collator avoids building that comparison for every pair.
const COLLATOR = new Intl.Collator();
const timeOf = (value) => Date.parse(value || '') || 0;

// A row's sort time and key, read once per row object. Rows are replaced, never edited, and a row no
// later version replaces is carried into the next merge as the same object, so ninety retained days
// are not re-parsed on every merge. The fields read are checked, so an edited row is read again.
const sortFacts = new WeakMap();
function factsOf(row) {
  const held = sortFacts.get(row);
  if (held && held.url === row.url && held.publishedAt === row.publishedAt && held.company === row.company && held.subject === row.subject) return held;
  const facts = { url: row.url, publishedAt: row.publishedAt, company: row.company, subject: row.subject, at: timeOf(row.publishedAt), key: filingKey(row) };
  sortFacts.set(row, facts);
  return facts;
}

export function mergeFilings(...lists) {
  const byId = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const found of list) {
      if (!found || typeof found.company !== 'string' || !found.company.trim()) continue;
      // Rows captured while NSE linked `nsearchives.nseindia.in` (7 Dec 2026) are stored under the
      // `.com` host every reader trusts, so the retained copy and a later `.com` capture are one filing.
      const url = canonicalNseUrl(found.url);
      const row = url === found.url ? found : { ...found, url };
      const key = factsOf(row).key;
      const previous = byId.get(key);
      // The first copy of a filing is kept as it is: copying every retained row on every merge was
      // most of the garbage the page collected while ninety days of history loaded.
      if (!previous) { byId.set(key, row); continue; }
      const older = timeOf(row.observedAt) < timeOf(previous.observedAt);
      const preferred = older ? previous : row;
      const other = older ? row : previous;
      const merged = { ...other, ...preferred };
      // A poorer resolver response must not erase an already-known identity.
      if (!preferred.ticker && other.ticker) {
        merged.ticker = other.ticker;
        merged.resolvedBy = other.resolvedBy;
      }
      byId.set(key, merged);
    }
  }
  // Newest first; ties by company, then key. Each row's time and key are read once per merge.
  const order = [];
  for (const row of byId.values()) { const facts = factsOf(row); order.push({ row, at: facts.at, key: facts.key }); }
  order.sort((a, b) => (b.at - a.at) || COLLATOR.compare(a.row.company, b.row.company) || COLLATOR.compare(a.key, b.key));
  return order.map((entry) => entry.row);
}

export function inHistoryRange(row, from) {
  const day = filingDay(row.publishedAt);
  // Keep undated notices visible, without pretending they happened today.
  return !day || day >= from;
}
