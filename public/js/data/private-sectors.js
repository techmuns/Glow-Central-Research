// One name per Private Market sector (A6, client call Dec 2026: "look at logistics… logistic,
// logistics, logistics tech… enterprise tech is appearing multiple times… we'll have to clean this up").
//
// The deal sources type the sector by hand, so the same sector arrives spelt many ways. Measured on
// the 7 Dec 2026 capture: 70 spellings for about 30 sectors ("Enterprise Tech" eight ways, "AI" five).
// This maps each spelling to ONE display name, used by the table, the Sectors filter, the company card
// and the export's Sector column. The source's own words are not lost: the row keeps them as
// `sectorAsPublished`, and the export still carries every original source field.
//
// Rules: only spelling, case, spacing, typos and obvious synonyms are merged. Two different sectors
// are never folded into one (Lendingtech stays apart from Fintech, Enterprise Services from Enterprise
// Tech). A spelling not listed here is shown as published, tidied of stray marks, never guessed.
// Pure; no DOM.

const CANONICAL = {
  // key: the spelling lower-cased with every non-letter removed
  advancedhardwareiot: 'Advanced Hardware & Technology',
  advancedhardwaretechnology: 'Advanced Hardware & Technology',
  advancedhardwareandtechnology: 'Advanced Hardware & Technology',
  advancediothardware: 'Advanced Hardware & Technology',
  advancedtechnologyhardware: 'Advanced Hardware & Technology',
  agritech: 'Agritech',
  ai: 'AI',
  artificialintelligence: 'AI',
  artificialintelligenceai: 'AI',
  artficialintelligenceai: 'AI',
  artficialintelligence: 'AI',
  alcoholbeverage: 'Alcoholic Beverages',
  alcoholicbeverage: 'Alcoholic Beverages',
  alcoholicbeverages: 'Alcoholic Beverages',
  cleantech: 'Cleantech',
  consumertech: 'Consumer Tech',
  comsumertech: 'Consumer Tech',
  consumerinternet: 'Consumer Internet',
  consumerproduct: 'Consumer Products',
  consumerproducts: 'Consumer Products',
  counsumerproduct: 'Consumer Products',
  consumerservice: 'Consumer Services',
  consumerservices: 'Consumer Services',
  consumersservices: 'Consumer Services',
  consumerservicesentepriseservices: 'Consumer & Enterprise Services',
  consumerservicesenterpriseservices: 'Consumer & Enterprise Services',
  deeptech: 'Deeptech',
  ecommerce: 'Ecommerce',
  ecommercce: 'Ecommerce',
  edtech: 'Edtech',
  enterprisetech: 'Enterprise Tech',
  enteprisetech: 'Enterprise Tech',
  enterpisetech: 'Enterprise Tech',
  enterprisetch: 'Enterprise Tech',
  enterpristech: 'Enterprise Tech',
  enterpriseservices: 'Enterprise Services',
  fintech: 'Fintech',
  lendingtech: 'Lendingtech',
  wealthtech: 'Wealthtech',
  foodtech: 'Foodtech',
  fooddtech: 'Foodtech',
  healthtech: 'Healthtech',
  healhtech: 'Healthtech',
  hrtech: 'HRtech',
  hyperlocaldelivery: 'Hyperlocal Delivery',
  logistic: 'Logistics',
  logistics: 'Logistics',
  logisticstech: 'Logistics',
  logistictech: 'Logistics',
  mediaentertainment: 'Media & Entertainment',
  mediaentainment: 'Media & Entertainment',
  mediaandentertainment: 'Media & Entertainment',
  proptech: 'Proptech',
  realestatetech: 'Proptech',
  realestate: 'Real Estate',
  retailtech: 'Retail Tech',
  socialcommerce: 'Social Commerce',
  spacetech: 'Spacetech',
  transporttech: 'Transport Tech',
  traveltech: 'Traveltech',
  web: 'Web3', // "Web3" loses its digit in the key
};

const keyOf = (raw) => String(raw || '').toLowerCase().replace(/[^a-z]/g, '');

/** The one display name for a published sector label, or '' when there is none. */
export function canonicalSector(raw) {
  const text = String(raw ?? '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
  if (!text || /^[-–—_]$/.test(text)) return '';
  return CANONICAL[keyOf(text)] || text;
}

/** A row with its sector shown under the one name, keeping the source's own label beside it. */
export function withCanonicalSector(row) {
  if (!row || typeof row !== 'object') return row;
  const shown = canonicalSector(row.sector);
  if (shown === (row.sector ?? '')) return row;
  return { ...row, sector: shown, sectorAsPublished: row.sector };
}

// ---- several sectors at once (A4: "multiple selection option… only one sector at a time") ----------
// The Sectors filter keeps its single-choice dropdown and also accepts a set, written into the filter's
// value as `sectors:<A>|<B>` so the table's saved view, its count and its export all read one predicate.
const MULTI = 'sectors:';
export const isSectorSet = (v) => typeof v === 'string' && v.startsWith(MULTI) && v.length > MULTI.length;
export const sectorSetValue = (list) => {
  const uniq = [...new Set((list || []).map((s) => String(s || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return uniq.length === 0 ? 'all' : uniq.length === 1 ? uniq[0] : `${MULTI}${uniq.join('|')}`;
};
export const sectorSetOf = (v) => (isSectorSet(v) ? v.slice(MULTI.length).split('|').filter(Boolean) : v && v !== 'all' ? [v] : []);
export const sectorSetLabel = (v) => {
  const list = sectorSetOf(v);
  return list.length <= 2 ? list.join(' + ') : `${list.length} sectors`;
};

/**
 * A saved Sectors filter value under today's names: a screen saved as `Health Tech` (or a set holding
 * it) restores as `Healthtech`, so it keeps narrowing to that sector instead of falling back to All.
 */
export function canonicalSectorValue(v) {
  if (typeof v !== 'string' || !v || v === 'all') return v;
  if (isSectorSet(v)) return sectorSetValue(sectorSetOf(v).map((s) => canonicalSector(s) || s));
  return canonicalSector(v) || v;
}
