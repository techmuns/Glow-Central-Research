// scripts/lib/screener-classification.mjs — the NSE industry classification Screener prints on a
// company's public page, read as data.
//
// Every Screener company page opens its Peer comparison section with a breadcrumb of four links —
// Broad Sector › Sector › Broad Industry › Industry — each titled with its level and pointing at a
// stable market code (`/market/IN06/IN0601/IN060101/IN060101001/`). That is NSE's own four-level
// classification, the same one `public/data/universe.json` carries for the NSE-500 export, so a
// company read here and a company read from the export are classified in one vocabulary.
//
// Pure: HTML in, four labels and their codes out. The page is somebody else's HTML and is treated
// as untrusted text — nothing is executed and no link is followed. A page without all four levels
// is NOT partially classified: `null` is returned and the caller records the company as unread,
// because a sector with no industry would resolve to a nearest guess downstream.

const decode = (value) => String(value || '')
  .replace(/&#(x[\da-f]+|\d+);/gi, (_, raw) => {
    const number = raw[0].toLowerCase() === 'x' ? parseInt(raw.slice(1), 16) : Number(raw);
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : '';
  })
  .replace(/&(amp|quot|apos|lt|gt|nbsp|ndash|mdash);/gi, (_, key) =>
    ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—' })[key.toLowerCase()]);
const text = (value) => decode(String(value || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// How much of the Peer comparison section is read. Its index list ("Part of 40 indices") comes
// before the industry links, and a company in many indices pushes them past 6,000 characters.
const PEERS_WINDOW = 30000;

const LEVELS = [
  ['Broad Sector', 'broadSector'],
  ['Sector', 'sector'],
  ['Broad Industry', 'broadIndustry'],
  ['Industry', 'industry'],
];

/**
 * `{ broadSector, sector, broadIndustry, industry, code }` from one company page, or null.
 *
 * `code` is the deepest market code (the Industry link's), which names the classification
 * independently of its wording.
 */
export function parseScreenerClassification(html) {
  const source = String(html || '');
  const peers = source.search(/<section\b[^>]*\bid=["']peers["']/i);
  if (peers < 0) return null;
  const region = source.slice(peers, peers + PEERS_WINDOW);
  const out = {};
  let code = null;
  for (const match of region.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = match[1];
    const title = /\btitle=["']([^"']*)["']/i.exec(attrs)?.[1];
    const href = /\bhref=["']([^"']*)["']/i.exec(attrs)?.[1] || '';
    const level = LEVELS.find(([label]) => label === title);
    if (!level || !/^\/market\/[A-Z0-9/]+\/?$/i.test(href)) continue;
    const value = text(match[2]);
    if (!value || out[level[1]]) continue;
    out[level[1]] = value;
    if (level[1] === 'industry') code = href.replace(/\/+$/, '').split('/').pop();
  }
  if (!LEVELS.every(([, field]) => out[field])) return null;
  return { ...out, code };
}

/**
 * Since December 2026 a company page's breadcrumb carries only the two industry levels (Broad
 * Industry › Industry); the two sector levels moved off it. Their names are still printed, by the
 * same source, on the Industry's own market page. This returns that page's path — the deepest
 * `/market/IN../IN../IN../IN../` link in the Peer comparison section — or null.
 */
export function screenerIndustryPath(html) {
  const source = String(html || '');
  const peers = source.search(/<section\b[^>]*\bid=["']peers["']/i);
  if (peers < 0) return null;
  const region = source.slice(peers, peers + PEERS_WINDOW);
  let best = null;
  for (const match of region.matchAll(/\bhref=["'](\/market\/IN\d{2}\/IN\d{4}\/IN\d{6}\/IN\d{9})\/?["']/gi)) {
    const path = `${match[1]}/`;
    if (!best) best = path;
    else if (best !== path) return null;
  }
  return best;
}

/**
 * The four levels a Screener market page's breadcrumb prints for `path`
 * (`/market/IN04/IN0401/IN040104/IN040104002/`): Industries › Broad Sector › Sector ›
 * Broad Industry › Industry, each upper level linked to its own code's page. Returned only when
 * every link is exactly the prefix of `path` its position says it is; otherwise null.
 */
export function parseScreenerMarketBreadcrumb(html, path) {
  const codes = /^\/market\/(IN\d{2})\/(IN\d{4})\/(IN\d{6})\/(IN\d{9})\/$/.exec(String(path || ''));
  if (!codes) return null;
  const crumb = /<div\b[^>]*\bclass=["'][^"']*\bbreadcrumb\b[^"']*["'][^>]*>([\s\S]*?)<\/ul>/i.exec(String(html || ''));
  if (!crumb) return null;
  const items = [...crumb[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => m[1]);
  if (items.length !== 5 || !/href=["']\/market\/["']/i.test(items[0])) return null;
  const out = {};
  for (let i = 0; i < 4; i += 1) {
    const expected = `/market/${codes.slice(1, i + 2).join('/')}/`;
    const href = /\bhref=["']([^"']*)["']/i.exec(items[i + 1])?.[1] || null;
    if (i < 3 ? href !== expected : href !== null && href !== expected) return null;
    const value = text(items[i + 1]);
    if (!value) return null;
    out[LEVELS[i][1]] = value;
  }
  return { ...out, code: codes[4] };
}

/** The levels a company page prints by title (two since December 2026, four before), or {}. */
export function screenerTitledLevels(html) {
  const source = String(html || '');
  const peers = source.search(/<section\b[^>]*\bid=["']peers["']/i);
  if (peers < 0) return {};
  const out = {};
  for (const match of source.slice(peers, peers + PEERS_WINDOW).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const title = /\btitle=["']([^"']*)["']/i.exec(match[1])?.[1];
    const href = /\bhref=["']([^"']*)["']/i.exec(match[1])?.[1] || '';
    const level = LEVELS.find(([label]) => label === title);
    if (!level || !/^\/market\/[A-Z0-9/]+\/?$/i.test(href)) continue;
    const value = text(match[2]);
    if (value && !out[level[1]]) out[level[1]] = value;
  }
  return out;
}

/** The NSE ticker on a Screener company URL, or null. */
export function tickerFromScreenerUrl(url) {
  const match = /\/company\/([^/]+)\//.exec(String(url || ''));
  if (!match) return null;
  const symbol = decodeURIComponent(match[1]).toUpperCase();
  return /^[A-Z0-9&-]{1,30}$/.test(symbol) ? symbol : null;
}
