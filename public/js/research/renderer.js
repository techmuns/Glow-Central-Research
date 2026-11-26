// research/renderer.js — a small safe renderer for model prose.
// Model text never reaches innerHTML. The supported markdown subset is deliberately restrained:
// headings, paragraphs, callouts, bullets, numbering, bold, emphasis, code and valid pipe tables.

import { el, empty } from '../core/dom.js';

// A CITATION IS A LINK INTO THE DASHBOARD. The model cites `[Dashboard: Page name]`; `cite(name)`
// (supplied by the tab, which knows the source registry and the companies the answer is about)
// returns `{ href, title, label }` for a page it recognises, and the citation renders as an anchor
// into that tab — deep-linked to the company where the tab can seed its search. An unrecognised
// name stays as the model wrote it: a link that went nowhere would be worse than none.
const CITATION = /^\[Dashboard:\s*([^\]\n]+?)\s*\]$/;
const INLINE = /(\[Dashboard:\s*[^\]\n]+\]|\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
const INLINE_WITH_KPI = /(\[KPI:\s*[^\]\n]+\]|\[Dashboard:\s*[^\]\n]+\]|\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;

// THE 5-MINUTE IDEA FORMAT. The Framework drill's AI report (ui/framework-drill.js) asks the model for
// one fixed shape: a `VERDICT: <Buy|Watch|Avoid> — <reason>` line, "What we like" / "What we don't
// like" bullets that open with a **bold label** and end in a `[KPI: …]` tag, a Key financials table and
// What to watch. With `format: 'idea'` — or data-answer-format="idea" on the container — the same words
// render as a one-pager: the verdict as a toned badge, each [KPI: …] as a chip, each "**label** — text"
// bullet as a title over its body, and each heading's content wrapped in a <section data-section> so
// the drill's stylesheet can lay the sections out side by side. Presentation only: every word the model
// wrote stays on the page, nothing is inferred, and every node is still built with the DOM. Off by
// default, so Ask Research's answers render exactly as before.
const VERDICT_LINE = /^\**\s*VERDICT\s*\**\s*:\s*\**\s*([\s\S]*)$/i;

function verdictParts(rest) {
  const text = String(rest || '').trim();
  const sep = text.search(/\s*(?:\u2014|\u2013|\s-\s|:)/);
  let call;
  let reason;
  if (sep > 0 && sep <= 40) {
    call = text.slice(0, sep);
    reason = text.slice(sep).replace(/^\s*(?:\u2014|\u2013|-|:)\s*/, '');
  } else {
    const word = text.match(/^(\S+)\s*([\s\S]*)$/);
    call = word?.[1] || '';
    reason = word?.[2] || '';
  }
  call = call.replace(/\*+/g, '').trim();
  reason = reason.replace(/^\*\*\s*/, '');
  const tone = /^(?:strong\s+)?(?:buy|accumulate|add|outperform|overweight)\b/i.test(call) ? 'buy'
    : /^(?:avoid|sell|reduce|exit|underperform|underweight)\b/i.test(call) ? 'avoid'
      : /^(?:watch|hold|neutral|wait)\b/i.test(call) ? 'watch' : 'neutral';
  return { call, reason, tone };
}

function verdictNode(rest, cite) {
  const { call, reason, tone } = verdictParts(rest);
  const reasonNode = el('p', { class: 'research-verdict-reason' });
  appendInline(reasonNode, reason, cite, true);
  return el('div', { class: 'research-verdict', 'data-verdict': tone, role: 'note', 'aria-label': `Verdict: ${call}` }, [
    el('div', { class: 'research-verdict-call' }, [
      el('span', { class: 'research-verdict-kicker' }, 'Verdict'),
      el('span', { class: 'research-verdict-badge' }, call),
    ]),
    reasonNode,
  ]);
}

// Which of the report's sections a heading opens. "don't like" is tested before "like".
function ideaSectionOf(label) {
  const text = String(label || '').replace(/\*/g, '').toLowerCase();
  if (/(?:don.?t|do not|dis)\s*like|concern|risk|negative|bear/.test(text)) return 'dislike';
  if (/like|positive|strength|bull/.test(text)) return 'like';
  if (/financial|numbers|figures|metrics/.test(text)) return 'financials';
  if (/watch|monitor|catalyst/.test(text)) return 'watch';
  return 'other';
}

// "**Label** — body" → { title, body }. A bold run that is not followed by a separator ("**42%** growth
// in…") is part of the sentence and stays inline. While streaming, a label still being written is
// already the title, so it never flashes as raw asterisks.
function splitPoint(text, streaming) {
  if (!text.startsWith('**')) return null;
  const close = text.indexOf('**', 2);
  if (close < 0) return streaming ? { title: text.slice(2).replace(/\*+$/, ''), body: '' } : null;
  const title = text.slice(2, close).trim();
  let rest = text.slice(close + 2);
  const sep = rest.match(/^\s*(?:\u2014|\u2013|:|-(?=\s)|$)\s*/);
  if (!sep && !/:$/.test(title)) return null;
  if (sep) rest = rest.slice(sep[0].length);
  return { title: title.replace(/:$/, '').trim(), body: rest.trim() };
}

// While the idea report streams, hold back the half-written pieces that would otherwise flash in one
// form and then jump into another: a [KPI: tag before its "]", a VERDICT: label before its colon, a
// heading before its line ends ("## What we l" cannot yet say which column its section belongs in, and
// a "**What we l" paragraph has not yet closed the bold that makes it a heading),
// and a table row in progress (a table appears once its header, divider and first row are complete,
// then grows a whole row at a time — never a paragraph of pipes that turns into a table).
function holdIdeaTail(prose) {
  const lines = prose.replace(/\[(?:K(?:P(?:I(?::[^\]\n]*)?)?)?)?$/, '').split('\n');
  if (/^\s*#|^\s*\*\*[^*\n]*\*?$/.test(lines[lines.length - 1])) lines[lines.length - 1] = '';
  const first = lines.findIndex((line) => line.trim());
  if (first >= 0 && first === lines.length - 1) {
    const start = lines[first].trim().replace(/^\*+/, '').toUpperCase();
    if (start && 'VERDICT:'.startsWith(start)) lines[first] = '';
  }
  // The table still being written is the run of pipe lines at the end. Its last row is complete only
  // once the text has moved past that row's line break.
  const last = lines.length && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
  let end = last;
  while (end > 0 && lines[end - 1].trim().startsWith('|')) end -= 1;
  const block = last - end;
  if (block) {
    const complete = last < lines.length ? block : block - 1;
    lines.length = complete >= 3 ? end + complete : end;
  }
  return lines.join('\n');
}

function appendInline(parent, text, cite = null, kpi = false) {
  const source = String(text || '');
  const pattern = kpi ? INLINE_WITH_KPI : INLINE;
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    const token = match[0];
    const citation = token.match(CITATION);
    const target = citation ? cite?.(citation[1]) || null : null;
    let citationParent = parent;
    if (match.index > cursor) {
      const between = source.slice(cursor, match.index);
      const tail = target?.number ? between.match(/([^\s]{1,32})[ \t]+$/) : null;
      if (tail && (tail.index === 0 || /\s/.test(between[tail.index - 1]))) {
        parent.appendChild(document.createTextNode(between.slice(0, tail.index)));
        citationParent = el('span', { class: 'research-citation-anchor' }, `${tail[1]}\u00a0`);
        parent.appendChild(citationParent);
      } else parent.appendChild(document.createTextNode(between));
    }
    if (kpi && token.startsWith('[KPI:')) {
      const name = token.slice(5, -1).trim();
      parent.appendChild(el('span', { class: 'research-kpi', title: `The metric this point rests on: ${name}` }, [
        el('span', { class: 'research-kpi-label' }, 'KPI'), ` ${name}`,
      ]));
    } else if (citation) {
      if (target?.href) {
        citationParent.appendChild(el('a', {
          class: `research-cite${target.number ? ' research-cite-number' : ''}`,
          href: target.href, title: target.title || `Open ${citation[1]}`,
          target: /^https?:\/\//.test(target.href) ? '_blank' : null,
          rel: /^https?:\/\//.test(target.href) ? 'noopener noreferrer' : null,
          'aria-label': target.number ? `Source ${target.number}: ${target.label || citation[1]}` : null,
        }, target.number ? String(target.number) : target.label || citation[1]));
      } else {
        parent.appendChild(el('span', { class: 'research-cite research-cite-unresolved' }, citation[1]));
      }
    } else if (token.startsWith('**')) {
      const strong = el('strong', { class: 'font-bold text-slate-900' });
      appendInline(strong, token.slice(2, -2), cite, kpi);
      parent.appendChild(strong);
    } else if (token.startsWith('`')) {
      parent.appendChild(el('code', { class: 'rounded bg-slate-100 px-1 py-0.5 text-[0.92em] text-slate-700' }, token.slice(1, -1)));
    } else {
      parent.appendChild(el('em', { class: 'italic' }, token.slice(1, -1)));
    }
    cursor = match.index + token.length;
  }
  if (cursor < source.length) parent.appendChild(document.createTextNode(source.slice(cursor)));
}

function splitPipe(line) {
  const body = String(line).trim().replace(/^\|/, '').replace(/\|$/, '');
  return body.split('|').map((cell) => cell.trim());
}

function isDivider(line) {
  const cells = splitPipe(line);
  return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function renderTable(lines, start, cite) {
  if (!lines[start]?.includes('|') || !isDivider(lines[start + 1] || '')) return null;
  const headers = splitPipe(lines[start]);
  const rows = [];
  let cursor = start + 2;
  while (cursor < lines.length && lines[cursor].includes('|') && lines[cursor].trim()) {
    const cells = splitPipe(lines[cursor]);
    if (cells.length !== headers.length) return null;
    rows.push(cells);
    cursor += 1;
  }
  if (!rows.length) return null;

  const table = el('table', { class: 'min-w-full border-separate border-spacing-0 text-left text-xs' });
  const headRow = el('tr');
  for (const header of headers) {
    const th = el('th', { scope: 'col', class: 'border-b border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-600' });
    appendInline(th, header, cite);
    headRow.appendChild(th);
  }
  table.appendChild(el('thead', {}, headRow));
  const body = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    for (const cell of row) {
      const td = el('td', { class: 'border-b border-slate-100 px-3 py-2 align-top text-slate-700' });
      appendInline(td, cell, cite);
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
  table.appendChild(body);
  return {
    node: el('div', { class: 'table-scroll-surface scrollbar-thin my-4 overflow-x-auto rounded-xl border border-slate-200', tabindex: '0', role: 'region', 'aria-label': 'Answer data table' }, table),
    next: cursor,
  };
}

export function renderResearchAnswer(container, text, { cite = null, compactCitations = false, streaming = false, format = null } = {}) {
  const idea = (format || container?.dataset?.answerFormat) === 'idea';
  const output = document.createDocumentFragment();
  const references = new Map();
  const resolve = compactCitations ? (name) => {
    const target = cite?.(name);
    if (!target?.href) return null;
    if (!references.has(target.href)) references.set(target.href, { ...target, number: references.size + 1, label: target.label || name });
    return references.get(target.href);
  } : cite;
  const prose = String(text || '').replaceAll('\r\n', '\n');
  const settled = streaming ? prose.replace(/\[Dashboard:[^\]\n]*$/, '') : prose;
  const lines = (idea && streaming ? holdIdeaTail(settled) : settled).split('\n');
  let cursor = 0;
  let paragraph = [];
  // In the idea format each heading opens a <section>, and what follows it lands inside until the
  // next heading. Everywhere else `sink()` is the answer itself, exactly as before.
  let section = null;
  const sink = () => section || output;
  const openSection = (heading, label) => {
    if (!idea) { output.appendChild(heading); return; }
    section = el('section', { class: 'research-idea-section', 'data-section': ideaSectionOf(label) }, heading);
    output.appendChild(section);
  };

  const flushParagraph = () => {
    if (!paragraph.length) return;
    let copy = paragraph.join(' ');
    const verdict = idea ? copy.match(VERDICT_LINE) : null;
    if (verdict) {
      sink().appendChild(verdictNode(verdict[1], resolve));
      paragraph = [];
      return;
    }
    // Promote only an explicit bold label at the beginning of a paragraph.
    // Preserve its words and all following prose; never infer new conclusions.
    const label = copy.match(/^\*\*([^*\n]{1,160})\*\*(\s*:)?\s*/);
    if (label && (/:\s*$/.test(label[1]) || label[2] || copy.length === label[0].length)) {
      const heading = el('h3', { class: 'research-answer-heading' });
      appendInline(heading, label[1].trim() + (label[2]?.trim() || ''), resolve);
      openSection(heading, label[1]);
      copy = copy.slice(label[0].length);
    }
    const p = el('p', { class: 'research-answer-paragraph' });
    appendInline(p, copy, resolve, idea);
    if (copy) sink().appendChild(p);
    paragraph = [];
  };

  while (cursor < lines.length) {
    const line = lines[cursor];
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      cursor += 1;
      continue;
    }

    // Resolve citations in document order, including the paragraph before a table.
    const tableCandidate = lines[cursor]?.includes('|') && isDivider(lines[cursor + 1] || '');
    if (tableCandidate) flushParagraph();
    const table = tableCandidate ? renderTable(lines, cursor, resolve) : null;
    if (table) {
      flushParagraph();
      sink().appendChild(table.node);
      cursor = table.next;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      const h = el('h3', { class: 'research-answer-heading' });
      appendInline(h, heading[2], resolve);
      openSection(h, heading[2]);
      cursor += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushParagraph();
      const quote = el('blockquote', { class: 'research-answer-callout' });
      appendInline(quote, trimmed.replace(/^>\s?/, ''), resolve, idea);
      sink().appendChild(quote);
      cursor += 1;
      continue;
    }

    const bullet = trimmed.match(/^[-•*]\s+(.+)$/);
    const numbered = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = !!numbered;
      const list = el(ordered ? 'ol' : 'ul', { class: ordered ? 'research-answer-list list-decimal' : 'research-answer-list list-disc' });
      if (ordered) list.start = Number(numbered[1]);
      while (cursor < lines.length) {
        const candidate = lines[cursor].trim();
        const match = ordered ? candidate.match(/^(\d+)[.)]\s+(.+)$/) : candidate.match(/^[-•*]\s+(.+)$/);
        if (!match) break;
        const li = el('li');
        const item = ordered ? match[2] : match[1];
        const point = idea ? splitPoint(item, streaming) : null;
        if (point) {
          li.className = 'research-point';
          const title = el('span', { class: 'research-point-title' });
          appendInline(title, point.title, resolve, true);
          li.appendChild(title);
          if (point.body) {
            const body = el('span', { class: 'research-point-body' });
            appendInline(body, point.body, resolve, true);
            li.appendChild(body);
          }
        } else appendInline(li, item, resolve, idea);
        if (ordered) li.value = Number(match[1]);
        list.appendChild(li);
        cursor += 1;
      }
      sink().appendChild(list);
      continue;
    }

    paragraph.push(trimmed);
    cursor += 1;
  }
  flushParagraph();
  if (references.size) {
    const sources = el('nav', { class: 'research-answer-references', 'aria-label': 'Sources cited in this answer' });
    sources.appendChild(el('span', {}, 'Cited sources'));
    for (const reference of references.values()) sources.appendChild(el('a', {
      href: reference.href, title: reference.title,
      target: /^https?:\/\//.test(reference.href) ? '_blank' : null,
      rel: /^https?:\/\//.test(reference.href) ? 'noopener noreferrer' : null,
    }, `${reference.number}. ${reference.label}`));
    output.appendChild(sources);
  }
  // Keep completed paragraphs and their citation links mounted as later tokens
  // arrive. Selecting text or focusing a citation should survive the next chunk.
  const children = [...output.childNodes];
  children.forEach((node, index) => {
    const existing = container.childNodes[index];
    if (existing?.isEqualNode(node)) return;
    if (existing) existing.replaceWith(node);
    else container.appendChild(node);
  });
  while (container.childNodes.length > children.length) container.lastChild.remove();
}

export function renderResearchSources(container, { dashboard = [], web = [] } = {}) {
  empty(container);
  if (!dashboard.length && !web.length) return;

  const label = el('span', { class: 'mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400' }, 'Sources');
  container.appendChild(label);
  for (const item of dashboard) {
    const chip = el('a', {
      class: 'research-source-chip',
      href: item.route || '#',
      title: `Open ${item.tab || item.id}`,
    }, item.tab || item.id);
    container.appendChild(chip);
  }
  for (const item of web) {
    let url;
    try {
      url = new URL(item.url);
      if (!['http:', 'https:'].includes(url.protocol)) continue;
    } catch {
      continue;
    }
    const link = el('a', {
      class: 'research-source-chip research-source-chip-web',
      href: url.href,
      target: '_blank',
      rel: 'noopener noreferrer',
      title: item.title || url.hostname,
    }, item.title || url.hostname);
    container.appendChild(link);
  }
}
