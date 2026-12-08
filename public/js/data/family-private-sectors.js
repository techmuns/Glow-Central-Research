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
];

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
    bySector.get(sector).push({ name: c.name, from: fromDeal ? 'deal' : 'reviewed', basis: reviewed?.basis || null });
  }
  for (const list of bySector.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  unknown.sort((a, b) => a.localeCompare(b));
  return { bySector, unknown };
}
