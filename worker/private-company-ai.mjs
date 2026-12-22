// GET  /api/private-company-ai?name=X  -> { ok, entry|null, generating, lastError } — the saved AI
//                                          lookup for one private company (free; never calls a model)
// POST /api/private-company-ai          { name, context, force? } -> { ok, entry, generated, ... }
//                                          — run the lookup now (or answer from the saved copy)
//
// GLOW-OWNED, 9 December 2026 (founder's call: "never 'No description found' — when I click, run the AI
// and bring it"). Claude on Bedrock cannot search the web, so this Worker first collects live material
// itself — Google News headlines that name the company, a web search result page, Wikipedia, the
// company's own homepage — and hands it to Claude beside our captured funding rounds. Claude writes the
// description, business model and competitors FROM that material, citing source numbers, and may add
// what it reliably knows; private-company-ai-shared.js holds the contract and the checks.
//
// Only POST costs anything, and only from the dashboard's own page (same-origin), rate-limited per
// address and bounded by a desk-wide daily allowance in the store. A failed lookup is never an empty
// answer: it travels as ok:false with a reason, and the saved answer (if any) stays as it was.
import { boundedJson } from '../public/js/data/family-book-contract.js';
import {
  PCAI_OBJECT, PCAI_REQUEST_BYTES, PCAI_INSTRUCTIONS, companyAiKey, validateAiRequest, validateAiProfile, parseModelJson,
  PCAI_PROMPT_VERSION,
} from '../public/js/data/private-company-ai-shared.js';
import { readHomepage, titleIsCompany, namesCompany, candidateDomains, cleanText, usableDescription, safeHttpUrl, hostOf } from '../public/js/data/private-company-profiles-shared.js';
import { fetchGoogleNews } from './free-news.mjs';
import { bedrockConfig, bedrockConfigured, claudeCredential } from './research-claude.mjs';

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (reason, status, extra = {}) => json({ ok: false, reason, ...extra }, status);
const sameOrigin = (request, url) => request.headers.get('origin') === url.origin
  && (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MODEL_TIMEOUT_MS = 45_000;

/** A bounded GET that never throws: { status, url, text } or null. */
async function boundedText(url, { fetcher = fetch, timeoutMs = 6000, maxBytes = 600_000, accept = 'text/html,application/xhtml+xml' } = {}) {
  let current = url;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const res = await fetcher(current, { headers: { 'user-agent': UA, accept, 'accept-language': 'en-IN,en;q=0.8' }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location'); await res.body?.cancel?.();
        const next = loc && safeHttpUrl(new URL(loc, current).href); if (!next) return null;
        current = next; continue;
      }
      if (!res.ok || !res.body) { await res.body?.cancel?.(); return { status: res.status, url: current, text: '' }; }
      const reader = res.body.getReader(); const parts = []; let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length; parts.push(value);
        if (bytes > maxBytes) { await reader.cancel(); break; }
      }
      const all = new Uint8Array(Math.min(bytes, maxBytes + 65536)); let at = 0;
      for (const p of parts) { if (at + p.length > all.length) break; all.set(p, at); at += p.length; }
      return { status: res.status, url: current, type: res.headers.get('content-type') || '', text: new TextDecoder().decode(all.subarray(0, at)) };
    }
  } catch { return null; }
  return null;
}

async function newsSource(name, fetcher) {
  try {
    const got = await fetchGoogleNews({ query: `"${name}"`, country: 'IN' }, { fetcher, attempts: 3, attemptMs: 3500 });
    return got.articles
      .filter((a) => a.title && namesCompany(a.title, name))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 10)
      .map((a) => ({ kind: 'news', title: a.title, text: a.title, url: a.url, publisher: a.source || '', date: a.date || '' }));
  } catch { return []; }
}

const DDG_RESULT = /<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
async function webSource(name, fetcher) {
  const res = await boundedText(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${name} startup India company`)}`, { fetcher, timeoutMs: 6000, maxBytes: 400_000 });
  if (!res?.text) return [];
  const out = [];
  for (const m of res.text.matchAll(DDG_RESULT)) {
    let url = m[1];
    try { const u = new URL(url, 'https://duckduckgo.com'); url = u.searchParams.get('uddg') || u.href; } catch { continue; }
    const title = cleanText(m[2]), snippet = cleanText(m[3]);
    if (!safeHttpUrl(url) || !snippet || !(namesCompany(title, name) || namesCompany(snippet, name))) continue;
    out.push({ kind: 'web', title, text: snippet.slice(0, 400), url, publisher: hostOf(url), date: '' });
    if (out.length >= 6) break;
  }
  return out;
}

async function wikipediaSource(name, fetcher) {
  const search = await boundedText(`https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(`${name} company`)}`, { fetcher, accept: 'application/json', timeoutMs: 5000, maxBytes: 200_000 });
  let hits = [];
  try { hits = JSON.parse(search?.text || '{}')?.query?.search || []; } catch { return []; }
  const hit = hits.find((h) => titleIsCompany(h.title, name) || namesCompany(h.title, name));
  if (!hit) return [];
  const page = await boundedText(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`, { fetcher, accept: 'application/json', timeoutMs: 5000, maxBytes: 200_000 });
  let summary = null;
  try { summary = JSON.parse(page?.text || 'null'); } catch { return []; }
  if (!summary?.extract || summary.type === 'disambiguation') return [];
  return [{ kind: 'wikipedia', title: summary.title || hit.title, text: String(summary.extract).slice(0, 1200), url: summary.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title)}`, publisher: 'Wikipedia', date: '' }];
}

async function homepageSource(name, website, fetcher) {
  const tries = website ? [{ url: website, guessed: false }] : candidateDomains(name).slice(0, 4).map((url) => ({ url, guessed: true }));
  for (const t of tries) {
    const res = await boundedText(t.url, { fetcher, timeoutMs: 5000 });
    if (!res?.text || (res.type && !/html/i.test(res.type))) continue;
    const page = readHomepage(res.text);
    if (t.guessed && ![page.title, page.siteName, page.ogTitle].some((x) => titleIsCompany(x, name))) continue;
    const text = [page.title, page.description].filter(Boolean).join(' — ');
    if (!usableDescription(page.description || '', name) && !page.title) continue;
    return [{ kind: 'website', title: page.title || hostOf(res.url), text: text.slice(0, 600), url: res.url, publisher: hostOf(res.url), date: '' }];
  }
  return [];
}

/** Every source fetched in parallel, numbered from 1, captured rounds last. */
export async function gatherSources(name, context, { fetcher = fetch } = {}) {
  const settled = await Promise.allSettled([
    homepageSource(name, context.website || '', fetcher),
    wikipediaSource(name, fetcher),
    newsSource(name, fetcher),
    webSource(name, fetcher),
  ]);
  const fetched = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
  const seen = new Set();
  const sources = [];
  for (const s of fetched) { const k = `${s.kind}|${s.url || s.title}`; if (seen.has(k)) continue; seen.add(k); sources.push(s); }
  for (const d of context.deals || []) {
    sources.push({ kind: 'round', title: d.title || `${d.round || 'Funding'} ${d.amount}`.trim(), text: [d.date, d.kind, d.round, d.amount, d.investors && `investors: ${d.investors}`].filter(Boolean).join(' · '), url: '', publisher: d.publisher || 'captured round', date: d.date || '' });
  }
  return sources.slice(0, 30).map((s, i) => ({ n: i + 1, ...s }));
}

export async function askClaude(env, name, context, sources, { fetcher = fetch } = {}) {
  const config = bedrockConfig(env);
  const input = {
    company: name,
    capturedOnDashboard: { sector: context.sector || null, subsector: context.subsector || null, businessModel: context.businessModel || null, website: context.website || null, scrapedDescription: context.description || null },
    sources: sources.map(({ n, kind, title, text, publisher, date }) => ({ n, kind, title, text, publisher, date })),
  };
  const res = await fetcher(config.url, {
    method: 'POST', redirect: 'manual',
    headers: { 'x-api-key': claudeCredential(env), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.model, max_tokens: 3000, thinking: { type: 'disabled' },
      system: [{ type: 'text', text: PCAI_INSTRUCTIONS, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: JSON.stringify(input) }] }),
    signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  if (!res.ok) { await res.body?.cancel?.(); throw Object.assign(new Error('upstream'), { reason: res.status === 429 ? 'model-busy' : 'model-unavailable' }); }
  const body = await boundedJson(res, 200_000);
  if (body.stop_reason !== 'end_turn') throw Object.assign(new Error('incomplete'), { reason: 'model-incomplete' });
  const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const profile = validateAiProfile(parseModelJson(text), sources.length);
  if (!profile) throw Object.assign(new Error('shape'), { reason: 'model-unreadable' });
  return { profile, model: config.model };
}

export async function handlePrivateCompanyAi(request, env, { fetcher = fetch } = {}) {
  const url = new URL(request.url);
  if (!env.CAPTURE_REGISTRY) return fail('unconfigured', 503);
  const store = env.CAPTURE_REGISTRY.getByName(PCAI_OBJECT);
  if (request.method === 'GET') {
    if (url.searchParams.get('status') === '1') {
      try { return json({ ok: true, ...(await store.privateCompanyAiStatus()), configured: bedrockConfigured(env) }); } catch { return fail('unavailable', 503); }
    }
    // ?names=A|B|C — the saved readings for up to 200 companies (the theme report's map and cities).
    // Free: it reads what the desk has already looked up and never starts a model call.
    if (url.searchParams.has('names')) {
      const keys = [...new Set(String(url.searchParams.get('names') || '').split('|').map((n) => companyAiKey(n.trim().slice(0, 120))).filter(Boolean))].slice(0, 200);
      try { return json({ ok: true, configured: bedrockConfigured(env), entries: keys.length ? await store.privateCompanyAiGetMany(keys) : {} }); } catch { return fail('unavailable', 503); }
    }
    const name = String(url.searchParams.get('name') || '').trim().slice(0, 120);
    const key = companyAiKey(name);
    if (!key) return fail('name', 400);
    try { return json({ ok: true, key, configured: bedrockConfigured(env), ...(await store.privateCompanyAiGet(key)) }); } catch { return fail('unavailable', 503); }
  }
  if (request.method !== 'POST') return fail('method', 405);
  if (!sameOrigin(request, url)) return fail('origin', 403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);
  const limiter = env.ANNOUNCEMENT_READ_LIMITER;
  if (limiter) {
    const limit = await limiter.limit({ key: `pcai:${request.headers.get('cf-connecting-ip') || 'unknown'}` });
    if (!limit.success) return json({ ok: false, reason: 'rate-limited' }, 429, { 'retry-after': '60' });
  }
  let input;
  try { input = validateAiRequest(await boundedJson(new Response(request.body), PCAI_REQUEST_BYTES)); } catch { return fail('invalid-request', 400); }
  if (!bedrockConfigured(env)) return fail('no-key', 503);
  let reserved;
  try { reserved = await store.privateCompanyAiReserve(input.key, input.name, { force: input.force }); } catch { return fail('unavailable', 503); }
  if (!reserved.token) {
    if (reserved.generating) return json({ ok: true, entry: reserved.entry || null, generating: true, retryAfterMs: reserved.retryAfterMs });
    if (reserved.budget) return json({ ok: !!reserved.entry, entry: reserved.entry || null, reason: 'daily-limit', retryAfterMs: reserved.retryAfterMs }, reserved.entry ? 200 : 429);
    return json({ ok: true, entry: reserved.entry, generated: false, cooldownMs: reserved.cooldownMs || 0 });
  }
  let entry = null, error = null;
  try {
    const sources = await gatherSources(input.name, input.context, { fetcher });
    const { profile, model } = await askClaude(env, input.name, input.context, sources, { fetcher });
    entry = {
      name: input.name, profile, model, generatedAt: new Date().toISOString(), promptVersion: PCAI_PROMPT_VERSION,
      sources: sources.map(({ n, kind, title, url: u, publisher, date }) => ({ n, kind, title: String(title || '').slice(0, 220), url: safeHttpUrl(u) || '', publisher, date })),
      grounding: ['news', 'web', 'wikipedia', 'website', 'round'].reduce((o, k) => ({ ...o, [k]: sources.filter((s) => s.kind === k).length }), {}),
    };
  } catch (err) { error = err?.reason || 'failed'; }
  let after;
  try { after = await store.privateCompanyAiComplete(input.key, reserved.token, { entry, error }); } catch { return fail('unavailable', 503); }
  if (!entry) return json({ ok: false, reason: error, entry: after?.entry || null }, 503);
  return json({ ok: true, entry, generated: true });
}
