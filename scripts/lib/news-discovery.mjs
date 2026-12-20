// Bounded recovery windows. A 48h overlap alone cannot recover late-indexed older stories.
// Reconcile 30 days weekly; success stamps only after the whole requested date partition completes.
export function discoveryRange(state = {}, now = Date.now()) {
  const day = ms => new Date(ms).toISOString().slice(0, 10);
  // When an old backlog completes today, its read time is not the date through which it covered.
  const success = Date.parse(state.coveredThrough || state.lastSuccessAt || '');
  const reconciled = Date.parse(state.lastReconciledAt || '');
  const reconcile = !Number.isFinite(reconciled) || now - reconciled >= 7 * 86400000;
  const from = !Number.isFinite(success) || reconcile ? now - 30 * 86400000 : success - 48 * 3600000;
  return { from: day(from), to: day(now), reconcile };
}

/** Search API has no documented pagination. Split crowded date ranges, retain all observations,
 * and explicitly flag single-day saturation. A count threshold is a warning, not proof of loss. */
export async function discoverNewsRange({ from, to, ranges = null, read, limit = 20, maxReads = 9 }) {
  const pending = ranges?.length ? [...ranges] : [{ from, to }], articles = [], unresolved = [];
  let reads = 0;
  while (pending.length && reads < maxReads) {
    const range = pending.shift();
    reads++;
    try {
      const response = await read(range);
      if (!Array.isArray(response?.articles)) throw Error('News response has no articles array');
      articles.push(...response.articles);
      const saturated = response.articles.length >= limit || response.hasMore === true || response.truncated === true;
      if (!saturated) continue;
      if (range.from === range.to) { unresolved.push({ ...range, reason: 'possible-single-day-cap' }); continue; }
      const start = Date.parse(range.from), end = Date.parse(range.to);
      const middle = start + Math.floor((end - start) / 86400000 / 2) * 86400000;
      pending.push({ from: range.from, to: new Date(middle).toISOString().slice(0, 10) },
        { from: new Date(middle + 86400000).toISOString().slice(0, 10), to: range.to });
    } catch { unresolved.push({ ...range, reason: 'source-read-failed' }); }
  }
  unresolved.push(...pending.map(range => ({ ...range, reason: 'budget-deferred' })));
  return { articles, reads, unresolved, complete: unresolved.length === 0 };
}

const decode = value => String(value).replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&nbsp;/gi, ' ');
const plain = value => decode(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
export function officialDocumentLinks(html, pageUrl) {
  const rows = new Map();
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(decode(match[1]), pageUrl);
      if (url.protocol !== 'https:' || !/\.pdf$/i.test(url.pathname) || url.username || url.password) continue;
      rows.set(url.href, { url: url.href, title: plain(match[2]) || decode(url.pathname.split('/').pop()).replace(/[_-]/g, ' ') });
    } catch { /* malformed link is not a document */ }
  }
  return [...rows.values()];
}

export function officialDocumentDate(text) {
  // A folder such as /2025/02/ is an upload location, not a publication date. Require the
  // document's own explicit Date field; otherwise retain an undated record and observedAt.
  const match = String(text).slice(0, 2500).match(/\bDate\s*[:–-]\s*(\d{1,2}[\s./-]+(?:[A-Za-z]{3,9}|\d{1,2})[\s,./-]+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/i);
  if (!match) return null;
  let value = match[1];
  const numeric = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (numeric) value = `${numeric[3]}-${numeric[2].padStart(2, '0')}-${numeric[1].padStart(2, '0')}`;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}

// OFFICIAL PAGES AND DOCUMENTS: WHAT IS STILL OWED, AND WHAT CAN NEVER BE READ (20 Dec 2026).
// Pending is work a later run can still do. Three other answers are not pending and are counted
// and named on their own, never folded into "done":
//   refused     the site refused this program (robots 401/403 or disallow, or a 401/403 on the
//               read itself). The owner's rule: a site that refuses programs is not read directly;
//               it is asked again once a week, through its robots file only.
//   unreadable  the site answered and the answer cannot be read: gone (404/410), moved, not a
//               PDF, too large, or no text even after OCR. Asked again after 30 days.
//   off-review  no reader will ever ask: the company left the book, or the host is not one of the
//               company's reviewed official sites.
export const DOCUMENT_RECHECK_MS = { refused: 7 * 86400000, unreadable: 30 * 86400000 };
const hostOf = url => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const siteOf = (sites, url) => { try { return sites?.[new URL(url).hostname.toLowerCase()]; } catch { return null; } };
const time = value => Number.isFinite(Date.parse(value || '')) ? Date.parse(value) : -Infinity;

/** Hosts a reader may ask for this book: each active company's reviewed pages and evidence links. */
export function reviewedHosts(entities = []) {
  return new Set(entities.flatMap(entity => [...(entity.officialPages || []), ...(entity.evidenceUrls || [])].map(hostOf)).filter(Boolean));
}

/** How a failed document read is filed. Only `retry` keeps it pending. */
export function documentOutcome({ reason, httpStatus } = {}) {
  if (httpStatus === 401 || httpStatus === 403 || /^robots-(forbidden|disallow)$/.test(reason || '')) return 'refused';
  if (httpStatus === 404 || httpStatus === 410 || ['too-large', 'not-a-pdf', 'no-text-layer', 'redirected'].includes(reason)) return 'unreadable';
  return 'retry';
}

/** Page and document coverage for the active book, from the saved checkpoints and archive rows. */
export function officialCoverage({ entities = [], rows = [], state = {} } = {}) {
  const active = new Set(entities.map(entity => entity.entityId)), allowed = reviewedHosts(entities);
  const pages = state.pages || {}, documents = state.documents || {}, sites = state.sites || {};
  const pageKeys = entities.flatMap(entity => (entity.officialPages || []).map(page => ({ key: `${entity.entityId}|${page}`, page })));
  const refusedPages = [], failedPages = [];
  for (const { key, page } of pageKeys) {
    const check = pages[key], site = siteOf(sites, page);
    if (check?.status === 'refused' || site?.status === 'refused') { refusedPages.push({ page, reason: check?.reason || site?.reason || null }); continue; }
    if (!check?.lastSuccessAt || check.error || time(check.lastAttemptAt) > time(check.lastSuccessAt)) failedPages.push(page);
  }
  const byUrl = new Map();
  for (const row of rows) {
    if (row?.discoverySource !== 'official-ir' || !row.url) continue;
    const held = byUrl.get(row.url) || { read: false, active: false };
    held.read ||= !!row.articleBody;
    held.active ||= active.has(row.entityId);
    byUrl.set(row.url, held);
  }
  const counts = { pending: 0, refused: 0, unreadable: 0, offReview: 0 }, unreadable = [], refusedHosts = new Map();
  for (const [url, held] of byUrl) {
    if (held.read) continue;
    if (!held.active || !allowed.has(hostOf(url))) { counts.offReview++; continue; }
    const check = documents[url], site = siteOf(sites, url);
    if (check?.status === 'refused' || site?.status === 'refused') {
      counts.refused++;
      const host = new URL(url).hostname.toLowerCase(), answer = site?.status === 'refused' ? site : check;
      refusedHosts.set(host, { host, reason: answer.reason || null, httpStatus: answer.httpStatus ?? null, checkedAt: answer.lastAttemptAt || null,
        documents: (refusedHosts.get(host)?.documents || 0) + 1 });
      continue;
    }
    if (check?.status === 'unreadable') { counts.unreadable++; unreadable.push({ url, reason: check.reason || null, checkedAt: check.lastAttemptAt || null }); continue; }
    counts.pending++;
  }
  for (const { page, reason } of refusedPages) {
    const host = new URL(page).hostname.toLowerCase(), site = sites[host];
    const hostRefused = site?.status === 'refused';
    if (!refusedHosts.has(host)) refusedHosts.set(host, { host, reason: hostRefused ? site.reason : reason,
      httpStatus: hostRefused ? site.httpStatus ?? null : null, checkedAt: site?.lastAttemptAt || null, documents: 0 });
  }
  return { pagesFailed: failedPages.length, pagesRefused: refusedPages.length, documentsPending: counts.pending,
    documentsRefused: counts.refused, documentsUnreadable: counts.unreadable, documentsOffReview: counts.offReview,
    refusedSites: [...refusedHosts.values()].sort((a, b) => a.host.localeCompare(b.host)),
    unreadableDocuments: unreadable.sort((a, b) => a.url.localeCompare(b.url)).slice(0, 25) };
}
