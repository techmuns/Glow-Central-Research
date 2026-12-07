// GLOW-OWNED. C1–C9: reads one theme's tracker file (public/data/themes/<id>.json), built after every
// capture by scripts/build-theme-tracker.mjs. Read when the Themes view opens. A failed read is a stated
// failure, never an empty theme.
import { revalidatedJson } from '../core/store.js';

const cache = new Map(); // id -> { state, data, error, pending }
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });
const entry = (id) => cache.get(id) || cache.set(id, { state: 'idle', data: null, error: null, pending: null }).get(id);

export function load(id) {
  const e = entry(id);
  if (e.pending) return e.pending;
  if (e.state !== 'ready') { e.state = 'loading'; emit(); }
  e.pending = revalidatedJson(`data/themes/${encodeURIComponent(id)}.json`).then((value) => {
    if (value?.version !== 1 || value.themeId !== id || !Array.isArray(value.public) || !Array.isArray(value.private) || !Array.isArray(value.signals)) throw Error('Invalid theme tracker file');
    e.data = value; e.state = 'ready'; e.error = null;
  }).catch((error) => { e.error = error?.message || 'unreadable'; e.state = e.data ? 'ready' : 'failed'; })
    .finally(() => { e.pending = null; emit(); });
  return e.pending;
}
export const status = (id) => entry(id).state;
export const data = (id) => entry(id).data;
export const readError = (id) => entry(id).error;

// "What is new since I last looked" (C3): the newest signal date this device has seen, per theme.
const SEEN_KEY = 'glow:themes:seen:v1';
const readSeen = () => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const lastSeen = (id) => (typeof readSeen()[id] === 'string' ? readSeen()[id] : null);
export function markSeen(id, day) {
  if (!day) return;
  try { const v = readSeen(); if (!v[id] || v[id] < day) { v[id] = day; localStorage.setItem(SEEN_KEY, JSON.stringify(v)); } } catch {}
}
