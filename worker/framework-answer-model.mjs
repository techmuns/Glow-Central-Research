// framework-answer-model.mjs — Framework AI-answer transport for the A7b pass. Runs on BOTH the Worker
// (the on-demand "Regenerate" route, worker/framework-answer.mjs) and the scheduled batch runner
// (scripts/lib/framework-llm.mjs re-exports this), so the two can never drift about how the Bedrock
// request is shaped, which region/model is valid, or where the credential goes.
//
// Uses AWS Bedrock (the Claude Messages API) — the SAME provider, credential and config resolver this
// dashboard runs Ask Research, the alert notes and the newsletter on (worker/research-claude.mjs). One
// pinned model, thinking DISABLED (deterministic "organise the evidence, don't opine"), and a FORCED tool
// call so the reply is structured JSON matching framework-answer-shared.js → buildResponseSchema (Claude's
// tool input_schema accepts that schema as-is — no OpenAI-strict rewrite needed). The ABSK Bedrock key is
// read from the environment (CLAUDE_KEY, as on the Worker; AWS_BEARER_TOKEN_BEDROCK / CLAUDE_API_KEY
// aliases) and never logged. `fetcher` is injectable so the request shape is testable offline with no key
// and no network. Cost is bounded by the caller (one company per call). Set FRAMEWORK_BEDROCK_MODEL to
// switch to a cheaper Claude (e.g. global.anthropic.claude-haiku-5) without a code change.

import { claudeCredential, bedrockConfig } from './research-claude.mjs';

export const FRAMEWORK_MODEL_DEFAULT = 'global.anthropic.claude-sonnet-5';
const fail = (reason) => Object.assign(new Error(reason), { reason });

// The model id for an environment: an explicit framework override, else the shared Bedrock model id, else
// the pinned default. Pure — no module-scope process.env, so this file loads cleanly in the Worker isolate.
export function frameworkModel(env = {}) {
  return String(env?.FRAMEWORK_BEDROCK_MODEL || env?.BEDROCK_MODEL_ID || FRAMEWORK_MODEL_DEFAULT).trim();
}

// A Node-safe default env so the batch runner (which passes none) still picks up its process.env overrides,
// while the Worker (which always passes env) never touches process at all.
const defaultEnv = () => (typeof process !== 'undefined' && process && process.env ? process.env : {});

/**
 * One structured-outputs call through Bedrock. Returns { data, model, usage } where `data` matches
 * `schema`, or throws a tagged Error ({reason}): no-key | bad-config | too-large | model-unreachable |
 * rate-limited | refused | model-upstream | incomplete-response | model-refusal | unreadable. The prompt
 * carries the rules; this only transports and shapes the reply.
 */
export async function answerModelCall({
  apiKey, fetcher = fetch, env = defaultEnv(), model,
  system, user, schema, schemaName = 'record_framework_answer', maxOutput = 3000, timeoutMs = 60000,
} = {}) {
  const key = String(apiKey || claudeCredential(env) || '').trim();
  if (!key) throw fail('no-key');
  const chosen = String(model || frameworkModel(env)).trim();
  // Reuse the Worker's validated region/model/URL resolver; the chosen model only overrides BEDROCK_MODEL_ID.
  const config = bedrockConfig({ ...env, BEDROCK_MODEL_ID: chosen });
  if (!config) throw fail('bad-config');
  const body = {
    model: config.model,
    max_tokens: maxOutput,
    // A pinned classification pass: no hidden thinking phase, no thinking-token budget.
    thinking: { type: 'disabled' },
    system,
    // Force the one tool so the reply is always the contract shape rather than prose we then parse.
    tools: [{ name: schemaName, description: 'Record the framework answers in exactly this structure. Call once.', input_schema: schema }],
    tool_choice: { type: 'tool', name: schemaName },
    messages: [{ role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) }],
  };
  if (new TextEncoder().encode(JSON.stringify(body)).length + 4096 > 200000) throw fail('too-large');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetcher(config.url, {
      method: 'POST', redirect: 'manual', signal: ctl.signal,
      // Bedrock's Anthropic passthrough: the ABSK key is the x-api-key, the version is a header.
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json', accept: 'application/json' },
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
  let reply;
  try { reply = await res.json(); } catch { throw fail('unreadable'); }
  // A forced tool stops at 'tool_use'; 'end_turn' is tolerated. 'max_tokens' or any other stop is incomplete.
  if (reply.stop_reason && !['tool_use', 'end_turn'].includes(reply.stop_reason)) throw fail('incomplete-response');
  const tool = (reply.content || []).find((b) => b && b.type === 'tool_use' && b.name === schemaName);
  if (!tool || !tool.input || typeof tool.input !== 'object') throw fail('model-refusal');
  return { data: tool.input, model: reply.model || config.model, usage: reply.usage || null };
}
