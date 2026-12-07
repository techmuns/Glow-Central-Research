// GLOW-OWNED. B5: the Private Market's sector news — reads public/data/private-sector-news.json, built
// once per news capture by scripts/build-private-sector-news.mjs. Read on first use (the card opening),
// never on a page load. A failed read is a stated failure, never an empty sector.
import { revalidatedJson } from '../core/store.js';

let data = null, state = 'idle', error = null, pending = null;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });

export function load() {
  if (pending) return pending;
  if (state === 'idle' || state === 'failed') { state = 'loading'; emit(); }
  pending = revalidatedJson('data/private-sector-news.json').then((value) => {
    if (value?.version !== 1 || !value.sectors || typeof value.sectors !== 'object') throw Error('Invalid sector news file');
    data = value; state = 'ready'; error = null;
  }).catch((e) => { error = e?.message || 'unreadable'; state = data ? 'ready' : 'failed'; })
    .finally(() => { pending = null; emit(); });
  return pending;
}
export const status = () => state;
export const readError = () => error;
export const meta = () => ({ newsCapturedAt: data?.newsCapturedAt || null, generatedAt: data?.generatedAt || null, windowDays: data?.windowDays || 30 });
/** { count, items } for one sector; null when the sector has no word list (so no reading was made). */
export const forSector = (sector) => (data?.sectors && Object.hasOwn(data.sectors, sector) ? data.sectors[sector] : null);
/** Every sector the file reads, by number of headlines in the window. */
export const sectorsByCount = () => Object.entries(data?.sectors || {}).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).map(([s]) => s);
