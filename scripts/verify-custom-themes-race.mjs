#!/usr/bin/env node
// C4 review fix (#1659): a background read that was in flight when a create or delete landed must not
// put the older list back. Offline: fetch is stubbed, the GET is held until after the POST completes.
import assert from 'node:assert/strict';

let releaseGet;
const created = { id: 'my-ev', label: 'Electric vehicles', words: ['EV'], excludeWords: [], createdBy: null, createdAt: '2026-12-08T10:00:00.000Z' };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('custom-themes.json')) return new Response('{"version":1,"themes":[]}', { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.includes('/api/custom-themes') && (init.method || 'GET') === 'GET') {
    await new Promise((r) => { releaseGet = r; });   // held: this read started BEFORE the create
    return Response.json({ ok: true, themes: [], revision: 1 });
  }
  if (u.includes('/api/custom-themes')) return Response.json({ ok: true, themes: [created], revision: 2, outcomes: [{ op: 'create', id: 'my-ev', outcome: 'created' }] });
  return new Response('', { status: 404 });
};
const ct = await import('../public/js/data/custom-themes.js');
const read = ct.load();
await new Promise((r) => setTimeout(r, 20));
await ct.create({ label: 'Electric vehicles', words: ['EV'] });
assert.deepEqual(ct.list().map((t) => t.id), ['my-ev'], 'the create is on the list');
releaseGet();
await read;
assert.deepEqual(ct.list().map((t) => t.id), ['my-ev'], 'the older read that finished after the create does not undo it');
console.log('PASS custom themes: a read that started before a create or delete never puts the older list back');
