import { customThemeIntents, MAX_CUSTOM_THEMES } from '../public/js/data/custom-themes-shared.js';

// THE DESK'S OWN THEMES (C4, client call Dec 2026), AS ONE DURABLE RECORD. GLOW-OWNED.
//
// "We can call anything a sector… it's basically a theme." Each theme is a name plus the words that put a
// filing, a headline or a funding round in it, one row each, on the fixed object `custom-themes:v1` of the
// provisioned CaptureRegistry class — the arrangement the saved frameworks use: no namespace migration,
// tables created on first use. Times are the server's; the id is made from the name here, never sent.
// A deleted theme is deleted; nothing seeds, so nothing resurrects.

export { CUSTOM_THEMES_OBJECT } from '../public/js/data/custom-themes-shared.js';

export class CustomThemesStore {
  constructor(storage, { now = Date.now } = {}) {
    this.storage = storage;
    this.now = now;
    this.cached = null;
  }

  init() {
    if (this.initialised) return;
    this.storage.sql.exec('CREATE TABLE IF NOT EXISTS ct_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.storage.sql.exec('CREATE TABLE IF NOT EXISTS ct_items (id TEXT PRIMARY KEY, body TEXT NOT NULL, created_at TEXT NOT NULL, seq INTEGER NOT NULL)');
    this.initialised = true;
  }

  rows(sql, ...args) {
    this.init();
    return this.storage.sql.exec(sql, ...args).toArray();
  }

  meta() {
    const found = this.rows("SELECT value FROM ct_meta WHERE key = 'state'")[0];
    return found ? JSON.parse(found.value) : { revision: 0, updatedAt: null, seq: 0 };
  }

  /** Every theme, oldest first. `revision` moves only when something changed. */
  snapshot() {
    if (this.cached) return this.cached;
    const m = this.meta();
    const themes = this.rows('SELECT body, created_at FROM ct_items ORDER BY seq ASC').map((r) => ({ ...JSON.parse(r.body), createdAt: r.created_at }));
    this.cached = Object.freeze({ themes, revision: m.revision, updatedAt: m.updatedAt });
    return this.cached;
  }

  apply(input) {
    const intents = customThemeIntents(input);
    const outcomes = [];
    this.storage.transactionSync(() => {
      const m = this.meta();
      const at = new Date(this.now()).toISOString();
      let changed = false;
      for (const i of intents) {
        if (i.op === 'delete') {
          const held = this.rows('SELECT id FROM ct_items WHERE id = ?', i.id)[0];
          if (held) { this.rows('DELETE FROM ct_items WHERE id = ?', i.id); changed = true; outcomes.push({ id: i.id, outcome: 'deleted' }); }
          else outcomes.push({ id: i.id, outcome: 'unchanged' });
          continue;
        }
        const t = i.theme;
        // One name, one theme: a second create under a name already held is refused, never merged.
        if (this.rows('SELECT id FROM ct_items WHERE id = ?', t.id)[0]) { outcomes.push({ id: t.id, outcome: 'exists' }); continue; }
        const count = this.rows('SELECT COUNT(*) AS n FROM ct_items')[0]?.n || 0;
        if (count >= MAX_CUSTOM_THEMES) { outcomes.push({ id: t.id, outcome: 'limit' }); continue; }
        m.seq += 1;
        const { createdAt: _drop, ...body } = t;
        this.rows('INSERT INTO ct_items(id, body, created_at, seq) VALUES (?,?,?,?)', t.id, JSON.stringify(body), at, m.seq);
        changed = true; outcomes.push({ id: t.id, outcome: 'created' });
      }
      if (changed) {
        m.revision += 1; m.updatedAt = at;
        this.rows("INSERT INTO ct_meta(key,value) VALUES ('state',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(m));
      }
    });
    // Replace the held snapshot only after the transaction committed (a throw above leaves it intact).
    this.cached = null;
    return { snapshot: this.snapshot(), outcomes };
  }
}
