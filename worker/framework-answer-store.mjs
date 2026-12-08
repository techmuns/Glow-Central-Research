// THE FRAMEWORK AI ANSWERS, GENERATED ON DEMAND AND SHARED FOR EVERYONE. GLOW-OWNED.
//
// A reader clicks "Regenerate with AI" on a company and the Worker reads that company's own documents
// (financials, con-calls, broker research, announcements), answers the five Framework questions with the
// model, and saves the structured result HERE — on one fixed object (`framework-answer:v1`) of the
// provisioned CaptureRegistry class, exactly like the Framework "5-Minute Idea" report (framework-idea:v1)
// and the shared watchlist. Every other reader then GETs it for free instead of paying for the AI run
// again, on every device. One row per company (ticker).
//
// THE SERVER STAMPS THE TIME (as the watchlist store does): ordering two devices by a clock either filled
// in means trusting whichever clock is furthest wrong. A SEED carries the date its answer was generated on
// another device; everything else is now.
//
// THE PAYLOAD IS THE MODEL'S VALIDATED ANSWER — `{ answers, gate }` already checked against
// framework-answer-shared.js (null kept as null, every scored answer carries a rationale + >=1 citation),
// serialised as JSON. Nothing here re-reads or trusts it beyond a byte bound; the browser renders it
// through the same escaping path as the committed framework-answers.json. The three writes are the same
// three claims the idea store draws, for the same reasons:
//   set    a fresh generation. Overwrites — a new con-call makes the old answer stale, newest wins.
//   seed   "this device holds a copy the desk may not have" — insert-if-absent, keeps the original date.
//   claim  "a generation for this company has started" — EXCLUSIVE, so two readers pressing Regenerate in
//          the same moment do not both pay; expires on its own (CLAIM_MS); a set clears it.

export const FRAMEWORK_ANSWER_OBJECT = 'framework-answer:v1';
// One company's full answer set: five rationales of up to ~1.4 KB each plus citations and a gate is
// ~10-12 KB of JSON; generous but bounded so the shared object cannot be used as a blob store.
export const FRAMEWORK_ANSWER_MAX_BYTES = 48_000;
// How long "somebody is generating this now" holds. A generation takes about half a minute; a claim older
// than this is a run that died without saying so and must not hold the next reader back.
export const FRAMEWORK_ANSWER_CLAIM_MS = 4 * 60_000;
// An NSE symbol (M&M, BAJAJ-AUTO, NAM-INDIA…). The same rule the idea store and framework-shared.js use.
export const FRAMEWORK_ANSWER_TICKER = /^[A-Z0-9][A-Z0-9&._-]{0,39}$/;
const EARLIEST_SEED = Date.parse('2026-01-01T00:00:00Z');

export const normTicker = (t) => String(t || '').trim().toUpperCase();
const validTicker = (t) => FRAMEWORK_ANSWER_TICKER.test(t);
const utf8Len = (s) => new TextEncoder().encode(s).length;

export class FrameworkAnswerStore {
  constructor(storage, { now = Date.now } = {}) {
    this.storage = storage;
    this.now = now;
  }

  init() {
    if (this.initialised) return;
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS framework_answers (
      ticker TEXT PRIMARY KEY, payload TEXT NOT NULL, model TEXT, created_at TEXT NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS framework_answer_claims (
      ticker TEXT PRIMARY KEY, claimed_at TEXT NOT NULL, claim_id TEXT)`);
    this.initialised = true;
  }

  rows(sql, ...args) {
    this.init();
    return this.storage.sql.exec(sql, ...args).toArray();
  }

  /** The saved answer set for a company, or null. A failed read throws — the route turns that into a 503,
   * never an empty answer, so a browser can never read "could not reach the store" as "no answer". */
  get(ticker) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return null;
    const row = this.rows('SELECT payload, model, created_at FROM framework_answers WHERE ticker = ?', t)[0];
    if (!row) return null;
    let parsed = null;
    try { parsed = JSON.parse(row.payload); } catch { return null; }
    if (!parsed || typeof parsed !== 'object' || !parsed.answers) return null;
    return {
      ticker: t,
      answers: parsed.answers || {},
      gate: parsed.gate || null,
      answerVersion: parsed.answerVersion ?? null,
      evidenceKinds: Array.isArray(parsed.evidenceKinds) ? parsed.evidenceKinds : [],
      sourceCount: Number.isFinite(parsed.sourceCount) ? parsed.sourceCount : null,
      webSearch: parsed.webSearch && typeof parsed.webSearch === 'object' ? { reason: String(parsed.webSearch.reason || ''), items: Number(parsed.webSearch.items) || 0, ...(Number(parsed.webSearch.status) ? { status: Number(parsed.webSearch.status) } : {}), ...(parsed.webSearch.detail ? { detail: String(parsed.webSearch.detail).slice(0, 300) } : {}) } : null,
      name: parsed.name || null,
      model: row.model || null,
      answeredAt: row.created_at,
    };
  }

  /** What a reader opening this company needs: the saved answer, and whether one is being generated right
   * now. `generating` is only reported while it is newer than the saved copy and younger than CLAIM_MS. */
  state(ticker) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { answer: null, generating: null };
    const answer = this.get(t);
    const claim = this.liveClaim(t, answer);
    return { answer, generating: claim ? { since: claim.claimed_at } : null };
  }

  /** The claim on this company that still holds: younger than CLAIM_MS and newer than the saved copy. */
  liveClaim(t, answer = this.get(t)) {
    const claim = this.rows('SELECT claimed_at, claim_id FROM framework_answer_claims WHERE ticker = ?', t)[0];
    const since = claim ? Date.parse(claim.claimed_at) : NaN;
    const live = Number.isFinite(since) && this.now() - since < FRAMEWORK_ANSWER_CLAIM_MS &&
      (!answer || since > Date.parse(answer.answeredAt));
    return live ? claim : null;
  }

  /** Validate a payload: a non-empty object with an `answers` map, within the byte bound. */
  validate(ticker, payload) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { error: 'invalid-ticker' };
    if (!payload || typeof payload !== 'object' || !payload.answers || typeof payload.answers !== 'object') return { error: 'empty' };
    const anyScored = Object.values(payload.answers).some((a) => a && Number.isInteger(a.score));
    const gated = payload.gate && (payload.gate.value === 'pass' || payload.gate.value === 'fail');
    if (!anyScored && !gated) return { error: 'empty' }; // nothing usable — never store a hollow answer
    const body = JSON.stringify(payload);
    if (utf8Len(body) > FRAMEWORK_ANSWER_MAX_BYTES) return { error: 'too-large' };
    return { t, body };
  }

  /** Save (or overwrite) a company's answer from a fresh generation. Clears any claim: the run it
   * announced has landed. CONDITIONAL REPLACEMENT via `expect` (the generatedAt the new answer replaces,
   * null when there was none) — checked in the same synchronous step as the write, so a late re-save can
   * never overwrite a newer answer another reader saved meanwhile. */
  set(ticker, { payload, model, expect } = {}) {
    const v = this.validate(ticker, payload);
    if (v.error) return { ok: false, reason: v.error };
    if (expect !== undefined) {
      const current = this.get(v.t)?.answeredAt ?? null;
      if (current !== (expect ?? null)) return { ok: false, reason: 'stale', ticker: v.t, generatedAt: current };
    }
    const at = new Date(this.now()).toISOString();
    this.rows(
      `INSERT INTO framework_answers (ticker, payload, model, created_at) VALUES (?,?,?,?)
       ON CONFLICT(ticker) DO UPDATE SET payload=excluded.payload, model=excluded.model, created_at=excluded.created_at`,
      v.t, v.body, model ? String(model).slice(0, 80) : null, at,
    );
    this.rows('DELETE FROM framework_answer_claims WHERE ticker = ?', v.t);
    return { ok: true, ticker: v.t, generatedAt: at, applied: true };
  }

  /** Offer a copy this device holds. Inserted only where the store has none; never overwrites. */
  seed(ticker, { payload, model, generatedAt } = {}) {
    const v = this.validate(ticker, payload);
    if (v.error) return { ok: false, reason: v.error };
    const existing = this.get(v.t);
    if (existing) return { ok: true, ticker: v.t, generatedAt: existing.answeredAt, applied: false };
    const now = this.now();
    const claimed = Date.parse(generatedAt || '');
    const at = new Date(Number.isFinite(claimed) && claimed >= EARLIEST_SEED && claimed <= now ? claimed : now).toISOString();
    this.rows(
      'INSERT INTO framework_answers (ticker, payload, model, created_at) VALUES (?,?,?,?) ON CONFLICT(ticker) DO NOTHING',
      v.t, v.body, model ? String(model).slice(0, 80) : null, at,
    );
    return { ok: true, ticker: v.t, generatedAt: at, applied: true };
  }

  /** "A generation for this company has started." EXCLUSIVE while another reader's claim holds. */
  claim(ticker, { id = null, force = false } = {}) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { ok: false, reason: 'invalid-ticker' };
    const owner = id ? String(id).slice(0, 64) : null;
    const held = this.liveClaim(t);
    if (held && !force && (!owner || held.claim_id !== owner)) {
      return { ok: true, ticker: t, acquired: false, since: held.claimed_at };
    }
    const at = new Date(this.now()).toISOString();
    this.rows(
      `INSERT INTO framework_answer_claims (ticker, claimed_at, claim_id) VALUES (?,?,?)
       ON CONFLICT(ticker) DO UPDATE SET claimed_at=excluded.claimed_at, claim_id=excluded.claim_id`, t, at, owner);
    return { ok: true, ticker: t, acquired: true, since: at };
  }

  /** The generation that claimed this company failed or was not configured — let the next reader in. */
  release(ticker, { id = null } = {}) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { ok: false, reason: 'invalid-ticker' };
    this.rows('DELETE FROM framework_answer_claims WHERE ticker = ? AND claim_id IS ?', t, id ? String(id).slice(0, 64) : null);
    return { ok: true, ticker: t };
  }

  /** Every saved answer's ticker and date, without the payload — what a future archive job compares. */
  list() {
    return this.rows('SELECT ticker, model, created_at FROM framework_answers ORDER BY ticker')
      .map((r) => ({ ticker: r.ticker, model: r.model || null, answeredAt: r.created_at }));
  }

  count() {
    return this.rows('SELECT COUNT(*) AS n FROM framework_answers')[0]?.n || 0;
  }

  /** One entry point the DO exposes, mirroring frameworkIdeaWrite. */
  write(mode, ticker, payload = {}) {
    if (mode === 'set') return this.set(ticker, payload);
    if (mode === 'seed') return this.seed(ticker, payload);
    if (mode === 'claim') return this.claim(ticker, payload);
    if (mode === 'release') return this.release(ticker, payload);
    return { ok: false, reason: 'mode' };
  }
}
