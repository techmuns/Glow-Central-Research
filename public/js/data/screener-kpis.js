// data/screener-kpis.js — G4: a company's Screener Insights table for the 5-Minute Idea, from the newer of
// the committed focus file and the daily collector's capture (see data/screener-kpis-shared.js).
//
// Read only when a 5-Minute Idea asks: the focus file is one small conditional GET, and the capture is the
// same device-cached read Ask Research and AI Alerts already use. Either may fail without the other.
import { revalidatedJson } from '../core/store.js';
import * as insights from './screener-insights.js';
import { KPI_FOCUS_PATH, validateKpiFocus, pickKpiCompany, kpiKey } from './screener-kpis-shared.js';

let focus = null;          // Map(companyKey -> company) once read (empty Map when the file is absent or bad)
let focusMeta = null;
let loading = null;
let settled = false;

export function load() {
  if (settled) return Promise.resolve(true);
  if (loading) return loading;
  const focusRead = revalidatedJson(KPI_FOCUS_PATH, { optional: true })
    .then((doc) => {
      try {
        const ok = doc ? validateKpiFocus(doc) : null;
        focus = new Map((ok?.companies || []).map((c) => [kpiKey(c.companyKey), c]));
        focusMeta = ok ? { updatedAt: ok.updatedAt, failed: ok.failed || [] } : null;
      } catch { focus = new Map(); focusMeta = null; }
    })
    .catch(() => { focus = new Map(); });
  const captureRead = insights.load().catch(() => null);
  loading = Promise.all([focusRead, captureRead]).then(() => { settled = true; return true; })
    .finally(() => { loading = null; });
  return loading;
}

export const loaded = () => settled;
export const focusInfo = () => focusMeta;

/** The newest Insights copy for a ticker, or null — with where it came from. */
export function forTicker(ticker) {
  const key = kpiKey(ticker);
  if (!key) return null;
  const fromFocus = focus?.get(key) || null;
  const fromCapture = insights.isLoaded() ? insights.company(key) : null;
  const best = pickKpiCompany(fromFocus, fromCapture);
  if (!best) return null;
  return { company: best, origin: best === fromFocus ? 'focus' : 'capture' };
}
