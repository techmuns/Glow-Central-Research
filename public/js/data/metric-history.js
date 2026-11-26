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

let indexPromise = null;
const shardPromises = new Map();

function loadIndex() {
  if (!indexPromise) {
    indexPromise = revalidatedJson(HISTORY_INDEX).catch((err) => { indexPromise = null; throw err; });
  }
  return indexPromise;
}

function loadShard(shard) {
  if (!shardPromises.has(shard)) {
    shardPromises.set(shard, revalidatedJson(shardPath(shard)).catch((err) => { shardPromises.delete(shard); throw err; }));
  }
  return shardPromises.get(shard);
}

/**
 * One company's history, as a state:
 *   { status: 'ok', record, entry }            — captured (entry: { readAt, basis, partial? })
 *   { status: 'not-captured', failed? }        — the capture has not reached it, or could not read it
 *                                               (failed: { reason, at } from the index)
 *   { status: 'error', message }               — this browser could not read the files
 *   { status: 'no-symbol' }                    — the company has no NSE symbol to look up
 */
export async function loadHistory(ticker) {
  const t = String(ticker || '').trim().toUpperCase();
  if (!t) return { status: 'no-symbol' };
  let index;
  try { index = await loadIndex(); } catch (e) { return { status: 'error', message: `the history index could not be read (${e?.message || e})` }; }
  const entry = index?.companies?.[t];
  if (!entry) return { status: 'not-captured', failed: index?.failed?.[t] || null, generatedAt: index?.generatedAt || null };
  let shard;
  try { shard = await loadShard(shardOf(t)); } catch (e) { return { status: 'error', message: `the history file could not be read (${e?.message || e})` }; }
  const record = shard?.companies?.[t];
  if (!record) return { status: 'not-captured', failed: index?.failed?.[t] || null, generatedAt: index?.generatedAt || null };
  return { status: 'ok', record, entry, failed: index?.failed?.[t] || null };
}

/** Test hook: forget what was read, so a suite can serve a different fixture. */
export function _reset() { indexPromise = null; shardPromises.clear(); }
