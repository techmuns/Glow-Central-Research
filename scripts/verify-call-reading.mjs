#!/usr/bin/env node
// verify-call-reading.mjs — management's guidance read from a company's own con-call transcript.
// GLOW-OWNED. Offline: the checks on an answer, the store (a stubbed document host and a stubbed model),
// the route and the choice of transcript. No egress and no model call.
//
// The fixture is a real answer: Claude's reading of KFin Technologies' Q2 FY27 transcript (filed with BSE
// on 3 Nov 2026) under these instructions, checked word for word against the transcript on 24 Dec 2026
// (41 of 41 quotes verbatim, on the page named). It proves the rules here, not live model accuracy.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sqliteStorage } from './lib/announcement-test-server.mjs';
import { CallReadingStore, CALL_READING_DAILY_LIMIT } from '../worker/call-reading-store.mjs';
import { AnnouncementReadStore } from '../worker/announcement-read-store.mjs';
import { handleCallReading } from '../worker/call-reading.mjs';
import { parseCallReading, figuresAreQuoted, callBrief, callRequest, latestTranscript, noGuidance, callReadingReason, CALL_BRIEF_MAX, MEASURE_NOT_NAMED, namedMeasure } from '../public/js/data/call-reading-shared.js';
import { REPORT_MODEL } from '../worker/research-claude.mjs';
import { readCallForReport } from '../public/js/data/call-reading.js';

let failures = 0;
const test = async (name, fn) => { try { await fn(); console.log('  PASS ', name); } catch (e) { failures++; console.log('  FAIL ', name, '\n       ', e.stack?.split('\n').slice(0, 3).join('\n        ')); } };
const ANSWER = readFileSync(new URL('./fixtures/five-minute-idea/kfin-call-answer.json', import.meta.url), 'utf8');
const answer = () => JSON.parse(ANSWER);
const item = (over) => ({ metric: 'Revenue growth', target: '18% to 20%', period: 'FY27', quote: 'we maintain our revenue growth guidance of 18% to 20%', page: '20', ...over });

await test('a real answer is read whole: both kinds of guidance, each with its year, words and page', () => {
  const r = parseCallReading(ANSWER);
  assert.equal(r.ok, true);
  const { reading } = r;
  assert.equal(reading.period, 'Q2 FY27');
  assert.equal(reading.dropped, 0);
  assert.ok(reading.guidance.quantitative.length >= 8 && reading.guidance.qualitative.length >= 8);
  for (const i of [...reading.guidance.quantitative, ...reading.guidance.qualitative]) assert.ok(i.quote.length > 12 && i.page > 0 && i.period, JSON.stringify(i));
  assert.ok(reading.guidance.quantitative.some((i) => /double-digit/.test(i.target)), 'a target said in words is still a target');
  assert.ok(reading.growth.every((g) => ['proven', 'early', 'planned'].includes(g.stage)));
});

await test('a figure that is not in management’s own words is dropped and counted, never shown', () => {
  assert.equal(figuresAreQuoted('18% to 20%', 'guidance of 18% to 20%'), true);
  assert.equal(figuresAreQuoted('22%', 'guidance of 18% to 20%'), false);
  assert.equal(figuresAreQuoted('Rs. 1,200 crores', 'revenue of 1200 crores'), true, 'the same figure written with a comma');
  assert.equal(figuresAreQuoted('Double digits in FY28', 'double digits next fiscal year'), true, 'a fiscal-year label may be worked out from the call date');
  assert.equal(figuresAreQuoted('Done by 2028', 'done in two years'), false, 'a bare year may not');
  const a = answer();
  a.guidance.quantitative = [item(), item({ metric: 'Margin', target: '45%', quote: 'margins should stay healthy through the year' }), item({ quote: '' }), item({ target: 'higher' })];
  const { reading } = parseCallReading(JSON.stringify(a));
  assert.equal(reading.guidance.quantitative.length, 1);
  assert.equal(reading.dropped, 3);
});

await test('a target is never given a measure management did not name', () => {
  // Ajax, 6 Nov 2026: asked for a second-half demand number; the margin question came afterwards.
  const quote = 'we would definitely like to see ourselves in a strong position at the end of the year with close to about double digits';
  const read = (over) => { const a = answer(); a.guidance.quantitative = [item({ metric: 'Full-year margin level', target: 'close to about double digits', quote, ...over })]; return parseCallReading(JSON.stringify(a)).reading; };
  assert.equal(read({}).guidance.quantitative[0].metric, MEASURE_NOT_NAMED);
  assert.equal(read({ asked: 'So sir, any number which we are targeting in the second half?' }).guidance.quantitative[0].metric, MEASURE_NOT_NAMED);
  assert.match(callBrief(read({}), {}), /did not name \(say so if you use it; never call it a margin, sales or volume target/);
  assert.equal(read({ asked: 'what EBITDA margin should we work with for the year?' }).guidance.quantitative[0].metric, 'Full-year margin level', 'the question it answers may name it');
  assert.equal(namedMeasure('Revenue growth', 'we maintain our revenue growth guidance of 18% to 20%', null), 'Revenue growth');
  assert.equal(namedMeasure('Mutual fund share of revenue', 'I expect this number to get to 50%', null), 'Mutual fund share of revenue');
  assert.equal(namedMeasure('New branches', 'we will open 50 this year', null), 'New branches');
});

await test('"no guidance given" needs a whole reading that says so; anything less is a failure', () => {
  const none = answer(); none.guidance = { quantitative: [], qualitative: [] };
  const read = parseCallReading(JSON.stringify(none));
  assert.equal(read.ok, true); assert.equal(noGuidance(read.reading), true);
  assert.match(callBrief(read.reading), /Guidance: no guidance given on this call\./);
  const skipped = answer(); delete skipped.guidance.qualitative;
  assert.deepEqual(parseCallReading(JSON.stringify(skipped)), { ok: false, reason: 'incomplete' }, 'an answer that left a part out has not said "none"');
  const allBad = answer(); allBad.guidance = { quantitative: [item({ quote: 'nothing numeric in this passage' })], qualitative: [] };
  assert.equal(parseCallReading(JSON.stringify(allBad)).reason, 'incomplete', 'guidance offered but unproven is not "none given"');
  assert.equal(parseCallReading('{"readable":false}').reason, 'unreadable');
  assert.equal(parseCallReading('{"readable":true,"issuerMatches":false}').reason, 'issuer-mismatch');
  assert.equal(parseCallReading('the call was good').reason, 'unreadable');
});

await test('the report’s block names its source, keeps management’s words and is bounded', () => {
  const { reading } = parseCallReading(ANSWER);
  const text = callBrief(reading, { company: 'KFin Technologies', filedOn: '2026-11-03' });
  assert.match(text, /^MANAGEMENT ON THE LATEST CON-CALL \(KFin Technologies, Q2 FY27, 2026-10-27\)/);
  assert.match(text, /Cite as \[Dashboard: Con-call\]/);
  assert.match(text, /management's words: "/);
  assert.ok(!/\b(my|our) (?:portfolio|holdings?|positions?|book)\b|we hold/i.test(text));
  const long = { ...reading, risks: Array.from({ length: 60 }, (_, i) => ({ risk: `Risk ${i}`, statement: 'x'.repeat(400) })) };
  const capped = callBrief(long);
  assert.ok(capped.length <= CALL_BRIEF_MAX && capped.includes('Guidance with numbers:') && capped.includes('Growth engines'), 'guidance and growth survive the cap');
  assert.equal(callBrief(null), '');
});

const doc = (type, url) => ({ type, url });
await test('the hard questions analysts asked are kept with how well they were answered', () => {
  const { reading } = parseCallReading(ANSWER);
  assert.ok(reading.pressed.length >= 5 && reading.pressed.every((i) => ['yes', 'partly', 'no'].includes(i.settled) && i.quote.length > 12));
  assert.match(callBrief(reading), /Ascent's employee costs/);
  const old = answer(); delete old.pressed;
  assert.deepEqual(parseCallReading(JSON.stringify(old)).reading.pressed, [], 'an answer without them is still a reading');
});

await test('the newest transcript is chosen, and a later call without one is named', () => {
  const rows = [
    { ticker: 'KFINTECH', date: '2026-08-01', documents: [doc('Transcript', 'https://www.bseindia.com/a.pdf')] },
    { ticker: 'KFINTECH', date: '2026-11-03', documents: [doc('Transcript', 'https://www.bseindia.com/b.pdf'), doc('Summary', 'https://www.screener.in/concalls/summary/1/')] },
    { ticker: 'KFINTECH', date: '2026-10-27', documents: [doc('Recording', 'https://investor.kfintech.com/a.mp3')] },
    { ticker: 'OTHER', date: '2026-12-01', documents: [doc('Transcript', 'https://www.bseindia.com/c.pdf')] },
  ];
  assert.deepEqual(latestTranscript('kfintech', rows), { url: 'https://www.bseindia.com/b.pdf', date: '2026-11-03', newerCall: null }, 'the recording is the same call, filed earlier');
  assert.equal(latestTranscript('KFINTECH', [...rows, { ticker: 'KFINTECH', date: '2027-01-28', documents: [doc('Recording', 'https://x.in/r.mp3')] }]).newerCall, '2027-01-28');
  assert.equal(latestTranscript('KFINTECH', [{ ticker: 'KFINTECH', date: '2026-10-27', documents: [doc('Summary', 'https://www.screener.in/concalls/summary/1/')] }]), null, 'Screener’s paid summary is never read as a transcript');
  assert.equal(latestTranscript('NONE', rows), null);
  assert.throws(() => callRequest({ ticker: 'A', company: 'A Ltd', url: 'http://www.bseindia.com/x.pdf' }));
  for (const reason of ['no-transcript', 'list-unavailable', 'unsupported-source', 'budget', 'anything-else']) assert.ok(callReadingReason(reason).length > 20);
});

// ---- the store ---------------------------------------------------------------------------------------
const encode = new TextEncoder();
const frame = (v) => encode.encode(`data: ${JSON.stringify(v)}\n\n`);
const provider = (text, stop = 'end_turn') => new Response(new ReadableStream({ start(c) {
  c.enqueue(frame({ type: 'message_start', message: {} }));
  c.enqueue(frame({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
  for (let i = 0; i < text.length; i += 500) c.enqueue(frame({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(i, i + 500) } }));
  c.enqueue(frame({ type: 'content_block_stop', index: 0 }));
  c.enqueue(frame({ type: 'message_delta', delta: { stop_reason: stop } }));
  c.enqueue(frame({ type: 'message_stop' }));
  c.close();
} }), { headers: { 'content-type': 'text/event-stream' } });
const KFIN = { ticker: 'KFINTECH', company: 'KFin Technologies', date: '2026-11-03', url: 'https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=c4d03bf1-11d1-4073-98e0-33eff7d6300d.pdf' };
const harness = ({ reply = ANSWER, stop, storage = sqliteStorage(), env = { CLAUDE_KEY: 'ABSKfixture-key' } } = {}) => {
  const seen = { documents: [], model: [] };
  const fetcher = async (url, init) => {
    if (/bseindia\.com|nseindia\.com/.test(String(url))) { seen.documents.push(String(url)); return new Response('%PDF-1.7\nthe whole transcript\n%%EOF'); }
    assert.match(String(url), /bedrock-runtime\.[a-z0-9-]+\.amazonaws\.com/, 'only the exchange and Bedrock are ever asked');
    seen.model.push(JSON.parse(init.body));
    return provider(reply, stop);
  };
  return { seen, storage, store: new CallReadingStore(storage, env, { fetcher }) };
};

await test('one transcript is read once for the whole desk; looking is free', async () => {
  const { store, seen } = harness();
  assert.deepEqual(await store.peek(KFIN), { ok: true, state: 'none', inProgress: false });
  assert.equal(seen.model.length + seen.documents.length, 0, 'a look fetches nothing and spends nothing');
  const [a, b] = await Promise.all([store.read(KFIN), store.read(KFIN)]);
  assert.equal(a.state, 'ready'); assert.equal(b.state, 'ready');
  assert.equal(seen.model.length, 1, 'two readers at once pay once');
  const body = seen.model[0];
  assert.match(JSON.stringify(body.system), /reading ONE earnings-call transcript/, 'its own instructions, not AI Read’s');
  assert.equal(body.max_tokens, 32_000);
  assert.equal(body.model, REPORT_MODEL); assert.deepEqual(body.thinking, { type: 'adaptive' });
  assert.match(JSON.stringify(body.messages), /"type":"document"/, 'the PDF itself is sent, whole');
  assert.equal((await store.read(KFIN)).stored, true);
  const saved = await store.peek(KFIN);
  assert.equal(saved.state, 'ready'); assert.equal(saved.reading.period, 'Q2 FY27');
  assert.equal(seen.model.length, 1);
});

await test('a refused answer is a failure with a reason and is not saved', async () => {
  const wrong = harness({ reply: '{"readable":true,"issuerMatches":false}' });
  const r = await wrong.store.read(KFIN);
  assert.equal(r.state, 'failed'); assert.equal(r.reason, 'issuer-mismatch');
  assert.equal((await wrong.store.peek(KFIN)).state, 'none');
  const cut = harness({ reply: ANSWER.slice(0, 900), stop: 'max_tokens' });
  assert.equal((await cut.store.read(KFIN)).state, 'failed', 'an answer cut short is never shown as complete');
  assert.equal((await harness({ env: {} }).store.read(KFIN)).reason, 'no-key');
  const own = harness();
  assert.equal((await own.store.read({ ...KFIN, url: 'https://investor.kfintech.com/transcript.pdf' })).reason, 'unsupported-source');
  assert.equal(own.seen.documents.length, 0, 'a company’s own site is never fetched');
});

await test('the connection says it is alive while a long transcript is read, then answers once', async () => {
  let release; const held = new Promise((done) => { release = done; });
  const store = new CallReadingStore(sqliteStorage(), { CLAUDE_KEY: 'ABSKfixture-key' }, { fetcher: async (url) => {
    if (/bseindia/.test(String(url))) return new Response('%PDF-1.7\nx\n%%EOF');
    await held; return provider(ANSWER);
  } });
  store.spec = { ...store.spec, heartbeatMs: 20 };
  const text = store.stream(KFIN).text();
  await new Promise((done) => setTimeout(done, 90));
  release();
  const events = (await text).trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(events.filter((e) => e.type === 'waiting').length >= 2);
  assert.equal(events.at(-1).type, 'result'); assert.equal(events.at(-1).state, 'ready');
  assert.equal(events.filter((e) => e.type === 'result').length, 1);
});

await test('the day’s limit stops the spend, and AI Read keeps its own rules', async () => {
  const { store, seen } = harness();
  for (let i = 0; i < CALL_READING_DAILY_LIMIT; i++) assert.equal((await store.read({ ...KFIN, url: `https://www.bseindia.com/xml-data/corpfiling/AttachLive/${String(i).padStart(8, '0')}-1111-4111-8111-111111111111.pdf` })).state, 'ready');
  assert.equal((await store.read(KFIN)).reason, 'budget');
  assert.equal(seen.model.length, CALL_READING_DAILY_LIMIT);
  const other = new AnnouncementReadStore(sqliteStorage(), {});
  assert.notEqual(other.spec.version, store.spec.version, 'the two readers never answer from each other’s saved text');
});

// ---- the route ---------------------------------------------------------------------------------------
const env = (calls = []) => ({
  CAPTURE_REGISTRY: { getByName: (name) => { assert.equal(name, 'call-reading:v1'); return {
    callReadingPeek: async (i) => { calls.push(['peek', i]); return { ok: true, state: 'none' }; },
    callReading: async (i) => { calls.push(['read', i]); return { ok: true, state: 'ready', reading: {} }; },
    callReadingStatus: async () => ({ ok: true }),
  }; } },
  ANNOUNCEMENT_READ_LIMITER: { limit: async ({ key }) => { assert.match(key, /^call:/); return { success: true }; } },
});
const base = 'https://glow.test/api/call-reading';
const post = (headers = {}) => new Request(base, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://glow.test', 'sec-fetch-site': 'same-origin', ...headers }, body: JSON.stringify(KFIN) });

// 25 Dec 2026: Garware's report was written without its October call because one reading failed; the next try worked.
await test('a report asks for the latest call a second time when the first failure was a passing one', async () => {
  const run = async (answers, { retryAt = null, isCurrent } = {}) => {
    const asked = [], waited = [];
    const read = async () => { asked.push(1); const a = answers[Math.min(asked.length, answers.length) - 1]; return typeof a === 'string' ? { state: 'failed', reason: a, retryAt, transcript: { url: 'https://b.in/t.pdf', date: '2026-10-23' } } : a; };
    const got = await readCallForReport({ ticker: 'X', name: 'X' }, { read, wait: async (ms) => { waited.push(ms); }, now: () => 1_000_000, ...(isCurrent ? { isCurrent } : {}) });
    return { got, asked: asked.length, waited };
  };
  const ready = { state: 'ready', reading: {} };
  let r = await run(['incomplete', ready]); assert.equal(r.got.state, 'ready'); assert.deepEqual([r.asked, r.waited], [2, [3_000]]);
  r = await run(['timeout', ready], { retryAt: 1_000_000 + 60_000 }); assert.deepEqual([r.got.state, r.waited], ['ready', [61_000]], 'it waits until the reader may be asked again');
  r = await run(['timeout', ready], { retryAt: 1_000_000 + 900_000 }); assert.deepEqual(r.waited, [130_000], 'but never for a quarter of an hour');
  r = await run(['unreadable', 'unreadable', ready]); assert.deepEqual([r.got.state, r.asked], ['failed', 2], 'twice, never more');
  for (const reason of ['no-document', 'issuer-mismatch', 'budget', 'too-large', 'retry-exhausted']) { r = await run([reason, ready]); assert.deepEqual([r.asked, r.waited.length], [1, 0], reason); }
  r = await run([ready]); assert.equal(r.asked, 1); r = await run([{ state: 'no-transcript', transcript: null }]); assert.equal(r.asked, 1);
  r = await run(['timeout', ready], { isCurrent: () => false }); assert.equal(r.asked, 1, 'a report the reader left is not paid for again');
});

await test('GET only looks, POST reads, and only from the dashboard’s own page', async () => {
  const calls = [];
  const got = await handleCallReading(new Request(`${base}?${new URLSearchParams(KFIN)}`), env(calls));
  assert.equal(got.status, 200); assert.equal((await got.json()).state, 'none');
  assert.equal((await handleCallReading(post(), env(calls))).status, 200);
  assert.deepEqual(calls.map((c) => c[0]), ['peek', 'read']);
  assert.equal((await handleCallReading(post({ origin: 'https://evil.test', 'sec-fetch-site': 'cross-site' }), env())).status, 403);
  assert.equal((await handleCallReading(new Request(`${base}?ticker=KFINTECH`), env())).status, 400);
  assert.equal((await handleCallReading(new Request(base, { method: 'DELETE' }), env())).status, 405);
  assert.equal((await handleCallReading(post(), {})).status, 503);
  const limited = { ...env(), ANNOUNCEMENT_READ_LIMITER: { limit: async () => ({ success: false }) } };
  assert.equal((await handleCallReading(post(), limited)).status, 429);
});

console.log(failures ? `\nverify-call-reading: ${failures} FAILED` : '\nverify-call-reading: OK');
process.exit(failures ? 1 : 0);
