import { savedIntents, MAX_SAVED } from '../public/js/data/saved-frameworks.js';

// THE DESK'S SAVED FRAMEWORKS (J1, client call Dec 2026), AS ONE DURABLE RECORD. GLOW-OWNED.
//
// "We can save it as framework one… create framework two… rename it 'my construction companies
// framework'." Each saved framework is a name plus the Framework tab's filter set, one row each, on a
// fixed object (`saved-frameworks:v1`) of the provisioned CaptureRegistry class — the arrangement the
// Framework scores and the shared watchlist use: no namespace migration, tables created on first use.
// Times are the server's. A deleted framework is deleted; nothing here seeds, so nothing resurrects.

export { SAVED_FRAMEWORKS_OBJECT } from '../public/js/data/saved-frameworks.js';

export class SavedFrameworksStore {
  constructor(storage, { now = Date.now } = {}) {
    this.storage = storage;
    this.now = now;
    this.cached = null;
  }

  init() {
    if (this.initialised) return;
    this.storage.sql.exec('CREATE TABLE IF NOT EXISTS sf_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS sf_items (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, cfg TEXT NOT NULL,
      saved_at TEXT NOT NULL, saved_by TEXT, seq INTEGER NOT NULL)`);
    this.initialised = true;
  }

  rows(sql, ...args) {
    this.init();
    return this.storage.sql.exec(sql, ...args).toArray();
  }

  meta() {
    const found = this.rows("SELECT value FROM sf_meta WHERE key = 'state'")[0];
    return found ? JSON.parse(found.value) : { revision: 0, updatedAt: null, seq: 0 };
  }

  /** The whole list, oldest save first. `revision` moves only when something changed. */
  snapshot() {
    if (this.cached) return this.cached;
    const m = this.meta();
    const items = this.rows('SELECT id, name, cfg, saved_at, saved_by FROM sf_items ORDER BY seq ASC')
      .map((r) => ({ id: r.id, name: r.name, cfg: JSON.parse(r.cfg), savedAt: r.saved_at, savedBy: r.saved_by || null }));
    this.cached = Object.freeze({ items, revision: m.revision, updatedAt: m.updatedAt });
    return this.cached;
  }

  apply(input) {
    const intents = savedIntents(input);
    const outcomes = [];
    this.storage.transactionSync(() => {
      const m = this.meta();
      const at = new Date(this.now()).toISOString();
      let changed = false;
      for (const i of intents) {
        const held = this.rows('SELECT id, name, cfg FROM sf_items WHERE id = ?', i.id)[0];
        if (i.op === 'delete') {
          if (held) { this.rows('DELETE FROM sf_items WHERE id = ?', i.id); changed = true; outcomes.push({ id: i.id, outcome: 'deleted' }); }
          else outcomes.push({ id: i.id, outcome: 'unchanged' });
          continue;
        }
        if (i.op === 'rename') {
          if (!held) { outcomes.push({ id: i.id, outcome: 'missing' }); continue; }
          if (held.name === i.name) { outcomes.push({ id: i.id, outcome: 'unchanged' }); continue; }
          this.rows('UPDATE sf_items SET name = ? WHERE id = ?', i.name, i.id);
          changed = true; outcomes.push({ id: i.id, outcome: 'renamed' });
          continue;
        }
        const cfg = JSON.stringify(i.cfg);
        if (held && held.name === i.name && held.cfg === cfg) { outcomes.push({ id: i.id, outcome: 'unchanged' }); continue; }
        if (!held) {
          const count = this.rows('SELECT COUNT(*) AS n FROM sf_items')[0]?.n || 0;
          if (count >= MAX_SAVED) { outcomes.push({ id: i.id, outcome: 'limit' }); continue; }
          m.seq += 1;
          this.rows('INSERT INTO sf_items(id,name,cfg,saved_at,saved_by,seq) VALUES (?,?,?,?,?,?)', i.id, i.name, cfg, at, i.by, m.seq);
        } else {
          this.rows('UPDATE sf_items SET name = ?, cfg = ?, saved_at = ?, saved_by = ? WHERE id = ?', i.name, cfg, at, i.by, i.id);
        }
        changed = true; outcomes.push({ id: i.id, outcome: held ? 'updated' : 'saved' });
      }
      if (changed) {
        m.revision += 1; m.updatedAt = at;
        this.rows("INSERT INTO sf_meta(key,value) VALUES ('state',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(m));
      }
    });
    // Replace the held snapshot only after the transaction committed (a throw above leaves it intact).
    this.cached = null;
    return { snapshot: this.snapshot(), outcomes };
  }
}
