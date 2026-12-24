// ui/framework-idea-report.js — the "Full 5-minute idea · AI" block in the Framework popup's
// 5-Minute Idea panel. GLOW-OWNED. Reading, saving and generating live in data/framework-idea.js.
//
// What a reader sees, in order of what the desk holds:
//   · a saved copy exists        → the report, painted at once, with the date it was generated.
//                                   No Generate button — a quiet two-step "Regenerate" is the only
//                                   way to spend another model call on it.
//   · somebody is writing it now → "being written" and the report appears when it lands.
//   · none exists                → "Generate report →", and the result is saved for everyone.
//   · the desk's copy could not be checked → said in those words, with "Check again"; generating
//                                   is offered only as "Generate anyway", never as the default.
// The block opens on "Looking for a saved copy…" rather than on a button, so a reader cannot press
// Generate in the moment before the shared read answers.

import { escapeHtml } from '../core/dom.js';
import { renderIdeaReport } from './framework-idea-view.js';
import { readIdea, readLocal, writeLocal, reconcile, generateIdea, inflightFor, saveIdea, normTicker, shareable } from '../data/framework-idea.js';

const NOTE = 'A detailed read of this company’s con-calls, broker notes, exchange filings, news and the numbers — what we like, what we don’t, and what to watch.';
const POLL_MS = 8000;

/** The block's markup. A company with no NSE symbol gets the quick read only — the writer needs one. */
export function reportBlockHtml(company) {
  if (!company?.ticker) return '';
  return `<div class="fwd-report" data-fwd-report data-state="checking">
      <div class="fwd-report-head">
        <div><div class="fwd-sh">Full 5-minute idea <span class="fwd-ai-tag">AI</span></div>
          <p class="fwd-idea-note">${escapeHtml(NOTE)}</p></div>
        <div class="fwd-report-actions" data-fwd-actions></div>
      </div>
      <p class="fwd-report-status" data-report-tone="busy" data-fwd-status role="status" aria-live="polite">Looking for a saved copy…</p>
      <div class="fwd-report-out" data-fwd-report-out></div>
      <div class="fwd-report-load" data-fwd-load hidden aria-hidden="true">
        <span class="fwd-report-spin" aria-hidden="true"></span>
        <p class="fwd-report-load-cap" data-fwd-load-cap>Writing the report…</p>
      </div>
    </div>`;
}

const dateOf = (at) => {
  if (!Number.isFinite(at)) return 'earlier';
  try { return new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }); }
  catch { return 'earlier'; }
};
const agoOf = (iso) => {
  const ms = Date.now() - Date.parse(iso || '');
  if (!Number.isFinite(ms) || ms < 60_000) return 'just now';
  const m = Math.round(ms / 60_000);
  return `${m} min ago`;
};
const REASONS = {
  network: 'no connection',
  busy: 'the store is busy',
  'rate-limit': 'the store is busy',
  'framework-idea-unavailable': 'the shared store didn’t answer',
  'HTTP 503': 'the shared store didn’t answer',
  'unexpected answer': 'it sent an unexpected answer',
  origin: 'the store refused this page’s address',
  'too-large': 'the report is larger than the store accepts',
  'no-store': 'this deployment has no shared store',
  symbol: 'this symbol can’t be shared',
  stale: 'someone on the desk saved a newer report',
};
const reasonOf = (r) => REASONS[r] || (r ? String(r) : 'unknown reason');

// Draw a report as the 5-Minute Idea one-pager (ui/framework-idea-view.js — it falls back to Ask
// Research's DOM renderer for a report it cannot parse; never innerHTML, this is model-produced text).
// The popup passes its own renderReport (which also resolves the report's source links); this is the
// same call without them, for a caller that passes none.
function defaultRender(out, text, streaming) {
  try { renderIdeaReport(out, text, { streaming: !!streaming }); }
  catch { if (out) out.textContent = String(text || ''); }
}

export function wireIdeaReport(root, company, { render = defaultRender } = {}) {
  const block = root.querySelector('[data-fwd-report]');
  if (!block || !company?.ticker) return;
  const actions = block.querySelector('[data-fwd-actions]');
  const status = block.querySelector('[data-fwd-status]');
  const out = block.querySelector('[data-fwd-report-out]');
  const loadEl = block.querySelector('[data-fwd-load]');
  const loadCap = block.querySelector('[data-fwd-load-cap]');
  const quick = root.querySelector('[data-fwd-quick]');
  if (!actions || !status || !out) return;
  // The frosted "thinking" overlay (#22): shown only while the report is being prepared and NO text
  // is on screen yet (checking / starting / waiting / writing-before-first-chunk). The moment the
  // model's text begins streaming it is hidden so the reader watches the report appear, and it is
  // never shown over a finished report, an idle Generate button or an error. The generation itself
  // is owned by data/framework-idea.js and finishes even if this popup closes — the overlay reassures
  // the reader of that; it does not gate the work.
  const loading = (on, cap) => {
    if (!loadEl) return;
    if (on && cap != null && loadCap) loadCap.textContent = cap;
    loadEl.hidden = !on;
  };
  const ticker = normTicker(company.ticker);
  const alive = () => block.isConnected;
  let shown = null;
  let base = null;   // the server date of the shared copy on screen — what a regeneration replaces
  let poll = null;
  let staleReloads = 0;   // a refused (stale) re-save re-reads the desk's newer copy — once, never a loop
  let unsubscribe = null;

  const state = (s) => { block.dataset.state = s; };
  const say = (tone, text) => { status.dataset.reportTone = tone; status.textContent = text; };
  // Streamed text paints at most once a frame. Every chunk re-reads the whole report so far, and
  // one network read can carry many chunks: painting each would queue layout behind layout while
  // the reader is scrolling. A final paint cancels a pending frame so it can never be overtaken.
  let streamFrame = 0, streamText = '';
  const endStream = () => { if (streamFrame) cancelAnimationFrame(streamFrame); streamFrame = 0; };
  const show = (text, streaming = false) => {
    loading(false);   // text is on screen now — never blur a report the reader can read
    if (streaming) {
      shown = null;
      streamText = text;
      if (!streamFrame) {
        streamFrame = requestAnimationFrame(() => {
          streamFrame = 0;
          if (!alive()) return;
          render(out, streamText, true);
          if (quick) quick.hidden = true;
        });
      }
      return;
    }
    endStream();
    if (text === shown) return;
    shown = text;
    render(out, text, false);
    if (quick) quick.hidden = true;
  };
  // F3 (client call, Dec 2026): "remove all the placeholders… when we click generate report, run the
  // report — why show the placeholder". The rule-based quick read is NOT shown before a report exists;
  // it is offered only as a fallback (`reveal`) when no report can be written: the writer is switched
  // off for this deployment, or a generation failed.
  const unshow = (reveal = false) => { endStream(); loading(false); shown = null; out.replaceChildren(); if (quick) quick.hidden = !reveal; };
  const setButtons = (...list) => actions.replaceChildren(...list.filter(Boolean));
  const button = (label, cls, attrs, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    for (const [k, v] of Object.entries(attrs || {})) b.setAttribute(k, v);
    if (onClick) b.addEventListener('click', onClick);
    return b;
  };
  const stopPoll = () => { if (poll) { clearTimeout(poll); poll = null; } };

  const generateButton = (label = 'Generate report →', primary = true, force = false) =>
    button(label, primary ? 'fwd-run' : 'fwd-regen', { 'data-fwd-run': '' }, () => start({ force }));
  const busyButton = (label) => button(label, 'fwd-run fwd-run-busy', { disabled: '', 'aria-disabled': 'true' });
  const recheckButton = () => button('Check again', 'fwd-run', { 'data-fwd-recheck': '' }, () => load());
  // G12 — download the report as a Glow-branded PDF through the browser's own print-to-PDF. No bundler
  // and no jsPDF (hard rule 2): a dedicated #fwi-print node carries a branded header, a clone of the
  // rendered report and a footer; the @media print block hides everything else, and the document is
  // forced light (hard rule 5 — printing stays light). afterprint tears it down and restores the theme.
  const printReport = () => {
    const sheet = out.querySelector('.fwi-sheet');
    if (!sheet) return;
    const prevTheme = document.documentElement.getAttribute('data-theme');
    const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
    const idLine = [company.ticker, company.sector].filter(Boolean).join(' · ');
    const root = document.createElement('div');
    root.id = 'fwi-print';
    root.setAttribute('role', 'document');
    const head = document.createElement('header');
    head.className = 'fwi-print-head';
    head.innerHTML = '<img class="fwi-print-logo" src="/assets/brand/glow-ventures-wordmark.svg" alt="Glow Ventures" /><div class="fwi-print-id"><h1></h1><p></p></div>';
    head.querySelector('h1').textContent = company.name || company.ticker || '';
    head.querySelector('p').textContent = `${idLine ? idLine + ' · ' : ''}5-Minute Idea${base ? ` · generated ${dateOf(Date.parse(base))}` : ''}`;
    root.appendChild(head);
    root.appendChild(sheet.cloneNode(true));
    // G4: the sector-KPI table drawn beside the report goes into the PDF too, when it holds a table.
    const kpis = out.closest('.fwd-idea')?.querySelector('[data-fwd-kpis]');
    if (kpis?.querySelector('table')) root.appendChild(kpis.cloneNode(true));
    // What management said on the latest call, from the company's own filed transcript (public, unlike the
    // paid copy, which stays on screen only).
    const call = out.closest('.fwd-idea')?.querySelector('[data-fwd-call][data-state="ready"]');
    if (call) root.appendChild(call.cloneNode(true));
    // The broker table ("What the Street says") goes into the PDF too, once its reports have loaded
    // (17 Dec 2026: the desk printed Astra's idea for a client and the brokers were missing). It is
    // the same table as on screen, every row of it; sources still close the document.
    const street = out.closest('.fwd-idea')?.querySelector('.fwd-street');
    if (street?.querySelector('table')) root.appendChild(street.cloneNode(true));
    // Sources last, in the PDF as on screen (the drill moves the list to the end of the view).
    const sources = out.closest('.fwd-idea')?.querySelector('[data-fwd-sources-end] .fwi-sources') || null;
    if (sources) root.appendChild(sources.cloneNode(true));
    const foot = document.createElement('p');
    foot.className = 'fwi-print-foot';
    foot.textContent = `Glow Central Research · 5-Minute Idea · printed ${today}. Figures are reproduced from the dashboard’s own sources; this is research for the desk, not investment advice.`;
    root.appendChild(foot);
    document.body.appendChild(root);
    document.documentElement.setAttribute('data-theme', 'light');
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      root.remove();
      if (prevTheme) document.documentElement.setAttribute('data-theme', prevTheme);
      else document.documentElement.removeAttribute('data-theme');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => { try { window.print(); } catch { cleanup(); } }, 50);
    setTimeout(cleanup, 60000);   // a browser that never fires afterprint still tidies up
  };
  const pdfButton = () => button('Save as PDF', 'fwd-regen fwd-pdf', { 'data-fwd-pdf': '', title: 'Download this report as a Glow-branded PDF — your browser’s print dialog opens; choose “Save as PDF”.' }, printReport);
  // Prominent (the desk asked for it to be easy to find) and deliberate by construction: the first
  // press only asks "Replace for everyone?", the second within four seconds runs.
  const regenerateButton = () => {
    let armed = null;
    const IDLE = 'Regenerate', ASK = 'Replace for everyone?';
    const b = button('', 'fwd-run fwd-run-regen', {
      'data-fwd-regen': '',
      title: 'Runs a new AI report (a paid model call) and replaces the saved copy for everyone on the desk',
    }, () => {
      if (armed) { clearTimeout(armed); armed = null; start(); return; }
      label.textContent = ASK;
      b.dataset.armed = 'true';
      armed = setTimeout(() => { armed = null; if (b.isConnected) { label.textContent = IDLE; delete b.dataset.armed; } }, 4000);
    });
    const icon = document.createElement('span');
    icon.className = 'fwd-run-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '↻';
    const label = document.createElement('span');
    label.textContent = IDLE;
    b.replaceChildren(icon, label);
    return b;
  };
  const saveButton = () => button('Save for the desk', 'fwd-regen', { 'data-fwd-save': '' }, async (e) => {
    const local = readLocal(ticker);
    if (!local) return;
    e.currentTarget.disabled = true;
    say('busy', 'Saving it for the desk…');
    const res = await saveIdea(ticker, local, { mode: 'set', expect: local.base ?? null });
    if (!alive()) return;
    if (res.reason === 'stale' && staleReloads++ < 1) { load(); return; }   // the desk has a newer copy
    if (res.ok) {
      const at = Date.parse(res.generatedAt || '') || local.at;
      writeLocal(ticker, { text: local.text, at, model: local.model });
      state('saved'); say('ok', `Saved for everyone · generated ${dateOf(at)}`); setButtons(pdfButton(), regenerateButton());
    } else {
      say('warn', `Still couldn’t save it for the desk (${reasonOf(res.reason)}). It’s kept on this device.`);
      if (e.currentTarget?.isConnected) e.currentTarget.disabled = false;
    }
  });

  // ---- presenting what the desk holds -----------------------------------------------------------
  const present = (local, read) => {
    stopPoll();
    const { show: copy, sync } = reconcile(ticker, local, read);
    base = copy && (copy.from === 'store' || copy.from === 'archive') ? copy.generatedAt : null;
    if (copy) {
      show(copy.text);
      state('saved');
      const when = dateOf(copy.at);
      if (copy.from === 'store') say('ok', `Saved copy · generated ${when} · shared with the desk`);
      else if (copy.from === 'archive') say('ok', `Saved copy · generated ${when} · from the desk’s archive${read.live === 'unreadable' ? ' (the live store didn’t answer)' : ''}`);
      else if (sync) {
        say('busy', `This device’s copy · generated ${when} · sharing it with the desk…`);
        sync.promise.then((res) => {
          if (!alive() || shown !== copy.text) return;
          // Somebody saved a newer report meanwhile: show theirs rather than offer ours over it.
          if (res.reason === 'stale' && staleReloads++ < 1) { load(); return; }
          if (res.ok) say('ok', `Saved copy · generated ${dateOf(Date.parse(res.generatedAt || '') || copy.at)} · now shared with the desk`);
          else { say('warn', `This device’s copy · generated ${when} — couldn’t share it with the desk yet (${reasonOf(res.reason)}).`); setButtons(saveButton(), regenerateButton()); }
        });
      } else if (read.status === 'no-store') say('info', `This device’s copy · generated ${when} · ${read.reason === 'symbol' ? 'this symbol can’t be shared' : 'this deployment has no shared store'}`);
      else say('warn', `This device’s copy · generated ${when} — couldn’t check the desk’s copy just now (${reasonOf(read.reason)}).`);
      setButtons(pdfButton(), regenerateButton());
      return;
    }
    unshow();
    if (read.status === 'none' && read.generating) return waitFor(read.generating.since);
    if (read.status === 'none') {
      state('none');
      say('info', 'No report yet for this company. Generate reads its con-calls, broker notes, filings and news, and saves the report for everyone on the desk.');
      setButtons(generateButton());
      return;
    }
    if (read.status === 'no-store') {
      state('none');
      say('info', read.reason === 'symbol'
        ? 'This symbol can’t be shared, so a report written here stays on this device.'
        : 'This deployment has no shared report store, so a report written here stays on this device.');
      setButtons(generateButton());
      return;
    }
    // A failed read is NOT "no report" — one may well exist. Checking again is the default action.
    state('unreadable');
    say('warn', `Couldn’t check for a saved copy just now (${reasonOf(read.reason)}) — one may already exist.`);
    setButtons(recheckButton(), generateButton('Generate anyway', false));
  };

  const waitFor = (since) => {
    state('waiting');
    say('busy', `Someone on the desk is writing this report now (started ${agoOf(since)}) — it will appear here when it’s ready.`);
    if (!shown) loading(true, 'Someone on the desk is writing this report…');   // don't blur an older copy already on screen
    setButtons(generateButton('Generate anyway', false, true));
    poll = setTimeout(async () => {
      poll = null;
      if (!alive()) return;
      const job = inflightFor(ticker);
      if (job) { attach(job); return; }
      const read = await readIdea(ticker);
      if (!alive() || inflightFor(ticker)) return;
      if (read.status === 'none' && read.generating) waitFor(read.generating.since);
      else present(readLocal(ticker), read);
    }, POLL_MS);
  };

  // ---- a generation, this popup's or one already running on this page ------------------------
  const attach = (job) => {
    stopPoll();
    if (unsubscribe) unsubscribe();
    let last = null;
    const before = readLocal(ticker);   // the saved copy a failed regeneration falls back to
    const paint = (j) => {
      if (!alive()) { if (unsubscribe) unsubscribe(); unsubscribe = null; return; }
      const changed = j.status !== last;
      last = j.status;
      if (j.status === 'starting') {
        if (!shown) loading(true, 'Starting the report…');
        if (changed) { state('writing'); say('busy', 'Starting the report…'); setButtons(busyButton('Starting…')); }
        return;
      }
      if (j.status === 'busy') {
        // Another reader pressed Generate first: nothing was spent here — wait for their report.
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        if (before) show(before.text); else unshow();
        waitFor(j.since);
        return;
      }
      if (j.status === 'writing') {
        if (j.text) show(j.text, true);
        else if (!shown) loading(true, j.stage === 'reading' ? 'Reading first: con-calls, presentation, annual report and news. About 5 minutes the first time for a company, seconds after that.' : 'Writing the report — saved for the desk even if you close this.');
        if (changed) {
          state('writing');
          say('busy', 'Writing the full report — usually 3 to 5 minutes. It’s saved for everyone when it finishes, even if you close this.');
          setButtons(busyButton('Writing…'));
        }
        return;
      }
      if (unsubscribe && j.status !== 'saving') { unsubscribe(); unsubscribe = null; }
      if (j.status === 'saving') { show(j.text); say('busy', 'Saving it for the desk…'); setButtons(busyButton('Saving…')); return; }
      if (j.status === 'saved') { show(j.text); state('saved'); say('ok', `Saved for everyone · generated ${dateOf(j.generatedAt)}`); setButtons(pdfButton(), regenerateButton()); return; }
      if (j.status === 'unsaved') {
        show(j.text); state('unsaved');
        say('warn', `Written, but not saved for the desk yet (${reasonOf(j.saved?.reason)}). It’s kept on this device and will be offered to the desk the next time it’s opened.`);
        setButtons(pdfButton(), saveButton(), regenerateButton());
        return;
      }
      if (j.status === 'unconfigured') {
        if (before) { show(before.text); state('saved'); say('info', 'The AI report writer isn’t switched on for this deployment — the saved copy below stands.'); setButtons(); return; }
        unshow(true); state('off'); say('info', 'The AI report writer isn’t switched on for this deployment yet — the quick read below stands.'); setButtons();
        return;
      }
      const why = j.result?.message ? ` (${j.result.message})` : '';
      if (before) {
        show(before.text); state('saved');
        say('warn', `Couldn’t write a new report just now${why} — the saved copy from ${dateOf(before.at)} is still here.`);
        setButtons(pdfButton(), regenerateButton());
        return;
      }
      unshow(true); state('failed');
      say('warn', `Couldn’t write the report just now${why}. The quick read below still stands.`);
      setButtons(generateButton('Try again →'));
    };
    unsubscribe = job.subscribe(paint);
    paint(job);
  };

  const start = ({ force = false } = {}) => attach(generateIdea({ ticker, name: company.name, base, force }));

  const load = async () => {
    stopPoll();
    const running = inflightFor(ticker);
    if (running) { attach(running); return; }
    const local = readLocal(ticker);
    state('checking');
    setButtons();
    if (local) { show(local.text); say('busy', `This device’s copy · generated ${dateOf(local.at)} · checking the desk’s copy…`); }
    else { say('busy', 'Looking for a saved copy…'); loading(true, 'Looking for a saved copy…'); }
    const read = await readIdea(ticker);
    if (!alive()) return;
    const meanwhile = inflightFor(ticker);
    if (meanwhile) { attach(meanwhile); return; }
    present(readLocal(ticker), read);
  };

  if (!shareable(ticker)) { present(readLocal(ticker), { status: 'no-store', reason: 'symbol' }); return; }
  load();
}
