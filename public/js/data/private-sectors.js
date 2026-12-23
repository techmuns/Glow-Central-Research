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
  advancehardwaretechnology: 'Advanced Hardware & Technology', // "Advance" typo, 9 Dec 2026
  advancehardwareandtechnology: 'Advanced Hardware & Technology',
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
  // A sub-sector item keeps its sub-sector and moves its sector to today's name.
  const one = (s) => (s.includes(' › ') ? `${canonicalSector(s.slice(0, s.indexOf(' › '))) || s.slice(0, s.indexOf(' › '))}${s.slice(s.indexOf(' › '))}` : canonicalSector(s) || s);
  if (isSectorSet(v)) return sectorSetValue(sectorSetOf(v).map(one));
  return one(v);
}

// ---- A5: sector → sub-sector, Tracxn-style ("consumer and within consumer sub sector… right now it's
// a long list", client call Dec 2026). The deal sources print a sub-sector beside each sector (236
// spellings on the 7 Dec 2026 capture), so the tree is the source's own: each sector lists the
// sub-sectors its deals were filed under. Sub-sector spellings get the same clean-up as sectors: case,
// spacing, plurals and plain typos only; two different sub-sectors are never folded together.

const SUB_SEP = ' › ';
// Display name ← the published spellings that mean it (typos and plain synonyms only).
const SUB_FIX = {
  'Lending Tech': ['Lendingtech', 'Lendigtech', 'Lendinghtech', 'Leadingtech', 'Lendintech', 'Lendigntech'],
  'Application Layer': ['Aplication Layer'],
  'Manufacturing Solutions': ['Manufacturing Soutions', 'Mnaufacturing Solutions'],
  'Electric Vehicles': ['Electric Vehical', 'Electirc Vehicle', 'EV'],
  'Hyperlocal Services': ['Hyperlocal Serives', 'Hyperlocal Serices', 'Hypelocal Services'],
  'Social Networking Platform': ['Social Netwroking Platform'],
  'Transport Tech': ['Transpor Tech', 'Transportech'],
  'Aerial Vehicles': ['Aerial Vechicle', 'Aeriel Vehicles'],
  'Vertical Marketplace': ['Verticle Marketplace', 'Vertial Marketplace'],
  'Quick Commerce': ['Quick Commercce'],
  'Gaming': ['Gamming'],
  'Digital Content': ['Digital Contnet'],
  'Market Linkage': ['Market Linkange', 'Maket Linkage'],
  'Investment Tech': ['Investmen Tech', 'Invest Tech'],
  'Accommodation': ['Accomodation'],
  'In-Clinic Healthcare': ['In-Clincal Heathcare'],
  'Test Preparation': ['Test Preperation'],
  'Enterprise Services': ['Entetprise Services'],
  'Space Tech': ['Spacetech'],
  'Drone Tech': ['Dronetech', 'Drones'],
  'Defence Tech': ['Defencetech', 'Defense Tech', 'Defensetech'],
  'K-12': ['K12'],
  'Lifesciences': ['Lifescience'],
  'Listing & Discovery': ['Listing & Discoveries', 'Listing & Discovery Services'],
  'Alcoholic Beverages': ['Alcohol Beverage', 'Alcohol Beverages'],
  'Robotic Process Automation (RPA)': ['Robotics Process Automation (RPA)', 'Robotics Process Automation', 'Robotic Process Automation'],
  'Social Commerce': ['Social Ecommerce', 'Social E-commerce'],
  'Last Mile Delivery': ['Last mile deliveries'],
  'Logistics SaaS': ['Logistic SaaS'],
  'Internet of Things (IoT) & Hardware': ['Internet Of Things(IoT) & Hardware'],
  'Wealth Tech': ['Wealthtech'],
  'Semiconductors': ['Semiconductor'],
  'Solar Tech': ['SolarTech'],
  'Medtech': ['MedTech'],
  'Ride Hailing': ['Ride-Hailing'],
  // G10 (client call, Dec 2026: "where's hotels covered"): hotel deals are filed under Traveltech as
  // "Accommodation" — and five of the twelve as "Accomodation", which split the sub-sector in two.
  Accommodation: ['Accomodation', 'Accommodations', 'Hotels & Accommodation'],
  'Transport Tech': ['Transpor Tech', 'Transportech', 'Transport-tech'],
  'Online Travel Agency': ['OTA', 'Online Travel Agencies'],
};

// G10: the words a reader types for a sub-sector the source names differently. The Sectors picker's find box
// matches these as well as the name, so "hotels" or "hospitality" finds Traveltech › Accommodation. A search
// aid only: no deal changes sector or sub-sector because of it.
const FIND_WORDS = {
  Accommodation: 'hotels hotel hospitality stays homestays resorts hostels lodging',
  Hospitality: 'hotels hotel accommodation stays resorts restaurants',
  'Online Travel Agency': 'ota travel booking hotels flights',
  'Booking Services': 'booking travel hotels flights tickets',
  'Travel Planning & Activities': 'tourism trips holidays experiences tours',
  'Transport Tech': 'mobility transport travel',
  'Ride Hailing': 'cabs taxis mobility',
};
/** The extra words the Sectors picker's find box matches for a sub-sector ('' when none). */
export const subFindWords = (sub) => FIND_WORDS[SUB_ALIAS.get(subNorm(sub)) || sub] || '';
// Letters only, lower case, one trailing plural "s" dropped: "Climate tech" = "Climate Tech",
// "Electric Vehicle" = "Electric Vehicles".
const subNorm = (raw) => String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
const SUB_ALIAS = new Map();
for (const [name, spellings] of Object.entries(SUB_FIX)) for (const s of [name, ...spellings]) SUB_ALIAS.set(subNorm(s), name);

/** A published sub-sector tidied of stray marks and line breaks; '' when the source left it blank. */
export function tidySubsector(raw) {
  const text = String(raw ?? '').replace(/\*+/g, '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').trim();
  return !text || /^[-–—_]+$/.test(text) ? '' : text;
}

/**
 * A namer for one capture: each sub-sector shown under one name — the fixed name for a known typo
 * or synonym, otherwise the spelling the capture uses most (ties: alphabetical), so "Climate tech"
 * shows as "Climate Tech" when that is how most deals print it.
 */
export function subsectorNamer(rows) {
  const counts = new Map();
  for (const r of rows || []) {
    const text = tidySubsector(r?.subsector); if (!text) continue;
    const key = SUB_ALIAS.has(subNorm(text)) ? `fix:${SUB_ALIAS.get(subNorm(text))}` : subNorm(text);
    const m = counts.get(key) || new Map(); m.set(text, (m.get(text) || 0) + 1); counts.set(key, m);
  }
  const shown = new Map();
  for (const [key, m] of counts) shown.set(key, key.startsWith('fix:') ? key.slice(4) : [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]);
  return (raw) => {
    const text = tidySubsector(raw); if (!text) return '';
    const fixed = SUB_ALIAS.get(subNorm(text)); if (fixed) return fixed;
    return shown.get(subNorm(text)) || text;
  };
}

/** Rows with sector and sub-sector shown under one name each; the source's own words kept beside. */
export function withCanonicalSectors(rows) {
  const name = subsectorNamer(rows);
  return (rows || []).map((row) => {
    const r = withCanonicalSector(row);
    if (!r || typeof r !== 'object') return r;
    const sub = name(r.subsector);
    return sub === (r.subsector ?? '') ? r : { ...r, subsector: sub, subsectorAsPublished: row.subsector };
  });
}

export const subValue = (sector, sub) => `${sector}${SUB_SEP}${sub}`;
/** The child that holds a sector's deals the source filed with no sub-sector, so that ticking every child
 *  is the same as ticking the whole sector. */
export const NO_SUB = 'Not sub-classified';
/** A sub-sector's identity, independent of which spelling a capture happens to show: a saved filter keeps
 *  matching when a refresh changes the most-used spelling ("Climate Tech" ↔ "Climate tech"). */
export function subIdentity(text) {
  const t = tidySubsector(text);
  if (!t || t === NO_SUB) return '';
  const fixed = SUB_ALIAS.get(subNorm(t));
  return fixed ? subNorm(fixed) : subNorm(t);
}
export const isSubValue = (v) => typeof v === 'string' && !isSectorSet(v) && v.includes(SUB_SEP);
const subPart = (item) => (item.includes(SUB_SEP) ? item.slice(item.indexOf(SUB_SEP) + SUB_SEP.length) : item);

/** One predicate for the Sectors filter: a whole sector, or one sub-sector within its sector. */
export function sectorValueMatches(row, v) {
  if (!v || v === 'all') return true;
  const set = sectorSetOf(v);
  if (set.includes(row?.sector)) return true;
  const mine = subIdentity(row?.subsector);
  return set.some((item) => {
    const at = item.indexOf(SUB_SEP);
    return at > 0 && item.slice(0, at) === row?.sector && subIdentity(item.slice(at + SUB_SEP.length)) === mine;
  });
}
/** True when `item` (a `Sector › Sub` value) names the same sub-sector as `sector` + `sub`, whatever spelling. */
export const sameSubItem = (item, sector, sub) => {
  const at = item.indexOf(SUB_SEP);
  return at > 0 && item.slice(0, at) === sector && subIdentity(item.slice(at + SUB_SEP.length)) === subIdentity(sub);
};

/** The label a chosen value reads as on the dropdown. */
export function sectorValueLabel(v) {
  const list = sectorSetOf(v);
  const subs = list.filter((x) => x.includes(SUB_SEP)).length;
  if (list.length === 1) return list[0];
  if (list.length === 2) return list.map(subPart).join(' + ');
  return subs ? `${list.length} sectors / sub-sectors` : `${list.length} sectors`;
}

/** The tree the picker shows: every sector with its deal count, and its sub-sectors with theirs. */
export function sectorTree(rows) {
  const tree = new Map();
  for (const r of rows || []) {
    if (!r?.sector) continue;
    const node = tree.get(r.sector) || { sector: r.sector, count: 0, subs: new Map() };
    node.count += 1;
    const sub = r.subsector || NO_SUB;
    node.subs.set(sub, (node.subs.get(sub) || 0) + 1);
    tree.set(r.sector, node);
  }
  // A sector whose deals carry no sub-sector at all has no children; otherwise its unfiled deals are a
  // child of their own ("Not sub-classified", listed last), so the children always add up to the sector.
  return [...tree.values()].sort((a, b) => a.sector.localeCompare(b.sector)).map((n) => {
    const subs = [...n.subs].filter(([name]) => name !== NO_SUB).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));
    if (subs.length && n.subs.has(NO_SUB)) subs.push({ name: NO_SUB, count: n.subs.get(NO_SUB) });
    return { sector: n.sector, count: n.count, subs };
  });
}
