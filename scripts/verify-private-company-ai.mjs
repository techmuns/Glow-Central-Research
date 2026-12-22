// node scripts/verify-private-company-ai.mjs — the AI company lookup, offline (GLOW-OWNED, 9 Dec 2026).
// The store runs on node:sqlite; the Worker route runs with every outside call (Google News, the web
// search page, Wikipedia, the homepage, Bedrock) answered by a stub. What is asserted is the contract:
// a saved answer is shared and free, two clicks make one model call, a stale or forced read refreshes,
// a failed refresh keeps the saved answer, the daily allowance holds, every citation points at a source,
// and the request reaching the model carries the captured rounds and the fetched sources.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { companyAiKey, validateAiRequest, validateAiProfile, parseModelJson, PCAI_DAILY_LIMIT, PCAI_STALE_MS, PCAI_REFRESH_COOLDOWN_MS, PCAI_PROMPT_VERSION, PCAI_MAX_PEERS, PCAI_INSTRUCTIONS } from '../public/js/data/private-company-ai-shared.js';
import { PrivateCompanyAiStore } from '../worker/private-company-ai-store.mjs';
import { handlePrivateCompanyAi, gatherSources } from '../worker/private-company-ai.mjs';

function sqlStorage() {
  const db = new DatabaseSync(':memory:');
  return { sql: { exec: (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; } },
    transactionSync(fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}

// ── The shared contract ──────────────────────────────────────────────────────────────────────────
assert.equal(companyAiKey('Bezel Technologies Pvt. Ltd.'), companyAiKey('BEZEL'), 'legal suffixes and case fold to one key');
assert.notEqual(companyAiKey('First Club'), companyAiKey('FirstCry'));
assert.throws(() => validateAiRequest({ name: ' ' }), 'a request needs a name');
const req = validateAiRequest({ name: 'QR Foods', force: 'yes', context: { website: 'javascript:alert(1)', deals: Array.from({ length: 30 }, (_, i) => ({ title: `Round ${i}`, amount: '$1 Mn' })) } });
assert.equal(req.force, false, 'only a literal true forces a refresh');
assert.equal(req.context.website, '', 'a non-http website is dropped');
assert.equal(req.context.deals.length, 12, 'deals are bounded');
assert.equal(validateAiProfile({ description: 'too short' }), null, 'no description, no answer');
const cleaned = validateAiProfile({ description: 'QR Foods makes frozen ready-to-eat Indian meals sold to retail chains.', peers: [{ name: 'iD Fresh', kind: 'weird' }, { name: 'id fresh' }, { name: 'ITC Foods', kind: 'listed' }], basis: { description: [1, 99, 'x'] }, highlights: [{ text: 'Raised seed funding', sources: [2, 40] }], confidence: 'sure' }, 3);
assert.deepEqual(cleaned.peers.map((p) => p.name), ['iD Fresh', 'ITC Foods'], 'peers are deduplicated by name');
assert.equal(cleaned.peers[0].kind, 'private', 'an unknown kind reads as private');
assert.deepEqual(cleaned.basis.description, [1], 'a citation outside the sources is dropped');
assert.deepEqual(cleaned.highlights[0].sources, [2]);
assert.equal(cleaned.confidence, 'medium');
assert.deepEqual(parseModelJson('Here you go:\n```json\n{"a":1}\n```'), { a: 1 });

// ── The store ────────────────────────────────────────────────────────────────────────────────────
{
  let now = Date.parse('2026-12-09T10:00:00Z');
  const store = new PrivateCompanyAiStore(sqlStorage(), () => now);
  const key = companyAiKey('Bezel');
  assert.equal(store.get(key).entry, null);
  const a = store.reserve(key, 'Bezel');
  assert.ok(a.token, 'the first click may run a lookup');
  const b = store.reserve(key, 'Bezel');
  assert.equal(b.generating, true, 'a second click while one runs makes no second call');
  const entry = { name: 'Bezel', generatedAt: new Date(now).toISOString(), promptVersion: PCAI_PROMPT_VERSION, profile: { description: 'x'.repeat(30) }, sources: [] };
  store.complete(key, a.token, { entry });
  assert.equal(store.reserve(key, 'Bezel').fresh, true, 'a fresh saved answer is served, not regenerated');
  // G14: a reading made under the earlier prompt (four to eight peers) is due on its next open, whatever its age.
  {
    const k2 = companyAiKey('Oldprompt'), t = store.reserve(k2, 'Oldprompt');
    store.complete(k2, t.token, { entry: { name: 'Oldprompt', generatedAt: new Date(now).toISOString(), profile: { description: 'y'.repeat(30) }, sources: [] } });
    const again = store.reserve(k2, 'Oldprompt');
    assert.ok(again.token && !again.fresh, 'an answer from the earlier prompt is regenerated');
    store.complete(k2, again.token, { entry: { name: 'Oldprompt', generatedAt: new Date(now).toISOString(), promptVersion: PCAI_PROMPT_VERSION, profile: { description: 'y'.repeat(30) }, sources: [] } });
  }
  assert.ok(store.reserve(key, 'Bezel', { force: true }).cooldownMs > 0, 'Refresh inside the cooldown serves the saved answer');
  now += PCAI_REFRESH_COOLDOWN_MS + 1000;
  const c = store.reserve(key, 'Bezel', { force: true });
  assert.ok(c.token, 'Refresh after the cooldown runs a lookup');
  store.complete(key, c.token, { error: 'model-unavailable' });
  assert.equal(store.get(key).entry.name, 'Bezel', 'a failed refresh keeps the saved answer');
  assert.equal(store.get(key).lastError, 'model-unavailable');
  now += PCAI_STALE_MS + 1000;
  assert.ok(store.reserve(key, 'Bezel').token, 'a stale answer refreshes on open');
  // The daily allowance.
  const s2 = new PrivateCompanyAiStore(sqlStorage(), () => now);
  for (let i = 0; i < PCAI_DAILY_LIMIT; i++) assert.ok(s2.reserve(`co-${i}`, `Co ${i}`).token);
  assert.equal(s2.reserve('one-more', 'One more').budget, true, 'the daily allowance holds');
  assert.equal(s2.status().usedToday, PCAI_DAILY_LIMIT);
}

// ── The Worker route, every outside call stubbed ─────────────────────────────────────────────────
const RSS = `<rss><channel><item><title>QR Foods raises $2 Mn to expand frozen meals - Inc42</title><link>https://news.example/qr1</link><pubDate>Mon, 07 Dec 2026 08:00:00 GMT</pubDate><source url="https://inc42.com">Inc42</source></item>
<item><title>Unrelated QRS Holdings results - Mint</title><link>https://news.example/other</link><pubDate>Mon, 07 Dec 2026 08:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item></channel></rss>`;
const DDG = '<div><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fqrfoods.in%2F">QR Foods | Frozen meals</a><a class="result__snippet" href="x">QR Foods makes frozen ready meals for modern trade.</a></div>';
const HOME = '<html><head><title>QR Foods — Frozen Indian meals</title><meta name="description" content="QR Foods makes frozen, ready-to-eat Indian meals for retail and quick commerce."></head></html>';
function makeFetcher(log, modelReply) {
  return async (url, init = {}) => {
    const u = String(url);
    log.push(u);
    if (u.startsWith('https://news.google.com/')) return new Response(RSS, { headers: { 'content-type': 'application/rss+xml' } });
    if (u.startsWith('https://html.duckduckgo.com/')) return new Response(DDG, { headers: { 'content-type': 'text/html' } });
    if (u.startsWith('https://en.wikipedia.org/w/api.php')) return Response.json({ query: { search: [] } });
    if (u.startsWith('https://qrfoods.in')) return new Response(HOME, { headers: { 'content-type': 'text/html' } });
    if (u.includes('bedrock-runtime.')) { log.push(JSON.parse(init.body)); return modelReply(); }
    return new Response('nope', { status: 404, headers: { 'content-type': 'text/html' } });
  };
}
const modelOk = () => Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({
  description: 'QR Foods makes frozen, ready-to-eat Indian meals sold through retail and quick-commerce apps.',
  businessModel: 'D2C and B2B: sells packs to stores and through apps.', customers: 'Urban households', sector: 'Food', subsector: 'Frozen foods',
  founded: null, headquarters: 'Mumbai', founders: [], highlights: [{ text: 'Raised $2 Mn to expand', sources: [2] }],
  peers: [{ name: 'iD Fresh Food', kind: 'private', country: 'India', whatTheyDo: 'Fresh batters', whySimilar: 'Packaged Indian food' }, { name: 'ITC', kind: 'listed', country: 'India', whatTheyDo: 'Frozen and packaged foods', whySimilar: 'Ready meals' }],
  basis: { description: [1, 3], businessModel: [1], peers: [] }, confidence: 'medium' }) }] });

{
  const storage = sqlStorage();
  const store = new PrivateCompanyAiStore(storage);
  const registry = { getByName: () => ({
    privateCompanyAiGet: async (k) => store.get(k), privateCompanyAiGetMany: async (k) => store.getMany(k), privateCompanyAiReserve: async (k, n, o) => store.reserve(k, n, o),
    privateCompanyAiComplete: async (k, t, r) => store.complete(k, t, r), privateCompanyAiStatus: async () => store.status() }) };
  const env = { CAPTURE_REGISTRY: registry, CLAUDE_KEY: 'ABSK-test-key-for-stub-only', BEDROCK_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'global.anthropic.claude-sonnet-5' };
  const origin = 'https://dash.example';
  const post = (body, headers = {}) => new Request(`${origin}/api/private-company-ai`, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const log = [];
  const fetcher = makeFetcher(log, modelOk);

  const got0 = await (await handlePrivateCompanyAi(new Request(`${origin}/api/private-company-ai?name=QR%20Foods`), env, { fetcher })).json();
  assert.equal(got0.ok, true); assert.equal(got0.entry, null, 'nothing saved yet'); assert.equal(log.length, 0, 'a GET calls nothing outside');

  assert.equal((await handlePrivateCompanyAi(post({ name: 'QR Foods' }, { origin: 'https://evil.example' }), env, { fetcher })).status, 403, 'only the dashboard itself may start a lookup');

  const deals = [{ date: '2026-12-07', round: 'Seed', amount: '$2 Mn', investors: 'Alpha Ventures', title: 'QR Foods raises $2 Mn', publisher: 'Inc42', kind: 'funding' }];
  const res = await (await handlePrivateCompanyAi(post({ name: 'QR Foods', context: { sector: 'Foodtech', website: 'https://qrfoods.in/', deals } }), env, { fetcher })).json();
  assert.equal(res.ok, true); assert.equal(res.generated, true);
  assert.match(res.entry.profile.description, /frozen, ready-to-eat/);
  assert.equal(res.entry.profile.peers.length, 2);
  const modelCall = log.find((x) => typeof x === 'object');
  const sent = JSON.parse(modelCall.messages[0].content);
  assert.ok(sent.sources.some((s) => s.kind === 'news' && /QR Foods raises/.test(s.title)), 'news naming the company reaches the model');
  assert.ok(!sent.sources.some((s) => /QRS Holdings/.test(s.title)), 'a headline about another company does not');
  assert.ok(sent.sources.some((s) => s.kind === 'website'), 'the homepage reaches the model');
  assert.ok(sent.sources.some((s) => s.kind === 'web' && /modern trade/.test(s.text)), 'the web search result reaches the model');
  assert.ok(sent.sources.some((s) => s.kind === 'round' && /Alpha Ventures/.test(s.text)), 'the captured round reaches the model');
  assert.equal(modelCall.thinking.type, 'disabled');
  assert.ok(res.entry.sources.every((s) => Number.isInteger(s.n)), 'sources are numbered');
  assert.ok(res.entry.profile.basis.description.every((n) => n <= res.entry.sources.length), 'citations point at real sources');

  const before = log.filter((x) => typeof x === 'object').length;
  const again = await (await handlePrivateCompanyAi(post({ name: 'qr foods' }), env, { fetcher })).json();
  assert.equal(again.generated, false, 'a second reader gets the saved answer');
  assert.equal(log.filter((x) => typeof x === 'object').length, before, 'and no model call');
  const shared = await (await handlePrivateCompanyAi(new Request(`${origin}/api/private-company-ai?name=QR%20FOODS`), env, { fetcher })).json();
  assert.match(shared.entry.profile.description, /frozen/, 'the saved answer is shared by every reader');
  // The theme report reads many saved answers at once, free: no model call, unknown names simply absent.
  const callsBefore = log.length;
  const many = await (await handlePrivateCompanyAi(new Request(`${origin}/api/private-company-ai?names=QR%20Foods|Nobody%20Co`), env, { fetcher })).json();
  assert.equal(many.ok, true); assert.deepEqual(Object.keys(many.entries), ['qr-foods']);
  assert.equal(many.entries['qr-foods'].profile.headquarters, 'Mumbai', 'the saved city travels with the bulk read');
  assert.equal(log.length, callsBefore, 'a bulk read calls nothing outside');

  // A model failure never empties a saved answer and never invents one.
  const failLog = [];
  const res2 = await handlePrivateCompanyAi(post({ name: 'Bezel' }), env, { fetcher: makeFetcher(failLog, () => new Response('busy', { status: 503 })) });
  assert.equal(res2.status, 503);
  const body2 = await res2.json();
  assert.equal(body2.ok, false); assert.equal(body2.reason, 'model-unavailable'); assert.equal(body2.entry, null);

  // No key configured: a named state, never a guess.
  const res3 = await (await handlePrivateCompanyAi(post({ name: 'Cleora' }), { CAPTURE_REGISTRY: registry }, { fetcher })).json();
  assert.equal(res3.reason, 'no-key');

  // Sources: captured rounds are kept even when every outside site fails.
  const offline = await gatherSources('Nobody Co', { deals }, { fetcher: async () => { throw new Error('offline'); } });
  assert.equal(offline.length, 1); assert.equal(offline[0].kind, 'round');
}
{
  // A deal's sector and its business model can both read "D2C": the hero shows one chip per label.
  const { companyPopupHtml } = await import('../public/js/ui/private-company-popup.js');
  const html = companyPopupHtml({ name: 'Basil', chips: ['Ecommerce', 'D2C', 'd2c ', 'B2C', ''], ai: null });
  assert.equal((html.match(/class="pcp-chip"/g) || []).length, 3, 'duplicate or empty chips are dropped');
}
// G14: up to twelve peers are kept, and the prompt asks for Indian private startups first.
{
  assert.equal(PCAI_MAX_PEERS, 12);
  assert.match(PCAI_INSTRUCTIONS, /8-12 peers/); assert.match(PCAI_INSTRUCTIONS, /Indian private startups first/); assert.match(PCAI_INSTRUCTIONS, /never pad the list/);
  const many = validateAiProfile({ description: 'A company that makes hotel software for chains.', peers: Array.from({ length: 15 }, (_, i) => ({ name: `Peer ${i}`, kind: 'private' })) }, 0);
  assert.equal(many.peers.length, 12, 'twelve kept, the rest dropped');
}
console.log('verify-private-company-ai: all checks passed');
