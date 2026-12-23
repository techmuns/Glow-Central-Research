// THE AI COMPANY LOOKUP — ONE DEFINITION, imported by the Worker (worker/private-company-ai*.mjs) and the
// browser (data/private-company-ai.js, ui/private-company-popup.js). GLOW-OWNED, 9 December 2026.
//
// The founder's ask (call of 9 Dec 2026, 32:58–37:34): clicking a private company must never answer "No
// description found". The click runs Claude (our Bedrock key, server-side) and in about twenty seconds
// shows what the company does, its business model and its competitors — the answer ChatGPT would give —
// with the data already captured on screen first and a big Refresh button.
//
// Claude on Bedrock has no web-search tool, so the Worker collects live material first (Google News
// headlines that name the company, Wikipedia, the company's own homepage, our captured funding rounds)
// and Claude writes FROM it. Every field says whether it rests on those sources (with their ids) or on
// the model's own knowledge, and the popup prints that — an AI reading, labelled as one, never a fact
// we verified. One saved answer per company, shared by every reader.

export const PCAI_OBJECT = 'private-company-ai:v1';
export const PCAI_REQUEST_BYTES = 24_000;
/** A saved answer older than this is refreshed automatically when the popup opens. */
export const PCAI_STALE_MS = 3 * 86_400_000;
/** A forced refresh of one company runs at most this often (a reader double-clicking costs nothing). */
export const PCAI_REFRESH_COOLDOWN_MS = 10 * 60_000;
/** The desk-wide daily allowance of model calls. A saved answer costs nothing to read. */
export const PCAI_DAILY_LIMIT = 400;
// G14 (client call, Dec 2026: "I'm sure we have more than four companies in this… more on the private side"):
// up to twelve peers, Indian private startups first. A reading made under an earlier prompt is treated as
// due for a refresh the next time its popup opens (`PCAI_PROMPT_VERSION`), still within the daily limit.
export const PCAI_MAX_PEERS = 12;
export const PCAI_PROMPT_VERSION = 2;
/** A saved reading made under an earlier prompt (no version, or a lower one). */
export const olderPrompt = (entry) => !(Number(entry?.promptVersion) >= PCAI_PROMPT_VERSION);
const MAX_DEALS = 12;

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const strOrNull = (v, max) => { const s = str(v, max); return s && !/^(null|none|n\/?a|unknown|not (?:known|disclosed|available)|-+|—)$/i.test(s) ? s : null; };

/** The key a company is saved under: its name, case- and punctuation-folded, legal suffix dropped. */
export function companyAiKey(name) {
  return str(name, 160).toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(private|pvt|ltd|limited|llp|inc|technologies|technology|tech)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, '-');
}

/** A request from the popup, bounded field by field. Throws on a request with no usable name. */
export function validateAiRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('shape');
  const name = str(input.name, 120);
  if (name.length < 2 || !companyAiKey(name)) throw new Error('name');
  const c = input.context && typeof input.context === 'object' ? input.context : {};
  const deals = (Array.isArray(c.deals) ? c.deals : []).slice(0, MAX_DEALS).map((d) => ({
    date: str(d?.date, 10), round: str(d?.round, 40), amount: str(d?.amount, 40),
    investors: str(d?.investors, 240), title: str(d?.title, 220), publisher: str(d?.publisher, 60),
    kind: str(d?.kind, 20),
  })).filter((d) => d.title || d.amount || d.investors);
  const website = /^https?:\/\//i.test(String(c.website || '')) ? str(c.website, 200) : '';
  return {
    name, key: companyAiKey(name), force: input.force === true,
    context: {
      sector: str(c.sector, 80), subsector: str(c.subsector, 120), businessModel: str(c.businessModel, 60),
      website, description: str(c.description, 600), deals,
    },
  };
}

export const PCAI_INSTRUCTIONS = `You are a research analyst at an Indian family office. A colleague clicked a private company on the funding dashboard and wants, in plain simple English, what the company does, how it makes money and who it competes with.

You get: the company name, our captured funding rounds for it, and numbered SOURCES the server just fetched (news headlines that name the company, Wikipedia, the company's own homepage). Write FROM the sources first. You may add what you reliably know about the company yourself, but never guess: if you do not recognise the company and the sources do not say, describe only what the funding rounds and headlines state (for example its sector and what it raised) and set confidence "low".

Be careful with names: a headline that names a different company with a similar name is not about this one. Never invent figures, dates, founders, investors or customers.

Answer with ONE JSON object and nothing else:
{
 "description": "2-3 short sentences: what the company does and for whom. Never empty.",
 "businessModel": "1-2 sentences: who pays it and for what (B2B/B2C/D2C/marketplace/SaaS/subscription...), or null",
 "customers": "who its customers are, or null",
 "sector": "sector in 1-3 words", "subsector": "sub-sector in 1-4 words or null",
 "founded": "year as text, or null", "headquarters": "city, or null",
 "founders": ["names, only if a source or your reliable knowledge states them"],
 "highlights": [{"text": "one recent development, one sentence", "sources": [source numbers]}],
 "peers": [{"name": "competitor", "kind": "private|listed|global", "country": "India|...", "whatTheyDo": "few words", "whySimilar": "few words"}],
 "basis": {"description": [source numbers or empty if from your own knowledge], "businessModel": [...], "peers": [...]},
 "confidence": "high|medium|low"
}
Rules: up to 3 highlights; 8-12 peers where the market has that many, closest first: Indian private startups first (at least 5 where they exist — the colleague asked for more private competitors), then listed Indian companies, then global names; never pad the list — peers are real companies you are confident compete in the same market; plain words, no jargon, no marketing language.`;

const KINDS = new Set(['private', 'listed', 'global']);
const CONF = new Set(['high', 'medium', 'low']);
const ids = (v, max) => (Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= max).slice(0, 8);

/** The model's JSON, cleaned. `sourceCount` bounds every citation. Returns null when no description. */
export function validateAiProfile(raw, sourceCount = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const description = strOrNull(raw.description, 700);
  if (!description || description.length < 20) return null;
  const peers = [];
  for (const p of Array.isArray(raw.peers) ? raw.peers : []) {
    const name = strOrNull(p?.name, 80);
    if (!name || peers.some((q) => q.name.toLowerCase() === name.toLowerCase())) continue;
    peers.push({ name, kind: KINDS.has(p?.kind) ? p.kind : 'private', country: strOrNull(p?.country, 40), whatTheyDo: strOrNull(p?.whatTheyDo, 140), whySimilar: strOrNull(p?.whySimilar, 140) });
    if (peers.length >= PCAI_MAX_PEERS) break;
  }
  const basis = raw.basis && typeof raw.basis === 'object' ? raw.basis : {};
  return {
    description,
    businessModel: strOrNull(raw.businessModel, 400),
    customers: strOrNull(raw.customers, 240),
    sector: strOrNull(raw.sector, 60), subsector: strOrNull(raw.subsector, 80),
    founded: strOrNull(raw.founded, 20), headquarters: strOrNull(raw.headquarters, 60),
    founders: (Array.isArray(raw.founders) ? raw.founders : []).map((f) => strOrNull(f, 60)).filter(Boolean).slice(0, 6),
    highlights: (Array.isArray(raw.highlights) ? raw.highlights : []).map((h) => ({ text: strOrNull(h?.text, 280), sources: ids(h?.sources, sourceCount) })).filter((h) => h.text).slice(0, 3),
    peers,
    basis: { description: ids(basis.description, sourceCount), businessModel: ids(basis.businessModel, sourceCount), peers: ids(basis.peers, sourceCount) },
    confidence: CONF.has(raw.confidence) ? raw.confidence : 'medium',
  };
}

/** The JSON object inside a model reply (tolerates a code fence or a sentence around it). */
export function parseModelJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* not JSON */ } }
  return null;
}

/** A saved entry as it travels to the browser. */
export function validSavedEntry(v) {
  return !!(v && typeof v === 'object' && v.profile && typeof v.profile.description === 'string' && typeof v.generatedAt === 'string');
}
