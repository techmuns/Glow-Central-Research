// data/screener-kpis.js — G4: a company's Screener Insights table for the 5-Minute Idea, from the newer of
// the committed focus file and the daily collector's capture (see data/screener-kpis-shared.js).
//
// Read only when a 5-Minute Idea asks: the focus file is one small conditional GET, and the capture is the
// same device-cached read Ask Research and AI Alerts already use. Either may fail without the other.
import { revalidatedJson } from '../core/store.js';
import * as insights from './screener-insights.js';
import { KPI_FOCUS_PATH, validateKpiFocus, pickKpiCompany, kpiKey } from './screener-kpis-shared.js';

let focus = null;          // Map(companyKey -> company) from the last GOOD read (kept when a later read fails)
let focusMeta = null;
let loading = null;
let settled = false;       // the first read (good or not) has finished, so the section can stop "Reading…"
let lastGoodAt = 0;        // when the focus file was last read successfully (0 = never)
const REVALIDATE_MS = 10 * 60 * 1000;

// Read again when the last read failed or is older than REVALIDATE_MS: a transient error must not hide the
// table for the rest of the session, and a re-read file must reach a page that stays open.
export function load() {
  if (loading) return loading;
  if (settled && lastGoodAt && Date.now() - lastGoodAt < REVALIDATE_MS) return Promise.resolve(true);
  const focusRead = revalidatedJson(KPI_FOCUS_PATH, { optional: true })
    .then((doc) => {
      if (!doc) return;                                   // absent or unreadable now: keep what we hold
      const ok = validateKpiFocus(doc);
      focus = new Map(ok.companies.map((c) => [kpiKey(c.companyKey), c]));
      focusMeta = { updatedAt: ok.updatedAt, failed: ok.failed || [] };
      lastGoodAt = Date.now();
    })
    .catch(() => { /* malformed or failed: keep the last good copy, retry on the next load */ });
  const captureRead = insights.load().catch(() => null);
  loading = Promise.all([focusRead, captureRead]).then(() => { settled = true; return true; })
    .finally(() => { loading = null; });
  return loading;
}

export const loaded = () => settled;
export const focusInfo = () => focusMeta;

/**
 * The newest Insights copy for a ticker, or null — with where it came from. `noTable` is set when the latest
 * successful read found that Screener prints no Insights table for the company (an answer, not a gap).
 */
export function forTicker(ticker) {
  const key = kpiKey(ticker);
  if (!key) return null;
  const fromFocus = focus?.get(key) || null;
  const fromCapture = insights.isLoaded() ? insights.company(key) : null;
  const best = pickKpiCompany(fromFocus, fromCapture);
  if (!best) {
    const empty = [fromFocus, fromCapture].find((c) => c && c.readStatus !== 'failed' && Array.isArray(c.rows) && !c.rows.length);
    return empty ? { company: empty, origin: empty === fromFocus ? 'focus' : 'capture', noTable: true } : null;
  }
  // A premium focus check that failed AFTER this copy was read: the table stays (with its own read date),
  // and the caller says the latest check failed. A failure older than the copy is already superseded.
  const failure = (focusMeta?.failed || []).find((f) => kpiKey(f.ticker) === key);
  const lastCheckFailed = best.readStatus === 'failed'
    || Boolean(failure && Date.parse(failure.at) > Date.parse(best.checkedAt));
  return { company: best, origin: best === fromFocus ? 'focus' : 'capture', lastCheckFailed };
}
