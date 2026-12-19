// Broker reports for AI Alerts and All Alerts — read from data/broker-reports.json, which the runner
// builds out of the retained Telegram research channel (scripts/build-broker-reports.mjs). The page
// never reads the 10 MB Telegram archive for this; the derived file is small and conditional.
import { revalidatedJson } from '../core/store.js';
import { record, istDay } from './alert-records.js';
import { AI_ALERT_WINDOW_DAYS } from '../core/alert-window.js';
import { BROKER_FEED, BROKER_OLDER_FILE, BROKER_RECENT_DAYS, brokerImportance, brokerHeadline, brokerCall, brokerDirection } from './broker-reports-shared.js';

const PATH = 'data/broker-reports.json';
let file = null;
let error = null;
const subscribers = new Set();
export const onChange = (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); };
const emit = () => subscribers.forEach((fn) => { try { fn(); } catch (err) { console.error('[broker-reports] subscriber failed', err); } });

function valid(value) {
  if (value?.schemaVersion !== 1 || !Array.isArray(value.reports)) throw new Error('Broker reports file could not be read');
  return value;
}

/** Load, or revalidate, the derived file. A failed read keeps the copy already held. */
export async function load() {
  try {
    const next = valid(await revalidatedJson(PATH));
    // A revalidation parses a fresh object even when nothing moved; only a new build is a change,
    // or every collection that loads this file would announce one and collect again.
    const changed = next.generatedAt !== file?.generatedAt;
    if (changed) carryBoundary(file, next);
    file = next; error = null;
    if (changed) emit();
  } catch (err) {
    error = err?.message || 'Broker reports unavailable';
    if (!file) throw err;
  }
  return file;
}

// Days 31-60 of the window, read only by the screens that show them (loadOlder). A file built before
// the split names no older file and already carries the whole window.
let older = null, olderError = null;
// REPORTS THAT CROSSED FROM ONE FILE TO THE OTHER. A rebuild moves the reports of day 31 out of the
// landing file into the older one. A landing file newer than the older part held here would drop them
// until the older part of the same build is read, so they are carried over from the previous landing
// file until then (review, 19 Dec 2026).
let carried = [];
function carryBoundary(previous, next) {
  if (!previous || next.olderFile !== BROKER_OLDER_FILE || !next.from || !next.fileFrom) { carried = []; return; }
  const ids = new Set(next.reports.map((r) => r.id));
  // Only days the new build files in its older part: a report newer than that which left the landing
  // file was removed by the build, and one older than the window has aged out.
  const moved = [...carried, ...previous.reports].filter((r) => !ids.has(r.id)
    && String(r.publishedAt || '') >= next.from && String(r.publishedAt || '') < next.fileFrom);
  carried = [...new Map(moved.map((r) => [r.id, r])).values()];
}
const olderCurrent = () => !!older && older.generatedAt === file?.generatedAt;
let combined = null, combinedOf = [null, null, null];
export async function loadOlder() {
  if (!file) { try { await load(); } catch { return null; } }
  if (file?.olderFile !== BROKER_OLDER_FILE) return null;
  try {
    const next = valid(await revalidatedJson(`data/${BROKER_OLDER_FILE}`));
    const changed = next.generatedAt !== older?.generatedAt || olderError;
    older = next; olderError = null;
    if (olderCurrent()) carried = [];
    if (changed) emit();
  } catch (err) {
    // Whatever is held stays (the last 30 days, an earlier older part and the reports that crossed
    // over); the failed read is recorded either way, and readFeed says which days it leaves unconfirmed.
    const message = err?.message || 'Older broker reports unavailable';
    const changed = message !== olderError;
    olderError = message;
    if (changed) emit();
  }
  return older;
}
export const olderLoaded = () => !!older || (!!file && file.olderFile !== BROKER_OLDER_FILE);

export const isLoaded = () => !!file;
// One array for both parts, rebuilt only when either file changes, so caches keyed on it hold.
export const reports = () => {
  if (!file) return [];
  if (!older && !carried.length) return file.reports;
  if (combinedOf[0] !== file || combinedOf[1] !== older || combinedOf[2] !== carried) {
    const ids = new Set(file.reports.map((r) => r.id));
    const extra = [...carried, ...(older?.reports || [])].filter((r) => {
      if (ids.has(r.id) || String(r.publishedAt || '') < String(file.from || '')) return false;
      ids.add(r.id); return true;
    });
    combined = [...file.reports, ...extra];
    combinedOf = [file, older, carried];
  }
  return combined;
};
export const meta = () => (file
  ? { generatedAt: file.generatedAt, captureCheckedAt: file.captureCheckedAt, windowDays: file.windowDays, counts: file.counts, error }
  : { error });

const shiftDay = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// One event per report, kept on the report object so a re-read hands every cache beneath it the
// same event. The day decides which brokers count as "in the window", so it is part of the key.
const events = new WeakMap();
export function brokerRecord(r, brokersInWindow = 1) {
  const held = events.get(r);
  if (held?.brokersInWindow === brokersInWindow) return held.event;
  const importance = brokerImportance(r, brokersInWindow);
  const call = brokerCall(r);
  const event = record({
    id: `broker:${r.id}`, row: r, at: r.publishedAt, ticker: r.ticker || null, company: r.company || r.named,
    headline: brokerHeadline(r),
    detail: `${r.points || r.reportTitle || 'No report title printed.'} · Broker report as posted on the Telegram research channel; the report itself is not read.`,
    url: r.url, kind: 'broker-report',
    direction: brokerDirection(r), importance: importance.high ? 'high' : 'low',
    // A resolved company, a date and the post's own link: the same bar the filings meet.
    aiEligible: !!r.ticker && !!istDay(r.publishedAt) && !!r.url,
    signalReason: call ? `The broker's own call: ${call}.` : 'The post prints no rating, target or upside; no direction is inferred.',
    importanceReason: importance.reason,
    brokerReport: r,
  });
  events.set(r, { brokersInWindow, event });
  return event;
}

/** The feed as the alert collector reads it. */
export function readFeed({ day } = {}) {
  if (!file) return { events: [], status: 'failed', asOf: null, reachesToday: false,
    note: error ? `Broker reports could not be read: ${error}` : 'Broker reports have not been read yet.' };
  const today = day || istDay(new Date().toISOString());
  const first = shiftDay(today, -(AI_ALERT_WINDOW_DAYS - 1));
  // Distinct brokers per company inside the alert window — two or more makes each report material.
  // THE WHOLE WINDOW, BOTH FILES (19 Dec 2026). The landing file holds the last 30 days; All Alerts
  // shows the full window once the older part lands (the source's load starts it). Until then, or if it
  // cannot be read, the note says which days are shown rather than calling 30 days the window.
  const all = reports();
  const split = file.olderFile === BROKER_OLDER_FILE;
  const missingOlder = split && !older;
  // An older part from an earlier build is read with the reports that crossed over since; it is
  // complete only once the older part of this build is read.
  const staleOlder = split && !!older && !olderCurrent();
  const shownDays = missingOlder ? BROKER_RECENT_DAYS : file.windowDays;
  const brokers = new Map();
  for (const r of all) {
    const d = istDay(r.publishedAt);
    if (!r.ticker || !d || d < first || d > today) continue;
    if (!brokers.has(r.ticker)) brokers.set(r.ticker, new Set());
    brokers.get(r.ticker).add(r.broker.toLowerCase());
  }
  const checked = file.captureCheckedAt || file.generatedAt;
  // A failed or partial Telegram collection is this feed's failure too, whatever this file's read.
  const upstream = file.captureHealth || {};
  const degraded = !!error || ((missingOlder || staleOlder) && !!olderError) || upstream.failed === true || upstream.partial === true;
  return {
    events: all.map((r) => brokerRecord(r, brokers.get(r.ticker)?.size || 1)),
    status: degraded ? 'failed' : 'ok', asOf: checked, reachesToday: !degraded && !!istDay(checked) && istDay(checked) >= today,
    note: `Broker report titles from the Telegram research channel over the last ${shownDays} days: ${all.length} reports, ${all.filter((r) => !r.ticker).length} not matched to an NSE symbol and left unassigned.${missingOlder ? (olderError ? ` Days ${BROKER_RECENT_DAYS + 1}-${file.windowDays} could not be read (${olderError}); the most recent ${BROKER_RECENT_DAYS} days are shown.` : ` Days ${BROKER_RECENT_DAYS + 1}-${file.windowDays} are still being read.`) : staleOlder ? (olderError ? ` The latest read of days ${BROKER_RECENT_DAYS + 1}-${file.windowDays} failed (${olderError}); an earlier copy is shown, with the reports that have moved there since.` : ` Days ${BROKER_RECENT_DAYS + 1}-${file.windowDays} are being refreshed; an earlier copy is shown.`) : olderError ? ` The latest re-check of days ${BROKER_RECENT_DAYS + 1}-${file.windowDays} failed (${olderError}); the copy from this same build is shown.` : ''} Ratings and targets appear only where a post printed them; report PDFs are not read.${error ? ' The latest check failed; the last file read is shown.' : ''}${!error && (upstream.failed || upstream.partial) ? ` The latest Telegram collection ${upstream.failed ? 'failed' : 'was partial'}${upstream.lastRunAt ? ` (${upstream.lastRunAt})` : ''}; the reports shown are the last good read.` : ''}`,
    revision: file.generatedAt,
  };
}

export { BROKER_FEED };
