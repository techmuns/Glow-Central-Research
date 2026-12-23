// GLOW-OWNED. B5: the Private Market's sector news — reads public/data/private-sector-news.json, built
// once per news capture by scripts/build-private-sector-news.mjs. Read on first use (the card opening),
// never on a page load. A failed read is a stated failure, never an empty sector.
import { revalidatedJson } from '../core/store.js';

let data = null, state = 'idle', error = null, pending = null, queued = null;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });

// Every call revalidates (a conditional GET, 304 when unmoved), so a reader who keeps the page open
// sees each new capture. Listeners hear only a change: a new file, or a read starting, failing or recovering.
const stamp = (v) => (v ? `${v.generatedAt || ''}|${v.newsCapturedAt || ''}` : '');
export function load() {
  // A read asked for while one is in flight gets its own follow-up read, once: the file may have moved
  // after the first read was sent (a page shown again, Refresh, a popup opened mid-read).
  if (pending) return (queued ||= pending.then(() => { queued = null; return load(); }));
  const before = `${state}|${error || ''}|${stamp(data)}`;
  if (state === 'idle' || state === 'failed') { state = 'loading'; emit(); }
  pending = revalidatedJson('data/private-sector-news.json').then((value) => {
    if (value?.version !== 1 || !value.sectors || typeof value.sectors !== 'object') throw Error('Invalid sector news file');
    data = stamp(value) === stamp(data) ? data : value; state = 'ready'; error = null;
  }).catch((e) => { error = e?.message || 'unreadable'; state = data ? 'ready' : 'failed'; })
    .finally(() => { pending = null; if (`${state}|${error || ''}|${stamp(data)}` !== before) emit(); });
  return pending;
}
export const status = () => state;
export const readError = () => error;
export const meta = () => ({ newsCapturedAt: data?.newsCapturedAt || null, generatedAt: data?.generatedAt || null, windowDays: data?.windowDays || 30 });
/** { count, items } for one sector; null when the sector has no word list (so no reading was made). */
export const forSector = (sector) => (data?.sectors && Object.hasOwn(data.sectors, sector) ? data.sectors[sector] : null);
/** Every sector the file reads, by number of headlines in the window. */
export const sectorsByCount = () => Object.entries(data?.sectors || {}).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).map(([s]) => s);
