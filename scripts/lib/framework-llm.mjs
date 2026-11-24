// framework-llm.mjs — thin OpenAI structured-outputs client for the Framework AI-answer pass (A7b). Runner-only.
//
// Mirrors Glow's newsletter call (worker/newsletter-openai.mjs) and daksham's llm.mjs: one pinned model,
// reasoning 'none' (deterministic "organize, don't opine"), and a STRICT json_schema so the reply always
// matches the contract (framework-answer-shared.js → buildResponseSchema). The key is read from the
// environment and never logged. `fetcher` is injectable so the request shape is testable offline with no key
// and no network. The runner workflow maps the existing Actions secret NEWSLETTER_OPENAI_KEY → OPENAI_API_KEY,
// so NO new secret is needed. Cost is bounded by the caller (companies per run), per the founder's "run it
// periodically" rule — this client makes one call.

const OPENAI_URL = 'https://api.openai.com/v1/responses';
export const FRAMEWORK_MODEL = process.env.FRAMEWORK_OPENAI_MODEL || 'gpt-6-luna';
const fail = (reason) => Object.assign(new Error(reason), { reason });

/**
 * One structured-outputs call. Returns { data, model, usage } where `data` matches `schema`, or throws a
 * tagged Error ({reason}): no-key | too-large | model-unreachable | rate-limited | refused | model-upstream |
 * incomplete-response | model-refusal | unreadable. The prompt carries the rules; this only transports.
 */
export async function answerModelCall({
  apiKey = process.env.OPENAI_API_KEY, fetcher = fetch, model = FRAMEWORK_MODEL,
  system, user, schema, schemaName = 'framework_answer', maxOutput = 2000, timeoutMs = 60000,
} = {}) {
  if (!apiKey || !String(apiKey).trim()) throw fail('no-key');
  const body = {
    model, store: false, service_tier: 'default', reasoning: { effort: 'none' }, max_output_tokens: maxOutput,
    instructions: system, input: typeof user === 'string' ? user : JSON.stringify(user),
    text: { format: { type: 'json_schema', name: schemaName, strict: true, schema } },
  };
  if (new TextEncoder().encode(JSON.stringify(body)).length + 4096 > 200000) throw fail('too-large');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetcher(OPENAI_URL, {
      method: 'POST', redirect: 'manual', signal: ctl.signal,
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw fail('model-unreachable');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    try { await res.body?.cancel?.(); } catch {}
    throw fail(res.status === 429 ? 'rate-limited' : [401, 403].includes(res.status) ? 'refused' : 'model-upstream');
  }
  const reply = await res.json();
  if (reply.status && reply.status !== 'completed') throw fail('incomplete-response');
  const parts = (reply.output || []).flatMap((o) => o.content || []);
  if (parts.some((p) => p.type === 'refusal')) throw fail('model-refusal');
  const text = parts.filter((p) => p.type === 'output_text').map((p) => p.text).join('');
  try {
    return { data: JSON.parse(text), model: reply.model || model, usage: reply.usage || null };
  } catch {
    throw fail('unreadable');
  }
}
