// Public-channel data only. Shared by the artifact reader and local publication checks.
export const TELEGRAM_REPO = 'techmuns/Glow-Central-Research';
export const TELEGRAM_WORKFLOW = 'telegram-refresh.yml';
export const TELEGRAM_ARTIFACT = 'telegram-posts-v1.json.gz';
export const TELEGRAM_HEAD_ARTIFACT = 'telegram-head-v1.json.gz';
export const TELEGRAM_COMPRESSED_LIMIT = 8 * 1024 * 1024;
export const TELEGRAM_LIMIT = 16 * 1024 * 1024;
const stamp = (v, now) => typeof v === 'string' && Number.isFinite(Date.parse(v)) && Date.parse(v) <= now + 300000 ? v : null;
const positive = (v) => Number.isSafeInteger(v) && v > 0;
export function telegramCatchupRanges(value = []) {
  if (!Array.isArray(value) || value.length > 10000 || value.some(r => !positive(r?.from) || !positive(r?.to) || r.from > r.to)) throw Error('Invalid Telegram catch-up ranges');
  const merged = [];
  for (const range of value.map(({ from, to }) => ({ from, to })).sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && range.from <= last.to + 1) last.to = Math.max(last.to, range.to);
    else merged.push(range);
  }
  return merged;
}
// A9 / client call (10 Dec 2026) — the broker figures read from a report's PDF on the runner
// (scripts/lib/broker_pdf.py). Until now this validator dropped them while packing the archive, so every
// PDF the collector read was thrown away: the broker table ("What the Street says") never received one
// figure from this channel, and the same PDFs were downloaded again on every run. They are kept now —
// only the known fields, each bounded, and only on posts from the last BROKER_FIGURES_KEEP_DAYS (the
// broker table reads 30), so the archive grows by a few hundred KB at most, never with prose.
export const BROKER_FIGURES_KEEP_DAYS = 60;
const RATING_WORD = /^(?:STRONG BUY|BUY|ADD|ACCUMULATE|OUTPERFORM|OVERWEIGHT|HOLD|NEUTRAL|EQUAL[- ]WEIGHT|MARKET PERFORM|REDUCE|SELL|UNDERPERFORM|UNDERWEIGHT)$/;
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v, max) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);
const rating = (v) => (typeof v === 'string' && RATING_WORD.test(v.toUpperCase()) ? v.toUpperCase() : undefined);
const compact = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
function cleanEpsSeries(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out = {};
  for (const [y, n] of Object.entries(v).slice(0, 8)) if (/^\d{4}$/.test(y) && finite(n) !== undefined) out[y] = n;
  return Object.keys(out).length ? out : undefined;
}
function cleanEpsCagr(v) {
  if (!v || typeof v !== 'object' || finite(v.pct) === undefined) return undefined;
  if (!Number.isSafeInteger(v.from) || !Number.isSafeInteger(v.to) || !['stated', 'derived'].includes(v.kind)) return undefined;
  return { pct: v.pct, from: v.from, to: v.to, kind: v.kind };
}
// One company's figures inside a multi-company PDF: a page whose own heading names it (`head`), or one
// row of a sector rating table whose CMP, target and upside agree with each other (`name`).
function cleanSection(v) {
  if (!v || typeof v !== 'object') return null;
  const out = compact({ head: text(v.head, 160), target: finite(v.target), upsidePct: finite(v.upsidePct), rating: rating(v.rating),
    revGrowth: text(v.revGrowth, 240), eps: text(v.eps, 240) });
  return out.head && (out.target !== undefined || out.rating || out.revGrowth || out.eps) ? out : null;
}
function cleanRow(v) {
  if (!v || typeof v !== 'object') return null;
  const out = compact({ name: text(v.name, 80), rating: rating(v.rating), cmp: finite(v.cmp), target: finite(v.target), upsidePct: finite(v.upsidePct) });
  return out.name && out.target !== undefined ? out : null;
}
export function cleanBrokerFigures(f, publishedAt, now = Date.now()) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return undefined;
  const at = Date.parse(publishedAt || '');
  if (!Number.isFinite(at) || now - at > BROKER_FIGURES_KEEP_DAYS * 864e5) return undefined;
  const sections = Array.isArray(f.sections) ? f.sections.slice(0, 24).map(cleanSection).filter(Boolean) : [];
  const rows = Array.isArray(f.rows) ? f.rows.slice(0, 60).map(cleanRow).filter(Boolean) : [];
  return compact({
    revGrowth: text(f.revGrowth, 240), eps: text(f.eps, 240), target: finite(f.target), rating: rating(f.rating),
    upsidePct: finite(f.upsidePct), epsSeries: cleanEpsSeries(f.epsSeries), epsCagr: cleanEpsCagr(f.epsCagr),
    epsLine: text(f.epsLine, 300), figuresVersion: Number.isSafeInteger(f.figuresVersion) ? f.figuresVersion : undefined,
    unavailable: f.unavailable === true ? true : undefined,
    sections: sections.length ? sections : undefined, rows: rows.length ? rows : undefined,
  });
}

export function validateTelegramCapture(v, now = Date.now()) {
  if (v?.schemaVersion !== 2 || v.channel !== 'researchreportss' || !Array.isArray(v.posts) || !v.posts.length || v.posts.length > 150000 ||
      !stamp(v.lastRun?.at, now) || !['ok', 'partial', 'failed'].includes(v.lastRun?.status)) throw Error('Invalid Telegram capture');
  const ids = new Set();
  const posts = v.posts.map((p) => {
    if (!positive(p?.id) || ids.has(p.id) || (!p.text && !stamp(p.publishedAt, now)) ||
        (p.text != null && (typeof p.text !== 'string' || p.text.length > 65536))) throw Error('Invalid Telegram post');
    ids.add(p.id);
    const attachments = (Array.isArray(p.attachments) ? p.attachments : []).map((a) => {
      if (a.type !== 'document' || typeof a.name !== 'string' || a.name.length > 1024) throw Error('Invalid Telegram attachment');
      return { type: 'document', name: a.name, size: typeof a.size === 'string' ? a.size.slice(0, 80) : null };
    });
    return { id: p.id, text: p.text || null, url: `https://t.me/researchreportss/${p.id}`,
      publishedAt: stamp(p.publishedAt, now), firstSeenAt: stamp(p.firstSeenAt, now),
      editedAt: stamp(p.editedAt, now), attachments,
      mediaType: ['photo', 'video', 'document'].includes(p.mediaType) ? p.mediaType : null,
      contentStatus: p.text || attachments.length || ['photo', 'video'].includes(p.mediaType) ? 'available' : 'telegram-only',
      ...(p.brokerFigures ? (() => { const f = cleanBrokerFigures(p.brokerFigures, p.publishedAt, now); return f ? { brokerFigures: f } : {}; })() : {}) };
  }).sort((a, b) => b.id - a.id);
  const api = v.route === 'mtproto';
  if (v.publicSafety && (!['rate-limit', 'source-refused'].includes(v.publicSafety.reason) ||
      typeof v.publicSafety.nextAttemptAt !== 'string' || !Number.isFinite(Date.parse(v.publicSafety.nextAttemptAt)))) throw Error('Invalid public source retry deadline');
  return { schemaVersion: 2, source: api ? 'Telegram API' : 't.me public channel pages', channel: v.channel,
    channelUrl: 'https://t.me/researchreportss', route: api ? 'mtproto' : 'embed+permalink', publishesTime: true,
    capturedAt: stamp(v.capturedAt, now), lastCheckedAt: stamp(v.lastCheckedAt, now),
    headId: posts[0].id, lowestId: posts.at(-1).id, spanFrom: posts.at(-1).id, spanTo: posts[0].id,
    historyNextId: positive(v.historyNextId) ? v.historyNextId : 0, historyComplete: v.historyComplete === true,
    discoveryNextId: positive(v.discoveryNextId) ? v.discoveryNextId : 0,
    catchupRanges: telegramCatchupRanges(v.catchupRanges),
    retryIds: (v.retryIds || []).filter(positive),
    publicSafety: v.publicSafety ? { reason: v.publicSafety.reason, nextAttemptAt: v.publicSafety.nextAttemptAt } : null,
    apiSafety: v.apiSafety ? { paused: v.apiSafety.paused === true || !['rate-limit', 'connection', 'cooldown', 'account-attention'].includes(v.apiSafety.reason) || !!(v.apiSafety.nextAttemptAt && !Number.isFinite(Date.parse(v.apiSafety.nextAttemptAt))),
      reason: ['rate-limit', 'connection', 'cooldown', 'account-attention'].includes(v.apiSafety.reason) ? v.apiSafety.reason : 'account-attention',
      nextAttemptAt: typeof v.apiSafety.nextAttemptAt === 'string' && Number.isFinite(Date.parse(v.apiSafety.nextAttemptAt)) ? v.apiSafety.nextAttemptAt : null,
      failures: Number.isSafeInteger(v.apiSafety.failures) && v.apiSafety.failures >= 0 ? Math.min(12, v.apiSafety.failures) : 0 } : null,
    apiState: api ? { newestSyncedId: positive(v.apiState?.newestSyncedId) ? v.apiState.newestSyncedId : 0, historyOffsetId: positive(v.apiState?.historyOffsetId) ? v.apiState.historyOffsetId : 0,
      historyComplete: v.apiState?.historyComplete === true } : null,
    latestVerifiedAt: api ? stamp(v.latestVerifiedAt, now) : null,
    lastRun: { at: v.lastRun.at, status: v.lastRun.status,
      error: v.lastRun.status === 'failed' ? 'Telegram collection failed; previous posts retained.' : null }, posts };
}
