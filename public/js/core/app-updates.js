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
