// ui/framework-idea-view.js — how the Framework popup's "5-Minute Idea" reads. GLOW-OWNED.
//
// One one-pager for both halves of the panel, so it reads as one product whether or not the AI
// report exists: a verdict line, then two boxes side by side — "What we like" on a soft green
// surface, "What we don't like" on a soft rose one — each made of short themed sub-headings with a
// few tight points, then the key figures, a neutral "What to watch" box and a quiet sources list.
//
// Presentation only. It never fetches, stores, generates or regenerates a report: the caller hands
// it the report's markdown (a saved copy or a stream in progress) and it draws it.
//
// Three rules:
//  1. A saved report is drawn as it is. `parseIdeaReport` reads the markdown by its headings and
//     accepts every shape the writer has produced — the old "- **Point** — sentence [KPI: …]"
//     bullets and the newer "### Theme" + bullets — so nothing is regenerated to get the new look.
//     A report it cannot read as a one-pager falls back to the shared research renderer, unchanged.
//  2. Sources stay, quietly. A "[Dashboard: Con-call]" citation (and the "dated 2026-11-13" the
//     writer puts beside it) becomes a small numbered marker, and every source is listed once in a
//     footer — linked where it can be opened (a con-call to its call document), plain otherwise.
//     A "[KPI: …]" bracket becomes a small tag. Nothing is dropped and nothing is reworded; an ISO
//     date is only printed as "13 Nov 2026".
//  3. Model text is untrusted. It is built into a small tree of allowed tags and attributes and
//     mounted with createElement/createTextNode — never innerHTML — or serialised with every string
//     escaped. Only links this module constructs are emitted (http(s) documents, #/ routes).

import { renderResearchAnswer } from '../research/renderer.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DAY = /\b(\d{4})-(\d{2})-(\d{2})\b/g;

/** "2026-11-13" -> "13 Nov 2026"; anything else unchanged. */
export function prettyDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso || '');
  const mon = MONTHS[Number(m[2]) - 1];
  return mon ? `${Number(m[3])} ${mon} ${m[1]}` : String(iso);
}
const prettyDates = (s) => String(s).replace(ISO_DAY, (all, y, mo, d) => (MONTHS[Number(mo) - 1] ? `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}` : all));

// ---- Parsing -----------------------------------------------------------------------------------

const SECTION_KINDS = [
  // "what we don't like" first: it contains "like".
  ['dislike', /^(what we (?:don['’]?t|do not) like|what we dislike|what we don['’]?t love|concerns?|key concerns|risks?|key risks|negatives|bear case|what worries us|the bad)$/],
  ['like', /^(what we like|what we love|positives|strengths|bull case|the good|what works)$/],
  // G11 (IC-report opener) / G10 (the "what would make me buy this" box).
  // 24 Dec 2026: the forward-looking half of the note — growth engines and the two-sided debate. GLOW-OWNED.
  ['growth', /^(where (?:the )?(?:next )?growth (?:comes|will come) from(?: in the next 3[–-]5 years)?|growth engines|growth drivers|the growth runway)$/],
  // 24 Dec 2026: who does it better, and how far to believe management. GLOW-OWNED.
  ['rivals', /^(against its (?:main )?rivals|against (?:the )?competition|versus its rivals|rivals|competitors|the competition)$/],
  ['promises', /^(management['’]?s promises|what management promised|promises (?:vs\.?|versus|and) delivery|management on the latest con-?call)$/],
  ['debate', /^(the big debate|the debate|bull (?:case )?(?:vs\.?|versus|and) bear(?: case)?)$/],
  ['summary', /^(executive summary|exec(?:utive)? summary|the (?:investment )?case|investment case|in brief|overview|snapshot)$/],
  ['thesis', /^(investment thesis|thesis|what (?:would|will) make (?:us|me|you) buy(?:\s+this(?:\s+company)?)?|why (?:we|i|you) (?:would |could |should )?buy|the buy case)$/],
  // H2 (client call, Dec 2026): "will this announcement change the thesis which I already have?"
  ['thesisChange', /^(latest announcement (?:vs\.?|versus|and|against) (?:the )?thesis|does (?:the|this) (?:latest )?announcement change (?:the|my|our) thesis\??|announcement (?:vs\.?|versus) thesis|thesis check)$/],
  ['figures', /^(key (?:financials?|numbers|figures|metrics)|financials|the numbers|numbers|key data)$/],
  // Client call, Dec 2026: the business before the numbers, and valuation in a section of its own
  // ("valuation commentary should only be there in valuation"). GLOW-OWNED.
  ['business', /^(the business|about the business|business in brief|the business in brief|what the business does|business overview|the company)$/],
  ['valuation', /^(valuation|the valuation|valuation view|valuation check|price and valuation|valuation and price)$/],
  ['watch', /^(what to watch(?: for)?|things to watch|watch ?list|watch|key monitorables|monitorables|catalysts|what to track)$/],
];

const plainHeading = (s) => String(s || '')
  .replace(/^#{1,6}\s*/, '')
  .replace(/^\*\*(.*)\*\*:?$/, '$1')
  .replace(/^__(.*)__:?$/, '$1')
  .replace(/[:：]\s*$/, '')
  .replace(/\*\*/g, '')
  .trim();

/** The section a heading names, or null. Matching is on the whole heading, so a theme like
 *  "Risks to the order book" stays a theme. */
export function sectionKind(heading) {
  const h = plainHeading(heading).toLowerCase().replace(/\s+/g, ' ').replace(/[.!]$/, '');
  if (!h || h.length > 48) return null;
  for (const [kind, re] of SECTION_KINDS) if (re.test(h)) return kind;
  return null;
}

const CALLS = { buy: 'buy', accumulate: 'buy', add: 'buy', 'strong buy': 'buy', watch: 'watch', hold: 'watch', neutral: 'watch', avoid: 'avoid', sell: 'avoid', reduce: 'avoid' };
const VERDICT_LINE = /^(?:\*\*|__)?\s*verdict\s*(?:\*\*|__)?\s*[:\-–—]\s*(?:\*\*|__)?\s*(.*)$/i;

function readVerdict(rest) {
  let s = String(rest || '').trim().replace(/^(?:\*\*|__)\s*/, '');
  const m = s.match(/^(strong buy|buy|accumulate|add|watch|hold|neutral|avoid|sell|reduce)\b\s*(?:\*\*|__)?\s*(?:[—–\-:|,.]\s*)?(.*)$/i);
  if (m) return { call: CALLS[m[1].toLowerCase()], word: m[1].replace(/\b\w/g, (c) => c.toUpperCase()), reason: m[2].replace(/\*\*\s*$/, '').trim() };
  return { call: null, word: null, reason: s.replace(/\*\*\s*$/, '').trim() };
}

const BULLET = /^(\s*)(?:[-•*]|\d+[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.+)$/;
const BOLD_LINE = /^(?:\*\*|__)([^*_\n]{1,120})(?:\*\*|__)\s*:?\s*$/;
const LEAD = /^(?:\*\*|__)(.+?)(?:\*\*|__)\s*(?::\s*|[—–]\s*|-\s+|\s)(.*)$/;
const LEAD_ONLY = /^(?:\*\*|__)(.+?)(?:\*\*|__)\s*:?\s*$/;

function splitPipe(line) {
  return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}
const isDivider = (line) => { const c = splitPipe(line); return c.length > 1 && c.every((x) => /^:?-{3,}:?$/.test(x)); };

// Sections made of "### Theme" sub-headings with a few points under each.
const THEMED = new Set(['like', 'dislike', 'growth']);
const newSection = (kind, title) => ({ kind, title, themes: [], items: [], paras: [], tables: [] });

/**
 * Read a 5-Minute Idea report's markdown into sections.
 * Returns { verdict, thesis, sections: [{ kind: 'like'|'dislike'|'growth'|'rivals'|'promises'|'debate'|'summary'|'business'|'thesis'|'thesisChange'|'valuation'|'figures'|'watch'|'other', title,
 * themes: [{ title, points }], items, paras, tables: [{ headers, rows }] }], ok } — `ok` is true when
 * the report carries a "What we like" or "What we don't like" section with content, i.e. when it can
 * be drawn as a one-pager. Pure: no DOM, nothing escaped or rewritten here.
 */
/**
 * A list that a sentence introduces stays with that sentence. The page draws a section's paragraphs first and
 * its points after them, so "…quietly lets numbers lapse:", its three points and the next paragraph came out
 * with the points last, and a point's own sub-points were drawn as separate points with the lead-in left hanging
 * (KFin, 24 Dec 2026). Nothing is reworded: sub-points under a line ending in a colon are read on as that line,
 * and so is a paragraph's list when another paragraph follows it. Any other list is left as it is.
 */
export function keepListsWithTheirLeadIn(text) {
  const lines = String(text || '').split('\n'), out = [];
  const leads = (s) => /:\**\s*$/.test(String(s).replace(/\s*\[(?:[^\]]*)\](?:\([^)]*\))?/g, (m) => (/:\s*$/.test(m) ? ':' : '')));
  const bullet = (s) => /^(\s*)[-*•]\s+(.*)$/.exec(s), plain = (s) => s.trim() && !/^\s*(?:[-*•]\s|#|\||\d+[.)]\s|>)/.test(s);
  let parent = -1, joining = false, para = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i], b = bullet(line);
    if (/^\s*#/.test(line) || /^\s*\|/.test(line)) { parent = -1; para = -1; joining = false; out.push(line); continue; }
    if (b && b[1].length >= 2 && parent >= 0) {
      if (joining || leads(out[parent])) { out[parent] += ` ${b[2].trim()}`; joining = true; } else out.push(line);
      continue;
    }
    if (b && !b[1].length) {
      if (para >= 0) { out[para] += ` ${b[2].trim()}`; continue; }
      parent = out.push(line) - 1; joining = false; continue;
    }
    if (/^\s{2,}\S/.test(line) && parent >= 0) { out[parent] += ` ${line.trim()}`; continue; }
    if (plain(line)) {
      parent = -1; joining = false; para = -1; out.push(line);
      if (leads(line)) {   // join its list only when a paragraph comes after the list in this section
        let k = i + 1; while (k < lines.length && !lines[k].trim()) k += 1;
        let seen = false; while (k < lines.length && (!lines[k].trim() || bullet(lines[k]) || /^\s{2,}\S/.test(lines[k]))) { if (bullet(lines[k])) seen = true; k += 1; }
        if (seen && k < lines.length && plain(lines[k])) para = out.length - 1;
      }
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

export function parseIdeaReport(text) {
  const lines = keepListsWithTheirLeadIn(String(text || '').replace(/\r\n?/g, '\n')).split('\n');
  const sections = [];
  const preamble = [];
  let verdict = null;
  let sec = null;
  let theme = null;
  let para = [];
  let lastList = null; // the array the last bullet went into, for a lazy continuation line

  const flush = () => {
    if (!para.length) return;
    const p = para.join(' ').trim();
    para = [];
    if (!p) return;
    if (!sec) { preamble.push(p); return; }
    if (theme && THEMED.has(sec.kind)) theme.points.push(p);
    else sec.paras.push(p);
  };
  const openSection = (kind, title) => { flush(); sec = newSection(kind, title); sections.push(sec); theme = null; lastList = null; };
  const boxy = () => sec && THEMED.has(sec.kind);

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) { flush(); lastList = null; continue; }

    if (!verdict && VERDICT_LINE.test(line)) { flush(); verdict = readVerdict(line.match(VERDICT_LINE)[1]); continue; }

    if (line.includes('|') && isDivider(lines[i + 1] || '')) {
      flush();
      const headers = splitPipe(line);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes('|') && lines[j].trim()) {
        const cells = splitPipe(lines[j]);
        if (cells.length === headers.length) rows.push(cells);
        j += 1;
      }
      if (!sec) openSection('other', '');
      sec.tables.push({ headers, rows });
      i = j - 1;
      lastList = null;
      continue;
    }

    const h = line.match(HEADING);
    const b = !h && !BULLET.test(raw) ? line.match(BOLD_LINE) : null;
    if (h || b) {
      const title = plainHeading(h ? h[1] : b[1]);
      const kind = sectionKind(title);
      if (kind) openSection(kind, title);
      else if (boxy()) { flush(); theme = { title, points: [], heading: true }; sec.themes.push(theme); lastList = null; }
      else if (sec && (sec.kind === 'watch' || sec.kind === 'figures') && b) { flush(); sec.items.push(`**${title}**`); lastList = sec.items; }
      else openSection('other', title);
      continue;
    }

    const bullet = raw.match(BULLET);
    if (bullet) {
      flush();
      const nested = bullet[1].replace(/\t/g, '  ').length >= 2;
      const body = bullet[2].trim();
      if (boxy()) {
        const lead = body.match(LEAD) || body.match(LEAD_ONLY);
        if (theme && (theme.heading || nested)) { theme.points.push(body); lastList = theme.points; }
        else if (lead) {
          theme = { title: plainHeading(lead[1]).replace(/[—–:\-\s]+$/, ''), points: lead[2] ? [lead[2].trim()] : [], heading: false };
          sec.themes.push(theme);
          lastList = theme.points;
        } else {
          if (!theme || theme.title) { theme = { title: '', points: [], heading: false }; sec.themes.push(theme); }
          theme.points.push(body);
          lastList = theme.points;
        }
      } else {
        if (!sec) openSection('other', '');
        sec.items.push(body);
        lastList = sec.items;
      }
      continue;
    }

    // A line straight after a bullet, with no blank line between, continues that bullet.
    if (lastList && lastList.length) { lastList[lastList.length - 1] += ` ${line}`; continue; }
    para.push(line);
  }
  flush();

  // A preamble paragraph stands in for the verdict's reason when the writer gave no VERDICT line.
  const thesis = verdict?.reason || preamble[0] || '';
  const ok = sections.some((s) => (s.kind === 'like' || s.kind === 'dislike') && (s.themes.some((t) => t.title || t.points.length) || s.paras.length));
  return { verdict, thesis, preamble, sections, ok };
}

// ---- Inline text: citations, KPI tags, figures -------------------------------------------------

// "[Dashboard: Con-call]" is a source the dashboard holds. "[Filing: Annual report FY26](https://…)" and
// "[Web: Livemint, 8 May 2026](https://…)" are documents and articles read for the report; each carries the
// address it was read from (data/company-research-shared.js → linkSources), so its number opens it.
const CITE = /^\[(?:Dashboard|Filing|Web):\s*([^\]\n]{1,120}?)\s*\](?:\((https:\/\/[^\s()]+)\))?$/;
// "[Background]" — a sentence the writer drew from its general knowledge of the business (what the
// company does, how its industry works), not from a dashboard source. The full report may use such
// background only labelled, and never for a figure, date, order or guidance (worker/research.mjs).
// It is listed with the sources so the reader can always tell it from the dashboard's data.
const BACKGROUND = /^\[(?:Background|General knowledge)(?:\s*[:\-–][^\]\n]{0,60})?\]$/i;
export const BACKGROUND_SOURCE = 'Background knowledge — the AI’s general understanding of the business, not dashboard data';
const INLINE = /(\[(?:Dashboard|Filing|Web):\s*[^\]\n]{1,120}\](?:\(https:\/\/[^\s()]+\))?|\[(?:Background|General knowledge)(?:\s*[:\-–][^\]\n]{0,60})?\]|\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\s][^*\n]*\*)/g;
const KPI = /\s*\[KPI:\s*([^\]\n]{1,80}?)\s*\]/gi;
const DATED_AFTER = /^\s*,?\s*\(?\s*(?:dated|on)\s+(\d{4}-\d{2}-\d{2})(?:\s*\))?/i;
const PAREN_AFTER = /^\s*\(\s*(\d{4}-\d{2}-\d{2})\s*\)/;
const DATED_BEFORE = /,?\s*\(?\s*dated\s+(\d{4}-\d{2}-\d{2})\s*\)?\s*$/i;

// A figure worth seeing at a glance: money, a percentage, a multiple, a basis-point or a signed move.
// A bare count or a year is left alone.
const FIGURE = new RegExp([
  String.raw`(?:₹|Rs\.?\s?|INR\s?|US\$|\$)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:cr|crore|lakh|lakhs|bn|billion|mn|million|tn|trillion|k)\b)?`,
  String.raw`(?<![\w.])[~≈]?[+\-−]?(?:\d[\d,]*(?:\.\d+)?\s?[–-]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|pp\b|bps\b|x\b|×|cr\b|crore\b|bn\b|mn\b|lakh\b|MW\b|GW\b|MTPA\b)`,
  String.raw`(?<![\w.\-–])[+\-−]\d[\d,]*(?:\.\d+)?\b`,
].join('|'), 'gi');

/** Split plain text into text and figure segments (pure). */
export function figureSegments(text) {
  const s = String(text || '');
  const out = [];
  let at = 0;
  for (const m of s.matchAll(FIGURE)) {
    if (!m[0].trim()) continue;
    if (m.index > at) out.push({ type: 'text', text: s.slice(at, m.index) });
    out.push({ type: 'fig', text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ type: 'text', text: s.slice(at) });
  return out;
}

/**
 * Tokenise one line of report prose (pure). Returns { segments, kpis } where segments are
 * { type: 'text'|'strong'|'em'|'code'|'cite', ... } — `cite` carries { name, date, url? } — and the KPI
 * brackets are lifted out into `kpis`. "dated 2026-11-13" beside a citation is folded into it.
 */
export function inlineSegments(text) {
  const kpis = [];
  let s = String(text || '').replace(KPI, (all, k) => { kpis.push(k.trim()); return ''; });
  const segments = [];
  let at = 0;
  const pushText = (t) => { if (t) segments.push({ type: 'text', text: t }); };
  for (const m of s.matchAll(INLINE)) {
    if (m.index < at) continue;
    const token = m[0];
    let before = s.slice(at, m.index);
    let end = m.index + token.length;
    const cite = token.match(CITE);
    if (!cite && BACKGROUND.test(token)) {
      pushText(before.replace(/\s+$/, ''));
      segments.push({ type: 'cite', name: BACKGROUND_SOURCE, date: null, background: true });
      const gap = s.slice(end).match(/^\s+(?=[.,;:)!?])/);
      if (gap) end += gap[0].length;
    } else if (cite) {
      let date = null;
      const after = s.slice(end);
      const da = after.match(DATED_AFTER) || after.match(PAREN_AFTER);
      if (da) { date = da[1]; end += da[0].length; }
      else { const db = before.match(DATED_BEFORE); if (db) { date = db[1]; before = before.slice(0, db.index); } }
      pushText(before.replace(/\s+$/, ''));
      segments.push({ type: 'cite', name: cite[1].trim(), date, ...(cite[2] ? { url: cite[2] } : {}) });
      // " ." / " ," left where the citation sat
      const rest = s.slice(end);
      const gap = rest.match(/^\s+(?=[.,;:)!?])/);
      if (gap) end += gap[0].length;
    } else {
      pushText(before);
      if (token.startsWith('**') || token.startsWith('__')) segments.push({ type: 'strong', children: inlineSegments(token.slice(2, -2)).segments });
      else if (token.startsWith('`')) segments.push({ type: 'code', text: token.slice(1, -1) });
      else segments.push({ type: 'em', children: inlineSegments(token.slice(1, -1)).segments });
    }
    at = end;
  }
  pushText(s.slice(at));
  // Tidy the seams the lifted tags and citations leave.
  for (const seg of segments) if (seg.type === 'text') seg.text = seg.text.replace(/[ \t]{2,}/g, ' ');
  const last = segments[segments.length - 1];
  if (last?.type === 'text') last.text = last.text.replace(/\s+$/, '');
  return { segments, kpis };
}

// ---- A tiny element tree: built pure, mounted safely -------------------------------------------

const TAGS = new Set(['div', 'section', 'header', 'footer', 'nav', 'h4', 'h5', 'p', 'ul', 'ol', 'li', 'span', 'strong', 'em', 'b', 'sup', 'a', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'small']);
const ATTRS = new Set(['class', 'href', 'target', 'rel', 'title', 'role', 'scope', 'tabindex', 'aria-label', 'aria-hidden', 'aria-live']);
const safeHref = (v) => (/^(https?:\/\/|#\/)/i.test(String(v || '')) ? String(v) : null);
const okAttr = (k) => ATTRS.has(k) || /^data-fwi-[a-z-]+$/.test(k);

export function h(tag, attrs, ...children) {
  return { tag, attrs: attrs || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== '') };
}

const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Serialise a tree to HTML with every string escaped (for template-string callers and tests). */
export function toHtml(node) {
  if (typeof node === 'string' || typeof node === 'number') return escapeText(node);
  if (!node || !TAGS.has(node.tag)) return '';
  let attrs = '';
  for (const [k, v] of Object.entries(node.attrs)) {
    if (!okAttr(k) || v === null || v === undefined || v === false) continue;
    const val = k === 'href' ? safeHref(v) : String(v);
    if (val === null) continue;
    attrs += ` ${k}="${escapeAttr(val)}"`;
  }
  return `<${node.tag}${attrs}>${node.children.map(toHtml).join('')}</${node.tag}>`;
}

function toDom(node) {
  if (typeof node === 'string' || typeof node === 'number') return document.createTextNode(String(node));
  const el = document.createElement(TAGS.has(node.tag) ? node.tag : 'span');
  for (const [k, v] of Object.entries(node.attrs)) {
    if (!okAttr(k) || v === null || v === undefined || v === false) continue;
    const val = k === 'href' ? safeHref(v) : String(v);
    if (val !== null) el.setAttribute(k, val);
  }
  for (const c of node.children) el.appendChild(toDom(c));
  return el;
}

const sameShell = (el, node) => {
  if (el.nodeType !== 1 || el.tagName.toLowerCase() !== node.tag) return false;
  const want = Object.entries(node.attrs).filter(([k, v]) => okAttr(k) && v !== null && v !== undefined && v !== false);
  if (el.attributes.length !== want.length) return false;
  return want.every(([k, v]) => el.getAttribute(k) === (k === 'href' ? safeHref(v) : String(v)));
};

// Patch `parent` to hold `nodes`, keeping every node that did not change — so a streaming report
// does not flicker, and a selection or focused link survives the next chunk.
function patch(parent, nodes) {
  nodes.forEach((node, i) => {
    const cur = parent.childNodes[i];
    if (cur && typeof node === 'string' && cur.nodeType === 3) { if (cur.nodeValue !== node) cur.nodeValue = node; return; }
    if (cur && typeof node === 'object' && sameShell(cur, node)) { patch(cur, node.children); return; }
    const fresh = toDom(node);
    if (cur) parent.replaceChild(fresh, cur); else parent.appendChild(fresh);
  });
  while (parent.childNodes.length > nodes.length) parent.removeChild(parent.lastChild);
}

// ---- Building the one-pager --------------------------------------------------------------------

/** Numbered sources, in reading order, each listed once. */
function sourceBook(resolve) {
  const byKey = new Map();
  return {
    add(name, date, background = false, url = null) {
      const key = `${background ? 'background:' : ''}${name.toLowerCase()}|${date || ''}|${url || ''}`;
      if (!byKey.has(key)) {
        let target = null;
        try { target = url ? { href: url, title: `Opens ${name}` } : resolve && !background ? resolve({ name, date }) : null; } catch { target = null; }
        byKey.set(key, { n: byKey.size + 1, name, date, background, href: target?.href ? safeHref(target.href) : null, title: target?.title || null });
      }
      return byKey.get(key);
    },
    list: () => [...byKey.values()],
  };
}

const sourceText = (src) => `${src.name}${src.date ? ` · ${prettyDate(src.date)}` : ''}`;

function refMarker(src) {
  const label = `Source ${src.n}: ${sourceText(src)}`;
  const inner = src.href
    ? h('a', { href: src.href, target: /^https?:/i.test(src.href) ? '_blank' : null, rel: /^https?:/i.test(src.href) ? 'noopener noreferrer' : null, title: src.title || sourceText(src), 'aria-label': label }, String(src.n))
    : h('span', { title: sourceText(src), 'aria-label': label }, String(src.n));
  return h('sup', { class: 'fwi-ref' }, inner);
}

function inlineNodes(segments, book, { figures = true } = {}) {
  const out = [];
  for (const seg of segments) {
    if (seg.type === 'text') {
      const text = prettyDates(seg.text);
      if (!figures) { out.push(text); continue; }
      for (const f of figureSegments(text)) out.push(f.type === 'fig' ? h('b', { class: 'fwi-fig' }, f.text) : f.text);
    } else if (seg.type === 'strong') out.push(h('strong', {}, inlineNodes(seg.children, book, { figures: false })));
    else if (seg.type === 'em') out.push(h('em', {}, inlineNodes(seg.children, book, { figures })));
    else if (seg.type === 'code') out.push(h('code', {}, seg.text));
    else if (seg.type === 'cite') out.push(book ? refMarker(book.add(seg.name, seg.date, seg.background === true, seg.url || null)) : '');
  }
  return out;
}

function kpiTags(kpis) {
  return kpis.map((k) => h('span', { class: 'fwi-kpi', title: 'The metric this point rests on' }, h('span', { class: 'fwi-kpi-k', 'aria-hidden': 'true' }, 'KPI'), h('span', { class: 'sr-only' }, 'Key metric: '), k));
}

function pointNode(text, book) {
  const { segments, kpis } = inlineSegments(text);
  return h('li', {}, inlineNodes(segments, book), kpis.length ? ' ' : null, kpiTags(kpis));
}

function themeNode(theme, book) {
  const { segments, kpis } = inlineSegments(theme.title || '');
  const title = theme.title ? h('h5', { class: 'fwi-theme-title' },
    theme.stage ? h('span', { class: 'fwi-stage', 'data-fwi-stage': theme.stage, title: STAGE_NOTE[theme.stage] }, theme.stage) : null,
    theme.score !== undefined && theme.score !== null ? h('span', { class: 'fwi-dot', 'data-fwi-score': String(theme.score), title: `Framework score ${theme.score} of 2` }, String(theme.score)) : null,
    h('span', {}, inlineNodes(segments, book, { figures: false })), kpis.length ? ' ' : null, kpiTags(kpis)) : null;
  const points = theme.points.filter((p) => String(p).trim());
  return h('div', { class: 'fwi-theme' }, title,
    points.length ? h('ul', { class: `fwi-points${points.length === 1 ? ' fwi-points-one' : ''}` }, points.map((p) => pointNode(p, book))) : null);
}

const BOX = {
  like: { cls: 'fwi-like', title: 'What we like', icon: '+' },
  dislike: { cls: 'fwi-dislike', title: 'What we don’t like', icon: '−' },
  watch: { cls: 'fwi-watch', title: 'What to watch', icon: '→' },
  growth: { cls: 'fwi-growth', title: 'Where growth comes from', icon: '↗' },
};

// "- **Early.** …" under a growth engine: how far along it is, drawn as a label beside the engine's name.
// The word is the writer's; anything else is left in the sentence untouched.
const STAGE = /^\*\*\s*(proven|early|hope)\s*[.:]?\s*\*\*\s*[.:—–-]?\s*/i;
const STAGE_NOTE = { proven: 'Already earns well and is growing', early: 'Started, but small or thinly profitable', hope: 'Little proof yet' };
export function withStage(theme) {
  const m = STAGE.exec(theme.points[0] || '');
  return m && theme.title ? { ...theme, stage: m[1].toLowerCase(), points: [theme.points[0].slice(m[0].length), ...theme.points.slice(1)].filter(Boolean) } : theme;
}

function boxNode(kind, sec, book, { pending = false, empty = '' } = {}) {
  const meta = BOX[kind];
  const themes = sec ? sec.themes.filter((t) => t.title || t.points.length) : [];
  const paras = sec ? sec.paras : [];
  const body = [];
  if (themes.length) body.push(h('div', { class: 'fwi-themes' }, themes.map((t) => themeNode(kind === 'growth' ? withStage(t) : t, book))));
  if (kind === 'watch' && sec?.items.length) body.push(h('ul', { class: 'fwi-points fwi-watch-list' }, sec.items.map((p) => pointNode(p, book))));
  for (const p of paras) { const { segments } = inlineSegments(p); body.push(h('p', { class: 'fwi-para' }, inlineNodes(segments, book))); }
  if (!body.length) body.push(pending
    ? h('div', { class: 'fwi-pending', 'aria-hidden': 'true' }, h('span', {}), h('span', {}), h('span', {}))
    : h('p', { class: 'fwi-empty' }, empty || 'Nothing here in this read.'));
  return h('section', { class: `fwi-box ${meta.cls}`, 'aria-label': meta.title },
    h('header', { class: 'fwi-box-head' }, h('span', { class: 'fwi-box-icon', 'aria-hidden': 'true' }, meta.icon), h('h4', {}, meta.title)),
    body);
}

const looksLikeFigure = (s) => /^(?:\*\*)?([^:—–]{2,60}?)(?:\*\*)?\s*(?::|—|–)\s+(.{1,40})$/.exec(String(s || '').trim());

function figuresNode(sec, book) {
  const tiles = [];
  const rest = [];
  for (const t of sec.tables) {
    if (t.headers.length === 2) for (const [label, value] of t.rows) tiles.push([label, value]);
    else rest.push(t);
  }
  const items = [];
  for (const it of sec.items) { const m = looksLikeFigure(it); if (m) tiles.push([m[1], m[2]]); else items.push(it); }
  const tile = ([label, value]) => {
    const l = inlineSegments(label), v = inlineSegments(value);
    return h('div', { class: 'fwi-tile' },
      h('span', { class: 'fwi-tile-label' }, inlineNodes(l.segments, book, { figures: false })),
      h('b', { class: 'fwi-tile-value' }, inlineNodes(v.segments, book, { figures: false })));
  };
  const tableNode = (t) => h('div', { class: 'fwi-table-wrap', role: 'region', tabindex: '0', 'aria-label': sec.title || 'Key financials' },
    h('table', { class: 'fwi-table' },
      h('thead', {}, h('tr', {}, t.headers.map((c) => h('th', { scope: 'col' }, inlineNodes(inlineSegments(c).segments, book, { figures: false }))))),
      h('tbody', {}, t.rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, inlineNodes(inlineSegments(c).segments, book))))))));
  const body = [];
  if (tiles.length) body.push(h('div', { class: 'fwi-tiles' }, tiles.map(tile)));
  for (const t of rest) body.push(tableNode(t));
  if (items.length) body.push(h('ul', { class: 'fwi-points' }, items.map((p) => pointNode(p, book))));
  for (const p of sec.paras) body.push(h('p', { class: 'fwi-para' }, inlineNodes(inlineSegments(p).segments, book)));
  if (!body.length) return null;
  return h('section', { class: 'fwi-figs', 'aria-label': sec.title || 'Key financials' },
    h('header', { class: 'fwi-sec-head' }, h('h4', {}, 'Key financials')), body);
}

// A markdown table in a report section, cell by cell, citations kept.
// A "Believe it?" column answers Yes, Partly or Doubtful first; that word is drawn as a label.
const BELIEF = /^(?:\*\*)?\s*(yes|partly|doubtful)\b\s*(?:\*\*)?\s*[.,:;—–-]?\s*/i;
function cellNodes(text, header, book) {
  const m = /believe/i.test(header || '') ? BELIEF.exec(text) : null;
  const rest = inlineNodes(inlineSegments(m ? text.slice(m[0].length) : text).segments, book);
  return m ? [h('span', { class: 'fwi-stage', 'data-fwi-belief': m[1].toLowerCase() }, m[1]), rest.length ? ' ' : null, rest] : rest;
}
function tableNode(t, label, book) {
  return h('div', { class: 'fwi-table-wrap', role: 'region', tabindex: '0', 'aria-label': label || 'Table' },
    h('table', { class: 'fwi-table' },
      h('thead', {}, h('tr', {}, t.headers.map((c) => h('th', { scope: 'col' }, inlineNodes(inlineSegments(c).segments, book, { figures: false }))))),
      h('tbody', {}, t.rows.map((r) => h('tr', {}, r.map((c, i) => h('td', {}, cellNodes(c, t.headers[i], book))))))));
}
function otherNode(sec, book) {
  const body = [];
  for (const p of sec.paras) body.push(h('p', { class: 'fwi-para' }, inlineNodes(inlineSegments(p).segments, book)));
  if (sec.items.length) body.push(h('ul', { class: 'fwi-points' }, sec.items.map((p) => pointNode(p, book))));
  for (const t of sec.tables) {
    if (t.headers.length === 2 && !sec.title) { body.push(figuresNode({ ...sec, title: '', items: [], paras: [], tables: [t] }, book)); continue; }
    body.push(tableNode(t, sec.title, book));
  }
  if (!body.length && !sec.title) return null;
  return h('section', { class: 'fwi-box fwi-other', 'aria-label': plainHeading(sec.title) || 'More' },
    sec.title ? h('header', { class: 'fwi-box-head' }, h('h4', {}, inlineNodes(inlineSegments(sec.title).segments, book, { figures: false }))) : null,
    body);
}

function mastNode({ call, word, thesis, eyebrow }, book) {
  const { segments } = inlineSegments(thesis || '');
  return h('header', { class: 'fwi-mast' },
    eyebrow ? h('div', { class: 'fwi-eyebrow' }, eyebrow) : null,
    h('p', { class: 'fwi-thesis' },
      word ? h('span', { class: 'fwi-call', 'data-fwi-call': call || 'none' }, word) : null,
      h('span', { class: 'fwi-thesis-text' }, inlineNodes(segments, book))));
}

// G3 — ONE sources list, always LAST. The view already collects every "[Dashboard: …]" citation into a
// numbered list at the bottom (sourcesNode), so a model that wrote its own "## Sources" / "## References"
// section would print the sources twice, and mid-report. Drop that section; the automatic list stands.
const SOURCES_HEADING = /^(sources?|references?|citations?|cited sources?|source list|bibliography)$/i;
const isSourcesHeading = (title) => SOURCES_HEADING.test(plainHeading(title || '').trim());

function sourcesNode(book) {
  const list = book.list();
  if (!list.length) return null;
  return h('nav', { class: 'fwi-sources', 'aria-label': 'Sources cited in this report' },
    h('span', { class: 'fwi-sources-k' }, 'Sources'),
    h('ol', {}, list.map((s) => h('li', {},
      s.href
        ? h('a', { href: s.href, target: /^https?:/i.test(s.href) ? '_blank' : null, rel: /^https?:/i.test(s.href) ? 'noopener noreferrer' : null, title: s.title || `Open ${sourceText(s)}` }, h('span', { class: 'fwi-src-n' }, String(s.n)), h('span', { class: 'fwi-src-t' }, sourceText(s)))
        : h('span', { title: s.background ? 'Written from the AI’s general knowledge of what the company does and how its industry works — never used for a figure, date, order or guidance' : 'Cited from the dashboard; this source carries no link', 'data-fwi-background': s.background ? 'true' : null }, h('span', { class: 'fwi-src-n' }, String(s.n)), h('span', { class: 'fwi-src-t' }, sourceText(s)))))));
}

// G10/G11 — the IC-note's Executive summary and the "what would make us buy" Investment thesis, each a
// prose box. Summary prose goes to paras; a 3-4 line thesis to items; both render and nothing is
// reworded. Returns null when the section is absent, so a report without them is unchanged.
function proseBox(sec, book, { title, cls, icon = null, tableFirst = false }) {
  if (!sec) return null;
  const body = [];
  if (tableFirst) for (const t of sec.tables) body.push(tableNode(t, title, book));
  for (const p of sec.paras) body.push(h('p', { class: 'fwi-para' }, inlineNodes(inlineSegments(p).segments, book)));
  if (sec.items.length) body.push(h('ul', { class: 'fwi-points' }, sec.items.map((p) => pointNode(p, book))));
  // A table under the section (a valuation comparison, a segment split) is kept, never dropped.
  if (!tableFirst) for (const t of sec.tables || []) body.push(tableNode(t, title, book));
  if (!body.length) return null;
  return h('section', { class: `fwi-box ${cls}`, 'aria-label': title },
    h('header', { class: 'fwi-box-head' }, icon ? h('span', { class: 'fwi-box-icon', 'aria-hidden': 'true' }, icon) : null, h('h4', {}, title)),
    body);
}

/**
 * The AI report's one-pager as a tree (pure). `parsed` is parseIdeaReport's result. `resolve`
 * ({ name, date }) => { href, title } | null decides which cited sources can be opened.
 */
export function buildReportSheet(parsed, { streaming = false, resolve = null } = {}) {
  const book = sourceBook(resolve);
  const merged = (kind) => {
    const all = parsed.sections.filter((s) => s.kind === kind);
    if (all.length <= 1) return all[0] || null;
    return all.reduce((a, s) => ({ ...a, themes: [...a.themes, ...s.themes], items: [...a.items, ...s.items], paras: [...a.paras, ...s.paras], tables: [...a.tables, ...s.tables] }), newSection(kind, all[0].title));
  };
  const like = merged('like');
  const dislike = merged('dislike');
  const watch = merged('watch');
  const figures = merged('figures');
  const v = parsed.verdict;
  const mast = (v?.word || parsed.thesis) ? mastNode({ call: v?.call, word: v?.word, thesis: parsed.thesis, eyebrow: 'The verdict' }, book) : null;
  const summaryNode = proseBox(merged('summary'), book, { title: 'Executive summary', cls: 'fwi-summary' });
  const businessNode = proseBox(merged('business'), book, { title: 'The business', cls: 'fwi-business', icon: '◆' });
  const valuationNode = proseBox(merged('valuation'), book, { title: 'Valuation', cls: 'fwi-valuation', icon: '₹' });
  const thesisNode = proseBox(merged('thesis'), book, { title: 'What would make us buy', cls: 'fwi-thesis-box', icon: '★' });
  // H2: one line — the latest material announcement and whether it moves the thesis above. The word the
  // model chose (Strengthens / Weakens / Does not change) tones the box; nothing is reworded.
  const change = merged('thesisChange');
  const changeText = change ? [...change.paras, ...change.items].join(' ') : '';
  const changeTone = /\bweakens?\b/i.test(changeText) ? 'neg' : /\bstrengthens?\b/i.test(changeText) ? 'pos' : null;
  const changeNode = proseBox(change, book, { title: 'Latest announcement — does it change the thesis?', cls: `fwi-thesis-change${changeTone ? ` fwi-thesis-change-${changeTone}` : ''}`, icon: '⟳' });
  const growth = merged('growth');
  const growthNode = growth ? boxNode('growth', growth, book) : null;
  const rivalsNode = proseBox(merged('rivals'), book, { title: 'Against its rivals', cls: 'fwi-rivals', icon: '⚑' });
  const promisesNode = proseBox(merged('promises'), book, { title: 'Management’s promises', cls: 'fwi-promises', icon: '✓', tableFirst: true });
  const debateNode = proseBox(merged('debate'), book, { title: 'The big debate', cls: 'fwi-debate', icon: '⇄' });
  const cols = h('div', { class: 'fwi-cols' },
    boxNode('like', like, book, { pending: streaming && !like, empty: 'The report names nothing it likes yet.' }),
    boxNode('dislike', dislike, book, { pending: streaming && !dislike, empty: 'The report names no concerns.' }));
  const figs = figures ? figuresNode(figures, book) : null;
  const watchBox = watch ? boxNode('watch', watch, book) : null;
  const others = parsed.sections.filter((s) => s.kind === 'other' && !isSourcesHeading(s.title)).map((s) => otherNode(s, book)).filter(Boolean);
  return h('div', { class: 'fwi-sheet', 'data-fwi-kind': 'report' },
    mast, summaryNode, businessNode, rivalsNode, growthNode, promisesNode, debateNode, thesisNode, changeNode, cols, valuationNode, figs, watchBox, others, sourcesNode(book));
}

/**
 * The instant quick read as the same one-pager, serialised (every string escaped).
 *   thesis : the one-line framework read            tone : optional data-tone for the line
 *   likes / dislikes : [{ title, points: [string], score? }]
 */
export function quickSheetHtml({ thesis = '', likes = [], dislikes = [], tone = null } = {}) {
  const sec = (kind, themes) => ({ ...newSection(kind, ''), themes });
  const tree = h('div', { class: 'fwi-sheet fwi-sheet-quick', 'data-fwi-kind': 'quick' },
    h('header', { class: 'fwi-mast' },
      h('div', { class: 'fwi-eyebrow' }, h('span', { class: 'fwi-quick-tag' }, 'Quick read'), h('span', {}, 'from the desk framework, fundamentals and broker calls')),
      h('p', { class: 'fwi-thesis', 'data-fwi-tone': tone || null }, h('span', { class: 'fwi-thesis-text' }, inlineNodes(inlineSegments(thesis).segments, null)))),
    h('div', { class: 'fwi-cols' },
      boxNode('like', sec('like', likes), null, { empty: 'Nothing clearly stands out on the framework or the numbers yet.' }),
      boxNode('dislike', sec('dislike', dislikes), null, { empty: 'No clear red flags on the framework or the numbers.' })));
  return toHtml(tree);
}

// ---- Mounting ----------------------------------------------------------------------------------

const reduceMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

function enter(sheet) {
  if (reduceMotion() || typeof sheet.animate !== 'function') return;
  const parts = [sheet.querySelector('.fwi-mast'), ...sheet.querySelectorAll('.fwi-cols > .fwi-box')].filter(Boolean);
  parts.forEach((el, i) => {
    try { el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 45, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }); } catch { /* cosmetic */ }
  });
}

/**
 * Draw a 5-Minute Idea report into `out`. Returns 'sheet' when it was drawn as the one-pager,
 * 'fallback' when it went through the shared research renderer (a report this module cannot read).
 *   streaming : the text is a stream in progress — partial tags are held back and the boxes show
 *               a quiet placeholder until their section arrives
 *   resolve   : ({ name, date }) => { href, title } | null — which cited sources can be opened
 */
export function renderIdeaReport(out, text, { streaming = false, resolve = null } = {}) {
  if (!out) return 'fallback';
  let src = String(text || '');
  if (streaming) src = src.replace(/\[(?:Dashboard|KPI|Filing|Web):[^\]\n]*$/i, '').replace(/\[[BGFW][A-Za-z ]{0,17}(?:\s*[:\-–][^\]\n]*)?$/, '');
  const parsed = parseIdeaReport(src);
  // While a report streams in, draw the one-pager as soon as it looks like one (a verdict, or the
  // first few hundred characters) so the layout does not jump from prose to boxes mid-read.
  const early = streaming && !parsed.ok && (!!parsed.verdict || src.trim().length < 600);
  if (parsed.ok || early) {
    const tree = buildReportSheet(parsed, { streaming, resolve });
    let sheet = out.firstElementChild;
    const fresh = !(sheet && sheet.classList.contains('fwi-sheet') && out.childNodes.length === 1);
    if (fresh) { out.replaceChildren(toDom(tree)); sheet = out.firstElementChild; }
    else patch(sheet, tree.children);
    sheet.setAttribute('aria-busy', streaming ? 'true' : 'false');
    if (fresh && !streaming) enter(sheet);
    return 'sheet';
  }
  // Not a one-pager: the shared research renderer, exactly as before.
  let legacy = out.firstElementChild;
  if (!(legacy && legacy.classList.contains('fwi-legacy') && out.childNodes.length === 1)) {
    legacy = document.createElement('div');
    legacy.className = 'fwi-legacy';
    out.replaceChildren(legacy);
  }
  try { renderResearchAnswer(legacy, src, { cite: null, streaming }); } catch { legacy.textContent = src; }
  return 'fallback';
}
