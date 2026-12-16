// Client call (10 Dec 2026, GLOW-OWNED) — file a multi-company broker PDF's figures under the right
// company. scripts/lib/broker_pdf.py reads two per-company shapes out of a morning note or sector review:
//   sections — a company's own page: { head, target, upsidePct, rating, revGrowth, eps }, where `head` is
//              the page's opening text (it names the company);
//   rows     — a sector rating-table row whose CMP, target and upside agree: { name, rating, cmp, target,
//              upsidePct }.
// This decides which of the post's reports each one belongs to, and refuses whenever that is not certain:
//   - a section belongs to the report whose name appears, as a whole phrase, in the section's heading —
//     the LONGEST such name when several overlap ("Siemens Energy India" over "Siemens"), none on a tie,
//     and none when the heading also names an unrelated company of the post (a comparison page);
//   - a row belongs to the report that resolves to the same NSE symbol (or, when either cannot be
//     resolved, carries the same name);
//   - a section whose heading continues the matched name with a group-business word ("Siemens Energy …"
//     for the report "Siemens"), or whose longer heading resolves to a DIFFERENT company, is not filed —
//     it is another company of the same group (Codex review, PR #1683);
//   - a report given two sections, or two rows, that disagree on the target or the rating gets neither.
// A company's own page wins over a table row. Pure — the resolver is passed in — so it is tested offline.

const STOP = new Set(['ltd', 'limited', 'the', 'co']);

// A word that, right after a company's name, names a distinct business of the same group ("Mahindra &
// Mahindra Financial", "Siemens Energy"). One list, also read by build-broker-reports.mjs's resolver guard.
export const GROUP_SUFFIX = new Set(['financial', 'finance', 'fin', 'services', 'hotels', 'hotel', 'realty', 'lifespace', 'holidays',
  'logistics', 'ventures', 'capital', 'securities', 'insurance', 'life', 'housing', 'amc', 'asset', 'ports', 'sez', 'energy',
  'power', 'renewables', 'green', 'infra', 'infrastructure', 'consumer', 'motors', 'steel', 'cement', 'chemicals', 'textiles',
  'telecom', 'media', 'digital', 'investments', 'credit']);

export function nameTokens(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !STOP.has(t));
}
const phrase = (s) => nameTokens(s).join(' ');
const holds = (hay, needle) => needle && ` ${hay} `.includes(` ${needle} `);

// Does the heading, where it names `name`, go on to name another company of the same group?
function namesGroupCompany(head, name, ticker, resolve) {
  const words = head.split(' ');
  const size = name.split(' ').length;
  for (let at = 0; at + size <= words.length; at += 1) {
    if (words.slice(at, at + size).join(' ') !== name) continue;
    if (GROUP_SUFFIX.has(words[at + size])) return true;
    if (!ticker) continue;
    for (let more = 1; more <= 3 && at + size + more <= words.length; more += 1) {
      const longer = resolve(words.slice(at, at + size + more).join(' '))?.ticker || null;
      if (longer && longer !== ticker) return true;
    }
  }
  return false;
}

// One reading for a company, or none: two readings that disagree on the target OR on the printed rating
// give that company neither (Codex review, PR #1683 — equal targets with HOLD and BUY are not one call).
function one(list) {
  if (!list.length) return null;
  const targets = new Set(list.map((x) => (x.target == null ? null : Number(x.target))));
  const ratings = new Set(list.map((x) => (x.rating ? String(x.rating).toUpperCase() : null)).filter(Boolean));
  if (targets.size !== 1 || ratings.size > 1) return null;
  const rating = [...ratings][0] || null;
  return rating && !list[0].rating ? { ...list[0], rating } : list[0];
}

/**
 * @param reports  the post's parsed reports ({ named, ... })
 * @param figures  the post's brokerFigures ({ sections?, rows? })
 * @param resolve  (name) => ({ ticker }) — the build's own company resolver
 * @returns Map(report index -> { from: 'pdf-page' | 'pdf-table', target, upsidePct, rating, revGrowth, eps })
 */
export function perCompanyFigures(reports, figures, resolve = () => ({ ticker: null })) {
  const out = new Map();
  if (!Array.isArray(reports) || !reports.length || !figures || typeof figures !== 'object') return out;
  const named = reports.map((r) => phrase(r.named));
  const tickers = reports.map((r) => resolve(r.named)?.ticker || null);

  const bySection = new Map();
  for (const sec of Array.isArray(figures.sections) ? figures.sections : []) {
    const head = phrase(sec?.head);
    if (!head) continue;
    let best = -1, bestLen = 0, tie = false;
    named.forEach((n, i) => {
      if (!holds(head, n)) return;
      const len = n.split(' ').length;
      if (len > bestLen) { best = i; bestLen = len; tie = false; }
      else if (len === bestLen && named[best] !== n) tie = true;
    });
    if (best < 0 || tie) continue;
    // Longest-name preference is only for OVERLAPPING names ("Siemens" inside "Siemens Energy India"). A
    // heading that also names an unrelated company of the post ("Siemens vs Bharat Electronics") is a
    // comparison page and is filed under neither (Codex review, PR #1683).
    if (named.some((n, i) => i !== best && n !== named[best] && holds(head, n) && !holds(named[best], n))) continue;
    if (namesGroupCompany(head, named[best], tickers[best], resolve)) continue;
    if (!bySection.has(best)) bySection.set(best, []);
    bySection.get(best).push(sec);
  }

  const byRow = new Map();
  for (const row of Array.isArray(figures.rows) ? figures.rows : []) {
    if (!row?.name || row.target == null) continue;
    const t = resolve(row.name)?.ticker || null;
    const p = phrase(row.name);
    reports.forEach((r, i) => {
      const hit = t && tickers[i] ? t === tickers[i] : p && p === named[i];
      if (!hit) return;
      if (!byRow.has(i)) byRow.set(i, []);
      byRow.get(i).push(row);
    });
  }

  reports.forEach((_, i) => {
    const sec = one(bySection.get(i) || []);
    if (sec) {
      out.set(i, { from: 'pdf-page', target: sec.target ?? null, upsidePct: sec.upsidePct ?? null, rating: sec.rating || null,
        revGrowth: sec.revGrowth || null, eps: sec.eps || null });
      return;
    }
    const row = one(byRow.get(i) || []);
    if (row) out.set(i, { from: 'pdf-table', target: row.target ?? null, upsidePct: row.upsidePct ?? null, rating: row.rating || null, revGrowth: null, eps: null });
  });
  return out;
}
