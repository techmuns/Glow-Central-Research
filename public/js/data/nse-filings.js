// NSE's latest window + retained captures. Search never loses yesterday on a successful poll.
import { conditionalJson, revalidatedJson, readEntry, writeEntry, KEYS } from '../core/store.js';
import { filterByScope } from './scope.js';
import { HISTORY_DAYS, capturedRows, filingKey, firstHistoryDay, inHistoryRange, mergeFilings } from './nse-history-shared.js';

export const LIVE_ID = 'nse-filings';
export const POLL_MS = 90000;
export { HISTORY_DAYS };

// Injected readers let tests exercise reloads, rollovers and failures without production I/O.
export function createNseFeed({
  now = Date.now,
  readLive = () => conditionalJson('api/nse-announcements', { key: KEYS.nseFilings, optional: true }),
  readSnapshot = () => revalidatedJson('data/nse-announcements.json', { optional: true }),
  readIndex = () => revalidatedJson('data/nse-filings/index.json', { optional: true }),
  readDay = (day) => revalidatedJson(`data/nse-filings/${day}.json`, { optional: true }),
  // Migrate the old raw-response cache before the next HTTP 200 replaces its rolling window.
  readSaved = async () => (await readEntry(KEYS.nseFilingsHistory)) || readEntry(KEYS.nseFilings),
  save = (value) => writeEntry(KEYS.nseFilingsHistory, { value }),
} = {}) {
  let held = [];
  let retained = [];
  let source = {};
  let index = null;
  let windowDays = 7;
  let loaded = false;
  let loading = null;
  let refreshing = null;
  let generation = 0;
  let indexFailed = false;
  const loadedDays = new Map();
  const failedDays = new Set();
  const pendingDays = new Map();
  const subscribers = new Set();
  const emit = () => subscribers.forEach((fn) => fn());
  const safe = async (read) => { try { return await read(); } catch { return null; } };
  const valid = (payload) => payload?.ok !== false && Array.isArray(payload?.rows);
  const from = () => firstHistoryDay(windowDays, now());

  // Every payload of one read is merged in ONE pass over the retained ninety days. Merging the
  // snapshot and then the live window separately walked about 90,000 filings four times in one
  // task, which is what pushed All Alerts past its main-thread budget on 20 Dec 2026.
  function absorb(payloads) {
    if (!payloads.length) return;
    const cutoff = firstHistoryDay(90, now());
    const lists = payloads.map(capturedRows);
    retained = mergeFilings(retained, ...lists).filter((row) => inHistoryRange(row, cutoff));
    held = mergeFilings(held, ...lists).filter((row) => inHistoryRange(row, cutoff));
  }
  function note(payload, origin, checkedAt) {
    const capturedAt = payload.capturedAt || null;
    if (!source.capturedAt || Date.parse(capturedAt || '') >= Date.parse(source.capturedAt)) {
      source = { capturedAt, checkedAt, origin, degraded: payload.degraded || null };
    }
  }
  function ingest(payload, origin, checkedAt) {
    if (!valid(payload)) return false;
    absorb([payload]);
    note(payload, origin, checkedAt);
    return true;
  }

  async function readSources(gen) {
    // The snapshot is a history input even when the live route succeeds, not just a fallback.
    const [snapshot, live, archive] = await Promise.all([safe(readSnapshot), safe(readLive), safe(readIndex)]);
    if (gen !== generation) return;
    const snapshotOk = valid(snapshot);
    const liveOk = !!live && [200, 304].includes(live.status) && valid(live.value);
    // Live after the snapshot, as before: on an equal observation time the later list wins.
    absorb([snapshotOk && snapshot, liveOk && live.value].filter(Boolean));
    if (snapshotOk) note(snapshot, 'snapshot', now());
    if (liveOk) note(live.value, 'live', live.checkedAt || now());
    if (!liveOk) source = { ...source, degraded: 'Live NSE feed unavailable; showing retained captures.' };
    indexFailed = !Array.isArray(archive?.days);
    if (!indexFailed) index = archive;
    if (!liveOk && !snapshotOk && !held.length && !index) throw new Error('No NSE filings or captured history could be loaded.');
    await save({ rows: retained, capturedAt: source.capturedAt, degraded: source.degraded });
  }

  async function loadHistory(days = windowDays, { updateWindow = true } = {}) {
    const requestedDays = HISTORY_DAYS.includes(Number(days)) ? Number(days) : 7;
    if (updateWindow) windowDays = requestedDays;
    const cutoff = firstHistoryDay(requestedDays, now());
    const gen = generation;
    const needed = (index?.days || []).filter((entry) =>
      /^(\d{4}-\d{2}-\d{2}|undated)$/.test(entry.day) && (entry.day === 'undated' || entry.day >= cutoff));
    const queue = needed.filter((entry) => !loadedDays.has(entry.day) || loadedDays.get(entry.day) !== entry.revision || failedDays.has(entry.day));
    // At most four archive requests in flight; 90 days must not fan out ninety requests.
    const fetched = [];
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length) {
        const entry = queue.shift();
        const requestKey = `${entry.day}:${entry.revision || ''}`;
        let pending = pendingDays.get(requestKey);
        if (!pending) {
          pending = safe(() => readDay(entry.day));
          pendingDays.set(requestKey, pending);
        }
        const payload = await pending;
        if (gen !== generation) return;
        if (!valid(payload) || (Number.isInteger(entry.count) && payload.rows.length !== entry.count)) {
          pendingDays.delete(requestKey);
          failedDays.add(entry.day); continue;
        }
        // Kept in flight until merged below, so a concurrent read reuses this payload.
        fetched.push({ entry, payload, requestKey });
      }
    }));
    if (gen === generation && fetched.length) {
      // ONE merge for every day read. Merging each day as it arrived re-sorted the whole retained
      // history once per day (79 times for ninety days, about five seconds of main thread). The
      // lists are reversed so ties resolve as the day-by-day merges did: what was held wins, then
      // the day read first. Observation timestamps let newer archive corrections win without
      // reverting live ones.
      held = mergeFilings(...fetched.map((item) => capturedRows(item.payload)).reverse(), held);
      for (const { entry } of fetched) { loadedDays.set(entry.day, entry.revision); failedDays.delete(entry.day); }
    }
    for (const { requestKey } of fetched) pendingDays.delete(requestKey);
    if (gen === generation) emit();
    return rows();
  }

  async function build() {
    const gen = generation;
    const saved = await safe(readSaved);
    if (gen !== generation) return;
    if (saved?.value) ingest(saved.value, 'store', saved.savedAt);
    await readSources(gen);
    if (gen !== generation) return;
    await loadHistory();
    if (gen !== generation) return;
    loaded = true;
    return { rows: rows(), meta: meta() };
  }

  function load() {
    if (loading) return loading;
    if (loaded) return Promise.resolve({ rows: rows(), meta: meta() });
    const pending = build();
    loading = pending;
    void pending.finally(() => { if (loading === pending) loading = null; }).catch(() => {});
    return pending;
  }

  function refresh() {
    if (refreshing) return refreshing;
    const pending = (async () => {
      const gen = generation;
      const before = new Set(held.map(filingKey));
      await readSources(gen);
      if (gen !== generation) return { added: 0, total: 0 };
      await loadHistory();
      if (gen !== generation) return { added: 0, total: 0 };
      return { added: held.filter((row) => !before.has(filingKey(row))).length, total: rows().length, checked: 1, failed: source.degraded || indexFailed || failedDays.size ? 1 : 0 };
    })();
    refreshing = pending;
    void pending.finally(() => { if (refreshing === pending) refreshing = null; }).catch(() => {});
    return pending;
  }

  // Reuse unchanged windows; the IST cutoff still advances on quiet date rollovers.
  const windows = new Map();
  function windowRows(days) {
    const cutoff = firstHistoryDay(days, now()), cached = windows.get(days);
    if (cached?.input === held && cached.cutoff === cutoff) return cached.rows;
    const rows = held.filter((row) => inHistoryRange(row, cutoff));
    windows.set(days, { input: held, cutoff, rows });
    return rows;
  }
  const rows = () => windowRows(windowDays);
  function meta() {
    const list = rows();
    const resolved = list.filter((row) => row.ticker).length;
    return {
      ...source, count: list.length, resolved, unresolved: list.length - resolved,
      windowDays, from: from(), archiveDays: index?.days?.length || 0,
      historyUnavailable: indexFailed,
      missingDays: [...failedDays].filter((day) => day === 'undated' || day >= from()),
      allMissingDays: [...failedDays],
    };
  }

  return {
    load, refresh, loadHistory, rows, all: rows, meta,
    retainedRows: () => windowRows(90),
    isLoaded: () => loaded,
    rowKey: filingKey,
    idsHeld: () => new Set(held.map(filingKey)),
    forScope: (scope, holdings = [], list = rows()) => filterByScope(list, scope, holdings),
    onChange: (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); },
    startLive: (live) => {
      live.register(LIVE_ID, { intervalMs: POLL_MS, fetcher: refresh });
      live.start(LIVE_ID, { fresh: true });
    },
    stopLive: (live) => live.stop(LIVE_ID),
    invalidate: () => {
      generation++;
      held = []; retained = []; source = {}; index = null; loaded = false; loading = null; refreshing = null;
      windows.clear();
      loadedDays.clear(); failedDays.clear(); pendingDays.clear(); indexFailed = false;
    },
  };
}

export const { load, refresh, loadHistory, rows, all, retainedRows, meta, isLoaded, rowKey, idsHeld,
  forScope, onChange, startLive, stopLive, invalidate } = createNseFeed();
