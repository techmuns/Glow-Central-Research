// public/js/data/management-guidance.js — the "Management guidance" part of Screener's own AI con-call
// summary, read out of a summary the private collector already saved. Pure: no fetch, no DOM. GLOW-OWNED.
//
// Client call, Dec 2026 (Pratik): "In AI summary, there is one specific section on management guidance
// … two parts to this guidance. One is quantitative guidance and the other one is qualitative guidance
// … If there is no guidance just mention no guidance given … you can just copy that part from Screener
// summary … you don't have to recreate".
//
// So every line here is Screener's own wording, copied and never rewritten. It is paid content: it is
// shown on screen to a signed-in, authorised reader only (ui/management-guidance.js) and is never put
// into the AI report text, the shared idea store, the committed archive or the PDF. A saved summary's
// blocks are flat — `heading`, `paragraph`, `list`, `table`, `quote` — with no heading levels, so the
// section is found by its heading's words and ends at the next heading that is not one of its parts.

import { summaryIdsForRow } from './concall-summaries-shared.js';

// The section's own heading. "Guidance" first; an "Outlook" heading only where no heading says guidance.
const GUIDANCE_HEAD = /\bguidance\b/i;
const OUTLOOK_HEAD = /\boutlook\b/i;
// Its two parts, as headings inside it or as a "Quantitative:" lead on a line.
const QUANT = /^\s*(?:quantitative|numerical|numeric|financial)\b/i;
const QUAL = /^\s*(?:qualitative|non[-\s]?financial|strategic)\b/i;
// A bare part heading ("Quantitative", "Qualitative guidance:"). "Financial" or "Strategic" alone is NOT
// one — "Financial performance" is the next section — so those count only beside the word guidance.
const PART_HEAD = /^\s*(?:quantitative|qualitative|numerical|numeric|non[-\s]?financial)(?:\s+(?:guidance|outlook|targets?))?\s*:?\s*$/i;
const LEAD = /^\s*(quantitative|numerical|numeric|qualitative|non[-\s]?financial|strategic)(?:\s+guidance)?\s*[:\-–—]\s*/i;
// The summary's own statement that nothing was guided.
export const NO_GUIDANCE = /\bno\s+(?:specific\s+|explicit\s+|formal\s+|quantitative\s+|qualitative\s+|numerical\s+|numeric\s+|financial\s+)*guidance\b|\b(?:did\s+not|didn'?t|does\s+not|has\s+not|have\s+not)\s+(?:provide|give|share|offer|issue)d?\s+(?:any\s+)?(?:specific\s+|explicit\s+|formal\s+)?guidance\b|\bguidance\s+(?:was\s+|is\s+)?not\s+(?:provided|given|shared)\b|\brefrained\s+from\s+(?:giving|providing)\s+(?:any\s+)?guidance\b/i;

// Each item a reader sees: { kind: 'text'|'list'|'table', text?, items?, rows? }, verbatim.
function itemOf(block, strip = false) {
  if (block.type === 'list') return { kind: 'list', ordered: block.ordered === true, items: block.items.slice() };
  if (block.type === 'table') return { kind: 'table', rows: block.rows.map((r) => r.slice()) };
  const text = strip ? String(block.text).replace(LEAD, '') : String(block.text);
  return { kind: 'text', text };
}

/**
 * The guidance section of a saved summary body ({ title, blocks }).
 * Returns { found, heading, quantitative: [item], qualitative: [item], general: [item], noneGiven }.
 * `found: false` means the summary has no guidance section at all. `noneGiven` is true where the
 * section (or its absence) says no guidance was given — never inferred from an empty part alone.
 */
export function guidanceFromSummary(body) {
  const blocks = Array.isArray(body?.blocks) ? body.blocks : [];
  const empty = { found: false, heading: null, quantitative: [], qualitative: [], general: [], noneGiven: false };
  let start = blocks.findIndex((b) => b?.type === 'heading' && GUIDANCE_HEAD.test(b.text) && !PART_HEAD.test(b.text));
  if (start < 0) start = blocks.findIndex((b) => b?.type === 'heading' && GUIDANCE_HEAD.test(b.text));
  if (start < 0) start = blocks.findIndex((b) => b?.type === 'heading' && OUTLOOK_HEAD.test(b.text));
  if (start < 0) return empty;
  const out = { ...empty, found: true, heading: String(blocks[start].text), quantitative: [], qualitative: [], general: [] };
  let part = QUANT.test(out.heading) ? 'quantitative' : QUAL.test(out.heading) ? 'qualitative' : 'general';
  for (let i = start + 1; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b) continue;
    if (b.type === 'heading') {
      // A heading inside the section names one of its parts; any other heading ends it.
      if (PART_HEAD.test(b.text) || (GUIDANCE_HEAD.test(b.text) && (QUANT.test(b.text) || QUAL.test(b.text)))) {
        part = QUANT.test(b.text) ? 'quantitative' : 'qualitative';
        continue;
      }
      break;
    }
    if ((b.type === 'paragraph' || b.type === 'quote') && LEAD.test(b.text)) {
      const lead = b.text.match(LEAD)[1];
      out[/^(?:quantitative|numerical|numeric)$/i.test(lead) ? 'quantitative' : 'qualitative'].push(itemOf(b, true));
      continue;
    }
    if (b.type === 'list' && b.items.every((t) => LEAD.test(t))) {
      for (const t of b.items) {
        const lead = t.match(LEAD)[1];
        out[/^(?:quantitative|numerical|numeric)$/i.test(lead) ? 'quantitative' : 'qualitative'].push({ kind: 'text', text: t.replace(LEAD, '') });
      }
      continue;
    }
    out[part].push(itemOf(b));
  }
  const all = [...out.quantitative, ...out.qualitative, ...out.general];
  // Each line on its own: a list entry, a table row, a paragraph. A list holding "No quantitative guidance
  // given" beside a real outlook is guidance, so every line has to deny it, not just one of them.
  const lines = (it) => (it.text != null ? [it.text] : it.items ? [...it.items] : (it.rows || []).map((r) => r.join(' '))).map((x) => String(x || '').trim()).filter(Boolean);
  const each = all.flatMap(lines);
  // "No guidance given" only where every line of the section is that statement (or it is empty).
  out.noneGiven = !each.length || each.every((l) => NO_GUIDANCE.test(l));
  return out;
}

const dayOf = (r) => String(r?.date || r?.when || '').slice(0, 10);

/**
 * The company's con-call rows that carry a Screener summary link, newest call first:
 * [{ date, ids: [summaryId] }]. Rows of one call date are merged (a transcript and a recording
 * note are versions of one call).
 */
export function guidanceCandidates(ticker, rows = []) {
  const t = String(ticker || '').toUpperCase();
  if (!t) return [];
  const byDay = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (String(r?.ticker || '').toUpperCase() !== t) continue;
    const ids = summaryIdsForRow(r);
    const day = dayOf(r);
    if (!ids.length || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const held = byDay.get(day) || new Set();
    for (const id of ids) held.add(id);
    byDay.set(day, held);
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).map(([date, ids]) => ({ date, ids: [...ids] }));
}

/**
 * Pick what to show from the newest calls' read records: the newest call with a saved summary, plus
 * the newer calls whose summary is not saved yet (so the reader is told a newer call exists).
 * `records` is a Map or object id -> record ({ status, body, url, ... }).
 */
export function pickGuidance(candidates, records) {
  const get = (id) => (records instanceof Map ? records.get(id) : records?.[id]) || null;
  const newerPending = [];
  for (const c of candidates) {
    const ready = c.ids.map(get).filter((r) => r?.status === 'ready' && r.body);
    if (!ready.length) { newerPending.push(c.date); continue; }
    // A call with two saved versions (transcript and recording): the one whose guidance section is found.
    const read = ready.map((r) => ({ record: r, guidance: guidanceFromSummary(r.body) }));
    const best = read.find((x) => x.guidance.found && !x.guidance.noneGiven) || read.find((x) => x.guidance.found) || read[0];
    return { date: c.date, record: best.record, guidance: best.guidance, newerPending };
  }
  return { date: null, record: null, guidance: null, newerPending };
}
