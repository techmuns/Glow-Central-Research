// THE FRAMEWORK "5-MINUTE IDEA" DETAILED REPORTS, SHARED FOR EVERYONE. GLOW-OWNED.
//
// A reader clicks "Generate report" on a company and the browser writes the finished write-up here,
// on one fixed object (`framework-idea:v1`) of the provisioned CaptureRegistry class — the same
// arrangement as the shared watchlist, the research sheet and the framework scores: no namespace
// migration, tables created the first time a method runs on this object and on no other. Every other
// reader then GETs it for free instead of paying for the AI run again. One row per company (ticker).
//
// THE SERVER STAMPS THE TIME, for the reason the watchlist store gives: ordering two devices by a
// clock either device filled in means trusting whichever clock is furthest wrong.
//
// A REGENERATE OVERWRITES. The newest generation replaces the shared copy (a report goes stale after
// a new con-call), so there is no merge and no versioning — the last writer wins, on purpose. The
// report is the model's own markdown; nothing here reads or trusts it, it is stored and served
// verbatim and rendered through the research renderer's escaping DOM model on the browser side.

export const FRAMEWORK_IDEA_OBJECT = 'framework-idea:v1';
// One detailed report's markdown. Generous — a full VERDICT + two bullet lists + a table + what-to-watch
// is a few KB — but bounded so the shared object cannot be used as a blob store.
export const FRAMEWORK_IDEA_MAX_BYTES = 40_000;

const normTicker = (t) => String(t || '').trim().toUpperCase().slice(0, 40);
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
    if (!t) return null;
    const row = this.rows('SELECT text, model, created_at FROM framework_ideas WHERE ticker = ?', t)[0];
    return row ? { ticker: t, text: row.text, model: row.model || null, generatedAt: row.created_at } : null;
  }

  /** Save (or overwrite) a company's report. Returns a named outcome; an oversized or empty body is
   * refused rather than truncated, so a half report never reaches the shared copy. */
  set(ticker, { text, model } = {}) {
    const t = normTicker(ticker);
    const body = String(text || '').trim();
    if (!t) return { ok: false, reason: 'invalid-ticker' };
    if (!body) return { ok: false, reason: 'empty' };
    if (utf8Len(body) > FRAMEWORK_IDEA_MAX_BYTES) return { ok: false, reason: 'too-large' };
    const at = new Date(this.now()).toISOString();
    this.rows(
      `INSERT INTO framework_ideas (ticker, text, model, created_at) VALUES (?,?,?,?)
       ON CONFLICT(ticker) DO UPDATE SET text=excluded.text, model=excluded.model, created_at=excluded.created_at`,
      t, body, model ? String(model).slice(0, 80) : null, at,
    );
    return { ok: true, ticker: t, generatedAt: at };
  }

  /** Count of stored reports — for a status/health read. */
  count() {
    return this.rows('SELECT COUNT(*) AS n FROM framework_ideas')[0]?.n || 0;
  }
}
