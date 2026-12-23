// GLOW-OWNED (founder, 9 Dec 2026): THE THEME REPORT — one page read like a sector report ("The State of
// Defence Tech", Dealroom), built only from the theme tracker's own records. Pure: the tab draws it.
//
// Honesty rules, each one this dashboard already runs on:
//   • No exchange rate. A dollar round and a rupee round are never added together: amounts are summed per
//     currency and the chart's money view counts only rounds reported in US dollars, and says so.
//   • A stage is the round type the report printed (funding-round-types.js); an unstated one is
//     "Unspecified", never guessed.
//   • A valuation is only the one a funding headline states. None stated is a dash, never zero.
//   • A city is read from a funding headline that says where the company is based, from the desk's cited web
//     research (a reviewed fixture with the page and the words it was read from), or from the desk's saved
//     AI reading of the company — each labelled with where it came from. Unknown stays unknown.
import { cityByName, cityInText } from './india-cities.js';
import { themeFromDefinition } from './themes.js';

// Display stages, earliest first. Several round types fold into one stage; the round type stays on the row.
export const STAGES = Object.freeze([
  { id: 'seed', label: 'Pre-seed & seed', of: ['Angel', 'Pre-Seed', 'Seed'] },
  { id: 'early', label: 'Series A', of: ['Pre-Series A', 'Series A'] },
  { id: 'growth', label: 'Series B–C', of: ['Pre-Series B', 'Series B', 'Pre-Series C', 'Series C'] },
  { id: 'late', label: 'Series D+ & pre-IPO', of: ['Pre-Series D', 'Series D', 'Pre-Series E', 'Series E', 'Series F', 'Series G', 'Pre-IPO'] },
  { id: 'other', label: 'Debt, bridge & other', of: ['Debt', 'Bridge', 'Equity', 'Equity & Debt', 'Secondary', 'Growth', 'Strategic', 'Grant'] },
  { id: 'unspecified', label: 'Stage not stated', of: ['Unspecified'] },
]);
const STAGE_OF = new Map(STAGES.flatMap((s) => s.of.map((t) => [t, s.id])));
export const stageOf = (roundType) => STAGE_OF.get(roundType) || (/^(?:Pre-)?Series [D-Z]$/.test(roundType || '') ? 'late' : 'unspecified');
export const stageLabel = (id) => STAGES.find((s) => s.id === id)?.label || id;

// A rough read of what a company makes, from its own name, description and funding headlines. The first
// segment whose words appear wins; nothing found is "Not stated". A word, not a verified business line.
export const SEGMENTS = Object.freeze([
  { id: 'drones', label: 'Drones & counter-drone', re: /\b(?:drones?|uavs?|uas|unmanned|counter[- ]?(?:drone|uav)|loitering|quadcopters?|vtol)\b/i },
  { id: 'space', label: 'Space & satellites', re: /\b(?:space|satellites?|launch vehicles?|rockets?|orbital|spacetech|earth observation)\b/i },
  { id: 'electronics', label: 'Electronics, radar & comms', re: /\b(?:radars?|electronics?|avionics|rf|antennas?|sensors?|sensing|imaging|semiconductors?|chips?|electro[- ]optic\w*|optronics|thermal imaging|night vision|communications?|comms|sonar|lidar)\b/i },
  { id: 'ai', label: 'AI, software & cyber', re: /\b(?:ai|artificial intelligence|software|cyber\w*|analytics|autonomy|autonomous|computer vision|simulation|simulators?|saas|platform)\b/i },
  { id: 'materials', label: 'Materials, armour & munitions', re: /\b(?:armou?r|ballistic|munitions?|ammunition|explosives?|composites?|materials?|propellants?|bullet[- ]?proof)\b/i },
  { id: 'propulsion', label: 'Engines & propulsion', re: /\b(?:engines?|propulsion|turbines?|jet engines?|thrusters?)\b/i },
  { id: 'robotics', label: 'Robotics & ground systems', re: /\b(?:robots?|robotics?|ugvs?|ground vehicles?|exoskeletons?|armou?red vehicles?)\b/i },
  { id: 'marine', label: 'Marine & underwater', re: /\b(?:underwater|marine|naval|auvs?|submarines?|vessels?|maritime|ships?)\b/i },
  { id: 'aircraft', label: 'Aircraft, aerostructures & components', re: /\b(?:aircraft|evtols?|aerostructures?|precision (?:machining|manufactur\w*|engineering|components?)|machining|castings?|forgings?|sub-?assembl\w*|actuators?|probes?|components?)\b/i },
]);
export function segmentOf(texts) {
  const text = texts.filter(Boolean).join(' ');
  return SEGMENTS.find((s) => s.re.test(text)) || null;
}
// A sector theme brings its own reviewed segments (data/theme-healthtech.js). A company's segment is the one
// the desk's cited research gives it, else the sub-sector its funding report printed, else the first word
// list its own name, description or headlines match.
const reOf = new Map();
const wordsReOf = (s) => { if (!reOf.has(s)) reOf.set(s, new RegExp(`(?<![\\w-])(?:${s.words})(?![\\w-])`, 'i')); return reOf.get(s); };
export function sectorSegmentOf(list, { reviewed = null, subsector = null, texts = [] } = {}) {
  const byId = reviewed && list.find((s) => s.id === reviewed); if (byId) return byId;
  const bySub = subsector && list.find((s) => s.subsectors.includes(subsector)); if (bySub) return bySub;
  const text = texts.filter(Boolean).join(' ');
  return text ? list.find((s) => wordsReOf(s).test(text)) || null : null;
}

const yearOf = (d) => (/^\d{4}/.test(d || '') ? d.slice(0, 4) : null);
const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
// Investors as printed, split on commas and "and"; "Others"/"undisclosed" are not a name.
export function investorsOf(text) {
  return String(text || '').split(/\s*(?:,|;|\band\b|&|\|)\s*/i).map((s) => s.replace(/\s+/g, ' ').replace(/^(?:led by|from|with)\s+/i, '').replace(/\s+in (?:a |its )?(?:pre-)?(?:series [a-z]|seed) round$/i, '').trim())
    .filter((s) => s.length > 1 && !/^(?:others?|undisclosed|angel investors?|existing investors?|various|n\/?a|na|-|–)$/i.test(s));
}
// A valuation phrase as a headline prints it ("$120 Mn", "₹500 crore") → { currency, value } in Mn/Cr.
export function valuationValue(text) {
  const m = /((?:us\$|\$|₹|rs\.?|inr))\s?([\d,.]+)\s*(million|mn|billion|bn|crores?|cr|lakh)?/i.exec(String(text || ''));
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, '')); if (!Number.isFinite(n) || n <= 0) return null;
  const usd = /\$/.test(m[1]), unit = (m[3] || '').toLowerCase();
  if (usd) return { currency: 'USD', value: /b/.test(unit) ? n * 1000 : n };
  return { currency: 'INR', value: /lakh/.test(unit) ? n / 100 : /b/.test(unit) ? n * 100 : /m/.test(unit) ? n / 10 : n };
}

/** The city a company is based in: a funding headline first, then the desk's cited web research (a
 *  reviewed fixture, applied by the theme build), else the desk's saved AI reading. */
export function companyCity(p, ai) {
  if (p.city?.name) {
    const c = cityByName(p.city.name) || cityInText(p.city.name);
    if (c) return { city: c, from: p.city.from || 'headline', title: p.city.title || null, url: p.city.url || null, publisher: p.city.publisher || null };
  }
  // A company based outside India is named, linked and left off the India map.
  if (p.facts?.abroad?.name) return { city: null, from: 'research', abroad: p.facts.abroad.name, url: p.facts.abroad.url || null, title: p.facts.abroad.quote || null };
  const hq = ai?.profile?.headquarters;
  if (hq && cityInText(hq)) return { city: cityInText(hq), from: 'ai', text: hq };
  if (p.facts?.cityNote) return { city: null, from: 'research', note: p.facts.cityNote };
  if (hq) return { city: null, from: 'ai', text: hq };
  return null;
}

/** Everything the report draws, from one tracker file and the desk's saved AI readings (by key). */
/**
 * G4 (client call, Dec 2026: "if I want to look at that total 35 deals in 2026… which are 35 companies, what
 * name, business, how much they have raised, some kind of simple summary table"): the funding rounds behind a
 * year's total — exactly the rounds the chart counts (funding, not talks), newest first. `year` null is every
 * year. The business line is the company's own words as captured (what it makes, its site's description),
 * else the sector its deals report; nothing is written here.
 */
export function roundsBehind(d, { year = null, stage = null } = {}) {
  const out = [];
  for (const p of d?.private || []) {
    const business = p.facts?.what?.text || p.about?.text || [p.sector, p.subsector].filter(Boolean).join(' · ') || null;
    for (const r of p.rounds || []) {
      if ((r.kind || 'funding') !== 'funding' || r.status === 'talks') continue;
      const st = stageOf(r.stage);
      if (year && yearOf(r.date) !== String(year)) continue;
      if (stage && st !== stage) continue;
      out.push({ date: r.date || null, company: p.name, companyKey: p.key, business, round: r.round || r.stage || null, stage: st, amount: r.amount || null,
        currency: r.currency || null, amountValue: Number.isFinite(r.amountValue) ? r.amountValue : null, investors: r.investors || '', title: r.title || '', url: r.url || null, publisher: r.publisher || null });
    }
  }
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.company.localeCompare(b.company));
}

export function themeReport(d, { aiByName = () => null, theme = null } = {}) {
  // A theme the desk made (G1/G2: a ready-made sector, or a name) has no buyer rule and no defence segments:
  // it is GENERAL. Its segments are the subsectors its funding reports file each company under, and its
  // listed industry is the companies whose name or exchange industry carries the theme's words.
  const general = !!d?.custom;
  const segmentList = general && theme?.segments?.length ? theme.segments : null; // a built-in sector theme
  const themeWords = general && Array.isArray(d.custom.words) && d.custom.words.length ? themeFromDefinition(d.custom).nameWords : null;
  const priv = d.private || [], pub = d.public || [];
  const rounds = priv.flatMap((p) => (p.rounds || []).map((r) => ({ ...r, company: p.name, companyKey: p.key, stage: stageOf(r.stage) })));
  const funding = rounds.filter((r) => (r.kind || 'funding') === 'funding' && r.status !== 'talks');
  const years = [...new Set(funding.map((r) => yearOf(r.date)).filter(Boolean))].sort();

  // Funding by year, by stage: number of rounds (complete) and US dollars (rounds reported in dollars).
  const byYear = years.map((y) => {
    const inYear = funding.filter((r) => yearOf(r.date) === y);
    const count = {}, usd = {};
    for (const s of STAGES) { const rs = inYear.filter((r) => r.stage === s.id); count[s.id] = rs.length; usd[s.id] = rs.reduce((a, r) => a + (r.currency === 'USD' && Number.isFinite(r.amountValue) ? r.amountValue : 0), 0); }
    const inr = inYear.filter((r) => r.currency === 'INR' && Number.isFinite(r.amountValue));
    return { year: y, rounds: inYear.length, companies: new Set(inYear.map((r) => r.company)).size, count, usd, usdRounds: inYear.filter((r) => r.currency === 'USD' && Number.isFinite(r.amountValue)).length,
      inrRounds: inr.length, inrCr: inr.reduce((a, r) => a + r.amountValue, 0), noAmount: inYear.filter((r) => !Number.isFinite(r.amountValue)).length };
  });
  const totals = {
    rounds: funding.length, undated: funding.filter((r) => !yearOf(r.date)).length,
    usdMn: funding.reduce((a, r) => a + (r.currency === 'USD' && Number.isFinite(r.amountValue) ? r.amountValue : 0), 0),
    usdRounds: funding.filter((r) => r.currency === 'USD' && Number.isFinite(r.amountValue)).length,
    inrCr: funding.reduce((a, r) => a + (r.currency === 'INR' && Number.isFinite(r.amountValue) ? r.amountValue : 0), 0),
    inrRounds: funding.filter((r) => r.currency === 'INR' && Number.isFinite(r.amountValue)).length,
    noAmount: funding.filter((r) => !Number.isFinite(r.amountValue)).length,
  };
  // Biggest rounds, in each currency apart — no conversion, so no single ranking across the two.
  const biggest = (cur) => funding.filter((r) => r.currency === cur && Number.isFinite(r.amountValue)).sort((a, b) => b.amountValue - a.amountValue || String(b.date).localeCompare(String(a.date))).slice(0, 6);
  // Valuation by stage — only valuations a headline states.
  const valuations = STAGES.map((s) => {
    const vs = funding.filter((r) => r.stage === s.id && r.valuation).map((r) => ({ ...valuationValue(r.valuation), r })).filter((v) => v.currency);
    const usd = vs.filter((v) => v.currency === 'USD'), inr = vs.filter((v) => v.currency === 'INR');
    return { stage: s.id, label: s.label, rounds: funding.filter((r) => r.stage === s.id).length, stated: vs.length, medianUsdMn: median(usd.map((v) => v.value)), medianInrCr: median(inr.map((v) => v.value)), examples: vs.slice(0, 3).map((v) => v.r),
      // Where each valuation was read: the round's own headline, a press report found by research, or a
      // company database (Inc42's company pages) — the last is an estimate and is said to be one.
      items: vs.map((v) => ({ company: v.r.company, text: v.r.valuation, date: v.r.date, round: v.r.round, from: v.r.valuationFrom ? (v.r.valuationFrom.source === 'database' ? 'database' : 'press') : 'headline',
        url: v.r.valuationFrom?.url || v.r.url || null, publisher: v.r.valuationFrom?.publisher || v.r.publisher || null, quote: v.r.valuationFrom?.quote || v.r.title || null })) };
  });
  // Each company: its latest stage, its city, its segment.
  const companies = priv.map((p) => {
    const ai = aiByName(p.name);
    const latest = (p.rounds || []).find((r) => (r.kind || 'funding') === 'funding') || null;
    const seg = general ? null : segmentOf([p.name, p.about?.text, p.facts?.what?.text, ai?.profile?.description, ai?.profile?.businessModel, ...(p.rounds || []).map((r) => r.title)]);
    // The desk's defence research (a company's "fit") is about the Defence theme; it says nothing in another.
    const fit = general && !segmentList ? null : p.facts?.fit || null;
    const texts = [p.name, p.about?.text, p.facts?.what?.text, ai?.profile?.description, ...(p.rounds || []).map((r) => r.title)];
    return { key: p.key, name: p.name, family: p.family, stage: latest ? stageOf(latest.stage) : 'unspecified', latest, rounds: (p.rounds || []).length,
      city: companyCity(p, ai), segment: segmentList ? sectorSegmentOf(segmentList, { reviewed: p.facts?.segment, subsector: p.subsector, texts })?.id || null : general ? (p.subsector || p.sector || null) : seg ? seg.id : null, ai: !!ai,
      about: (fit?.replacesAbout || segmentList ? p.facts?.what?.text : null) || ai?.profile?.description || p.about?.text || p.facts?.what?.text || null, fit };
  });
  const cities = new Map();
  for (const c of companies) if (c.city?.city) { const k = c.city.city.name; const e = cities.get(k) || { city: c.city.city, companies: [] }; e.companies.push(c); cities.set(k, e); }
  const topCities = [...cities.values()].sort((a, b) => b.companies.length - a.companies.length || a.city.name.localeCompare(b.city.name));
  const generalSegments = () => {
    const n = new Map(); for (const c of companies) if (c.segment) n.set(c.segment, (n.get(c.segment) || 0) + 1);
    return [...[...n.keys()].sort((a, b) => n.get(b) - n.get(a) || a.localeCompare(b)).map((label) => ({ id: label, label })), { id: null, label: 'Not stated' }];
  };
  const segments = (segmentList ? [...segmentList, { id: null, label: 'Not stated' }] : general ? generalSegments() : [...SEGMENTS, { id: null, label: 'Not stated' }]).map((s) => {
    const cs = companies.filter((c) => c.segment === s.id);
    const rs = funding.filter((r) => cs.some((c) => c.key === r.companyKey));
    return { id: s.id, label: s.label, companies: cs.length, rounds: rs.length, usdRounds: rs.filter((r) => r.currency === 'USD' && Number.isFinite(r.amountValue)).length, usdMn: rs.reduce((a, r) => a + (r.currency === 'USD' && Number.isFinite(r.amountValue) ? r.amountValue : 0), 0), inrCr: rs.reduce((a, r) => a + (r.currency === 'INR' && Number.isFinite(r.amountValue) ? r.amountValue : 0), 0), names: cs.map((c) => c.name) };
  }).filter((s) => s.companies);
  // Investors: unique per year, and the most active over the whole capture.
  const invRounds = new Map();
  for (const r of funding) for (const name of investorsOf(r.investors)) { const k = name.toLowerCase(); const e = invRounds.get(k) || { name, rounds: [], companies: new Set() }; e.rounds.push(r); e.companies.add(r.company); invRounds.set(k, e); }
  const investorsByYear = years.map((y) => ({ year: y, unique: [...invRounds.values()].filter((e) => e.rounds.some((r) => yearOf(r.date) === y)).length }));
  const topInvestors = [...invRounds.values()].sort((a, b) => b.rounds.length - a.rounds.length || b.companies.size - a.companies.size || a.name.localeCompare(b.name)).slice(0, 12)
    .map((e) => ({ name: e.name, rounds: e.rounds.length, companies: [...e.companies], latest: e.rounds.map((r) => r.date).filter(Boolean).sort().at(-1) || null }));
  // Exits: an acquisition or merger of a theme company the captures report.
  const exits = rounds.filter((r) => r.kind === 'acquisition' || r.kind === 'merger');
  // The listed industry, read like a sector page: totals and medians over the companies that carry each figure.
  // The industry is the companies the theme can place: a reading from their own filings (they sell to the
  // forces, are a defence business, or supply one), or an exchange industry of Aerospace & Defence. A company
  // whose filings only mention the theme (TCS, a bank) is listed under them, never in the industry's totals.
  // Every public row is a listed company — an SME or BSE-only listing carries no NSE symbol but is still
  // listed (Innomet, a B2B2G supplier, was left out of the table for want of one).
  const allListed = pub.filter((r) => r.ticker || r.key || r.name);
  const isCore = theme?.listedSegments ? (r) => !!r.segment : general
    ? (r) => (r.why || []).some((w) => /name carries/.test(w)) || !!(themeWords && r.industry && themeWords.test(r.industry))
    : (r) => r.reading !== 'unknown' || /aerospace|defen[cs]e/i.test(r.industry || '');
  const listed = allListed.filter(isCore), mentions = allListed.filter((r) => !isCore(r));
  const caps = listed.filter((r) => Number.isFinite(r.marketCapCr));
  // A sector theme's listed companies, by segment: how many, how big, what they trade at and how they moved.
  const pos = (rows, f) => rows.map((r) => r[f]).filter((v) => Number.isFinite(v) && v > 0);
  const bySegment = (theme?.listedSegments || []).map((s) => { const rows = listed.filter((r) => r.segment === s.id);
    return { id: s.id, label: s.label, companies: rows.length, marketCapCr: rows.reduce((a, r) => a + (Number.isFinite(r.marketCapCr) ? r.marketCapCr : 0), 0), medianPe: median(pos(rows, 'pe')), medianPb: median(pos(rows, 'pb')),
      change1m: weighted(rows, 'change1m'), change6m: weighted(rows, 'return6m'), names: [...rows].sort((a, b) => (b.marketCapCr ?? -1) - (a.marketCapCr ?? -1)).map((r) => r.name) }; }).filter((s) => s.companies);
  const industry = {
    bySegment,
    companies: listed.length, b2b2g: listed.filter((r) => r.reading === 'b2b2g' || r.reading === 'both').length, direct: listed.filter((r) => r.reading === 'direct').length, prime: listed.filter((r) => r.reading === 'prime').length,
    marketCapCr: caps.reduce((a, r) => a + r.marketCapCr, 0), withCap: caps.length,
    medianPe: median(listed.map((r) => r.pe).filter((v) => Number.isFinite(v) && v > 0)), withPe: listed.filter((r) => Number.isFinite(r.pe) && r.pe > 0).length,
    medianPb: median(listed.map((r) => r.pb).filter((v) => Number.isFinite(v) && v > 0)), withPb: listed.filter((r) => Number.isFinite(r.pb) && r.pb > 0).length,
    // A market-cap-weighted move of the companies that carry both figures — how the sector moved, by size.
    change1d: weighted(listed, 'change1d'), change1m: weighted(listed, 'change1m'), change6m: weighted(listed, 'return6m'),
  };
  // A file built before the Report's fields existed carries no round list and no market figures: those
  // are "not built yet", never zero rounds or a ₹0 industry.
  const built = { rounds: (d.private || []).some((p) => Array.isArray(p.rounds)), listed: (d.public || []).some((p) => 'marketCapCr' in p || 'pe' in p) };
  // Which months the funding capture covers: a year outside them is missing from our records, not quiet.
  const month = (m) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const spans = d.inputs?.fundingSpans || [];
  const records = spans.length > 1 ? `Our funding records cover ${spans.map(([a, b], i) => (i === spans.length - 1 ? `${month(a)} onwards` : a === b ? month(a) : `${month(a)} to ${month(b)}`)).join(', then ')}; other months are not counted.` : null;
  return { general, records, sector: !!segmentList, segmentList, leftOut: d.custom?.leftOut || [], built, years, byYear, totals, biggestUsd: biggest('USD'), biggestInr: biggest('INR'), valuations, companies, topCities, unplaced: companies.filter((c) => !c.city?.city), segments,
    investorsByYear, topInvestors, investorCount: invRounds.size, exits, industry, listed: [...listed].sort((a, b) => (b.marketCapCr ?? -1) - (a.marketCapCr ?? -1)),
    mentions: [...mentions].sort((a, b) => (b.marketCapCr ?? -1) - (a.marketCapCr ?? -1)) };
}
function weighted(rows, field) {
  const xs = rows.filter((r) => Number.isFinite(r[field]) && Number.isFinite(r.marketCapCr) && r.marketCapCr > 0);
  const w = xs.reduce((a, r) => a + r.marketCapCr, 0);
  return w ? { value: Math.round(xs.reduce((a, r) => a + r[field] * r.marketCapCr, 0) / w * 10) / 10, n: xs.length } : { value: null, n: 0 };
}
