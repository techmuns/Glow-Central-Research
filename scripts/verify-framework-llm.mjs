// verify-framework-llm.mjs — A7b: the Bedrock (Claude) structured-outputs client. Offline, stubbed fetch, no key/network.
import assert from 'node:assert/strict';
import { answerModelCall } from './lib/framework-llm.mjs';

let pass = 0, fail = 0;
const ok = async (n, f) => { try { await f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

const SONNET = 'global.anthropic.claude-sonnet-5';
const DATA = { answers: [], gate: { value: 'unknown', rationale: '', citations: [] } };
// A non-streaming Bedrock Messages reply: a forced tool_use block carries the structured answer.
const reply = (o = {}) => ({ model: SONNET, stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 50 },
  content: [{ type: 'tool_use', name: 'record_framework_answer', input: DATA }], ...o });
const stub = ({ ok = true, status = 200, body = reply(), throwJson = false } = {}) => {
  const f = async (url, init) => {
    f.calls.push({ url, init });
    return { ok, status, json: async () => { if (throwJson) throw new Error('bad'); return body; }, body: { cancel: async () => {} } };
  };
  f.calls = []; return f;
};
const call = (extra) => answerModelCall({ apiKey: 'ABSK0123456789', env: {}, model: SONNET, system: 's', user: 'u', schema: { type: 'object', properties: {}, required: [] }, ...extra });

await ok('a successful call forces the tool, sends system/user + schema, and parses the tool input', async () => {
  const f = stub();
  const out = await call({ fetcher: f, system: 'SYS', user: 'USER', schema: { type: 'object', properties: { answers: {} }, required: ['answers'] } });
  assert.ok(out.data && Array.isArray(out.data.answers), 'parsed the tool_use input');
  assert.equal(out.model, SONNET);
  const sent = JSON.parse(f.calls[0].init.body);
  assert.equal(sent.tool_choice.type, 'tool');
  assert.equal(sent.tool_choice.name, 'record_framework_answer');
  assert.equal(sent.tools[0].name, 'record_framework_answer');
  assert.ok(sent.tools[0].input_schema && sent.tools[0].input_schema.type === 'object', 'schema rides as the tool input_schema');
  assert.equal(sent.thinking.type, 'disabled');
  assert.equal(sent.system, 'SYS');
  assert.equal(sent.messages[0].content, 'USER');
  assert.equal(f.calls[0].init.headers['x-api-key'], 'ABSK0123456789');
  assert.equal(f.calls[0].init.headers['anthropic-version'], '2023-06-01');
  assert.ok(String(f.calls[0].url).includes('bedrock-runtime.ap-south-1.amazonaws.com/anthropic/v1/messages'));
});
await ok('no api key -> no-key (never a silent call)', async () =>
  assert.rejects(answerModelCall({ apiKey: '', env: {}, model: SONNET, fetcher: stub(), schema: {} }), /no-key/));
await ok('an invalid Bedrock model -> bad-config (the credential cannot be redirected)', async () =>
  assert.rejects(call({ fetcher: stub(), model: 'gpt-4o' }), /bad-config/));
await ok('401 -> refused, 429 -> rate-limited, 500 -> model-upstream', async () => {
  await assert.rejects(call({ fetcher: stub({ ok: false, status: 401 }) }), /refused/);
  await assert.rejects(call({ fetcher: stub({ ok: false, status: 429 }) }), /rate-limited/);
  await assert.rejects(call({ fetcher: stub({ ok: false, status: 500 }) }), /model-upstream/);
});
await ok('no tool_use block (plain text / refusal) -> model-refusal', async () =>
  assert.rejects(call({ fetcher: stub({ body: reply({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'no' }] }) }) }), /model-refusal/));
await ok('a non-JSON body -> unreadable', async () =>
  assert.rejects(call({ fetcher: stub({ throwJson: true }) }), /unreadable/));
await ok('stop_reason max_tokens -> incomplete-response', async () =>
  assert.rejects(call({ fetcher: stub({ body: reply({ stop_reason: 'max_tokens' }) }) }), /incomplete-response/));

console.log(`\nverify-framework-llm: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
