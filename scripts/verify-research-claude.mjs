#!/usr/bin/env node
// Provider transport fixtures only. No real credentials, paid calls or accuracy claims.
import assert from 'node:assert/strict';
import { buildClaudeRequest, CLAUDE_MODEL, BEDROCK_REGION, bedrockConfig, bedrockConfigured, reportConfigs, REPORT_MODEL, claudeCredential, consumeClaudeStream, QA_LIMITS, DEEP_DIVE_LIMITS } from '../worker/research-claude.mjs';
import { handleResearch, researchConfigured, providerEvidence, DEEP_DIVE_BACKGROUND_RULE } from '../worker/research.mjs';
import { modelScenarios, scenarioBody } from './lib/research-model-scenarios.mjs';
import { checkClaudeAccess, claudeKeyFormat } from './check-research-claude-access.mjs';

const encoder = new TextEncoder();
const env = { CLAUDE_KEY: 'ABSK-synthetic-bedrock-credential', CLAUDE_API_KEY: 'old-dedicated-credential-must-not-be-used', MUNS_TOKEN: 'must-not-be-used', ANTHROPIC_API_KEY: 'legacy-muns-token', MUNS_LLM_LEGACY_ANTHROPIC_BINDING: 'confirmed-muns-token' };
// The reported customer miss, represented as a controlled packet: a broker
// claim in discussion alongside a routine notice, not an independently verified target.
const body = { question: 'Any upside in Indraprastha Gas?', scope: 'portfolio', history: [], evidence: { sources: [
  { id: 'telegram', tab: 'Telegram', status: 'ready', source: 'SYNTHETIC discussion fixture', dataQuality: 'partial', rows: [
    { ticker: 'IGL', company: 'Indraprastha Gas', date: '2026-09-03', text: 'Geojit sees 14% UPSIDE in Indraprastha Gas Ltd. — volume growth amid margin pressure', attribution: 'unverified-discussion' },
  ] },
  { id: 'nse-filings', tab: 'NSE Filings', status: 'ready', source: 'SYNTHETIC notice fixture', rows: [
    { ticker: 'IGL', company: 'Indraprastha Gas', date: '2026-09-03', title: 'Notice of shareholders meeting' },
  ] },
] } };
const request = (value = body, signal) => new Request('https://dashboard.example/api/research', { method: 'POST', headers: { origin: 'https://dashboard.example', 'content-type': 'application/json' }, body: JSON.stringify(value), signal });
const frame = value => `event: ${value.type}\ndata: ${JSON.stringify(value)}\n\n`;
const start = frame({ type: 'message_start', message: { role: 'assistant' } });
const open = frame({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
const token = text => frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
const close = frame({ type: 'content_block_stop', index: 0 });
const ending = (reason = 'end_turn') => frame({ type: 'message_delta', delta: { stop_reason: reason } }) + frame({ type: 'message_stop' });
const answer = 'Geojit reportedly sees 14% upside — a broker view, not a promised return. [Dashboard: Telegram]';
const full = start + open + token(answer) + close + ending();
const response = text => new Response(text, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
const events = async value => (await value.text()).trim().split('\n').filter(Boolean).map(JSON.parse);
const parts = chunks => new ReadableStream({ start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close(); } });
let checks = 0;
const pass = label => { checks++; console.log(`PASS ${label}`); };
const bounded = async promise => {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Claude answer waited for transport teardown')), 500); })]); }
  finally { clearTimeout(timer); }
};

assert.equal(researchConfigured({ CLAUDE_KEY: env.CLAUDE_KEY }), true);
assert.equal(researchConfigured({ CLAUDE_API_KEY: env.CLAUDE_KEY }), true, 'older dedicated binding remains supported');
assert.equal(claudeCredential(env), env.CLAUDE_KEY, 'Cloudflare CLAUDE_KEY wins over the old dedicated binding');
assert.equal(claudeCredential({ CLAUDE_KEY: '  ', CLAUDE_API_KEY: ' old-key ' }), 'old-key');
assert.equal(claudeCredential({ CLAUDE_KEY: ' new-key ', CLAUDE_API_KEY: 'old-key' }), 'new-key');
assert.equal(claudeCredential({ MUNS_TOKEN: 'muns-only', ANTHROPIC_API_KEY: 'legacy-muns' }), '', 'no cross-provider credential fallback');
assert.equal(claudeCredential({ AWS_BEARER_TOKEN_BEDROCK: env.CLAUDE_KEY }), env.CLAUDE_KEY);
assert.equal(claudeCredential({ ...env, AWS_BEARER_TOKEN_BEDROCK: 'older-AWS-key' }), env.CLAUDE_KEY, 'the operator runtime binding keeps precedence');
assert.equal(researchConfigured({ ...env, CLAUDE_KEY: 'sk-ant-key-for-a-different-provider' }), false);
assert.equal(bedrockConfig().region, BEDROCK_REGION);
for (const region of ['https://attacker.invalid', 'us-east-1.amazonaws.com.attacker.invalid', 'us-east-1/path', 'us-east-1?key=']) {
  assert.equal(bedrockConfig({ BEDROCK_REGION: region }), null);
  assert.equal(researchConfigured({ ...env, BEDROCK_REGION: region }), false);
}
assert.equal(bedrockConfig({ BEDROCK_MODEL_ID: 'https://attacker.invalid' }), null);
assert.equal(bedrockConfig({ BEDROCK_REGION: 'us-east-1', BEDROCK_MODEL_ID: 'us.anthropic.claude-sonnet-5' }).url, 'https://bedrock-runtime.us-east-1.amazonaws.com/anthropic/v1/messages');
assert.equal(researchConfigured({ ...env, CLAUDE_KEY: 'short' }), false, 'a malformed dedicated key cannot silently choose Muns');
assert.equal(researchConfigured({ ANTHROPIC_API_KEY: 'sk-ant-real-key-must-not-go-to-muns', MUNS_LLM_LEGACY_ANTHROPIC_BINDING: 'confirmed-muns-token' }), false);
assert.equal(researchConfigured({ MUNS_TOKEN: 'sk-ant-real-key-must-not-go-to-muns' }), false);
for (const binding of ['MUNS_LLM_TOKEN', 'MUNS_NEWS_TOKEN', 'MUNS_TOKEN', 'ANTHROPIC_API_KEY']) {
  assert.equal(researchConfigured({ [binding]: env.CLAUDE_KEY, MUNS_LLM_LEGACY_ANTHROPIC_BINDING: 'confirmed-muns-token' }), false, 'a misplaced Bedrock key must never be forwarded to Muns');
}
const configured = await (await handleResearch(new Request('https://dashboard.example/api/research'), env)).json();
assert.equal(configured.provider, 'bedrock');
assert(!JSON.stringify(configured).includes(env.CLAUDE_KEY));
pass('dedicated Claude key wins; malformed and misplaced keys fail closed; config exposes no secrets');

assert.deepEqual(await checkClaudeAccess(''), { ok: false, reason: 'missing-key' });
assert.deepEqual(await checkClaudeAccess('sk-ant-native-key', () => { throw new Error('must not forward a different provider key'); }), { ok: false, reason: 'not-a-bedrock-api-key' });
for (const [value, format] of [['ABSK-example', 'Bedrock-key-shaped'], ['sk-ant-test', 'Anthropic-key-shaped'], ['"sk-ant-test"', 'quoted-Anthropic-value'], ["'sk-ant-test'", 'quoted-Anthropic-value'], ['CLAUDE_API_KEY=example', 'environment-assignment'], ['Bearer example', 'Bearer-prefixed-value'], ['sk-ant-oat-example', 'Claude-OAuth-token-shaped'], ['sk-or-example', 'OpenRouter-key-shaped'], ['AIza-example', 'Google-key-shaped'], ['unknown-value', 'unrecognized']]) assert.equal(claudeKeyFormat(value), format);
for (const status of [200, 302, 401, 403, 404, 429, 500]) {
  const result = await checkClaudeAccess(env.CLAUDE_KEY, async (url, options) => {
    assert.equal(url, `https://bedrock.ap-south-1.amazonaws.com/foundation-models/${CLAUDE_MODEL.replace('global.', '')}`);
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.authorization, `Bearer ${env.CLAUDE_KEY}`);
    return new Response(status === 200 ? JSON.stringify({ modelDetails: { modelId: CLAUDE_MODEL.replace('global.', '') } }) : 'provider body must not appear: ' + env.CLAUDE_KEY, { status });
  });
  assert.equal(result.ok, status === 200);
  assert.equal(result.status, status);
  assert(!JSON.stringify(result).includes(env.CLAUDE_KEY));
}
assert.deepEqual(await checkClaudeAccess(env.CLAUDE_KEY, async () => { throw new Error(env.CLAUDE_KEY); }), { ok: false, reason: 'request-failed' });
pass('manual access probe uses read-only AWS Bedrock requests and keeps credentials and upstream bodies out of diagnostics');

for (const test of modelScenarios()) {
  const value = scenarioBody(test);
  const built = buildClaudeRequest(value, 'Evidence-only instructions');
  assert.equal(built.model, CLAUDE_MODEL);
  assert.equal(built.stream, true);
  assert.equal(built.thinking.type, 'disabled');
  assert(!('temperature' in built), 'Sonnet 5 rejects custom sampling');
  assert.equal(built.system[0].cache_control.type, 'ephemeral');
  assert(!JSON.stringify(built.system).includes('DASHBOARD_EVIDENCE'), 'private evidence is not placed in the cached instruction prefix');
  assert.deepEqual(JSON.parse(built.messages[0].content).DASHBOARD_EVIDENCE, JSON.parse(JSON.stringify(providerEvidence(value.evidence))));
  assert.deepEqual(JSON.parse(built.messages[0].content).CONVERSATION_HISTORY, value.history);
  assert(!built.messages.some(message => message.cache_control));
}
pass('all 50 portfolio scenarios retain their complete provider evidence and history on the Claude path');

for (const delimiter of ['\n', '\r\n', '\r']) {
  const bytes = encoder.encode(full.replaceAll('\n', delimiter));
  for (let split = 1; split < bytes.length; split++) {
    let output = '';
    const result = await consumeClaudeStream(parts([bytes.slice(0, split), bytes.slice(split)]), text => { output += text; });
    assert.equal(result.providerStreamFailure, null, `${delimiter}: split ${split}`);
    assert.equal(output, answer);
  }
}
pass('every byte split preserves UTF-8 text, citations and SSE delimiters (LF, CRLF, CR)');

const thinking = frame({ type: 'content_block_start', index: 7, content_block: { type: 'thinking', thinking: 'hidden draft' } })
  + frame({ type: 'content_block_delta', index: 7, delta: { type: 'thinking_delta', thinking: 'must never enter the answer' } })
  + frame({ type: 'content_block_stop', index: 7 });
let clean = '';
const filtered = await consumeClaudeStream(response(start + thinking + frame({ type: 'ping' }) + frame({ type: 'future_metadata' }) + open + token(answer) + close + ending()).body, text => { clean += text; });
assert.equal(clean, answer);
assert.equal(filtered.providerStreamFailure, null);
pass('thinking and future metadata never become customer answer text');

for (const [name, stream] of [
  ['missing terminal event', start + open + token(answer) + close],
  ['missing stop reason', start + open + token(answer) + close + frame({ type: 'message_stop' })],
  ['token limit', start + open + token(answer) + close + ending('max_tokens')],
  ['context limit', start + open + token(answer) + close + ending('model_context_window_exceeded')],
  ['refusal', start + open + token(answer) + close + ending('refusal')],
  ['tool handoff', start + open + token(answer) + close + ending('tool_use')],
  ['empty answer', start + open + token('  ') + close + ending()],
  ['unclosed block', start + open + token(answer) + ending()],
  ['orphan text', start + token(answer) + ending()],
  ['malformed JSON', start + 'data: {bad}\n\n'],
  ['unterminated final frame', full.slice(0, -2)],
  ['oversized line', 'data: ' + 'x'.repeat(64_001) + '\n\n'],
  ['oversized multiline event', ('data: ' + 'x'.repeat(32_001) + '\n').repeat(2) + '\n'],
  ['excess answer', start + open + token('x'.repeat(8001)) + close + ending()],
]) {
  const result = await consumeClaudeStream(response(stream).body, () => {});
  assert(result.providerStreamFailure, name);
}
pass('truncation, refusal, malformed/oversized streams and EOF cannot masquerade as completed answers');

const originalFetch = globalThis.fetch;
try {
  // Exercise both supported deployment shapes through the actual request path.
  for (const candidate of [{ CLAUDE_KEY: 'ABSK-current-runtime-key', CLAUDE_API_KEY: 'old-key' }, { CLAUDE_API_KEY: 'ABSK-legacy-runtime-key' }]) {
    let sentKey;
    globalThis.fetch = async (_url, options) => { sentKey = options.headers['x-api-key']; return response(full); };
    const out = await events(await handleResearch(request(), candidate));
    assert.equal(sentKey, candidate.CLAUDE_KEY || candidate.CLAUDE_API_KEY);
    assert.deepEqual(out[0], { type: 'start', provider: 'bedrock' }, 'the stream names its actual provider even when browser config is cached');
    assert.equal(out.at(-1).type, 'done');
    assert(!JSON.stringify(out).includes(sentKey));
  }
  pass('current Cloudflare binding and legacy environments select the same key for configuration and inference');

  for (const kind of ['portfolio-reasoning', 'comparable-business']) {
    const businessContext = { kind, candidates: [], businessProfiles: { columns: ['company', 'industry'], rows: [['Synthetic paint maker', 'Coatings']] } };
    globalThis.fetch = async (_url, options) => {
      const payload = JSON.parse(options.body), instructions = payload.system[0].text;
      assert.deepEqual(JSON.parse(payload.messages[0].content).DASHBOARD_EVIDENCE.businessContext, businessContext);
      if (kind === 'portfolio-reasoning') {
        assert(instructions.includes('Mechanisms: Check the direction'), 'Claude must receive the general portfolio reasoning contract');
        assert(instructions.includes('industrySources[industrySourceIndex]'), 'industry evidence keeps its exact provenance rules');
        assert(!instructions.includes('For these comparisons, lead'), 'broad scenarios must not inherit the narrow peer template');
      } else assert(instructions.includes('For comparable-business, thematic or read-across questions'));
      assert(!instructions.includes('<research-answer>'), 'Claude has protocol completion, not Muns XML framing');
      return response(full);
    };
    const out = await events(await handleResearch(request({ ...body, evidence: { ...body.evidence, businessContext } }), env));
    assert.equal(out.at(-1).type, 'done');
  }
  pass('Claude preserves portfolio reasoning instructions and full business evidence without Muns framing');

  for (const tail of ['open-connection', 'pending-cancel', 'same-chunk-error', 'same-chunk-oversized', 'late-error']) {
    let wasCancelled = false, upstreamSignal;
    globalThis.fetch = async (_url, options) => {
      upstreamSignal = options.signal;
      return response(new ReadableStream({
        start(controller) {
          const extra = tail === 'same-chunk-error' ? frame({ type: 'error', error: { type: 'api_error' } }) : tail === 'same-chunk-oversized' ? 'x'.repeat(64_001) : '';
          controller.enqueue(encoder.encode(full + extra));
          if (tail === 'late-error') controller.enqueue(encoder.encode(frame({ type: 'error', error: { type: 'api_error' } })));
        },
        cancel() { wasCancelled = true; if (tail === 'pending-cancel') return new Promise(() => {}); },
      }));
    };
    const out = await bounded(events(await handleResearch(request(), env)));
    assert.deepEqual(out.filter(e => ['done', 'error'].includes(e.type)).map(e => e.type), ['done'], tail);
    assert.equal(out.filter(e => e.type === 'text').map(e => e.text).join(''), answer);
    assert(wasCancelled);
    assert(upstreamSignal.aborted);
  }
  for (const [status, contentType] of [[401, 'text/event-stream'], [200, 'text/html']]) {
    globalThis.fetch = async () => new Response(new ReadableStream({ cancel() { return new Promise(() => {}); } }), { status, headers: { 'content-type': contentType } });
    const out = await bounded(events(await handleResearch(request(), env)));
    assert.equal(out.at(-1).type, 'error', 'failed response teardown cannot postpone the error');
  }
  pass('terminal Claude answers survive late errors and unfinished teardown; rejected responses also finish promptly');

  let providerController;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://bedrock-runtime.ap-south-1.amazonaws.com/anthropic/v1/messages');
    assert.equal(options.headers['x-api-key'], env.CLAUDE_KEY);
    assert.equal(options.headers['anthropic-version'], '2023-06-01');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.authorization, undefined);
    assert(!options.body.includes('must-not-be-used'));
    const supplied = JSON.parse(JSON.parse(options.body).messages[0].content).DASHBOARD_EVIDENCE;
    assert(supplied.sources.some(source => source.id === 'telegram' && source.rows.some(row => /14% UPSIDE/.test(row.text))), 'the retrieved upside lead must reach Claude');
    return response(new ReadableStream({ start(controller) { providerController = controller; controller.enqueue(encoder.encode(start + open + token('Geojit reportedly sees '))); } }));
  };
  const output = await handleResearch(request(), env);
  const reader = output.body.getReader();
  assert.equal(JSON.parse(new TextDecoder().decode((await reader.read()).value)).type, 'start');
  assert.equal(JSON.parse(new TextDecoder().decode((await reader.read()).value)).type, 'phase');
  let timer;
  const first = await Promise.race([reader.read(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('First text buffered until completion')), 500); })]).finally(() => clearTimeout(timer));
  assert.equal(JSON.parse(new TextDecoder().decode(first.value)).text, 'Geojit reportedly sees ');
  providerController.enqueue(encoder.encode(token('14% upside. [Dashboard: Telegram]') + close + ending()));
  providerController.close();
  let rest = ''; while (true) { const part = await reader.read(); if (part.done) break; rest += new TextDecoder().decode(part.value); }
  assert.match(rest, /"type":"done"/);
  pass('actual Worker forwards first answer delta before completion, without framing or credential forwarding');

  for (const status of [400, 401, 403, 404, 429, 500, 529]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('private provider detail ' + env.CLAUDE_KEY, { status }); };
    const out = await events(await handleResearch(request(), env));
    assert.equal(out.at(-1).type, 'error');
    assert(!JSON.stringify(out).includes(env.CLAUDE_KEY));
    assert.equal(calls, 1, 'no hidden fallback to another provider');
  }
  for (const errorType of ['overloaded_error', 'rate_limit_error', 'authentication_error']) {
    globalThis.fetch = async () => response(start + open + token('Partial finding') + frame({ type: 'error', error: { type: errorType, message: env.CLAUDE_KEY } }));
    const out = await events(await handleResearch(request(), env));
    assert.equal(out.filter(e => e.type === 'text').map(e => e.text).join(''), 'Partial finding');
    assert.equal(out.at(-1).type, 'error');
    assert(!JSON.stringify(out).includes(env.CLAUDE_KEY));
  }
  globalThis.fetch = async () => new Response('<html>login</html>', { headers: { 'content-type': 'text/html' } });
  assert.equal((await events(await handleResearch(request(), env))).at(-1).type, 'error');
  pass('HTTP and in-stream failures retain partial text, redact provider details and never silently switch providers');

  let upstreamSignal;
  globalThis.fetch = async (_url, options) => {
    upstreamSignal = options.signal;
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  };
  const cancelling = await handleResearch(request(), env);
  await cancelling.body.cancel();
  assert.equal(upstreamSignal.aborted, true);
  pass('browser cancellation aborts the provider while awaiting headers');

  // Exercise the real first-text timer path without a 20-second test sleep.
  const realTimeout = globalThis.setTimeout;
  try {
    globalThis.setTimeout = (callback, ms, ...args) => realTimeout(callback, ms === 20_000 ? 5 : ms, ...args);
    const out = await events(await handleResearch(request(), env));
    assert.equal(out.at(-1).reason, 'timeout');
    assert.match(out.at(-1).message, /source readings are saved/);
    assert(!/narrower/.test(out.at(-1).message));
  } finally { globalThis.setTimeout = realTimeout; }
  pass('a stalled first answer times out with retained findings and no misleading request to narrow the question');

  globalThis.fetch = async (_url, options) => {
    const question = JSON.parse(JSON.parse(options.body).messages[0].content).QUESTION;
    return response(start + open + token(question) + close + ending());
  };
  const questions = ['Jayaswal Neco update?', 'IIFL risks?', 'Indraprastha Gas broker view?'];
  const outputs = await Promise.all(questions.map(question => handleResearch(request({ ...body, question }), env).then(events)));
  for (let i = 0; i < questions.length; i++) assert.equal(outputs[i].filter(e => e.type === 'text').map(e => e.text).join(''), questions[i]);
  pass('concurrent company requests keep prompts and answers isolated');

  // THE 5-MINUTE IDEA'S FULL REPORT (deepDive) IS NOT A Q&A ANSWER. Under the Q&A limits it stopped
  // with "Claude reached its answer limit" (17 Dec 2026). A long report must stream to the end; a
  // Q&A answer keeps every one of its limits.
  let sent;
  const report = '## Theme\n' + '- A specific figure and why it matters for earnings. [Dashboard: Screener]\n'.repeat(1200);
  assert(report.length > QA_LIMITS.maxTextChars * 10, 'the fixture report is far beyond the Q&A display limit');
  const reportFrames = start + open + report.match(/[\s\S]{1,6}/g).map(token).join('') + close + ending();
  assert(encoder.encode(reportFrames).byteLength > QA_LIMITS.maxStreamBytes, 'the fixture stream is far beyond the Q&A stream bound');
  globalThis.fetch = async (_url, options) => { sent = JSON.parse(options.body); return response(reportFrames); };
  const deep = await events(await handleResearch(request({ ...body, deepDive: true }), env));
  assert.equal(deep.at(-1).type, 'done', 'a long report finishes');
  assert.equal(deep.filter(e => e.type === 'text').map(e => e.text).join(''), report, 'every character of the report arrives');
  assert.equal(sent.max_tokens, DEEP_DIVE_LIMITS.maxTokens);
  assert(DEEP_DIVE_LIMITS.maxTokens >= 64_000 && DEEP_DIVE_LIMITS.totalMs >= 30 * 60_000, 'the report runs to the model ceiling');
  assert.deepEqual(sent.thinking, { type: 'adaptive' }, 'the report thinks before it writes');
  assert.match(JSON.parse(sent.messages[0].content).OUTPUT_CONTRACT, /never filler/);
  assert.match(JSON.parse(sent.messages[0].content).OUTPUT_CONTRACT, /never a data field or key name/, 'the report names measures in plain English');
  const deepContract = JSON.parse(sent.messages[0].content).OUTPUT_CONTRACT;
  assert(!/250 words|220/.test(deepContract), 'the report contract sets no word count');
  assert(!/within 250 words/.test(sent.system[0].text), 'the report instructions set no word count');
  assert.match(sent.system[0].text, /never shorten it to fit a word count/);
  // Client call, Dec 2026: the report judges the business first and may say what the business does from
  // background knowledge — only labelled [Background], never for a figure, date, order or guidance.
  assert(sent.system[0].text.includes(DEEP_DIVE_BACKGROUND_RULE), 'the report may use labelled background knowledge');
  assert(!/Do not use general or remembered company facts/.test(sent.system[0].text), 'the Q&A ban on background is lifted for the report only');
  assert.match(deepContract, /Judge the business first and the numbers second/);
  assert.match(deepContract, /\[Background\]; never use it for a number, a date, an order, guidance or a recent event/);
  assert(!/every bullet carries a figure/.test(deepContract), 'no rule forces a figure into every bullet');
  assert.match(deepContract, /never with more figures than QUESTION allows/, 'the report’s own figure budget is not overruled');
  // The business-first template plus its brief can pass 12,000 characters, and since 24 Dec 2026 it carries
  // management's guidance and what was read of its annual report, presentations and news too; the report's own
  // bound is 84,000.
  globalThis.fetch = async () => response(full);
  const longQuestion = 'Write the report. '.repeat(4_300);
  assert(longQuestion.length > 72_000 && longQuestion.length < 84_000);
  const longDeep = await handleResearch(request({ ...body, question: longQuestion, deepDive: true }), env);
  assert.notEqual(longDeep.status, 400, 'a long report question is accepted');
  const tooLong = await handleResearch(request({ ...body, question: 'x'.repeat(84_001), deepDive: true }), env);
  assert.equal(tooLong.status, 400, 'the report question stays bounded');
  const longQa = await handleResearch(request({ ...body, question: longQuestion }), env);
  assert.equal(longQa.status, 400, 'a Q&A question keeps its own, smaller bound');
  globalThis.fetch = async (_url, options) => { sent = JSON.parse(options.body); return response(reportFrames); };
  const qa = await events(await handleResearch(request(), env));
  assert.equal(qa.at(-1).type, 'error', 'a Q&A answer keeps its display limit');
  assert.equal(sent.max_tokens, QA_LIMITS.maxTokens);
  assert.deepEqual(sent.thinking, { type: 'disabled' }, 'a Q&A answer writes at once');
  assert.match(JSON.parse(sent.messages[0].content).OUTPUT_CONTRACT, /within 250 words/);
  assert.match(sent.system[0].text, /within 250 words/);
  assert.match(sent.system[0].text, /Do not use general or remembered company facts/, 'Ask Research keeps the stricter rule');
  assert(!sent.system[0].text.includes('[Background]'), 'Ask Research is never told it may use background knowledge');
  // The report waits longer for its first words (a 90,000-character evidence packet), the Q&A does not.
  const waits = [];
  const realSetTimeout = globalThis.setTimeout;
  try {
    globalThis.setTimeout = (callback, ms, ...args) => { waits.push(ms); return realSetTimeout(callback, ms, ...args); };
    globalThis.fetch = async () => response(full);
    await events(await handleResearch(request({ ...body, deepDive: true }), env));
    await events(await handleResearch(request(), env));
  } finally { globalThis.setTimeout = realSetTimeout; }
  assert(waits.includes(DEEP_DIVE_LIMITS.firstTextMs) && waits.includes(QA_LIMITS.firstTextMs));
  // A thinking block (its text omitted, only a signature) comes before the report: it is skipped,
  // the report that follows arrives whole, and the reader gets a phase line while it waits.
  const thinkingFirst = start + frame({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })
    + frame({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } })
    + frame({ type: 'content_block_stop', index: 0 })
    + frame({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } })
    + frame({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'VERDICT: Watch' } })
    + frame({ type: 'content_block_stop', index: 1 }) + ending();
  const realSetInterval = globalThis.setInterval;
  let beats = 0;
  try {
    globalThis.setInterval = (callback, ms, ...args) => { if (ms === 15_000) { beats++; callback(); } return realSetInterval(callback, ms, ...args); };
    globalThis.fetch = async () => response(thinkingFirst);
    const thought = await events(await handleResearch(request({ ...body, deepDive: true }), env));
    assert.equal(thought.filter(e => e.type === 'text').map(e => e.text).join(''), 'VERDICT: Watch');
    assert.equal(thought.at(-1).type, 'done');
    assert(thought.some(e => e.type === 'phase' && /Thinking/.test(e.phase)), 'a waiting reader is told the report is being thought through');
    beats = 0;
    globalThis.fetch = async () => response(full);
    await events(await handleResearch(request(), env));
    assert.equal(beats, 0, 'a Q&A answer sends no keep-alive');
  } finally { globalThis.setInterval = realSetInterval; }
  pass('a 5-Minute Idea report thinks first and streams in full to the model ceiling with no word count; a Q&A answer keeps 250 words and its limits');

  // THE REPORT ASKS THE STRONGER MODEL FIRST. An account that cannot use it, or a run that fails before a word
  // was written, falls back to the everyday model; a report the reader has begun to see is never continued by it.
  const askedOf = async (answers, input) => {
    const sent = [];
    globalThis.fetch = async (url, options) => { sent.push(JSON.parse(options.body)); return answers.shift()(); };
    return { sent, last: (await events(await handleResearch(request(input), env))).at(-1) };
  };
  const oneReport = { ...body, deepDive: true }, refused = (status) => () => new Response('{}', { status });
  const strong = await askedOf([() => response(full)], oneReport);
  assert.deepEqual(strong.sent.map(b => b.model), [REPORT_MODEL]); assert.equal(strong.last.model, REPORT_MODEL);
  assert.deepEqual([strong.sent[0].thinking, strong.sent[0].output_config], [{ type: 'adaptive' }, { effort: 'high' }]);
  for (const status of [400, 403, 404, 429, 503]) {
    const fell = await askedOf([refused(status), () => response(full)], oneReport);
    assert.deepEqual(fell.sent.map(b => b.model), [REPORT_MODEL, CLAUDE_MODEL]); assert.equal(fell.last.type, 'done'); assert.equal(fell.last.model, CLAUDE_MODEL);
    assert.equal(fell.sent[1].output_config, undefined);
  }
  const both = await askedOf([refused(403), refused(503)], oneReport);
  assert.equal(both.last.type, 'error'); assert.equal(both.sent.length, 2);
  const begun = await askedOf([() => response(start + open + token('VERDICT') + close + ending('max_tokens')), () => response(full)], oneReport);
  assert.equal(begun.last.type, 'error'); assert.equal(begun.sent.length, 1, 'half a report is never continued by another model');
  // A long think arrives as one signature event far over the size a chat event may have. It is not a broken answer.
  const signed = (n) => start + frame({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })
    + frame({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'x'.repeat(n) } }) + frame({ type: 'content_block_stop', index: 0 })
    + frame({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }) + frame({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'VERDICT' } })
    + frame({ type: 'content_block_stop', index: 1 }) + ending();
  const long = await askedOf([() => response(signed(400_000)), () => response(full)], oneReport);
  assert.equal(long.sent.length, 1, 'a report that thought for a long time is kept'); assert.equal(long.last.model, REPORT_MODEL); assert.equal(long.last.fellBack, undefined);
  const why = await askedOf([refused(403), () => response(full)], oneReport);
  assert.equal(why.last.fellBack.model, REPORT_MODEL); assert.match(why.last.fellBack.reason, /\w/);
  const chatSigned = await askedOf([() => response(signed(400_000))], undefined);
  assert.equal(chatSigned.last.type, 'error', 'a chat answer keeps the small bound');
  const chat = await askedOf([refused(503)], undefined);
  assert.deepEqual(chat.sent.map(b => b.model), [CLAUDE_MODEL], 'Ask Research keeps the everyday model');
  assert.deepEqual(reportConfigs({ BEDROCK_REPORT_MODEL_ID: CLAUDE_MODEL }).map(c => c.model), [CLAUDE_MODEL]);
  assert.deepEqual(reportConfigs({ BEDROCK_REPORT_MODEL_ID: 'https://attacker.invalid' }).map(c => c.model), [CLAUDE_MODEL]);
  pass('a report asks the stronger model first, falls back before the first word only, and says which one wrote it');

  // WHAT A RUN COST IS THE PROVIDER'S OWN COUNT, carried on the final event: input (and cache) from
  // message_start, output — thinking included — from message_delta. A stream with no counts sends none.
  const billed = frame({ type: 'message_start', message: { role: 'assistant', usage: { input_tokens: 31_000, cache_read_input_tokens: 2_900, cache_creation_input_tokens: 0, output_tokens: 1 } } })
    + open + token('VERDICT: Watch') + close
    + frame({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9_400 } }) + frame({ type: 'message_stop' });
  globalThis.fetch = async () => response(billed);
  const counted = await events(await handleResearch(request({ ...body, deepDive: true }), env));
  assert.deepEqual(counted.at(-1), { type: 'done', model: REPORT_MODEL, usage: { inputTokens: 31_000, cacheReadTokens: 2_900, cacheWriteTokens: 0, outputTokens: 9_400 } });
  const cut = frame({ type: 'message_start', message: { role: 'assistant', usage: { input_tokens: 31_000 } } })
    + open + token('VERDICT') + close + frame({ type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 64_000 } }) + frame({ type: 'message_stop' });
  globalThis.fetch = async () => response(cut);
  const cutOff = await events(await handleResearch(request({ ...body, deepDive: true }), env));
  assert.equal(cutOff.at(-1).type, 'error');
  assert.equal(cutOff.at(-1).usage.outputTokens, 64_000, 'a run that stopped early still says what it cost');
  globalThis.fetch = async () => response(full);
  assert.deepEqual((await events(await handleResearch(request(), env))).at(-1), { type: 'done' }, 'no counts, no usage field');
  pass('the final event carries the provider\'s own token counts, on a finished and a cut-off run');
} finally { globalThis.fetch = originalFetch; }

console.log(`\n${checks} Claude transport groups passed. Simulated provider only; no live quality or latency claim.`);
