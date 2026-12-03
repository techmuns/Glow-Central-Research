import {newsletterRequest} from './newsletter-request.mjs';
import { boundedJson } from '../public/js/data/family-book-contract.js';
import { bedrockConfig, bedrockConfigured, claudeCredential } from './research-claude.mjs';
export const NEWS_MODEL = 'gpt-6-luna';
export const NEWS_REVIEW_MODEL = 'gpt-6-sol';
// Standard, uncached USD/million tokens, checked 24 September 2026. No Batch/cache discount
// assumed. Requests stay well below the 272K long-context threshold and use no billable tools.
export const NEWS_PRICES = { 'gpt-6-luna': [0.10, 0.50], 'gpt-6-sol': [2, 10] };
// Claude on Bedrock (Sonnet-class), USD/million tokens input/output. Used for news reading, review
// and grouping when no OpenAI key is set, so the brief needs no second provider configured — it
// reuses the same Bedrock credential the filing summaries already run on. The $1/day news budget
// still caps spend, and per-article caching means only new articles ever cost anything.
export const NEWS_BEDROCK_PRICE = [3, 15];
export const openaiConfigured = env => typeof env?.OPENAI_API_KEY === 'string' && !!env.OPENAI_API_KEY.trim();
// News AI runs on OpenAI's pinned low-cost path when a key is present; otherwise on the Bedrock
// credential the filing summaries already use. Either provider satisfies the gate, so a
// Bedrock-only deployment (Glow) writes news summaries instead of falling back to headline-only.
export const newsAiEnabled = env => openaiConfigured(env) || bedrockConfigured(env) || env?.NEWSLETTER_NEWS_AI_PROVIDER === 'openai';
const failure = reason => Object.assign(new Error(reason), { reason });
export const objectSchema = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
export const stringSchema = { type: 'string' };

/**
 * One grounded news-AI call (read, review or grouping). Routes to OpenAI when a key is configured,
 * otherwise to Claude on Bedrock. Both return { data, model }, where `data` is the parsed JSON the
 * caller then validates (validateNews / the grouping validator) — the provider never decides a fact.
 */
export async function newsModelCall(args) {
  if (!args?.budget) throw failure('news-budget-unavailable');
  if (openaiConfigured(args.env)) return openaiNewsCall(args);
  if (bedrockConfigured(args.env)) return bedrockNewsCall(args);
  throw failure('no-key');
}

async function openaiNewsCall({ env, fetcher = fetch, budget, job, now = Date.now(), model = NEWS_MODEL, instructions, input, schema, maxOutput = 2200 }) {
  const prices = NEWS_PRICES[model];
  if (!prices) throw failure('unpriced-model');
  const body = { model, store: false, service_tier: 'default', reasoning: { effort: 'none' }, max_output_tokens: maxOutput,
    instructions, input: JSON.stringify(input), text: { format: { type: 'json_schema', name: 'news_result', strict: true, schema } } };
  // UTF-8 bytes are a conservative upper bound on text tokens. Include schema, framing and
  // ample protocol allowance and the maximum cache-write input rate. Missing usage/timeouts retain this whole reservation forever.
  const inputBound = new TextEncoder().encode(JSON.stringify(body)).length + 4096;
  if (inputBound > 180000) throw failure('too-large');
  const reservation = budget.reserve({ job, model, amount: Math.ceil(inputBound * prices[0] * 1.25 + maxOutput * prices[1]), now: budget.now ? budget.now() : now });
  if (!reservation.ok) throw failure(reservation.reason);
  let response;
  try {
    response = await newsletterRequest(fetcher,'https://api.openai.com/v1/responses', { method: 'POST', redirect: 'manual',
      headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body) },40000);
  } catch { throw failure('model-unreachable'); }
  if (!response.ok) {
    await response.body?.cancel();
    throw failure(response.status === 429 ? 'rate-limited' : [401,403].includes(response.status) ? 'refused' : 'model-upstream');
  }
  const reply = await boundedJson(response, 100000);
  const inputTokens = reply.usage?.input_tokens, outputTokens = reply.usage?.output_tokens;
  // Output usage includes reasoning tokens. Cache writes cost 1.25x input for these models.
  // Ignore read discounts; if cache-write detail is missing, price all input at the higher rate.
  const writes = reply.usage?.input_tokens_details?.cache_write_tokens;
  if ([inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) {
    const writeTokens = Number.isSafeInteger(writes) && writes >= 0 && writes <= inputTokens ? writes : inputTokens;
    budget.settle(reservation.id, { amount: Math.ceil((inputTokens + writeTokens * 0.25) * prices[0] + outputTokens * prices[1]), input: inputTokens, output: outputTokens });
  }
  if (reply.status !== 'completed') throw failure('incomplete-response');
  const parts = (reply.output || []).flatMap(o => o.content || []);
  if (parts.some(p => p.type === 'refusal')) throw failure('model-refusal');
  try { return { data: JSON.parse(parts.filter(p => p.type === 'output_text').map(p => p.text).join('')), model }; }
  catch { throw failure('unreadable'); }
}

// Mirrors the filing-summary Bedrock call (worker/newsletter-content.mjs): same endpoint, headers
// and request shape. Claude is not a strict-JSON-schema endpoint, so the schema is supplied as a
// contract and the returned JSON is parsed and then validated by the caller, exactly as the OpenAI
// reply is — a malformed reply is rejected and the item simply gets no summary.
async function bedrockNewsCall({ env, fetcher = fetch, budget, job, now = Date.now(), instructions, input, schema, maxOutput = 2200 }) {
  const prices = NEWS_BEDROCK_PRICE;
  const config = bedrockConfig(env);
  const system = `${instructions}\n\nReturn ONLY one JSON value that conforms to this JSON Schema — no prose, no markdown and no code fences.\nJSON_SCHEMA: ${JSON.stringify(schema)}`;
  const body = { model: config.model, max_tokens: maxOutput, thinking: { type: 'disabled' },
    system: [{ type: 'text', text: system }], messages: [{ role: 'user', content: JSON.stringify(input) }] };
  const inputBound = new TextEncoder().encode(JSON.stringify(body)).length + 4096;
  if (inputBound > 180000) throw failure('too-large');
  // ~4 UTF-8 bytes per token, so the dollar reserve is realistic at Claude's higher rate rather
  // than reserving four times the cost. The settle below corrects it to measured usage.
  const inputTokensEst = Math.ceil(inputBound / 4);
  const reservation = budget.reserve({ job, model: config.model, amount: Math.ceil(inputTokensEst * prices[0] * 1.25 + maxOutput * prices[1]), now: budget.now ? budget.now() : now });
  if (!reservation.ok) throw failure(reservation.reason);
  let response;
  try {
    response = await newsletterRequest(fetcher, config.url, { method: 'POST', redirect: 'manual',
      headers: { 'x-api-key': claudeCredential(env), 'anthropic-version': '2023-06-01', accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(body) }, 40000);
  } catch { throw failure('model-unreachable'); }
  if (!response.ok) {
    await response.body?.cancel();
    throw failure(response.status === 429 ? 'rate-limited' : [401, 403].includes(response.status) ? 'refused' : 'model-upstream');
  }
  const reply = await boundedJson(response, 100000);
  const inputTokens = reply.usage?.input_tokens, outputTokens = reply.usage?.output_tokens;
  if ([inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0))
    budget.settle(reservation.id, { amount: Math.ceil(inputTokens * prices[0] + outputTokens * prices[1]), input: inputTokens, output: outputTokens });
  if (reply.stop_reason !== 'end_turn') throw failure('incomplete-response');
  const parts = reply.content || [];
  if (parts.some(p => p.type === 'refusal')) throw failure('model-refusal');
  const data = parseModelJson(parts.filter(p => p.type === 'text').map(p => p.text).join(''));
  if (data == null) throw failure('unreadable');
  return { data, model: config.model };
}

/** Parse the model's reply as JSON — whole, or the first embedded object/array when it adds stray text. */
function parseModelJson(reply) {
  if (typeof reply !== 'string') return null;
  try { return JSON.parse(reply); } catch { /* look for an embedded JSON value */ }
  for (const [open, close] of [['{', '}'], ['[', ']']]) {
    const start = reply.indexOf(open), end = reply.lastIndexOf(close);
    if (start >= 0 && end > start) { try { return JSON.parse(reply.slice(start, end + 1)); } catch { /* try next */ } }
  }
  return null;
}
