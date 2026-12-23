// GLOW-OWNED. C1–C9 (client call, Dec 2026): the theme engine. Pure: no DOM, no network. Read by
// scripts/build-theme-tracker.mjs (which builds each theme's tracker from the committed captures) and by
// the Themes view.
//
// A THEME IS THE DESK'S OWN LABEL, NOT GICS (C4): "we can call anything a sector… it's basically a theme".
// Each theme states, in words, what is in it and what is kept aside, and carries the reviewed words that
// put a filing, a headline or a funding round into it. Nothing here is a judgement about a company: every
// reading the tracker makes from these rules is printed with the record it came from.
//
// THE FIRST THEME (C6) is the client's own case study, in his words: "components for defense… anyone who
// is selling key components, critical components to these businesses… I don't want suppliers to
// government… businesses which are not directly feeding to or selling to government but to other
// businesses who are selling to government" (C7, "B2B2G"). So a listed company's reading comes from
// WHO ITS ORDERS ARE FROM, as its own exchange filings state:
//   • an order from a defence business (HAL, BEL, Mazagon Dock, L&T, Tata Advanced Systems, …)
//     → supplies defence businesses (B2B2G — the target, "2nd order");
//   • an order from the Ministry of Defence, DRDO or the armed forces
//     → sells directly to government ("1st order" — kept aside as a separate vertical);
//   • both → both, shown with the counts; none named → not known yet, and said so.

import { HEALTHTECH_DEFINITION, HEALTHTECH_NOISE, HEALTHTECH_REPORT, HEALTH_SEGMENTS, LISTED_SEGMENTS, LISTED_NAMES, listedHealthSegment } from './theme-healthtech.js';

const rx = (src, flags = 'i') => new RegExp(src, flags);

/** Buyers that ARE the government (the client's "selling directly to government"). */
const GOVERNMENT_BUYERS = [
  'Ministry of Defen[cs]e', '\\bMoD\\b', 'Department of Military Affairs', 'Department of Defen[cs]e(?: Production| Research)?',
  '\\bDRDO\\b', 'Defen[cs]e Research (?:and|&) Development', 'Indian Army', 'Indian Navy', 'Indian Air Force', '\\bIAF\\b',
  'Indian Coast Guard', 'Coast Guard', 'Border Security Force', '\\bBSF\\b', '\\bCRPF\\b', '\\bITBP\\b', 'Assam Rifles',
  'Ministry of Home Affairs', 'Army (?:Base|Ordnance|Headquarters)', 'Naval Dockyard', 'Military Engineer Services', '\\bMES\\b',
  'Office of DG', 'Directorate General', 'Government of India', '\\bGoI\\b',
];
/** Defence businesses that sell to the government (the client's intermediary layer, "Bharat Forge"). */
const DEFENCE_PRIMES = [
  '\\bHAL\\b(?!\\s+Offshore)', 'Hindustan Aeronautics', '\\bBEL\\b', 'Bharat Electronics', '\\bBDL\\b', 'Bharat Dynamics',
  'Mazagon Dock', 'Garden Reach', '\\bGRSE\\b', 'Cochin Shipyard', 'Goa Shipyard', 'Hindustan Shipyard', '\\bBEML\\b',
  'BrahMos', 'Larsen (?:&|and) Toubro', '\\bL&T\\b', 'Tata Advanced Systems', '\\bTASL\\b', 'Bharat Forge', 'Kalyani Strategic',
  'Adani Defen[cs]e', 'Mahindra Defen[cs]e', 'Solar (?:Industries|Defen[cs]e)', 'Munitions India', 'Armoured Vehicles Nigam',
  'Advanced Weapons and Equipment India', 'Yantra India', 'Gliders India', 'India Optel', 'Troop Comforts', 'Mishra Dhatu',
  'Boeing', 'Airbus', 'Lockheed', 'Safran', 'Thales', 'Dassault', 'Elbit', 'Rafael', 'Israel Aerospace', '\\bIAI\\b',
  'Raytheon', '\\bRTX\\b', 'Collins Aerospace', 'General Electric', '\\bGE Aerospace\\b', 'Rolls-Royce', 'Pratt (?:&|and) Whitney',
  'Honeywell Aerospace', 'Leonardo', '\\bMBDA\\b', 'Saab', 'Embraer', 'Data Patterns?', 'Astra Microwave', 'Zen Technologies',
];

/** Buyers whose orders are defence work by their nature: an order from one of these places a company in
 *  the theme even when the filing uses none of the theme's words. Diversified buyers (L&T, BEML, Bharat
 *  Forge, Cochin Shipyard, foreign aircraft makers) and generic government names (Government of India,
 *  a Directorate General) are left out: their orders count only when the filing itself is about defence. */
const DEFENCE_ONLY_BUYERS = [
  '\\bHAL\\b(?!\\s+Offshore)', 'Hindustan Aeronautics', '\\bBEL\\b', 'Bharat Electronics', '\\bBDL\\b', 'Bharat Dynamics',
  'Mazagon Dock', 'Garden Reach', '\\bGRSE\\b', 'Goa Shipyard', 'BrahMos', 'Tata Advanced Systems', '\\bTASL\\b', 'Kalyani Strategic',
  'Adani Defen[cs]e', 'Mahindra Defen[cs]e', 'Solar Defen[cs]e', 'Munitions India', 'Armoured Vehicles Nigam',
  'Advanced Weapons and Equipment India', 'Yantra India', 'Gliders India', 'India Optel', 'Troop Comforts',
  'Ministry of Defen[cs]e', '\\bMoD\\b', 'Department of Military Affairs', 'Department of Defen[cs]e(?: Production| Research)?',
  '\\bDRDO\\b', 'Defen[cs]e Research (?:and|&) Development', 'Indian Army', 'Indian Navy', 'Indian Air Force', '\\bIAF\\b',
  'Coast Guard', 'Border Security Force', '\\bBSF\\b', 'Army (?:Base|Ordnance|Headquarters)', 'Naval Dockyard', 'Military Engineer Services',
];

export const THEMES = [{
  id: 'defence-components',
  label: 'Components for Defence (India)',
  short: 'Defence components',
  askedBy: 'Client call, Dec 2026: “Let’s start with components for defense.”',
  // C7 in the client's words, so the rule cannot drift from what he asked for.
  include: 'Businesses that supply components, technology or software to the defence businesses that sell to the government — an intermediary layer between the company and the government (B2B2G).',
  exclude: 'Businesses that sell directly to the government (Ministry of Defence, DRDO, the armed forces) are kept aside as a separate vertical — lumpy, and exposed to government payment delays.',
  // A filing or headline is in the theme when it carries one of these words. "Tejas" is left out on
  // purpose: it is also Tejas Networks and Tejas Cargo, two companies outside the theme.
  words: rx('\\b(?:defen[cs]e|aerospace|drones?|UAVs?|UAS|missiles?|radars?|avionics|DRDO|warships?|submarines?|armou?red|ammunition|munitions?|military|Indian (?:Army|Navy|Air Force)|BrahMos|Hindustan Aeronautics|Bharat Electronics|Mazagon Dock|Ministry of Defen[cs]e|electronic warfare|counter[- ]drone|night vision|ballistic|propellants?|explosives?)\\b'),
  // Headlines that carry a theme word in another sense: a person's or a case's "defence", recruitment
  // notices. Left out of the signals.
  noise: rx('(?:[\'’]s defen[cs]e\\b|\\bin defen[cs]e of\\b|\\bdefen[cs]e (?:lawyer|counsel|attorney|team|argument)s?\\b|\\bAgniveer\\b|merit list|admit card|\\brecruitment\\b|\\bvacanc(?:y|ies)\\b|\\bsalary\\b|\\bpension\\b|\\bcricket\\b|\\bfootball\\b|\\bdefen[cs]e stocks?\\b)'),
  // A headline is about India when it says so or names an Indian buyer or company.
  india: rx('\\b(?:India|Indian|Indigenous|DRDO|HAL|BEL|BDL|Bharat|Hindustan|Mazagon|Garden Reach|Cochin|BrahMos|Tejas|Atmanirbhar|Make in India|Rajnath|Ministry of Defen[cs]e|IAF|DAC|crore|Rs\\.?|₹)\\b'),
  // A listed company whose own name says it is in the theme.
  nameWords: rx('\\b(?:aerospace|defen[cs]e|aero ?space)\\b'),
  // Listed companies the classification files under aerospace & defence (data/sector-kpis.json group).
  kpiGroups: ['aerospace_defense'],
  // Private deals filed under these sub-sectors (spelled as the sources spell them), or whose company or
  // headline carries the theme's words.
  privateSubsectors: rx('^(?:defen[cs]e ?tech|drone ?tech|drones?|aerial vehicles|aeriel vehicles|aerospace)$'),
  governmentBuyers: rx(GOVERNMENT_BUYERS.join('|')),
  defencePrimes: rx(DEFENCE_PRIMES.join('|')),
  defenceOnlyBuyers: rx(DEFENCE_ONLY_BUYERS.join('|')),
  // C5: the sector map's drivers and blockers, as WORDS in a headline (a topic reading, never a verdict).
  driverWords: rx('\\b(?:approv(?:es|ed|al|als)|clears?|cleared|DAC|AoN|acceptance of necessity|orders?|contracts?|exports?|indigeni[sz]ation|Make in India|self-reliance|Atmanirbhar|budget|capex|procurement|tenders?|positive indigenisation list|emergency procurement|L1)\\b'),
  blockerWords: rx('\\b(?:delays?|delayed|cancel(?:s|led|lation)?|scrap(?:s|ped)?|probe|penalty|blacklist(?:ed)?|shortages?|import dependence|bottlenecks?|cuts?|halt(?:s|ed)?|bans?|banned|default(?:s|ed)?|slowdown|setback|grounded)\\b'),
  // C9: the defence PROGRAMMES ("procurements, raises, program, portfolio impact" — the US hedge-fund format
  // the client showed). A headline or filing joins a programme when it names it; every pattern is narrow
  // enough not to catch a person or another company (Akash, Dhruv and Astra need a missile/helicopter word).
  programmes: [
    { id: 'tejas', label: 'Tejas / LCA fighter', re: rx('\\b(?:Tejas (?:Mk|Mark|LCA|fighters?|jets?|aircraft)|LCA(?: Tejas| Mk)|Light Combat Aircraft)(?![A-Za-z])') },
    { id: 'amca', label: 'AMCA stealth fighter', re: rx('\\b(?:AMCA|Advanced Medium Combat Aircraft)(?![A-Za-z])') },
    { id: 'fighters', label: 'Rafale / Su-30 / MRFA fighters', re: rx('\\b(?:Rafale|Su-?30(?:\\s?MKI)?|MRFA|multi[- ]role fighters?)(?![A-Za-z])') },
    { id: 'helicopters', label: 'Helicopters (LCH Prachand, ALH Dhruv, LUH)', re: rx('\\b(?:Prachand|Light Combat Helicopters?|LCH|ALH(?: Dhruv)?|Dhruv (?:helicopters?|Mk)|LUH|Light Utility Helicopters?)(?![A-Za-z])') },
    { id: 'transport', label: 'C-295 / transport aircraft', re: rx('\\b(?:C-?295|transport aircraft)(?![A-Za-z])') },
    { id: 'brahmos', label: 'BrahMos missile', re: rx('\\bBrahMos(?![A-Za-z])') },
    { id: 'air-defence', label: 'Air defence (Akash, QRSAM, MRSAM, S-400)', re: rx('\\b(?:Akash(?:teer|[- ]NG| Prime| missiles?)|QRSAM|MRSAM|S-?400|air defen[cs]e systems?)(?![A-Za-z])') },
    { id: 'strategic-missiles', label: 'Agni / Prithvi / Astra missiles', re: rx('\\b(?:Agni-?\\s?(?:[IVX]+|\\d|Prime)|Agni missiles?|Prithvi|Astra (?:Mk|missiles?|BVRAAM))(?![A-Za-z])') },
    { id: 'artillery', label: 'Artillery & rockets (ATAGS, Pinaka, K9 Vajra)', re: rx('\\b(?:ATAGS|Pinaka|Dhanush|K9 Vajra|howitzers?|artillery guns?)(?![A-Za-z])') },
    { id: 'armour', label: 'Tanks & armoured vehicles (Arjun, Zorawar, FRCV)', re: rx('\\b(?:Arjun (?:Mk|tanks?|MBT)|Zorawar|FRCV|main battle tanks?|light tanks?|armou?red vehicles?)(?![A-Za-z])') },
    { id: 'submarines', label: 'Submarines (Project 75I, Scorpene)', re: rx('\\b(?:P-?75I?|Project[- ]75I?|Scorpene|Kalvari|submarines?)(?![A-Za-z])') },
    { id: 'warships', label: 'Warships & carriers (Project 17A, INS Vikrant)', re: rx('\\b(?:P-?17A|Project[- ]17A|Nilgiri[- ]class|frigates?|destroyers?|corvettes?|INS Vikrant|aircraft carriers?|warships?)(?![A-Za-z])') },
    { id: 'drones', label: 'Drones & UAVs (MQ-9B, Heron, CATS)', re: rx('\\b(?:MQ-?9B|Predator drones?|Heron|CATS Warrior|Ghatak|UAVs?|UAS|drones?|counter[- ]drone)(?![A-Za-z])') },
    { id: 'aewc', label: 'Netra AEW&C / AWACS', re: rx('\\b(?:Netra|AEW&C|AWACS)(?![A-Za-z])') },
    { id: 'trainers', label: 'Trainer aircraft (HTT-40, Hawk)', re: rx('\\b(?:HTT-?40|Hawk trainers?|basic trainers?)(?![A-Za-z])') },
    { id: 'idex', label: 'iDEX / ADITI (innovation grants)', re: rx('\\b(?:iDEX|Innovations for Defen[cs]e Excellence|ADITI)(?![A-Za-z])') },
  ],
  // C1, found AUTOMATICALLY: a headline in the news capture that names an investor or analyst house and
  // carries the theme's words is listed under Theses as "found in the news", newest first, linked. A
  // name in a headline, not a verified view: the row says which house matched.
  thesisHouses: rx('\\b(?:Goldman Sachs|Morgan Stanley|J\\.?\\s?P\\.?\\s?Morgan|JPMorgan|Jefferies|Nomura|CLSA|Citi(?:group)?|UBS|Bernstein|HSBC|Macquarie|BofA|Bank of America|Kotak (?:Institutional|Securities)|Motilal Oswal|ICICI Securities|Nuvama|Antique Stock|Axis (?:Capital|Securities)|Emkay|Elara|Ambit|InCred Equities|Prabhudas Lilladher|PL Capital|Choice Broking|Anand Rathi|Sequoia|Peak XV|Accel|Blume|Lightspeed|Elevation Capital|Chiratae|Kalaari|3one4|Speciale Invest|Bessemer|Tiger Global|SoftBank|Nexus Venture|Stellaris|Bharat Innovation Fund|Inflexor|Venture Catalysts|Lets Venture|LetsVenture|Mumbai Angels|Indian Angel Network|A91|Kedaara|ChrysCapital|Temasek|GIC|KKR|Blackstone|Bain Capital)\\b'),
  // C1: what VCs, sell-side analysts and others have published on the theme. Each entry is a real,
  // published source found by web search on 7 Dec 2026; `covers` is our one-line summary of what the
  // search result says it covers — NOT a quote — so open the source before relying on it.
  theses: [
    { publisher: 'Blume Ventures', kind: 'VC', title: 'Blume Perspectives 2026 — The DefenseTech Awakening: How Crisis Became Catalyst', url: 'https://blume.vc/commentaries/blume-perspectives-2026-the-defensetech-awakening-how-crisis-became-catalyst', covers: 'A VC’s view of Indian defence tech becoming an investable category.' },
    { publisher: 'Goldman Sachs (reported by Business Standard)', kind: 'Sell-side', date: '2025-10-03', title: 'Goldman Sachs turns bullish on India’s aerospace & defense sector', url: 'https://www.business-standard.com/markets/news/goldman-sachs-turns-bullish-on-india-s-aerospace-defense-sector-125100300325_1.html', covers: 'Prefers private defence firms over state-owned ones; notes heavier working capital and execution risk for private firms.' },
    { publisher: 'Goldman Sachs (reported by The Tribune)', kind: 'Sell-side', title: 'Exports a major growth area for Indian defence companies: Goldman Sachs', url: 'https://www.tribuneindia.com/news/business/exports-a-major-growth-area-for-indian-defence-companies-goldman-sachs', covers: 'Exports as a growth area; suppliers skilled in advanced materials, complex machining and electronics.' },
    { publisher: 'Morgan Stanley (reported by Entrepreneur India)', kind: 'Sell-side', title: 'Morgan Stanley flags gaps in India’s defence export push', url: 'https://india.entrepreneur.com/?p=101409', covers: 'Execution, procurement and technology gaps that could limit defence exports.' },
    { publisher: 'Inc42', kind: 'Press', title: 'India’s Defence Tech Inflection Point: Why VCs Must Suit Up Now', url: 'https://inc42.com/resources/indias-defence-tech-inflection-point-why-vcs-must-suit-up-now/', covers: 'The case for venture investors entering defence tech now.' },
    { publisher: 'Inc42', kind: 'Press', title: 'Decoding The Defence Tech Opportunity In India', url: 'https://inc42.com/resources/decoding-the-defence-tech-opportunity-in-india', covers: 'Long gestation and procurement cycles; OEMs sourcing components from smaller startups.' },
    { publisher: 'Business Today', kind: 'Press', date: '2026-09-08', title: 'India’s Rs 5.67 lakh crore defence opportunity: why private companies could be the biggest beneficiaries', url: 'https://www.businesstoday.in/latest/corporate/story/indias-rs5-67-lakh-crore-defence-opportunity-why-private-companies-could-be-the-biggest-beneficiaries-553964-2026-09-08', covers: 'Private companies’ rising share of listed defence business.' },
    { publisher: 'Zetwerk', kind: 'Industry', title: 'Zetwerk — defence supply chain guidance for suppliers', url: 'https://www.zetwerk.com/?p=5052', covers: 'Where suppliers fit: precision-machined parts, castings, forgings, electronics, cables, sensors, composites, assemblies.' },
    { publisher: 'Mergermarket (ION Analytics)', kind: 'Press', title: 'Indigenous innovation pulls VC investors into India’s defence sector', url: 'https://ionanalytics.com/insights/mergermarket/indigenous-innovation-pulls-vc-investors-into-indias-defence-sector/', covers: 'Venture investors moving into Indian defence.' },
    { publisher: 'KPMG India', kind: 'Consultancy', date: '2025-05', title: 'India’s defence industrial sector: Vision 2047', url: 'https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2025/05/indias-defence-industrial-sector-vision-2047.pdf', covers: 'A long-range view of India’s defence manufacturing base.' },
  ],
}];

export const themeById = (id) => THEMES.find((t) => t.id === id) || null;

/** Is this text (a filing's subject or a headline) about the theme? */
export const isThemeText = (theme, text) => !!text && theme.words.test(String(text));

const ORDER_CUE = /\b(?:orders?|contracts?|purchase orders?|POs?|work orders?|supply orders?|development orders?|LoI|LoA|letter of (?:intent|award|acceptance))\b/i;
/**
 * Who an order filing says the order is from, as `{ name, kind: 'government' | 'prime' }`, or null when
 * the text names no buyer this theme knows. The FIRST buyer named after "from / by / with" wins, so
 * "PO from Mazagon Dock Shipbuilders Limited (Ministry of Defence)" is Mazagon Dock — the company's
 * customer — and not the ministry that owns it.
 */
export function customerOf(theme, text) {
  const s = String(text || '');
  if (!ORDER_CUE.test(s)) return null;
  const tails = [];
  const after = /\b(?:from|by|with)\s+(?:the\s+)?(.{2,160})/gi;
  for (const m of s.matchAll(after)) tails.push(m[1]);
  // "secures HAL orders", "bags BrahMos order"
  const before = /\b(?:secures?|bags?|bagged|receives?|received|wins?|won)\s+(.{2,60}?)\s+(?:orders?|contracts?|POs?)\b/gi;
  for (const m of s.matchAll(before)) tails.push(m[1]);
  for (const tail of tails) {
    const g = theme.governmentBuyers.exec(tail), p = theme.defencePrimes.exec(tail);
    if (!g && !p) continue;
    const prime = p && (!g || p.index <= g.index);
    const hit = prime ? p : g;
    return { name: hit[0].trim(), kind: prime ? 'prime' : 'government' };
  }
  return null;
}
/** Is this an order filing at all? */
export const isOrderText = (text) => ORDER_CUE.test(String(text || '')) && /\b(?:receiv|bag|secur|award|win|won|bags|order from|contract from|LoI|LoA|purchase order)/i.test(String(text || ''));

/** C5: 'blocker', 'driver' or null — a word in the headline, never a verdict. A blocker word wins. */
export function bucketOf(theme, text) {
  const s = String(text || '');
  if (theme.blockerWords.test(s)) return 'blocker';
  if (theme.driverWords.test(s)) return 'driver';
  return null;
}

/**
 * A listed company's B2B2G reading from its order counts.
 * @returns 'b2b2g' | 'direct' | 'both' | 'unknown' (the tracker adds 'prime' for a listed defence buyer)
 */
export function readingOf({ primeOrders = 0, govOrders = 0 } = {}) {
  if (primeOrders && govOrders) return 'both';
  if (primeOrders) return 'b2b2g';
  if (govOrders) return 'direct';
  return 'unknown';
}
export const READING_LABEL = {
  prime: 'Defence business others supply',
  b2b2g: 'Supplies defence businesses (B2B2G)',
  direct: 'Sells directly to government',
  both: 'Both: defence businesses and government',
  unknown: 'Customer not named yet',
};
/** C2: first-order (directly in the sector, selling to the government) vs second-order (supplies them). */
export const ORDER_OF = { prime: '1st order', b2b2g: '2nd order', direct: '1st order', both: '1st & 2nd order', unknown: 'Not known' };
/** True when the named buyer's orders are defence work by nature (see DEFENCE_ONLY_BUYERS). */
export const isDefenceOnlyBuyer = (theme, name) => !!name && theme.defenceOnlyBuyers.test(name);

// ---- C9: the stated value of an order ------------------------------------------------------------------
// The FIRST rupee amount a filing states, in ₹ crore, or a foreign-currency amount kept apart (never
// converted, never summed with rupees). A bare rupee figure ("Rs. 6741660.26") is rupees; one under ₹1 lakh
// is a price or a face value, not an order, and is not read. Nothing is guessed: no amount, no value.
const INR_AMOUNT = /(?:Rs\.?|INR|₹)\s*([0-9][0-9,]*(?:\.\s?[0-9]+)?)\s*((?:lakh|lac)s?\s+crores?|crores?|cr\b\.?|lakhs?|lacs?|million|mn\b|billion|bn\b)?/i;
const FX_AMOUNT = /(?:USD|US\$|EUR|€)\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(million|mn\b|billion|bn\b)?/i;
export function orderValueOf(text) {
  const s = String(text || '');
  const m = INR_AMOUNT.exec(s);
  if (m) {
    const v = Number(m[1].replace(/[,\s]/g, ''));
    const unit = (m[2] || '').toLowerCase();
    if (Number.isFinite(v) && v > 0) {
      // "₹1.2 lakh crore" is 1,20,000 crore — read before the shorter "lakh" (100 lakh = 1 crore).
      const cr = /^(?:lakh|lac)s?\s+crore/.test(unit) ? v * 100000 : /^cr/.test(unit) ? v : /^(?:lakh|lac)/.test(unit) ? v / 100 : /^(?:million|mn)/.test(unit) ? v / 10 : /^(?:billion|bn)/.test(unit) ? v * 100 : v >= 100000 ? v / 1e7 : null;
      if (cr != null && cr < 1e6) return { kind: 'inr', crore: Math.round(cr * 100) / 100, exact: cr, stated: m[0].trim() };
    }
  }
  const f = FX_AMOUNT.exec(s);
  if (f && Number(f[1].replace(/,/g, '')) > 0) return { kind: 'foreign', stated: f[0].trim() };
  return null;
}

// ---- C9: which programmes a text names -----------------------------------------------------------------
export const programmesOf = (theme, text) => (theme.programmes || []).filter((p) => p.re.test(String(text || ''))).map((p) => p.id);

// ---- C4: a theme the desk creates on the screen --------------------------------------------------------
// The desk's own label with its own words, stored on the shared server (data/custom-themes-shared.js) and
// built by the same tracker. A custom theme has no buyer rule (that is the defence theme's B2B2G screen),
// so its companies are read from the words in their own filings and in headlines — said on the screen.
const escRe = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "manufactur*" (G2: a theme made from its name alone) matches the stem with any ending.
const wordRe = (w) => (w.endsWith('*') ? `${escRe(w.slice(0, -1))}[\\w-]*` : escRe(w));
const anyOf = (list, flags) => new RegExp(`(?<![\\w-])(?:${list.map(wordRe).join('|')})(?![\\w-])`, flags);
/** A word as a reader sees it: "manufactur*" reads "manufactur… (any ending)". */
export const wordLabel = (w) => (String(w).endsWith('*') ? `${String(w).slice(0, -1)}… (any ending)` : String(w));
// A short word typed in capitals ("IT", "EV", "GCC") is an acronym and counts only in capitals — "it" is not
// IT, exactly as the form says; every other word or phrase matches in any case. Both halves answer .test().
const SHORT_CAPS = /^[A-Z0-9&]{2,5}$/;
const wordsRe = (list) => {
  const caps = list.filter((w) => SHORT_CAPS.test(w)), rest = list.filter((w) => !SHORT_CAPS.test(w));
  if (!list.length) return /(?!)/;
  if (!caps.length) return anyOf(rest, 'i');
  const cs = anyOf(caps, ''), ci = rest.length ? anyOf(rest, 'i') : null;
  return { test: (text) => cs.test(String(text)) || !!ci?.test(String(text)) };
};
const GENERIC_DRIVERS = 'approv(?:es|ed|al|als)|clears?|cleared|orders?|contracts?|exports?|budget|capex|procurement|tenders?|launch(?:es|ed)?|expan(?:ds|sion)|partnerships?|funding|raises?d?|investments?';
const GENERIC_BLOCKERS = 'delays?|delayed|cancel(?:s|led|lation)?|scrap(?:s|ped)?|probe|penalty|blacklist(?:ed)?|shortages?|bottlenecks?|cuts?|halt(?:s|ed)?|bans?|banned|default(?:s|ed)?|slowdown|setback|layoffs?|shut(?:s|down)?';
const NEVER = /(?!)/;
export function themeFromDefinition(def) {
  return {
    id: def.id, label: def.label, short: def.label, custom: true, general: true, createdBy: def.createdBy || null, createdAt: def.createdAt || null,
    askedBy: `Created on the dashboard${def.createdBy ? ` by ${def.createdBy}` : ''}${def.createdAt ? ` on ${String(def.createdAt).slice(0, 10)}` : ''}.`,
    include: def.include || `Companies and news that carry the words: ${def.words.map(wordLabel).join(', ')}${def.sectors?.length ? `; and every funding round filed under ${def.sectors.join(', ')} in Private Market` : ''}.`,
    exclude: def.exclude || (def.excludeWords?.length ? `Headlines that carry: ${def.excludeWords.join(', ')}.` : 'Nothing is kept aside.'),
    words: wordsRe(def.words), wordList: [...def.words], excludeWordList: [...(def.excludeWords || [])],
    noise: def.excludeWords?.length ? wordsRe(def.excludeWords) : NEVER,
    india: rx('\\b(?:India|Indian|Bharat|crore|Rs\\.?|₹|SEBI|RBI|NSE|BSE|Mumbai|Delhi|Bengaluru|Bangalore|Hyderabad|Chennai|Pune|Gujarat|Maharashtra)\\b'),
    nameWords: wordsRe(def.words), kpiGroups: [], privateSubsectors: NEVER,
    // G1/G2: Private Market sectors whose funding rounds are in the theme by their own filing.
    privateSectors: def.sectors?.length ? new Set(def.sectors) : null, sectors: [...(def.sectors || [])],
    governmentBuyers: NEVER, defencePrimes: NEVER, defenceOnlyBuyers: NEVER,
    driverWords: rx(`\\b(?:${GENERIC_DRIVERS})\\b`), blockerWords: rx(`\\b(?:${GENERIC_BLOCKERS})\\b`),
    programmes: [], thesisHouses: THEMES[0].thesisHouses, theses: [],
  };
}

// ---- The built-in sector themes ------------------------------------------------------------------------
// A built-in theme that is a SECTOR, not a supply chain (Healthtech, 24 Dec 2026): general like a theme the
// desk makes — no buyer rule — but permanent, built every time, with reviewed segments and cited research.
// It is not `custom`: nobody can delete it, and it needs nothing from the shared store.
const sectorTheme = (def, extra) => ({ ...themeFromDefinition(def), custom: false, askedBy: null, ...extra });
THEMES.push(sectorTheme(HEALTHTECH_DEFINITION, {
  noise: rx(HEALTHTECH_NOISE), segments: HEALTH_SEGMENTS, listedSegments: LISTED_SEGMENTS, listedSegmentOf: listedHealthSegment, listedNames: LISTED_NAMES, report: HEALTHTECH_REPORT,
}));
/** Private Market sectors a built-in theme already covers: not offered again as a ready-made sector. */
export const builtInSectors = () => new Set(THEMES.flatMap((t) => (t.sectors || [])));
