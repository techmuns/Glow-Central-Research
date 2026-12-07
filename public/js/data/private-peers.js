// GLOW-OWNED. B1 (client call, Dec 2026): "Netflix has a more like this kind of a feature… if a company
// has been funded, who are the other peers in private market operating in the same sector which we may
// be able to talk to." Pure: no DOM, no network.
//
// A peer is another company whose captured deals are filed under the same sector as this company's
// (sector names already made one by data/private-sectors.js). Closer peers come first:
//   1. the same sub-sector (spelling-independent, `subIdentity`),
//   2. the same business model (B2B / B2C / …),
//   3. the most recent deal.
// Nothing here is a judgement of similarity beyond those three printed fields — the reason each peer is
// listed travels with it (`why`), so the card can say it in words.
import { profileKey } from './private-company-profiles-shared.js';
import { subIdentity } from './private-sectors.js';

const clean = (v) => String(v || '').trim();
const blank = (v) => !clean(v) || /^[-–—_]$/.test(clean(v));
const dayOf = (row) => { const d = clean(row?.dateISO).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };

/** The sectors, sub-sector identities and business models a set of deal rows is filed under. */
function profileOf(rows) {
  const sectors = new Set(), subs = new Map(), models = new Set();
  for (const r of rows) {
    if (!blank(r.sector)) sectors.add(clean(r.sector));
    const id = subIdentity(r.subsector);
    if (id && !subs.has(id)) subs.set(id, clean(r.subsector));
    if (!blank(r.businessModel)) models.add(clean(r.businessModel).toUpperCase());
  }
  return { sectors, subs, models };
}

/**
 * Companies like `name`, from the deal rows the Private Market table holds.
 * @returns {{ sectors: string[], subsectors: string[], total: number, peers: Array<{ name, key, sector, subsector,
 *   businessModel, sameSub: boolean, sameModel: boolean, why: string, deals: number, latest: object }> }}
 *   `total` counts every same-sector company; `peers` is the closest `limit` of them.
 */
export function peersFor(name, rows, { limit = 8 } = {}) {
  const key = profileKey(name);
  const empty = { sectors: [], subsectors: [], total: 0, peers: [] };
  if (!key) return empty;
  const byCompany = new Map();
  for (const r of rows || []) {
    const k = profileKey(r.company); if (!k) continue;
    (byCompany.get(k) || byCompany.set(k, []).get(k)).push(r);
  }
  const own = profileOf(byCompany.get(key) || []);
  if (!own.sectors.size) return { ...empty };
  const out = [];
  for (const [k, list] of byCompany) {
    if (k === key) continue;
    const inSector = list.filter((r) => own.sectors.has(clean(r.sector)));
    if (!inSector.length) continue;
    const theirs = profileOf(inSector);
    const sameSubId = [...theirs.subs.keys()].find((id) => own.subs.has(id)) || '';
    const sameModel = [...theirs.models].some((m) => own.models.has(m));
    const latest = [...inSector].sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || clean(b.publishedAt).localeCompare(clean(a.publishedAt)))[0];
    const sector = clean(latest.sector);
    const subsector = sameSubId ? theirs.subs.get(sameSubId) : (blank(latest.subsector) ? '' : clean(latest.subsector));
    const why = [sameSubId ? `same sub-sector (${subsector})` : `same sector (${sector})`, sameModel ? 'same business model' : ''].filter(Boolean).join(' · ');
    out.push({ name: clean(latest.company), key: k, sector, subsector, businessModel: blank(latest.businessModel) ? '' : clean(latest.businessModel),
      sameSub: !!sameSubId, sameModel, why, deals: list.length, latest });
  }
  out.sort((a, b) => (b.sameSub - a.sameSub) || (b.sameModel - a.sameModel) || dayOf(b.latest).localeCompare(dayOf(a.latest)) || a.name.localeCompare(b.name));
  return { sectors: [...own.sectors], subsectors: [...own.subs.values()], total: out.length, peers: out.slice(0, limit) };
}
