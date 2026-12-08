// lib/dcf-dash.mjs — E1 (client call, Dec 2026): the desk's own DCF dashboard (ceekay-munshot/dcfdash),
// reproduced into Glow. That dashboard publishes one fair value per company from a full DCF (a dividend
// model for banks and other financials), rebuilt weekly. This turns its index into the small file the
// Framework reads. Pure, so it is tested offline (scripts/verify-dcf-dash.mjs).
//
// Reproduced, never recomputed: the fair value, the upside, the price it was measured against and the
// method are the DCF dashboard's own. The upside stays the one it published against ITS price on ITS
// date — the date travels with the file — and a row missing a number is dropped, never zero-filled.

export const DCF_DASH_SOURCE_URL = 'https://raw.githubusercontent.com/ceekay-munshot/dcfdash/main/public/data/index.json';

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (v, dp) => Math.round(v * 10 ** dp) / 10 ** dp;

export function normaliseDcfDash(doc, syncedAt = new Date().toISOString()) {
  const list = Array.isArray(doc?.companies) ? doc.companies : null;
  if (!list) throw new Error('DCF dashboard index carries no companies list');
  const companies = {};
  let skipped = 0;
  let negativeFair = 0;
  for (const c of list) {
    const m = /^([A-Z0-9&\-]+)\.NS$/.exec(String(c?.ticker || '').toUpperCase());
    // A negative fair value is the model saying the cash flows do not cover the claims on them — real, but
    // not a price per share anyone can compare with the market, so it is counted and left out.
    if (m && finite(c.fair_value) && c.fair_value <= 0) {
      negativeFair += 1;
      continue;
    }
    if (!m || !finite(c.fair_value) || !finite(c.price) || !(c.price > 0) || !finite(c.upside_pct)) {
      skipped += 1;
      continue;
    }
    if (companies[m[1]]) continue;               // first row wins; the index lists each company once
    companies[m[1]] = {
      fair: round(c.fair_value, 2),
      upsidePct: round(c.upside_pct * 100, 1),   // the dashboard publishes a fraction; shown as a percentage
      price: round(c.price, 2),
      method: c.method === 'ddm' ? 'ddm' : 'dcf',
      ...(c.is_financial ? { financial: true } : {}),
    };
  }
  return {
    source: 'DCF dashboard (ceekay-munshot/dcfdash)',
    sourceUrl: DCF_DASH_SOURCE_URL,
    sourceGeneratedAt: doc.generated_at || null,
    syncedAt,
    count: Object.keys(companies).length,
    negativeFair,
    skipped,
    companies,
  };
}
