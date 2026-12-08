// data/funnel-fundamentals.js — the Screening Funnel's fundamentals SCREEN, keyed by NSE symbol.
//
//   load()         fetch the committed screen once (revalidated), cache it
//   all()          every company row (parsed numbers; a missing figure is null, never 0)
//   byTicker(sym)  one company's row, or null
//   has(sym)       is this company in the screen?
//   meta()         { count, capturedAt, source, origin } for the freshness note
//
// This is the funnel's breadth layer (public/data/funnel-fundamentals.json), DELIBERATELY SEPARATE
// from the per-company one-pager feed (data/fundamentals.js + data/fundamentals.json): the one-pager
// carries deep nested data for fewer companies, the screen carries a flat comparable row for the
// whole screenable universe plus the cash-conversion / pledge / margin columns the funnel screens on.
// Unifying the two Screener feeds into one source is tracked as the LKP-merge task. It is a committed
// snapshot refreshed on a schedule; there is no live per-request route, so the funnel states the
// capture date rather than claiming "up to date".

import { revalidatedJson } from '../core/store.js';
import { dcf } from './dcf.js';

const PATH = 'data/funnel-fundamentals.json';
// E1 — the desk's DCF dashboard (ceekay-munshot/dcfdash), copied daily by scripts/sync-dcf-dash.mjs.
const DCF_DASH_PATH = 'data/dcf-dash.json';

// Attach a transparent DCF reading to each row from its OWN P/E, price and 3-yr growth (data/dcf.js) —
// derived here, once, so the funnel's valuation criteria, the table and the deep-dive drill all read
// one number and cannot disagree. A loss-maker, or a row with no P/E or price, is simply left without
// it: dcfUpsidePct stays absent and a DCF criterion then counts it a miss, never a fabricated zero.
// E1 — attach the DCF dashboard's own fair value and published upside, keyed by NSE symbol. Reproduced,
// never recomputed: the upside is the one it measured against its price on its build date, which
// meta().dcfDash carries. A company it does not cover (or values below zero) simply has neither field.
function decorateDcfDash(r, dash, builtAt) {
  if (!r) return;
  const d = dash && r.ticker ? dash[String(r.ticker).toUpperCase()] : null;
  // A re-index runs over rows already decorated, so a company the new snapshot no longer covers must lose
  // its old figures — never keep a withdrawn fair value on screen or under a valuation filter.
  if (!d) {
    delete r.dcfDashFair; delete r.dcfDashUpsidePct; delete r.dcfDashMethod; delete r.dcfDashPrice; delete r.dcfDashBuiltAt;
    return;
  }
  r.dcfDashFair = d.fair;
  r.dcfDashUpsidePct = d.upsidePct;
  r.dcfDashMethod = d.method;
  r.dcfDashPrice = d.price;
  r.dcfDashBuiltAt = builtAt || null;
}

function decorateValuation(r) {
  if (!r) return;
  const pe = typeof r.pe === 'number' ? r.pe : null;
  const cmp = typeof r.cmp === 'number' ? r.cmp : null;
  if (!(pe > 0) || !(cmp > 0)) return;
  const d = dcf(
    { ratios: { pe, price: cmp }, growth: { profit: { y3: r.profitVar3y }, sales: { y3: r.salesGrowth3y } } },
    { cmp },
  );
  if (!d.meaningful) return;
  r.dcfUpsidePct = Math.round(d.upside * 100);
  r.dcfImpliedGrowthPct = Math.round(d.impliedGrowth * 100);
  r.dcfFairValue = Math.round(d.fairMid);
  r.dcfTone = d.tone;
}

let loading = null;
let rows = null;
let byKey = null;
let metaInfo = { count: 0, capturedAt: null, source: null, origin: 'empty' };

// The last bodies indexed, so a page-open refresh can re-read ONE file and re-index against the other's
// last good copy (a failed DCF dashboard read must never wipe the dashboard figures already on screen).
let lastDoc = null;
let lastDashDoc = null;

function index(doc, dashDoc = null) {
  lastDoc = doc;
  if (dashDoc) lastDashDoc = dashDoc;
  const list = Array.isArray(doc) ? doc : (doc && doc.companies) || [];
  const dash = dashDoc && dashDoc.companies && typeof dashDoc.companies === 'object' ? dashDoc.companies : null;
  rows = list;
  byKey = new Map();
  for (const r of list) {
    decorateValuation(r);
    decorateDcfDash(r, dash, dashDoc && dashDoc.sourceGeneratedAt);
    const t = r && r.ticker ? String(r.ticker).toUpperCase() : null;
    if (t && !byKey.has(t)) byKey.set(t, r);
  }
  metaInfo = {
    count: list.length,
    capturedAt: (doc && doc.capturedAt) || null,
    generatedAt: (doc && doc.generatedAt) || null,
    source: (doc && doc.source) || 'Screener.in',
    origin: 'snapshot',
    dcfDash: dash ? { count: dashDoc.count || 0, builtAt: dashDoc.sourceGeneratedAt || null, syncedAt: dashDoc.syncedAt || null } : null,
  };
  return rows;
}

export function load() {
  if (rows) return Promise.resolve(rows);
  if (loading) return loading;
  // The DCF dashboard copy is optional: if it cannot be read the screen still loads, just without it.
  const dashRead = revalidatedJson(DCF_DASH_PATH, { optional: true }).catch(() => null);
  loading = Promise.all([revalidatedJson(PATH, { optional: true }), dashRead])
    .then(([doc, dashDoc]) => (doc ? index(doc, dashDoc) : (rows = rows || [], byKey = byKey || new Map(), rows)))
    .catch(() => { rows = rows || []; byKey = byKey || new Map(); return rows; })
    .finally(() => { loading = null; });
  return loading;
}

// Re-read the screen and/or the DCF dashboard copy for a page that stays open (the Framework tab's return
// and while-visible checks). Only the files asked for are read, straight from the server (fresh: the service
// worker would otherwise answer from the copy it holds, one capture late). A file that fails to read keeps
// its last good copy, so a refresh can never empty the table or drop the dashboard figures. Resolves to
// { screenOk, dashOk } — each true only when that file was asked for AND read now.
export function refresh({ screen = true, dash = true } = {}) {
  const read = (want, path) => (want ? revalidatedJson(path, { optional: true, fresh: true }).catch(() => null) : Promise.resolve(null));
  return Promise.all([read(screen, PATH), read(dash, DCF_DASH_PATH)])
    .then(([doc, dashDoc]) => {
      const screenOk = !!doc, dashOk = !!dashDoc;
      if (!screenOk && !dashOk) return { screenOk, dashOk };
      const base = doc || lastDoc;
      if (!base) return { screenOk: false, dashOk: false };
      index(base, dashDoc || lastDashDoc);
      return { screenOk, dashOk };
    })
    .catch(() => ({ screenOk: false, dashOk: false }));
}

export function all() { return rows || []; }
export function byTicker(sym) { return byKey && sym ? byKey.get(String(sym).toUpperCase()) || null : null; }
export function has(sym) { return !!(byKey && sym && byKey.has(String(sym).toUpperCase())); }
export function meta() { return metaInfo; }
