// data/call-reading.js — the browser half of the con-call transcript reader (worker/call-reading.mjs).
// GLOW-OWNED. Finds the company's newest transcript in the con-call feed, shows the saved reading for
// free, and asks for a new one only when a reader presses the button or writes a 5-Minute Idea.
//
// One reading per transcript for the whole desk: the Worker keeps it, this module only holds what this
// page has already been told. A failed read is a state with a reason, never "no guidance given".
import { latestTranscript } from './call-reading-shared.js';
import * as concalls from './concall-scans.js';

const ROUTE = 'api/call-reading';
const READ_TIMEOUT_MS = 310_000;
const held = new Map();       // transcript url -> a ready reading, or a final refusal
const inflight = new Map();   // transcript url -> promise
const listeners = new Set();

const emit = (ticker) => { for (const fn of listeners) { try { fn(ticker); } catch { /* a closed popup's painter */ } } };
/** Called with a ticker whenever its reading changes (a report being written may fetch it). */
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/**
 * { transcript: { url, date, newerCall } | null, known }. `known` is false when the feed on this page
 * carries no document links at all (its committed fallback file never does), so "no transcript on record"
 * is never said on the strength of a list that could not have shown one.
 */
async function lookUp(ticker) {
  if (!concalls.isLoaded()) await concalls.load();
  const rows = concalls.all();
  return { transcript: latestTranscript(ticker, rows), known: rows.some((r) => r.documents?.length) };
}

const failed = (reason, extra = {}) => ({ state: 'failed', reason, ...extra });
const accept = (body) => {
  if (body?.ok !== true) return failed(body?.reason || 'read-unavailable');
  if (body.state === 'ready' && body.reading) return { state: 'ready', reading: body.reading, readAt: body.readAt || null, model: body.model || null };
  if (body.state === 'none') return { state: 'none', inProgress: body.inProgress === true };
  return failed(body.reason || 'read-unavailable', { retryAt: body.retryAt || null });
};
const requestOf = ({ ticker, name }, transcript) => ({ ticker: String(ticker || '').toUpperCase(), company: name || ticker, date: transcript.date, url: transcript.url });

/** What the desk already holds for the newest transcript. Free: nothing is read or spent. */
export async function savedCall(company) {
  let found;
  try { found = await lookUp(company.ticker); } catch { found = { transcript: null, known: false }; }
  const { transcript } = found;
  if (!transcript) return { state: 'no-transcript', reason: found.known ? 'no-transcript' : 'list-unavailable', transcript: null };
  if (held.has(transcript.url)) return { ...held.get(transcript.url), transcript };
  if (inflight.has(transcript.url)) return { state: 'none', inProgress: true, transcript };
  let result;
  try {
    // A static origin has no Worker, so there is no reader here at all: a supported mode, not a failure.
    const res = await fetch(`${ROUTE}?${new URLSearchParams(requestOf(company, transcript))}`, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if ([404, 405, 501].includes(res.status)) return { state: 'no-reader', transcript };
    result = /json/i.test(res.headers.get('content-type') || '') ? accept(await res.json().catch(() => null)) : failed('read-unavailable');
  } catch { result = failed('read-unavailable'); }
  if (result.state === 'ready') held.set(transcript.url, result);
  return { ...result, transcript };
}

async function consume(res) {
  const type = res.headers.get('content-type') || '';
  if (!/ndjson/i.test(type)) return /json/i.test(type) ? accept(await res.json().catch(() => null)) : failed('read-unavailable');
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return failed('timeout');   // the connection ended before a checked answer arrived
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.type === 'result') return accept(event);
    }
  }
}

/** Read the newest transcript, or join a read already running. At most one model call, saved for the desk. */
export async function readCall(company) {
  const saved = await savedCall(company);
  if (['ready', 'no-transcript', 'no-reader'].includes(saved.state)) return saved;
  const { transcript } = saved;
  if (!inflight.has(transcript.url)) {
    inflight.set(transcript.url, (async () => {
      let result;
      try {
        result = await consume(await fetch(ROUTE, {
          method: 'POST', signal: AbortSignal.timeout(READ_TIMEOUT_MS),
          headers: { 'content-type': 'application/json', accept: 'application/x-ndjson, application/json' },
          body: JSON.stringify(requestOf(company, transcript)),
        }));
      } catch (error) { result = failed(/abort|timeout/i.test(error?.name || '') ? 'timeout' : 'read-unavailable'); }
      if (result.state === 'ready') held.set(transcript.url, result);
      return result;
    })().finally(() => { inflight.delete(transcript.url); emit(String(company.ticker).toUpperCase()); }));
    emit(String(company.ticker).toUpperCase());
  }
  return { ...await inflight.get(transcript.url), transcript };
}

// Reasons a second try cannot change: the document itself, the day's allowance, or no reader at all.
const SETTLED = new Set(['no-transcript', 'no-document', 'unsupported-source', 'too-large', 'issuer-mismatch', 'no-key', 'budget', 'retry-exhausted', 'missing-link', 'unsupported-format', 'empty']);
const SECOND_TRY_WAIT_MS = 130_000;

/**
 * The newest transcript, for a report about to be written. A passing failure is tried once more first: Garware's
 * report of 25 Dec 2026 was written without its October call, and blamed its margin on tariff refunds that the
 * finance head had put at ₹11 crore of ₹381 crore on that very call. The same reading worked minutes later.
 */
export async function readCallForReport(company, { read = readCall, wait = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, isCurrent = () => true } = {}) {
  const first = await read(company);
  if (first.state !== 'failed' || !first.transcript || SETTLED.has(first.reason)) return first;
  const due = Number(first.retryAt) - now();
  await wait(Math.min(SECOND_TRY_WAIT_MS, Math.max(3_000, Number.isFinite(due) ? due + 1_000 : 0)));
  return isCurrent() ? read(company) : first;
}
