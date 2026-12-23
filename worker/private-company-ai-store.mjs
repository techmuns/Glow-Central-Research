// THE AI COMPANY LOOKUP'S DURABLE RECORD — SQLite on the provisioned CaptureRegistry class under the
// fixed object name `private-company-ai:v1` (no migration). GLOW-OWNED, 9 December 2026.
//
// One saved answer per company, shared by every reader: a lookup somebody already paid for is served to
// everyone for free. A claim is taken in a transaction BEFORE any network I/O, so two readers clicking
// the same company at once make one model call, and a daily allowance bounds what clicks can spend.
// A failed refresh never deletes the answer already saved; it is recorded beside it.
import { PCAI_DAILY_LIMIT, PCAI_REFRESH_COOLDOWN_MS, PCAI_STALE_MS, olderPrompt } from '../public/js/data/private-company-ai-shared.js';

const DAY = 86_400_000;
const CLAIM_MS = 75_000;

export class PrivateCompanyAiStore {
  constructor(storage, now = () => Date.now()) { this.storage = storage; this.now = now; this.ready = false; }
  rows(sql, ...args) { return this.storage.sql.exec(sql, ...args).toArray(); }
  init() {
    if (this.ready) return;
    this.rows('CREATE TABLE IF NOT EXISTS pcai_profiles (key TEXT PRIMARY KEY, name TEXT NOT NULL, entry TEXT, generated_ms INTEGER, last_attempt_ms INTEGER, last_error TEXT)');
    this.rows('CREATE TABLE IF NOT EXISTS pcai_claims (key TEXT PRIMARY KEY, token TEXT NOT NULL, until_ms INTEGER NOT NULL)');
    this.rows('CREATE TABLE IF NOT EXISTS pcai_requests (token TEXT PRIMARY KEY, at_ms INTEGER NOT NULL)');
    this.ready = true;
  }
  read(key) {
    const row = this.rows('SELECT * FROM pcai_profiles WHERE key = ?', key)[0];
    let entry = null;
    try { entry = row?.entry ? JSON.parse(row.entry) : null; } catch { entry = null; }
    return { row, entry };
  }
  /** What a GET answers: the saved answer (or null), whether a lookup is running, and the last failure. */
  get(key) {
    this.init();
    const now = this.now();
    const { row, entry } = this.read(key);
    const claim = this.rows('SELECT until_ms FROM pcai_claims WHERE key = ? AND until_ms > ?', key, now)[0];
    return { entry, generating: !!claim, lastError: row?.last_error || null, lastAttemptAt: row?.last_attempt_ms ? new Date(row.last_attempt_ms).toISOString() : null };
  }
  /** The saved answers for many companies at once (the theme report's map) — a read, never a model call. */
  getMany(keys) {
    this.init();
    const out = {};
    for (const key of [...new Set(keys)].slice(0, 200)) { const { entry } = this.read(key); if (entry) out[key] = entry; }
    return out;
  }
  /** Decide, in one transaction, whether this click may start a model call. */
  reserve(key, name, { force = false } = {}) {
    this.init();
    const now = this.now();
    return this.storage.transactionSync(() => {
      this.rows('DELETE FROM pcai_requests WHERE at_ms <= ?', now - DAY);
      this.rows('DELETE FROM pcai_claims WHERE until_ms <= ?', now);
      const { row, entry } = this.read(key);
      const claim = this.rows('SELECT until_ms FROM pcai_claims WHERE key = ?', key)[0];
      if (claim) return { entry, generating: true, retryAfterMs: claim.until_ms - now };
      const age = row?.generated_ms ? now - row.generated_ms : Infinity;
      // A reading made under an earlier prompt is due now (G14), whatever its age.
      if (entry && !force && age < PCAI_STALE_MS && !olderPrompt(entry)) return { entry, fresh: true };
      if (entry && force && age < PCAI_REFRESH_COOLDOWN_MS) return { entry, fresh: true, cooldownMs: PCAI_REFRESH_COOLDOWN_MS - age };
      const used = this.rows('SELECT COUNT(*) AS n, MIN(at_ms) AS oldest FROM pcai_requests')[0];
      if (used.n >= PCAI_DAILY_LIMIT) return { entry, budget: true, retryAfterMs: used.oldest + DAY - now };
      const token = crypto.randomUUID();
      this.rows('INSERT INTO pcai_requests (token, at_ms) VALUES (?, ?)', token, now);
      this.rows('INSERT INTO pcai_claims (key, token, until_ms) VALUES (?, ?, ?)', key, token, now + CLAIM_MS);
      if (!row) this.rows('INSERT INTO pcai_profiles (key, name, entry, generated_ms, last_attempt_ms, last_error) VALUES (?, ?, NULL, NULL, ?, NULL)', key, name, now);
      else this.rows('UPDATE pcai_profiles SET last_attempt_ms = ? WHERE key = ?', now, key);
      return { token, entry };
    });
  }
  /** Save a finished lookup (or record why it failed, keeping the earlier answer). */
  complete(key, token, { entry = null, error = null } = {}) {
    this.init();
    const now = this.now();
    return this.storage.transactionSync(() => {
      const claim = this.rows('SELECT token FROM pcai_claims WHERE key = ?', key)[0];
      if (claim?.token === token) this.rows('DELETE FROM pcai_claims WHERE key = ?', key);
      if (entry) this.rows('UPDATE pcai_profiles SET entry = ?, generated_ms = ?, last_error = NULL WHERE key = ?', JSON.stringify(entry), now, key);
      else this.rows('UPDATE pcai_profiles SET last_error = ? WHERE key = ?', String(error || 'failed').slice(0, 120), key);
      return this.get(key);
    });
  }
  /** Counts for the provenance line. */
  status() {
    this.init();
    const now = this.now();
    const saved = this.rows('SELECT COUNT(*) AS n FROM pcai_profiles WHERE entry IS NOT NULL')[0].n;
    const used = this.rows('SELECT COUNT(*) AS n FROM pcai_requests WHERE at_ms > ?', now - DAY)[0].n;
    return { saved, usedToday: used, limit: PCAI_DAILY_LIMIT };
  }
}
