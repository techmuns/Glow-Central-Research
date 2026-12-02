// data/metric-history.js — the browser side of the metric-history capture. GLOW-OWNED.
//
// Reads public/data/metric-history/index.json once (which companies are captured, when, and which
// could not be read and why), then the ONE shard a company lives in, on demand — a chip click on the
// Framework popup, never a page load. The shapes and every derivation are in metric-history-shared.js.
//
// Nothing is fetched that the index does not list: a missing file is a 404, and a 404 is a console
// error, so a company the capture has not reached is answered from the index ("not captured yet"),
// not by asking for its shard. A failed read is a stated state, never an empty history.

import { revalidatedJson } from '../core/store.js';
import { HISTORY_INDEX, shardOf, shardPath } from './metric-history-shared.js';
import { renamedTo } from './announcement-identity.js';

// A read is reused for REUSE_MS, then asked again: the capture commits during the day, and a desk
// that keeps the dashboard open must see newly captured companies and refreshed figures without a
// reload. Asking again is cheap — revalidatedJson sends the validator, an unchanged file is a 304.
export const REUSE_MS = 10 * 60 * 1000;
const reads = new Map();   // path → { promise, at }

function read(path) {
  const held = reads.get(path);
  if (held && Date.now() - held.at < REUSE_MS) return held.promise;
  const entry = { at: Date.now(), promise: null };
  // A re-read after the window must reach the server: the service worker answers a plain no-cache
  // read from its held copy and refreshes only behind it, which would paint the old history for
  // another whole window. `fresh` is the store's own path past it.
  entry.promise = revalidatedJson(path, held ? { fresh: true } : {}).catch((err) => { if (reads.get(path) === entry) reads.delete(path); throw err; });
  reads.set(path, entry);
  return entry.promise;
}
const loadIndex = () => read(HISTORY_INDEX);
const loadShard = (shard) => read(shardPath(shard));

/**
 * One company's history, as a state:
 *   { status: 'ok', record, entry }            — captured (entry: { readAt, basis, partial? })
 *   { status: 'not-captured', failed? }        — the capture has not reached it, or could not read it
 *                                               (failed: { reason, at } from the index)
 *   { status: 'error', message }               — this browser could not read the files
 *   { status: 'no-symbol' }                    — the company has no NSE symbol to look up
 */
export async function loadHistory(ticker) {
  const raw = String(ticker || '').trim().toUpperCase();
  if (!raw) return { status: 'no-symbol' };
  // The capture keys a renamed company by its current symbol (HEG → HEGAM); so does the lookup.
  const t = renamedTo(raw) || raw;
  let index;
  try { index = await loadIndex(); } catch (e) { return { status: 'error', message: `the history index could not be read (${e?.message || e})` }; }
  // A renamed company not yet read under its new symbol is still found under the old one.
  const key = index?.companies?.[t] ? t : index?.companies?.[raw] ? raw : t;
  const entry = index?.companies?.[key];
  if (!entry) return { status: 'not-captured', failed: index?.failed?.[t] || index?.failed?.[raw] || null, generatedAt: index?.generatedAt || null };
  let shard;
  try { shard = await loadShard(shardOf(key)); } catch (e) { return { status: 'error', message: `the history file could not be read (${e?.message || e})` }; }
  const record = shard?.companies?.[key];
  if (!record) return { status: 'not-captured', failed: index?.failed?.[key] || null, generatedAt: index?.generatedAt || null };
  return { status: 'ok', record, entry, failed: index?.failed?.[key] || null };
}

/** Test hook: forget what was read, so a suite can serve a different fixture. */
export function _reset() { reads.clear(); }
