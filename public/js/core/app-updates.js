// A completed release is ready for the next visit. Data pollers run independently.
export function watchAppUpdates(registration, {
  doc = document, win = window, now = Date.now, intervalMs = 5 * 60 * 1000,
  schedule = setInterval, cancel = clearInterval,
} = {}) {
  // Some embedded or policy-restricted browsers expose the API without a usable registration.
  if (typeof registration?.update !== 'function') return () => {};
  let last = now(), pending = false, stopped = false;
  const check = async () => {
    if (stopped || pending || registration.waiting || doc.visibilityState === 'hidden' || now() - last < intervalMs) return;
    pending = true; last = now();
    try { await registration.update(); } catch { /* Offline keeps the active, last-good app. */ }
    finally { pending = false; }
  };
  const timer = schedule(check, intervalMs);
  doc.addEventListener('visibilitychange', check);
  win.addEventListener('focus', check);
  win.addEventListener('online', check);
  const stop = () => {
    stopped = true; cancel(timer);
    doc.removeEventListener('visibilitychange', check);
    win.removeEventListener('focus', check);
    win.removeEventListener('online', check);
    win.removeEventListener('pagehide', pageHide);
  };
  const pageHide = event => { if (!event.persisted) stop(); };
  win.addEventListener('pagehide', pageHide);
  return stop;
}

// A8 (client call, Dec 2026: "notify the user… a new version is available, please refresh"). Since
// #1638 a new release waits until every dashboard tab has closed, so a reader who keeps one tab open
// all day never saw new work and nothing said so. This offers the waiting release as one small
// notice. Nothing changes until the reader presses Refresh: the waiting worker is then told to take
// over and this tab reloads into it. Another tab still open on the old release is not reloaded under
// the reader; its notice changes to say the new version is now active.
export function offerAppUpdate(registration, { doc = document, win = window, sw = navigator.serviceWorker } = {}) {
  if (!registration || !sw || typeof sw.addEventListener !== 'function') return () => {};
  let bar = null, asked = false, stopped = false;
  const show = (text, label, onClick) => {
    if (stopped) return;
    if (!bar) {
      bar = doc.createElement('div');
      bar.setAttribute('role', 'status');
      bar.setAttribute('data-app-update', '');
      bar.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:12px;background:#0f172a;color:#fff;font-size:13px;box-shadow:0 10px 25px rgba(15,23,42,.25);max-width:calc(100vw - 32px)';
      doc.body.appendChild(bar);
    }
    bar.innerHTML = '';
    const msg = doc.createElement('span'); msg.textContent = text;
    const btn = doc.createElement('button');
    btn.type = 'button'; btn.textContent = label; btn.setAttribute('data-app-update-refresh', '');
    btn.style.cssText = 'border:0;border-radius:8px;padding:5px 12px;background:#6366f1;color:#fff;font-weight:600;cursor:pointer';
    btn.addEventListener('click', onClick);
    const close = doc.createElement('button');
    close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', 'Dismiss');
    close.style.cssText = 'border:0;background:transparent;color:#cbd5e1;font-size:16px;cursor:pointer;padding:0 2px';
    close.addEventListener('click', () => { bar?.remove(); bar = null; });
    bar.append(msg, btn, close);
  };
  const offer = () => {
    const waiting = registration.waiting;
    if (!waiting || !sw.controller) return; // first install: nothing older is running
    show('A new version of the dashboard is ready.', 'Refresh', () => {
      asked = true;
      try { waiting.postMessage({ type: 'skip-waiting' }); } catch { win.location.reload(); }
    });
  };
  const watching = new WeakSet();
  const onFound = () => {
    const next = registration.installing;
    if (!next || watching.has(next)) return;
    watching.add(next);
    next.addEventListener?.('statechange', () => { if (next.state === 'installed') offer(); });
  };
  const onControl = () => {
    if (asked) { win.location.reload(); return; }
    show('A new version is now active.', 'Refresh', () => win.location.reload());
  };
  registration.addEventListener?.('updatefound', onFound);
  sw.addEventListener('controllerchange', onControl);
  // An update another tab already started is past its `updatefound`: watch that installing worker too.
  onFound();
  offer();
  return () => {
    stopped = true; bar?.remove(); bar = null;
    registration.removeEventListener?.('updatefound', onFound);
    sw.removeEventListener('controllerchange', onControl);
  };
}
