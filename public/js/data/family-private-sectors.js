// GLOW-OWNED. B3 (client call, Dec 2026): "sector news for the private companies". The family's private
// companies carry no sector in the book, and most have no captured funding round to borrow one from, so
// the sector-news panel offered almost nothing under Portfolio. This is the REVIEWED list of the sector
// each one is in, on the private market's own sector names (private-sector-terms.js), with the reason.
//
// Two rules:
//  1. A sector is written here only where the company's own name, or what it is widely known to do,
//     states it. A holding company, a trading firm or an industrial maker that fits none of the sector
//     word lists is left OUT, and the panel names it as "sector not known" — never a nearest guess.
//  2. A sector on the company's own captured deal wins over this list (it is the publisher's filing).
//
// Pure: no DOM, no network.
import { nameKey } from './private-companies.js';

export const FAMILY_PRIVATE_SECTORS = [
  { name: 'Assetgro Fintech', sector: 'Fintech', basis: 'its name' },
  { name: 'EduGorilla', sector: 'Edtech', basis: 'an online test-preparation platform' },
  { name: 'FH Edutech', sector: 'Edtech', basis: 'its name' },
  { name: 'Matrix Gas And Renewables', sector: 'Cleantech', basis: 'its name (renewables)' },
  { name: 'Onix Renewable', sector: 'Cleantech', basis: 'its name (renewables)' },
  { name: 'Rays Power Experts', sector: 'Cleantech', basis: 'a solar power developer' },
  { name: 'Perplexity', sector: 'AI', basis: 'an AI search company' },
  { name: 'Third Eye Distillery', sector: 'Alcoholic Beverages', basis: 'its name (distillery)' },
  { name: 'HyprKytchen', sector: 'Foodtech', basis: 'a cloud-kitchen company' },
  { name: 'Zenith Leisure Holidays', sector: 'Traveltech', basis: 'its name (holidays)' },
  { name: 'InCred Holdings', sector: 'Fintech', basis: 'a lending and financial-services group' },
  { name: 'Home Pecked E-Marketplace Services', sector: 'Ecommerce', basis: 'its name (e-marketplace)' },
  { name: 'Nzuri Pune Knowledge Park', sector: 'Proptech', basis: 'a real-estate (business park) company' },
  { name: 'Integris Medtech', sector: 'Healthtech', basis: 'its name (medtech)' },
  // B3 (8 Dec 2026): found by a web search of each company — what it does, with the page that says so.
  { name: 'Aksum Trademart', sector: 'Ecommerce', basis: 'a B2B raw-material supply platform for MSMEs (steel, scrap, chemicals)', source: 'https://yourstory.com/smbstory/aksum-trademart-scaas-supply-chain-service-msme-sme-corporates' },
  { name: 'Collabmates', sector: 'Enterprise Tech', basis: 'runs LikeMinds — chat and community software for apps', source: 'https://www.preqin.com/data/profile/asset/likeminds/399321' },
  { name: 'Electromech Infraprojects', sector: 'Infrastructure', basis: 'an MEP contractor, mostly for data centres', source: 'https://www.chittorgarh.com/ipo/electromech-infraprojects-ipo/3291/' },
  { name: 'Food Square', sector: 'Retail', basis: 'a gourmet supermarket chain in Mumbai (Landcraft Retail)', source: 'https://www.indianretailer.com/news/retail-india-news-landcraft-retail-debuts-gourmet-store-bandra-west' },
  { name: 'Head Infotech', sector: 'Media & Entertainment', basis: 'runs the online skill-gaming site Ace2three', source: 'https://www.easyleadz.com/company/head-infotech---ace2threecom' },
  { name: 'Mother India Forming', sector: 'Manufacturing', basis: 'a maker of roll-formed metal sections and tubes', source: 'https://elevatorworld.com/?p=71258' },
  { name: 'Oilmax Energy', sector: 'Oil & Gas', basis: 'an oil and gas exploration and production company', source: 'https://oilmax.in/' },
  { name: 'Radiant Innovative Manufacturing', sector: 'Manufacturing', basis: 'a maker of engineering-plastic auto components', source: 'https://www.chittorgarh.com/ipo/radiant-innovative-ipo/2240/' },
  { name: 'Rurash Financials', sector: 'Financial Services', basis: 'a distributor of unlisted shares, mutual funds and AIFs', source: 'https://www.outlookmoney.com/outlook-money-spotlight/interview-with-ranjit-jha-ceo-rurash-financials-fintech-and-future-8803' },
  { name: 'Since 99 Apparel', sector: 'Ecommerce', basis: 'the company behind Freakins, an online denim brand', source: 'https://inc42.com/company/freakins/' },
  { name: 'SKS Fasteners', sector: 'Manufacturing', basis: 'a maker of high-tensile fasteners for automobiles', source: 'https://www.tofler.in/sks-fasteners-limited/company/U27109PN1996PLC131826' },
  { name: 'Spray Engineering Devices', sector: 'Manufacturing', basis: 'builds evaporation and crystallisation plants for sugar and distilleries', source: 'https://www.energy-xprt.com/companies/spray-engineering-devices-ltd-85575' },
  { name: 'Telawne Power', sector: 'Power & Electrical Equipment', basis: 'a maker of power and distribution transformers', source: 'https://constructionreviewonline.com/telawne-power-equipments-private-limited/' },
  { name: 'URB Ventures', sector: 'Proptech', basis: 'real estate services behind the UrbanWrk flexible-workspace brand', source: 'https://yourstory.com/2025/05/urbanwrk-focuses-design-sustainability-flex-market' },
  { name: 'WE Voise', sector: 'Cleantech', basis: 'WeVOIS — technology-led solid-waste management for cities', source: 'https://www.marcamoney.com/wevois-raises-36-crore-in-series-a-funding-round-led-by-negen-capital-and-vyom-wealth' },
  { name: 'Zippmat', sector: 'Ecommerce', basis: 'a B2B buying platform for construction materials', source: 'https://yourstory.com/2022/09/funding-alert-zippmat-raises-10m-in-a-seed-round-led-matrix-partners-india-startup' },
  // The sector each of these is filed under on its own captured funding round — a fallback for when the
  // round is not in view (that capture's own sector still wins wherever the round is).
  { name: 'Autocracy Machinery', sector: 'Agritech', basis: 'filed under Agritech on its own funding round' },
  { name: 'Big Bang Boom Solutions', sector: 'Deeptech', basis: 'filed under Deeptech on its own funding round' },
  { name: 'DrinkPrime', sector: 'Ecommerce', basis: 'filed under Ecommerce on its own funding round' },
  { name: 'Everest Fleet', sector: 'Traveltech', basis: 'filed under Traveltech on its own funding round' },
  { name: 'Hoopr', sector: 'Media & Entertainment', basis: 'filed under Media & Entertainment on its own funding round' },
  { name: 'Innoviti', sector: 'Fintech', basis: 'filed under Fintech on its own funding round' },
  { name: 'Karban Envirotech', sector: 'Ecommerce', basis: 'filed under Ecommerce on its own funding round' },
  { name: 'NoPo Nanotechnologies', sector: 'Deeptech', basis: 'filed under Deeptech on its own funding round' },
  { name: 'Runable', sector: 'AI', basis: 'filed under AI on its own funding round' },
  { name: 'ScrapUncle', sector: 'Consumer Services', basis: 'filed under Consumer Services on its own funding round' },
  { name: 'StayVista', sector: 'Traveltech', basis: 'filed under Traveltech on its own funding round' },
  { name: 'Zepto', sector: 'Consumer Services', basis: 'filed under Consumer Services on its own funding round' },
];

// Searched, and NOT placed — with what the search found, so the screen can say why rather than only that.
export const FAMILY_PRIVATE_UNPLACED = [
  { name: 'A K Enterprises', why: 'dozens of unrelated firms share this name; nothing ties one to this holding' },
  { name: 'EMA Preferred Shares', why: 'preference shares whose issuer the statement does not name' },
  { name: 'FH Enable', why: 'an investment LLP; the company it holds is not public' },
  { name: 'Inflexor Technologies', why: 'most likely a stake in a venture fund, not one company' },
  { name: 'Procyon Enterprise', why: 'an LLP registered only as rental and leasing; no business found' },
  { name: 'Sky Enable Tech', why: 'an LLP with no website or news; likely an investment vehicle' },
  { name: 'Sky Vision Cure', why: 'an LLP registered under health activities; no business found' },
  { name: 'Transigo Fleet', why: 'an LLP registered under transport; no business found' },
  { name: 'Variance PT Ventures', why: 'an angel-investment LLP; the company it holds is not public' },
];
const UNPLACED_BY_KEY = new Map(FAMILY_PRIVATE_UNPLACED.map((x) => [nameKey(x.name), x.why]));
/** Why a family private company has no sector, where a search found something to say; else null. */
export const unplacedWhy = (name) => UNPLACED_BY_KEY.get(nameKey(name)) || null;

const BY_KEY = new Map(FAMILY_PRIVATE_SECTORS.map((x) => [nameKey(x.name), x]));

/** The reviewed sector of one family private company, or null where none is written down. */
export function reviewedSectorOf(company) {
  for (const n of [company?.name, company?.legalName, ...(company?.aliases || [])]) {
    const hit = n && BY_KEY.get(nameKey(n));
    if (hit) return hit;
  }
  return null;
}

/**
 * Every family private company placed in a sector: its own captured deal's sector first, else the
 * reviewed list. `dealSectorOf(company)` returns a sector from the captured deals or null.
 * Returns { bySector: Map<sector, [{name, from}]>, unknown: [name] } — `from` is 'deal' or 'reviewed'.
 */
export function familySectors(companies, dealSectorOf = () => null) {
  const bySector = new Map(), unknown = [];
  for (const c of companies || []) {
    const fromDeal = dealSectorOf(c);
    const reviewed = fromDeal ? null : reviewedSectorOf(c);
    const sector = fromDeal || reviewed?.sector;
    if (!sector) { unknown.push(c.name); continue; }
    if (!bySector.has(sector)) bySector.set(sector, []);
    bySector.get(sector).push({ name: c.name, from: fromDeal ? 'deal' : 'reviewed', basis: reviewed?.basis || null, source: reviewed?.source || null });
  }
  for (const list of bySector.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  unknown.sort((a, b) => a.localeCompare(b));
  return { bySector, unknown };
}
