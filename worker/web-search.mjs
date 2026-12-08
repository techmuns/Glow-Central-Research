// worker/web-search.mjs — the SERVER-SIDE Muns web-search caller for the Framework governance pass (A7c).
// GLOW-OWNED. Holds no token of its own: it reads env.MUNS_TOKEN, exactly as worker/muns.mjs and
// worker/finology.mjs do, because a reader's/credential token must NEVER reach the browser (the host-token
// allow-list rule). That is the one deliberate departure from the CGChecklist consumer build, which calls
// Muns straight from the browser with a hardcoded token — here the call is made from the Worker.
//
// It POSTs one free-text prompt to Munshot's web-search-enabled chat endpoint and gets back a single
// `<ans>...</ans>` markdown table, which web-search-shared.js parses into `web` evidence items. Bounded by an
// absolute deadline, and OFF unless explicitly enabled (see webSearchConfigured) so no Muns spend happens
// until an operator turns it on. Every failure is swallowed to an empty result with a reason — a governance
// web pass that cannot run must leave the rest of the Framework answer exactly as it was, never throw.

import { buildGovernanceQuery, webEvidenceFromAns, WEB_SEARCH_MAX_ROWS } from '../public/js/data/web-search-shared.js';

const CHAT_MUNS_URL = 'https://devde.muns.io/chat/chat-muns';
export const MUNS_SERVICE_USER_INDEX = 124;
// 40s (was 20s): a Muns web search often runs past 20s; the answer POST waits 70s and then polls up to 120s.
export const WEB_SEARCH_DEADLINE_MS = 40_000;

/** On only when a token is present AND the flag is explicitly set — so the default (and CI, and any
 *  static origin) spends nothing. Enable by setting the Worker var FRAMEWORK_WEB_SEARCH=1 (with MUNS_TOKEN
 *  present); for the scheduled batch, the same two as workflow env/secret. */
export function webSearchConfigured(env) {
  return !!(env && env.MUNS_TOKEN) && String(env?.FRAMEWORK_WEB_SEARCH || '') === '1';
}

/** POST the prompt to chat-muns and return the raw response text. Throws a reason-tagged error on a missing
 *  token or a non-2xx (401/403 -> 'unauthorised', else 'upstream'); the caller turns any throw into []. */
export async function fetchChatMuns(env, prompt, { deadlineMs = WEB_SEARCH_DEADLINE_MS, fetchImpl = fetch } = {}) {
  const token = env?.MUNS_TOKEN;
  if (!token) throw Object.assign(new Error('no-token'), { reason: 'no-token' });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), deadlineMs);
  try {
    const res = await fetchImpl(CHAT_MUNS_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        tasks: [prompt],
        query_context: { WEB_SEARCH_ENABLED: true, mode: 'fast', chatHistory: [] },
        autoAddUpcoming: false,
        urls: [],
        // A service token must name the user it acts for (chat-muns answers 400 without it, live 8 Dec
        // 2026). The same fixed index the stock-search route already sends with this token (worker/muns.mjs).
        user_index: MUNS_SERVICE_USER_INDEX,
      }),
      signal: ctrl.signal,
    }).catch((err) => {
      // A deadline abort is its own reason, so a saved answer can say the search ran out of time rather
      // than that it failed.
      throw Object.assign(new Error(ctrl.signal.aborted ? 'timeout' : 'network'), { reason: ctrl.signal.aborted ? 'timeout' : 'network' });
    });
    if (!res.ok) {
      // Keep the status and a short, cleaned piece of the provider's own message, so a saved answer says
      // WHY the search failed (one line, no secrets: the request carried the token, the reply does not).
      const raw = await res.text().catch(() => '');
      // Muns wraps its reason as { message: { message: ... } } after a long header; keep the reason itself.
      let reason = raw;
      try { const j = JSON.parse(raw); const m = j?.message?.message ?? j?.message ?? j?.error ?? raw; reason = typeof m === 'string' ? m : JSON.stringify(m); } catch { /* not JSON: keep the text */ }
      const detail = String(reason).replace(/\s+/g, ' ').trim().slice(0, 300);
      throw Object.assign(new Error(`chat-muns ${res.status}`), { reason: res.status === 401 || res.status === 403 ? 'unauthorised' : 'upstream', status: res.status, detail });
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** The governance web-evidence for one company: build the query, call Muns, parse the `<ans>` table into
 *  `web` evidence items. Returns { items, reason } and NEVER throws — a disabled/failed pass returns [] so
 *  the Framework answer falls back to the company's own documents unchanged. `reason` is for logging only.
 *  'disabled' (off), 'ok' (items found), 'empty' (ran, nothing credible), or the failure reason. */
export async function webEvidenceFor(env, { company, ticker, toDate } = {}, { fetchImpl = fetch, limit = WEB_SEARCH_MAX_ROWS } = {}) {
  if (!webSearchConfigured(env)) return { items: [], reason: 'disabled' };
  try {
    const body = await fetchChatMuns(env, buildGovernanceQuery({ company, ticker, toDate }), { fetchImpl });
    const items = webEvidenceFromAns(body, { limit });
    return { items, reason: items.length ? 'ok' : 'empty' };
  } catch (err) {
    return { items: [], reason: err?.reason || 'error', ...(err?.status ? { status: err.status } : {}), ...(err?.detail ? { detail: err.detail } : {}) };
  }
}
