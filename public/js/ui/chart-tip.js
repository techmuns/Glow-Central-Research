// GLOW-OWNED (founder, 10 Dec 2026: "chart hovers should be super attractive"): ONE floating tooltip for
// every chart mark in the theme Report. A mark carries `data-tip`, a small JSON payload:
//   { t: title, rows: [[color, label, value], …], f: footnote }
// The value leads and the label follows; each row is keyed by a short line in the series colour. Every
// string is put in with textContent — labels are captured data, never markup. Keyboard focus shows the same
// tooltip as hover, and a hovered mark lifts while its neighbours dim (CSS: .tr-hot / .has-hot).
// Tooltips add, they never gate: every value is also on the chart face, in its legend or its table view.

let tip = null;
let hot = null;
// Only a design-token or hex colour reaches the style attribute.
const COLOR = /^(?:var\(--tr-[a-z0-9-]+\)|#[0-9a-f]{3,8})$/i;

function el() {
  if (tip && document.body.contains(tip)) return tip;
  tip = document.createElement('div');
  tip.className = 'tr-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  return tip;
}

function fill(node, payload) {
  node.replaceChildren();
  if (payload.t) { const h = document.createElement('p'); h.className = 'tr-tip-t'; h.textContent = String(payload.t); node.appendChild(h); }
  const rows = Array.isArray(payload.rows) ? payload.rows.slice(0, 14) : [];
  if (rows.length) {
    const list = document.createElement('div'); list.className = 'tr-tip-rows';
    for (const [color, label, value, strong] of rows) {
      const r = document.createElement('div'); r.className = `tr-tip-row${strong ? ' is-total' : ''}`;
      const key = document.createElement('i'); key.className = 'tr-tip-key';
      if (color && COLOR.test(String(color))) key.style.background = String(color); else key.classList.add('is-blank');
      const v = document.createElement('b'); v.textContent = String(value ?? '');
      const l = document.createElement('span'); l.textContent = String(label ?? '');
      r.append(key, v, l); list.appendChild(r);
    }
    node.appendChild(list);
  }
  if (payload.f) { const f = document.createElement('p'); f.className = 'tr-tip-f'; f.textContent = String(payload.f); node.appendChild(f); }
}

function place(node, x, y) {
  const pad = 14, w = node.offsetWidth, h = node.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
  let left = x + pad, top = y + pad;
  if (left + w > vw - 8) left = Math.max(8, x - pad - w);
  if (top + h > vh - 8) top = Math.max(8, y - pad - h);
  node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function show(mark, x, y) {
  let payload;
  try { payload = JSON.parse(mark.getAttribute('data-tip') || 'null'); } catch { payload = null; }
  if (!payload) return;
  const node = el();
  if (hot !== mark) {
    fill(node, payload);
    hot?.classList.remove('tr-hot'); hot?.closest('.tr-chart')?.classList.remove('has-hot');
    hot = mark; mark.classList.add('tr-hot'); mark.closest('.tr-chart')?.classList.add('has-hot');
  }
  node.hidden = false;
  place(node, x, y);
  node.classList.add('is-on');
}

export function hideChartTip() {
  if (tip) { tip.classList.remove('is-on'); tip.hidden = true; }
  hot?.classList.remove('tr-hot'); hot?.closest('.tr-chart')?.classList.remove('has-hot'); hot = null;
}

/** Wire every `[data-tip]` mark inside `root`. Returns a disposer. */
export function installChartTips(root) {
  if (!root) return () => {};
  const over = (e) => { const m = e.target.closest?.('[data-tip]'); if (!m || !root.contains(m)) { if (hot && !e.target.closest?.('.tr-tip')) hideChartTip(); return; } show(m, e.clientX, e.clientY); };
  const leave = (e) => { if (!e.relatedTarget || !root.contains(e.relatedTarget) || !e.relatedTarget.closest?.('[data-tip]')) hideChartTip(); };
  const focus = (e) => { const m = e.target.closest?.('[data-tip]'); if (!m) return; const b = m.getBoundingClientRect(); show(m, b.left + b.width / 2, b.top); };
  const blur = () => hideChartTip();
  const key = (e) => { if (e.key === 'Escape') hideChartTip(); };
  root.addEventListener('pointermove', over);
  root.addEventListener('pointerleave', leave);
  root.addEventListener('pointerout', leave);
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  document.addEventListener('keydown', key);
  window.addEventListener('scroll', hideChartTip, { passive: true, capture: true });
  return () => {
    root.removeEventListener('pointermove', over); root.removeEventListener('pointerleave', leave); root.removeEventListener('pointerout', leave);
    root.removeEventListener('focusin', focus); root.removeEventListener('focusout', blur);
    document.removeEventListener('keydown', key); window.removeEventListener('scroll', hideChartTip, { capture: true });
    hideChartTip();
  };
}

/** The attribute for a mark: `data-tip='…'`, escaped for an HTML attribute. */
export function tipAttr(payload) {
  const json = JSON.stringify(payload).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `data-tip='${json}'`;
}
