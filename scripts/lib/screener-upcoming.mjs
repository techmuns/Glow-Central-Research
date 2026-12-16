// Pure parser for the Upcoming panel on the authenticated S Screen dashboard. Publisher HTML is
// data only: nothing in it is executed, followed as an instruction, or allowed to select another
// watchlist or origin.
import {
  safeUpcomingUrl,
  screenerUpcomingKey,
  validateScreenerUpcomingRows,
} from '../../public/js/data/screener-upcoming-shared.js';

export const SCREENER_PORTFOLIO_DASHBOARD = 'https://www.screener.in/dash/10850427/';
export const SCREENER_PORTFOLIO_WATCHLIST_ID = '10850427';
export const SCREENER_PORTFOLIO_WATCHLIST_NAME = 'S Screen';

const MONTHS = new Map(
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((name, i) => [name.toLowerCase(), i + 1]),
);

const decode = (value) =>
  String(value || '')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, raw) => {
      const number = raw[0].toLowerCase() === 'x' ? parseInt(raw.slice(1), 16) : Number(raw);
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : '';
    })
    .replace(/&(amp|quot|apos|lt|gt|nbsp);/gi, (_, key) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' })[key.toLowerCase()]);
const text = (value) => decode(String(value || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (value, name) => decode(new RegExp(`\\b${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i').exec(value)?.[2] || '');
const classHas = (attrs, name) => new RegExp(`(?:^|\\s)${name}(?:\\s|$)`).test(attr(attrs, 'class'));

function companyIdentity(href) {
  const url = safeUpcomingUrl(href, { screener: true });
  if (!url) return null;
  const parsed = new URL(url);
  const match = /^\/company\/([^/]+)\/(?:consolidated\/)?$/.exec(parsed.pathname);
  if (!match) return null;
  const companyKey = decodeURIComponent(match[1]).toUpperCase();
  const ticker = /^\d+$/.test(companyKey) || !/^[A-Z0-9&-]{1,30}$/.test(companyKey) ? null : companyKey;
  return { companyKey, ticker, companyUrl: url };
}

function isoDay(year, month, day) {
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

export function upcomingDay(label, capturedDay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(capturedDay || '')) return null;
  if (/^today$/i.test(String(label || '').trim())) return capturedDay;
  if (/^tomorrow$/i.test(String(label || '').trim())) {
    const date = new Date(`${capturedDay}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
  }
  const match = /^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})$/.exec(String(label || '').trim());
  if (!match) return null;
  const month = MONTHS.get(match[2].toLowerCase());
  if (!month) return null;
  const baseYear = Number(capturedDay.slice(0, 4));
  let day = isoDay(baseYear, month, Number(match[1]));
  if (day && day < capturedDay) day = isoDay(baseYear + 1, month, Number(match[1]));
  return day;
}

export function upcomingTime(label) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i.exec(String(label || '').trim());
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  if (match[3].toLowerCase() === 'p' && hour !== 12) hour += 12;
  if (match[3].toLowerCase() === 'a' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function eventTypeOf(html, label) {
  if (/\bicon-phone\b/.test(html)) return 'Con-call';
  if (/\bicon-chart-bar\b/.test(html)) return 'Result';
  return label;
}

function anchors(html) {
  return [...String(html || '').matchAll(/<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a\s*>/gi)].map((match) => ({
    href: safeUpcomingUrl(attr(match[1], 'href')),
    label: text(match[2]),
  }));
}

// Words a layout readout may print as they are: calendar words and the few nouns an empty or
// redesigned panel would use. Every other word (company names, account labels, form values)
// becomes "w", every number "9", so the readout shows the panel's shape and nothing it says.
const SAFE_WORDS = new Set([...MONTHS.keys(), 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun',
  'today', 'tomorrow', 'yesterday', 'upcoming', 'no', 'none', 'nothing', 'empty', 'events', 'event',
  'results', 'result', 'concall', 'concalls', 'con-call', 'call', 'calls', 'board', 'meeting', 'agm',
  'egm', 'postal', 'ballot', 'scheduled', 'a.m.', 'p.m.', 'am', 'pm', 'more', 'view', 'all', 'show',
  'see', 'in', 'for', 'the', 'this', 'next', 'week', 'days', 'day', 'month', 'companies', 'company']);
const safeText = (value) => text(value).split(/\s+/).filter(Boolean).slice(0, 8)
  .map(word => { const w = word.toLowerCase().replace(/[,:;()]/g, '');
    return /^\d+([.:]\d+)?$/.test(w) ? '9' : SAFE_WORDS.has(w) ? w : 'w'; }).join(' ');
const safeClass = (attrs) => attr(attrs, 'class').split(/\s+/).filter(name => /^[a-z][a-z0-9_-]{0,30}$/i.test(name)).slice(0, 4);

const SAFE_SEGMENTS = new Set(['dash', 'watchlist', 'watchlists', 'upcoming', 'concalls', 'concall', 'events',
  'event', 'results', 'result', 'calendar', 'company', 'consolidated', 'news', 'announcements', 'screens',
  'screen', 'feed', 'documents', 'docs', 'notebook', 'alerts', SCREENER_PORTFOLIO_WATCHLIST_ID]);
/** Same-site link paths with every segment masked except the known route words and our watchlist id. */
export function maskedPath(href) {
  let url;
  try { url = new URL(String(href || ''), 'https://www.screener.in'); } catch { return null; }
  if (url.origin !== 'https://www.screener.in') return '@external';
  // The first segment is one of Screener's own routes (company names live under /company/), so a
  // plain lowercase route word is printed as it is; deeper segments stay masked.
  const path = url.pathname.split('/').map((seg, i) => !seg ? '' : SAFE_SEGMENTS.has(seg.toLowerCase()) ? seg.toLowerCase()
    : i === 1 && /^[a-z][a-z-]{0,23}$/.test(seg) ? seg : /^\d+$/.test(seg) ? '9' : 'w').join('/');
  const query = [...url.searchParams.keys()].filter(key => /^[a-z_]{1,20}$/i.test(key)).map(key => `${key}=…`).join('&');
  return path + (query ? `?${query}` : '');
}
/** Every link whose own text mentions "Upcoming", as masked paths: where the calendar moved to. */
export function upcomingLinks(html) {
  return [...String(html || '').matchAll(/<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a\s*>/gi)]
    .filter(match => /\bupcoming\b/i.test(text(match[2]))).map(match => {
      const path = maskedPath(attr(match[1], 'href'));
      // A route link names its page right after "Upcoming" (navigation text, printed as it is);
      // every later word goes through the same mask as the rest of the readout.
      const words = text(match[2]).split(/\s+/);
      const at = words.findIndex(word => /^upcoming$/i.test(word));
      const route = path && !/^\/company\//.test(path) && path !== '@external' && at >= 0 && /^[a-z][a-z-]{0,15}$/i.test(words[at + 1] || '');
      return `${path} "${route ? ['upcoming', words[at + 1].toLowerCase(), safeText(words.slice(at + 2).join(' '))].filter(Boolean).join(' ') : safeText(match[2])}"`;
    }).slice(0, 10);
}

/** Every attribute that names an upcoming/calendar/event resource (lazy panels load from these). */
export function upcomingSources(html) {
  const found = new Set();
  for (const match of String(html || '').matchAll(/\s([a-z][a-z0-9:_-]*)\s*=\s*(["'])([^"']*?(?:upcoming|calendar|event)[^"']*)\2/gi)) {
    const name = match[1].toLowerCase(), value = decode(match[3]);
    // Class, id and data-/hx- values are markup names; any other attribute (title, aria-label, alt)
    // can carry page text, so it goes through the word mask.
    const markup = /^(?:class|id|data-[a-z0-9-]+|hx-[a-z-]+)$/.test(name);
    const shown = /^(?:\/|https?:)/i.test(value) ? maskedPath(value)
      : markup ? value.split(/\s+/).filter(word => /^[a-z][a-z0-9_-]{0,30}$/.test(word)).slice(0, 6).join(' ') : safeText(value);
    found.add(`${name}=${shown}`);
    if (found.size >= 20) break;
  }
  return [...found];
}

/** The tag-and-class skeleton around each "Upcoming" label, with words masked by safeText. */
export function upcomingRegionSkeletons(html, limit = 50) {
  const source = String(html || '');
  return [...source.matchAll(/>\s*Upcoming\b/gi)].slice(0, 6).map(match => {
    const start = Math.max(0, source.lastIndexOf('<', Math.max(0, source.lastIndexOf('<', Math.max(0, source.lastIndexOf('<', match.index) - 1)) - 1)));
    return upcomingRegionSkeleton(source.slice(start), limit, true);
  });
}

/** The tag-and-class skeleton after the "Upcoming" label, with words masked by safeText. */
export function upcomingRegionSkeleton(html, limit = 140, fromStart = false) {
  const source = String(html || '');
  const at = fromStart ? -1 : source.search(/>\s*Upcoming\b/i);
  if (!fromStart && at < 0) return null;
  const tokens = [];
  for (const match of source.slice(at + 1, at + 40000).matchAll(/<(\/?)([a-z][a-z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/gi)) {
    if (tokens.length >= limit) break;
    if (match[4] !== undefined) { const shape = safeText(match[4]); if (shape) tokens.push(`"${shape}"`); continue; }
    const tag = match[2].toLowerCase();
    if (['script', 'style', 'svg', 'path', 'input', 'form', 'option'].includes(tag)) { tokens.push(`<${match[1]}${tag}>`); continue; }
    const href = attr(match[3], 'href');
    const kind = !href ? '' : /^\/company\//i.test(href) ? '@company' : /^\/watchlist\//i.test(href) ? '@watchlist' : /^https?:/i.test(href) ? '@external' : '@link';
    tokens.push(`<${match[1]}${tag}${safeClass(match[3]).map(name => '.' + name).join('')}${kind}>`);
  }
  return tokens.join('');
}

/**
 * True when the dashboard carries no Upcoming panel at all: no list dated like the panel, and the word
 * "Upcoming" appears only inside navigation links (Screener's "Upcoming IPOs", added on 14 Dec 2026
 * when the dashboard's portfolio Upcoming panel was taken away). A panel that is present but cannot
 * be read (a redesigned row, a missing label, two candidate lists) is NOT absent and still fails.
 */
export function upcomingPanelAbsent(html, observedAt) {
  const shape = upcomingDiagnostics(html, observedAt);
  if (shape.dateLists || shape.dateHeadings || shape.tomorrowHeadings || shape.upcomingHeading) return false;
  const outsideLinks = String(html || '').replace(/<a\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/a\s*>/gi, '');
  return !/>\s*Upcoming\b/i.test(outsideLinks);
}

// Counts and fixed flags only: a failing authenticated page must not leak HTML, account labels,
// form values or source text into public workflow logs.
export function upcomingDiagnostics(html, observedAt) {
  const day = new Date(Date.parse(observedAt) + 19800000).toISOString().slice(0, 10);
  const lists = [...String(html).matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul\s*>/gi)]
    .map(match => match[1]).filter(list => /href=["']\/company\//i.test(list));
  const groups = lists.map(list => [...list.matchAll(/<strong\b[^>]*>([\s\S]*?)<\/strong\s*>/gi)].map(match => text(match[1])));
  const headings = groups.flat();
  return { upcomingLabel: />\s*Upcoming\b/i.test(html),
    upcomingHeading: [...String(html).matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)].some(match => /^Upcoming\b/i.test(text(match[1]))),
    companyLists: lists.length, dateLists: groups.filter(labels => labels.length && labels.every(label => upcomingDay(label, day))).length,
    dateHeadings: headings.filter(label => upcomingDay(label, day)).length,
    tomorrowHeadings: headings.filter(label => /^tomorrow$/i.test(label)).length,
    unknownHeadings: headings.filter(label => !upcomingDay(label, day)).length };
}

/** Parse one complete dashboard response into a date-normalized, portfolio-only schedule. */
export function parseScreenerUpcomingPage(html, observedAt = new Date().toISOString()) {
  const capturedMs = Date.parse(observedAt);
  if (!Number.isFinite(capturedMs)) throw Error('Invalid Screener upcoming observation time');
  const capturedDay = new Date(capturedMs + 19800000).toISOString().slice(0, 10);
  const lists = [...String(html || '').matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul\s*>/gi)].map((match) => match[1]);
  const candidates = lists.filter((list) => {
    const headings = [...list.matchAll(/<strong\b[^>]*>([\s\S]*?)<\/strong\s*>/gi)].map((match) => text(match[1]));
    return headings.length && headings.every((label) => !!upcomingDay(label, capturedDay)) && /href=["']\/company\//i.test(list);
  });
  if (candidates.length !== 1) throw Error('Screener Upcoming panel unavailable or ambiguous');

  const rows = [];
  let date = null;
  for (const match of candidates[0].matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li\s*>/gi)) {
    const body = match[2];
    const heading = /<strong\b[^>]*>([\s\S]*?)<\/strong\s*>/i.exec(body);
    if (heading) {
      date = upcomingDay(text(heading[1]), capturedDay);
      continue;
    }
    const links = anchors(body);
    const company = links.map((link) => ({ ...link, identity: companyIdentity(link.href) })).find((link) => link.identity);
    if (!company || !date) throw Error('Unmapped Screener Upcoming row');
    const labelMatch = /<span\b([^>]*)>([\s\S]*?)<\/span\s*>/gi;
    let label = '';
    for (const span of body.matchAll(labelMatch)) {
      if (classHas(span[1], 'badge') || classHas(span[1], 'tag')) label = text(span[2]);
    }
    if (!label) throw Error('Screener Upcoming event label unavailable');
    const time = upcomingTime(label);
    const eventType = eventTypeOf(body, label);
    const sourceUrl = links.find((link) => link.href && link.href !== company.href)?.href || company.identity.companyUrl;
    const row = {
      ...company.identity,
      name: company.label,
      date,
      time,
      eventType,
      sourceUrl,
      observedAt,
    };
    rows.push({ ...row, id: screenerUpcomingKey(row) });
  }
  if (!rows.length) throw Error('Screener Upcoming panel is empty');
  return validateScreenerUpcomingRows(rows).sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '99:99').localeCompare(String(b.time || '99:99')) || a.name.localeCompare(b.name));
}
