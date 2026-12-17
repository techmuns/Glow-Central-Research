// THE FRAMEWORK "5-MINUTE IDEA" DETAILED REPORTS, SHARED FOR EVERYONE. GLOW-OWNED.
//
// A reader clicks "Generate report" on a company and the browser writes the finished write-up here,
// on one fixed object (`framework-idea:v1`) of the provisioned CaptureRegistry class — the same
// arrangement as the shared watchlist, the research sheet and the framework scores: no namespace
// migration, tables created the first time a method runs on this object and on no other. Every other
// reader then GETs it for free instead of paying for the AI run again. One row per company (ticker).
//
// THE SERVER STAMPS THE TIME, for the reason the watchlist store gives: ordering two devices by a
// clock either device filled in means trusting whichever clock is furthest wrong. The one exception
// is a SEED (below), which carries the date its report was actually generated on another device.
//
// THREE WRITES, AND THEY ARE THREE DIFFERENT CLAIMS:
//   set      a fresh generation. Overwrites the shared copy — a report goes stale after a new
//            con-call, so the newest generation wins, on purpose.
//   seed     "this device holds a copy the desk may not have". Inserts ONLY where the store has no
//            row, keeping the original generation date. It exists because every report written
//            before the store was deployed lived only in its writer's browser; a seed never
//            replaces a copy somebody else generated, so a stale device cannot undo a regeneration.
//   claim    "a generation for this company has started" — EXCLUSIVE: a second reader who presses
//            Generate while it holds is refused and waits for the first run instead of paying for a
//            duplicate. Expires on its own (CLAIM_MS); a set clears it; only its owner releases it.
//
// The report is the model's own markdown; nothing here reads or trusts it, it is stored and served
// verbatim and rendered through the research renderer's escaping DOM model on the browser side.

export const FRAMEWORK_IDEA_OBJECT = 'framework-idea:v1';
// One detailed report's markdown. A full VERDICT + themes + a table + what-to-watch is ~10-30 KB.
// Sized to hold the longest report the model may write (research-claude.mjs DEEP_DIVE_LIMITS: 64,000
// tokens, up to 400,000 characters) so a long report is never refused after it was paid for
// (17 Dec 2026, "there should be no limits in output"), and still bounded so the shared object
// cannot be used as a blob store.
export const FRAMEWORK_IDEA_MAX_BYTES = 1_000_000;
// How long "somebody is writing this now" holds. A long report can take many minutes, and the
// Worker allows a deep dive up to thirty (DEEP_DIVE_LIMITS.totalMs), so the claim outlives that: a
// claim older than this is a run that died without saying so, and must not hold the next reader back.
export const FRAMEWORK_IDEA_CLAIM_MS = 35 * 60_000;
// An NSE symbol (M&M, BAJAJ-AUTO, NAM-INDIA…). The same rule names the archived file on GitHub, so a
// ticker that could escape a path is refused here rather than sanitised somewhere downstream.
export const FRAMEWORK_IDEA_TICKER = /^[A-Z0-9][A-Z0-9&._-]{0,39}$/;
// The oldest generation date a seed may carry — the feature did not exist before this year.
const EARLIEST_SEED = Date.parse('2026-01-01T00:00:00Z');

export const normTicker = (t) => String(t || '').trim().toUpperCase();
const validTicker = (t) => FRAMEWORK_IDEA_TICKER.test(t);
const utf8Len = (s) => new TextEncoder().encode(s).length;

export class FrameworkIdeaStore {
  constructor(storage, { now = Date.now } = {}) {
    this.storage = storage;
    this.now = now;
  }

  init() {
    if (this.initialised) return;
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS framework_ideas (
      ticker TEXT PRIMARY KEY, text TEXT NOT NULL, model TEXT, created_at TEXT NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS framework_idea_claims (
      ticker TEXT PRIMARY KEY, claimed_at TEXT NOT NULL, claim_id TEXT)`);
    this.initialised = true;
  }

  rows(sql, ...args) {
    this.init();
    return this.storage.sql.exec(sql, ...args).toArray();
  }

  /** The saved report for a company, or null. A failed read throws — the route turns that into a 503,
   * never an empty report, so a browser can never read "could not reach the store" as "no report". */
  get(ticker) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return null;
    const row = this.rows('SELECT text, model, created_at FROM framework_ideas WHERE ticker = ?', t)[0];
    return row ? { ticker: t, text: row.text, model: row.model || null, generatedAt: row.created_at } : null;
  }

  /** What a reader opening this company needs: the saved report, and whether one is being written
   * right now. `generating` is only reported while it is newer than the saved copy and younger than
   * CLAIM_MS — an expired or superseded claim is nobody's business. */
  state(ticker) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { idea: null, generating: null };
    const idea = this.get(t);
    const claim = this.liveClaim(t, idea);
    return { idea, generating: claim ? { since: claim.claimed_at } : null };
  }

  /** The claim on this company that still holds: younger than CLAIM_MS and newer than the saved copy. */
  liveClaim(t, idea = this.get(t)) {
    const claim = this.rows('SELECT claimed_at, claim_id FROM framework_idea_claims WHERE ticker = ?', t)[0];
    const since = claim ? Date.parse(claim.claimed_at) : NaN;
    const live = Number.isFinite(since) && this.now() - since < FRAMEWORK_IDEA_CLAIM_MS &&
      (!idea || since > Date.parse(idea.generatedAt));
    return live ? claim : null;
  }

  validate(ticker, text) {
    const t = normTicker(ticker);
    const body = String(text || '').trim();
    if (!validTicker(t)) return { error: 'invalid-ticker' };
    if (!body) return { error: 'empty' };
    if (utf8Len(body) > FRAMEWORK_IDEA_MAX_BYTES) return { error: 'too-large' };
    return { t, body };
  }

  /** Save (or overwrite) a company's report from a fresh generation. Returns a named outcome; an
   * oversized or empty body is refused rather than truncated, so a half report never reaches the
   * shared copy. Clears any claim: the run it announced has landed.
   *
   * CONDITIONAL REPLACEMENT. A browser re-saving a report it wrote earlier but could not save passes
   * `expect` — the generatedAt of the copy that report replaced (null: there was none). The write
   * lands only while the row still holds exactly that version; otherwise it is refused as `stale`
   * with the current version, so a late re-save can never overwrite a newer report another reader
   * saved meanwhile. Checked here, in the same synchronous step as the write, because a browser's
   * own comparison is against a read that may already be out of date (or an archive copy). */
  set(ticker, { text, model, expect } = {}) {
    const v = this.validate(ticker, text);
    if (v.error) return { ok: false, reason: v.error };
    if (expect !== undefined) {
      const current = this.get(v.t)?.generatedAt ?? null;
      if (current !== (expect ?? null)) return { ok: false, reason: 'stale', ticker: v.t, generatedAt: current };
    }
    const at = new Date(this.now()).toISOString();
    this.rows(
      `INSERT INTO framework_ideas (ticker, text, model, created_at) VALUES (?,?,?,?)
       ON CONFLICT(ticker) DO UPDATE SET text=excluded.text, model=excluded.model, created_at=excluded.created_at`,
      v.t, v.body, model ? String(model).slice(0, 80) : null, at,
    );
    this.rows('DELETE FROM framework_idea_claims WHERE ticker = ?', v.t);
    return { ok: true, ticker: v.t, generatedAt: at, applied: true };
  }

  /** Offer a copy this device holds. Inserted only where the store has none; never overwrites. The
   * original generation date is kept when it is a plausible past time, else the server's now. */
  seed(ticker, { text, model, generatedAt } = {}) {
    const v = this.validate(ticker, text);
    if (v.error) return { ok: false, reason: v.error };
    const existing = this.get(v.t);
    if (existing) return { ok: true, ticker: v.t, generatedAt: existing.generatedAt, applied: false };
    const now = this.now();
    const claimed = Date.parse(generatedAt || '');
    const at = new Date(Number.isFinite(claimed) && claimed >= EARLIEST_SEED && claimed <= now ? claimed : now).toISOString();
    // The object runs one request at a time and these statements are synchronous, so nothing can
    // land between the read above and this insert; DO NOTHING is the belt to that brace.
    this.rows(
      'INSERT INTO framework_ideas (ticker, text, model, created_at) VALUES (?,?,?,?) ON CONFLICT(ticker) DO NOTHING',
      v.t, v.body, model ? String(model).slice(0, 80) : null, at,
    );
    return { ok: true, ticker: v.t, generatedAt: at, applied: true };
  }

  /** "A generation for this company has started." EXCLUSIVE: while another reader's claim holds,
   * this one is refused (`acquired: false`, with that claim's start) and the caller must not generate —
   * two readers pressing Generate in the same moment would otherwise both pay and the later save
   * would overwrite the earlier. `force` is the reader's explicit "Generate anyway". `id` names the
   * claim so only its owner can release it. The object runs one request at a time, so the read and
   * the write below cannot interleave with another claim. */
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
      `INSERT INTO framework_idea_claims (ticker, claimed_at, claim_id) VALUES (?,?,?)
       ON CONFLICT(ticker) DO UPDATE SET claimed_at=excluded.claimed_at, claim_id=excluded.claim_id`, t, at, owner);
    return { ok: true, ticker: t, acquired: true, since: at };
  }

  /** The generation that claimed this company failed or was not configured — let the next reader in.
   * Only the claim's owner releases it; a stale release cannot free somebody else's run. */
  release(ticker, { id = null } = {}) {
    const t = normTicker(ticker);
    if (!validTicker(t)) return { ok: false, reason: 'invalid-ticker' };
    this.rows('DELETE FROM framework_idea_claims WHERE ticker = ? AND claim_id IS ?', t, id ? String(id).slice(0, 64) : null);
    return { ok: true, ticker: t };
  }

  /** Every saved report's ticker and date, without the text — what the GitHub archive job compares. */
  list() {
    return this.rows('SELECT ticker, model, created_at FROM framework_ideas ORDER BY ticker')
      .map((r) => ({ ticker: r.ticker, model: r.model || null, generatedAt: r.created_at }));
  }

  /** Count of stored reports — for a status/health read. */
  count() {
    return this.rows('SELECT COUNT(*) AS n FROM framework_ideas')[0]?.n || 0;
  }
}
