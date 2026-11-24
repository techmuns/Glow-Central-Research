// verify-framework-llm.mjs — A7b: the OpenAI structured-outputs client. Offline, stubbed fetch, no key/network.
import assert from 'node:assert/strict';
import { answerModelCall } from './lib/framework-llm.mjs';

let pass = 0, fail = 0;
const ok = async (n, f) => { try { await f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

const reply = (o = {}) => ({ status: 'completed', model: 'gpt-6-luna', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ answers: [], gate: { value: 'unknown', rationale: '', citations: [] } }) }] }], usage: { input_tokens: 100, output_tokens: 50 }, ...o });
const stub = ({ ok = true, status = 200, body = reply() } = {}) => { const f = async (url, init) => { f.calls.push({ url, init }); return { ok, status, json: async () => body, body: { cancel: async () => {} } }; }; f.calls = []; return f; };

await ok('a successful call sends strict json_schema + system/user and parses the reply', async () => {
  const f = stub();
  const out = await answerModelCall({ apiKey: 'sk-test', fetcher: f, system: 'SYS', user: 'USER', schema: { type: 'object', properties: {}, required: [] } });
  assert.ok(out.data && Array.isArray(out.data.answers));
  const sent = JSON.parse(f.calls[0].init.body);
  assert.equal(sent.text.format.type, 'json_schema');
  assert.equal(sent.text.format.strict, true);
  assert.equal(sent.instructions, 'SYS');
  assert.equal(sent.input, 'USER');
  assert.ok(f.calls[0].init.headers.authorization.includes('sk-test'));
});
await ok('no api key -> no-key (never a silent call)', async () =>
  assert.rejects(answerModelCall({ apiKey: '', fetcher: stub(), schema: {} }), /no-key/));
await ok('401 -> refused, 429 -> rate-limited, 500 -> model-upstream', async () => {
  await assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ ok: false, status: 401 }), system: 's', user: 'u', schema: {} }), /refused/);
  await assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ ok: false, status: 429 }), system: 's', user: 'u', schema: {} }), /rate-limited/);
  await assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ ok: false, status: 500 }), system: 's', user: 'u', schema: {} }), /model-upstream/);
});
await ok('a refusal part -> model-refusal', async () =>
  assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ body: reply({ output: [{ content: [{ type: 'refusal', refusal: 'no' }] }] }) }), system: 's', user: 'u', schema: {} }), /model-refusal/));
await ok('non-JSON output -> unreadable', async () =>
  assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ body: reply({ output: [{ content: [{ type: 'output_text', text: 'not json' }] }] }) }), system: 's', user: 'u', schema: {} }), /unreadable/));
await ok('incomplete status -> incomplete-response', async () =>
  assert.rejects(answerModelCall({ apiKey: 'k', fetcher: stub({ body: reply({ status: 'incomplete' }) }), system: 's', user: 'u', schema: {} }), /incomplete-response/));

console.log(`\nverify-framework-llm: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
