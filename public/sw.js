// Repeat visits should read like opening an app, not like rebuilding a report.
//
// The cache contains only public static assets and public committed snapshots.
// `/api/*`, requests carrying Authorization, and explicit `no-store` reads are
// always network-only, so Family holdings, research answers and private document
// lookups never cross the persistence boundary.

// Advance a revision on every change under /js/ OR /css/. CACHE_KEY combines the shared release
// marker below with the separate module revision, so either change creates a fresh cache.
// `revalidateInBackground` below deliberately excludes /js/ — modules are treated as immutable and
// the service-worker file plus this name ARE the code version boundary. So a returning reader with
// a warm cache keeps the old module graph for ever unless this string changes: the browser only
// re-installs when sw.js itself differs byte for byte, and only an install re-walks the graph and
// only an activate evicts the previous cache. A feature can therefore be deployed, correct, and
// completely invisible to everyone who has visited before — which is exactly what would have
// happened to the Telegram section, whose new module is reachable from app.js but would never have
// been requested. Nothing fails and nothing looks wrong; the feature simply is not there.
//
// THE SAME IS TRUE OF /css/, WHICH THIS NOTE USED TO LEAVE OUT. `cacheable` stores it and
// `revalidateInBackground` does NOT list it, so the compiled stylesheet is as immutable to a
// returning reader as a module is — while `/index.html` and `/data/` refresh quietly and hide
// that fact. A purely visual change lands in the worst version of this: the HTML updates, the
// stylesheet it depends on does not, and the result is a half-applied design nobody can see a
// fault in. Advancing a revision here is the whole mechanism; editing the CSS is not enough.
const CACHE_PREFIX = 'sattva-dashboard-';
<<<<<<< ours
const CACHE_NAME = `${CACHE_PREFIX}2026-10-28-glow-private-companies-v1`;
const CMP_RELEASE = '2026-10-29-cmp-opening-v2-bank-alert-pilot-v4';
=======
const CACHE_NAME = `${CACHE_PREFIX}2026-10-21-momentum-open-interest-v1-momentum-response-cpu-v1-momentum-packed-reader-v1`;
const CMP_RELEASE = '2026-10-29-cmp-opening-v2';
>>>>>>> theirs
const APP_ENTRY = '/js/app.js';
const CORE = ['/', '/index.html', '/css/tailwind.css', '/css/theme.css', '/css/glow.css', '/glow-bridge.html', '/js/core/json-worker.js', '/data/portfolio-companies.json',
  '/assets/brand/glow-ventures-wordmark.svg', '/assets/brand/favicon.svg', '/assets/brand/favicon.svg'];
const MUNSHOT_SDK = 'https://munshot.s3.ap-south-1.amazonaws.com/SDK+script/munshot-dashboard-sdk.v1.0.0.min.js';
const WARM_CONCURRENCY = 8;

// Keep content revisions separate from the shared marker: concurrent dashboard
// releases can update that marker without conflicting with these fixes. Every
// install, read and eviction uses the same combined key, retaining atomic upgrades.
<<<<<<< ours
const CACHE_KEY = `${CACHE_NAME}-news-story-companions-v1-telegram-content-v1-watchlist-reliability-v4-sme-scope-v1-alert-arrivals-v3-notification-inbox-v1-breakout-layout-v2-dated-grades-all-alerts-restore-v2-ai-card-updates-v1-story-updates-v2-shared-reading-performance-ownership-v1-sattva-newsletter-v3-source-evidence-bounded-history-memory-v5-news-query-performance-v1-hot-path-caches-v1-sliced-rankings-v1-alert-pool-v3-content-reuse-investor-evidence-v2-initial-state-source-reliability-v1-scrollbar-grab-v2-measured-anchor-filing-particulars-v1-table-drag-v2-mutual-funds-v13-upstox-minute-v2-muns-price-label-v2-kpi-impact-v2-alert-notes-luna-v1-announcement-company-search-v1-announcement-search-clarity-v1-source-picker-stability-v1-fund-navigation-v1-private-price-alerts-v2-ai-reading-v2-factual-summaries-v1-alert-timelines-v1-announcement-recovery-v1-sliced-announcement-history-v1-retained-failure-cache-v1-story-order-v1-company-feed-recovery-v9-momentum-calculations-v1-announcement-read-stream-v1-super-investor-ux-v2-glow-sheet-date-pickers-v5-github-summary-runtime-v1-news-name-context-v3-news-renamed-ticker-v1-glow-renamed-symbols-v1-announcement-impact-math-v1-ai-recommendations-v1-ai-insights-latest-results-v1-ai-insights-dcf-v1-shareholding-dilution-note-v1-private-founders-v1-quiet-dashboard-upgrades-v2`;
=======
const CACHE_KEY = `${CACHE_NAME}-news-story-companions-v1-telegram-content-v1-watchlist-reliability-v4-sme-scope-v1-alert-arrivals-v3-notification-inbox-v1-breakout-layout-v2-dated-grades-all-alerts-restore-v2-ai-card-updates-v1-story-updates-v2-shared-reading-performance-ownership-v1-sattva-newsletter-v3-source-evidence-bounded-history-memory-v5-news-query-performance-v1-hot-path-caches-v1-sliced-rankings-v1-alert-pool-v3-content-reuse-investor-evidence-v2-initial-state-source-reliability-v1-scrollbar-grab-v2-measured-anchor-filing-particulars-v1-table-drag-v2-mutual-funds-v13-upstox-minute-v2-muns-price-label-v2-kpi-impact-v2-alert-notes-luna-v1-announcement-company-search-v1-announcement-search-clarity-v1-source-picker-stability-v1-fund-navigation-v1-private-price-alerts-v2-ai-reading-v2-factual-summaries-v1-alert-timelines-v1-announcement-recovery-v1-sliced-announcement-history-v1-retained-failure-cache-v1-story-order-v1-company-feed-recovery-v9-momentum-calculations-v1-announcement-read-stream-v1-super-investor-ux-v2-github-summary-runtime-v1-news-name-context-v3`;
>>>>>>> theirs

function moduleSpecifiers(source) {
  const found = new Set();
  const pattern = /(?:import|export)\s+(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match;
  while ((match = pattern.exec(source))) found.add(match[1] || match[2]);
  return [...found];
}

// Compose with every other module revision without editing their shared version lines.
function releaseCacheKey() {
<<<<<<< ours
  return `${RELEASE_CACHE_KEY}-${CMP_RELEASE}-2026-10-09-full-exchange-universe-v1-directory-recovery-v1-responsive-directory-v1-super-investor-clean-heading-v1-news-coverage-detail-v1-all-alerts-history-only-v1-super-investor-managers-v1-json-worker-v1-scoped-alert-pool-v4-glow-watchlist-parity-v1-funding-date-range-v1-nav-screener-core-v1-drop-bank-pilot-v1-framework-autoscore-v1-technical-entry-v1-broker-table-v1-recos-in-picker-v1-demerger-filter-v1-broker-pdf-v1-metric-history-v3-mcap-hundredths-v1`;
=======
  return `${RELEASE_CACHE_KEY}-${CMP_RELEASE}-2026-10-09-full-exchange-universe-v1-directory-recovery-v1-responsive-directory-v1-super-investor-clean-heading-v1-news-coverage-detail-v1-all-alerts-history-only-v1-super-investor-managers-v1-json-worker-v1-scoped-alert-pool-v4`;
>>>>>>> theirs
}

// Compose this UI revision without editing another release's version marker.
function appReleaseCacheKey() {
<<<<<<< ours
  return `${releaseCacheKey()}-compact-ai-status-v2-compact-ai-toolbar-v2-insider-capture-recovery-v2-hide-screener-source-buttons-v1-universe-saved-first-v1-source-cache-recovery-v2-reorder-research-tabs-v2-lift-manager-images-v2-all-investors-clean-layout-v1-investors-audience-first-v1-my-managers-clean-heading-v1-all-investors-clean-heading-v1-screens-label-v1-glow-ai-holding-category-v1-company-market-columns-v8-ai-alerts-instant-scope-v1-compact-archive-v1-compact-reports-toggle-v1-ai-alerts-steady-list-v1-ai-alerts-search-v1-ai-alerts-new-pill-v1`;
=======
  return `${releaseCacheKey()}-compact-ai-status-v2-compact-ai-toolbar-v2-insider-capture-recovery-v2-hide-screener-source-buttons-v1-universe-saved-first-v1-source-cache-recovery-v2-reorder-research-tabs-v2-lift-manager-images-v2-all-investors-clean-layout-v1-investors-audience-first-v1-my-managers-clean-heading-v1-all-investors-clean-heading-v1-screens-label-v1-ai-alerts-instant-scope-v1-ai-alerts-steady-list-v1-ai-alerts-search-v1-ai-alerts-new-pill-v1`;
>>>>>>> theirs
}

// Keep the News presentation release independent of other UI version markers.
function newsCardCacheKey() {
<<<<<<< ours
  return `${appReleaseCacheKey()}-news-card-parity-v1-private-market-intelligence-v2-private-market-funding-columns-v1-mf-net-volume-houses-v2-private-market-round-types-v1-global-holding-filter-v1-glow-previously-owned-scope-v1-private-deals-multi-source-v1-private-company-cards-v1-framework-ai-answers-v1-framework-screener-view-v1`;
=======
  return `${appReleaseCacheKey()}-news-card-parity-v1-compact-news-reader-v4-private-market-intelligence-v2-ai-recommendations-v2-catalyst-engine-v1-private-market-round-types-v1`;
>>>>>>> theirs
}

async function cacheOne(cache, input, init = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(input, { cache: 'reload', signal: controller.signal, ...init });
    // A REDIRECTED RESPONSE MAY NOT ANSWER A NAVIGATION, AND THIS CACHE ANSWERS EVERY NAVIGATION.
    //
    // Cloudflare's static assets 307 `/index.html` to `/` (html_handling: auto-trailing-slash), so
    // `cacheOne('/index.html')` follows that hop and stores a response whose `redirected` flag is
    // set. `cacheKey()` then hands exactly that entry to every navigation — and the spec forbids a
    // service worker answering a navigation with a redirected response, so the browser fails the
    // load outright: net::ERR_FAILED, a dead tab, no console error of ours.
    //
    // Measured against a server that reproduces the 307: the entry is stored `redirected: true`
    // with url `/`, the next reload dies, and the load AFTER that succeeds only because the
    // background revalidation has quietly overwritten it from the navigation's own request. So it
    // self-heals — at the cost of one hard-failed page load per cache generation, per reader,
    // which reads as the site being down rather than as anything to do with a deploy.
    //
    // A constructed Response carries no redirect flag. Rebuilding one costs nothing (the body is
    // piped, not buffered) and it is done for every asset rather than special-casing index.html,
    // because any path the host decides to redirect later lands in the same trap.
    if (response.ok || response.type === 'opaque') {
      const copy = response.clone();
      await cache.put(input, copy.redirected
        ? new Response(copy.body, { status: copy.status, statusText: copy.statusText, headers: copy.headers })
        : copy);
    }
    return response;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function cacheRequired(cache, input) {
  const response = await cacheOne(cache, input);
  if (!response?.ok) throw new Error(`Required app asset unavailable: ${new URL(input, self.location.origin).pathname}`);
  return response;
}

async function mapBounded(items, worker) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(WARM_CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      output[index] = await worker(items[index], index);
    }
  }));
  return output;
}

/** Follow the native ES-module graph so every tab's code is warm without a hand-maintained list. */
async function cacheModuleGraph(cache, entry) {
  const first = new URL(entry, self.location.origin);
  const seen = new Set([first.href]);
  let pending = [first];

  // Walk one breadth at a time. A promise-per-module traversal can deadlock on
  // perfectly valid circular imports (A waits for B while B waits for A).
  while (pending.length) {
    const current = pending;
    pending = [];
    // Bound the warm-up so a first visit's post-paint install cannot monopolise
    // the connection pool while the reader is already interacting with the app.
    const sources = await mapBounded(current, async (url) => {
      const response = await cacheRequired(cache, url.href);
      return response.text();
    });
    sources.forEach((source, index) => {
      const parent = current[index];
      moduleSpecifiers(source).forEach((specifier) => {
        const url = new URL(specifier, parent.href);
        if (url.origin !== self.location.origin || !url.pathname.startsWith('/js/') || seen.has(url.href)) return;
        seen.add(url.href);
        pending.push(url);
      });
    });
  }
}

// This UI revision composes with the shared release without competing for its version line.
<<<<<<< ours
const RELEASE_CACHE_KEY = `${CACHE_KEY}-ai-alerts-clean-search-v1-direct-earnings-reports-v2-paid-news-market-hours-v1-free-company-news-v1-news-every-2-hours-v1-empty-day-alerts-v1-finology-period-labels-v1-insider-source-gaps-v1-research-settle-v1-news-identity-retention-v1-lazy-tab-interfaces-v2-momentum-scanner-v1-momentum-scanner-polish-v1-relevance-ranking-v1-momentum-scanner-names-v1-glow-alert-delivery-v1-recovery-revisions-v1-context-restart-v1-active-deal-poller-v1-startup-reads-v1-cancelled-alert-warmups-v1-empty-news-query-v1-sliced-feed-normalization-v1-source-churn-warmups-v1-shared-company-archives-v1-remove-ask-research-tab-v1-research-navigation-order-v1-alerts-subtabs-v1-alerts-table-spacing-v2-announcements-subtabs-v1-earnings-subtabs-v1-publisher-merge-evidence-v1-results-period-labels-v1-news-subtabs-v1-news-newest-first-v1-remove-chatter-uncovered-tab-v1-telegram-hide-link-only-v1-chatter-table-first-v1-ai-alerts-compact-v1-ai-insights-remove-themes-v1-pm-r3-v1-themes-r1-research-declutter-v1-framework-v1-screening-funnel-v1-ai-insights-decision-v1-ai-insights-quality-v1-sector-valuation-v1-kpi-trend-v1-funnel-dcf-trajectory-v1-framework-ai-answers-v1-funnel-universe-note-off-v1-book-revalidate-on-return-v1-framework-answer-lenient-v1-funnel-fill-header-v1-drill-declutter-v1-ai-alerts-insight-lead-v1-bse-universe-v1-news-subtab-nav-more-polish-v1-declutter-idea-pm-v1-deepdive-reads-v1-framework-generate-oneclick-v1-street-table-popup-v1-framework-news-evidence-v1-reverse-dcf-chip-v1-declutter-subtitles-v1-generate-overlay-v1-web-search-governance-v1-call-quick-fixes-v1-framework-criteria-filter-v1-saved-frameworks-v1-thesis-change-v1-update-offer-v2-saved-name-v2-idea-thumb-v1-shared-saved-frameworks-v1-long-link-room-v1-saved-frameworks-sync-v1-review-fixes-v9-subsectors-v1-sector-funding-v1-subsector-review-v1-chart-review-v1-peers-sector-news-v1-themes-v1-live-gap-fixes-v1-nse-in-host-v1-dcf-dashboard-v1-framework-revalidate-v1-dcf-dash-clear-v1-screener-kpi-table-v1-kpi-review-v2-themes-c1-c4-c9-v1-family-sectors-v1-broker-filenames-v1-theme-review-v1-family-sectors-v2-review-fixes-v10-theme-store-notice-v1-tables-declutter-v1-sector-spellings-v1-theme-popover-v1-company-ai-popup-v1-market-tabs-v1-theme-report-v1-theme-gaps-v3-report-polish-v1-pm-polish-v1-pm-auto-sectors-v1`;
=======
const RELEASE_CACHE_KEY = `${CACHE_KEY}-ai-alerts-clean-search-v1-direct-earnings-reports-v2-paid-news-market-hours-v1-free-company-news-v1-news-every-2-hours-v1-empty-day-alerts-v1-finology-period-labels-v1-insider-source-gaps-v1-research-settle-v1-news-identity-retention-v1-lazy-tab-interfaces-v2-momentum-scanner-v1-momentum-scanner-polish-v1-relevance-ranking-v1-momentum-scanner-names-v1-glow-alert-delivery-v1-recovery-revisions-v1-context-restart-v1-active-deal-poller-v1-startup-reads-v1-cancelled-alert-warmups-v1-empty-news-query-v1-sliced-feed-normalization-v1-source-churn-warmups-v1-shared-company-archives-v1-remove-ask-research-tab-v1-research-navigation-order-v1-alerts-subtabs-v1-alerts-table-spacing-v2-announcements-subtabs-v1-earnings-subtabs-v1-publisher-merge-evidence-v1-results-period-labels-v1-news-subtabs-v1-news-newest-first-v1-remove-chatter-uncovered-tab-v1-telegram-hide-link-only-v1-chatter-table-first-v1-momentum-universe-macd-crossover-v1-alerts-page-scroll-v1-all-table-scroll-v1`;
>>>>>>> theirs

self.addEventListener('install', (event) => {
  // Leave activation to the browser: a tab or embedded dashboard may still be
  // reading or editing, or about to import another module from its existing cache.
  event.waitUntil((async () => {
    const cache = await caches.open(tabDialogCacheKey());
    // A new version activates only when its whole required shell is complete;
    // otherwise the previous worker/cache remains the safe fallback.
    await Promise.all(CORE.map((asset) => cacheRequired(cache, asset)));
    await cacheModuleGraph(cache, APP_ENTRY);
    await cacheModuleGraph(cache, '/js/research/glow-bridge.js');
    // The SDK is a small, versioned public script but its S3 response has no
    // Cache-Control header. Keep an opaque copy so it cannot block every return visit.
    await cacheOne(cache, MUNSHOT_SDK, { mode: 'no-cors' }, 4000);
  })());
});

// A8: the reader pressed Refresh on the "new version ready" notice. Only an explicit request from an
// open tab moves a waiting release forward; installing alone still never displaces a reader.
self.addEventListener('message', (event) => {
  if (event?.data?.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== tabDialogCacheKey()).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function shellNavigation(request, url) {
  return request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname);
}

function cacheKey(request, url) {
  if (shellNavigation(request, url)) return new Request(new URL('/index.html', self.location.origin));
  if (request.mode === 'navigate' && ['/glow-bridge', '/glow-bridge.html'].includes(url.pathname))
    return new Request(new URL('/glow-bridge.html', self.location.origin));
  return request;
}

function cacheable(request, url) {
  if (request.method !== 'GET' || request.headers.has('authorization') || request.cache === 'no-store') return false;
  if (url.href === MUNSHOT_SDK) return true;
  if (url.origin !== self.location.origin || url.pathname === '/sw.js' || url.pathname.startsWith('/api/')) return false;
  // A filing is server-rendered and keyed by its source, not the dashboard shell. Treating its
  // navigation as /index.html both hid the document and could overwrite the cached dashboard.
  if (url.pathname === '/filing' || url.pathname.startsWith('/filing/')) return false;
  return request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html' ||
    url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/') || url.pathname.startsWith('/data/') || url.pathname.startsWith('/assets/brand/') || url.pathname.startsWith('/assets/managers/');
}

const newsPartHash = url => /^\/data\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.parts\/([a-f0-9]{64})\.json$/.exec(url.pathname)?.[1];

function revalidateInBackground(request, url) {
  // The service-worker file and cache name are the version boundary for code.
  // Rechecking a hundred immutable modules on every navigation creates the very
  // network/CPU burst this cache is meant to remove. Public data and the HTML
  // shell are mutable, so those still refresh quietly behind the retained view.
  // A news part's address IS its SHA-256. Its manifest is rechecked normally and names a new
  // address for every correction; re-downloading this unchanged body on each filter only
  // competes with the selected period. The reader still verifies every part's hash and size.
  return request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html' ||
    url.pathname.startsWith('/data/') && !newsPartHash(url);
}

async function validImmutablePart(response, request) {
  const expected = newsPartHash(new URL(request.url));
  if (!expected) return true;
  // A corrupt success response must not become permanent. Only correctly addressed public
  // part bytes enter this immutable tier; the caller also verifies its manifest's size/shape.
  try {
    const bytes = await response.clone().arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > 4 * 1024 * 1024) return false;
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
    return digest === expected;
  } catch { return false; }
}

async function fetchAndCache(cache, request, key) {
  let response;
  try {
    response = await fetch(request);
  } catch {
    return null;
  }
  const control = response.headers.get('cache-control') || '';
  if (response.ok && !/\b(?:private|no-store)\b/i.test(control) && await validImmutablePart(response, request)) {
    try {
      const copy = response.clone();
      await cache.put(key, copy.redirected
        ? new Response(copy.body, { status: copy.status, statusText: copy.statusText, headers: copy.headers }) : copy);
    } catch { /* A storage failure must not fail the network read. */ }
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (!cacheable(request, url)) return;

  event.respondWith((async () => {
    const cache = await caches.open(tabDialogCacheKey());
    const key = cacheKey(request, url);
    // Explicit data revalidation must reach the server in THIS request. Returning
    // the held body while updating it behind the scenes made Refresh one capture
    // late and hid outages as successful checks. The feed owns its last-good rows.
    if (url.pathname.startsWith('/data/') && !request.headers.has('x-sattva-bootstrap') && (request.cache === 'reload' || request.headers.has('x-sattva-refresh'))) {
      return (await fetchAndCache(cache, request, key)) || Response.error();
    }
    const held = await cache.match(key);
    if (held) {
      if (revalidateInBackground(request, url)) event.waitUntil(fetchAndCache(cache, request, key));
      return held;
    }
    return (await fetchAndCache(cache, request, key)) ||
      (shellNavigation(request, url) ? cache.match('/index.html') : Response.error());
  })());
});

// Keep this UI revision separate from the shared dashboard release markers.
function currentCacheKey() {
  return `${ipoFilingCacheKey()}-all-alerts-clean-header-v13-announcement-deals-subtab-v2-ai-timeline-scroll-cue-v3-deals-reading-layout-v2-alerts-shared-frame-v1-announcements-title-only-v1-source-panel-details-v1-directory-market-caps-v4-theme-exposures-v2-ai-insights-v1-ai-insights-ui-v26-esop-template-v1-framework-idea-shared-v2`;
}

// Preserve every shared release and upgrade returning readers to the compact Mutual Funds layout.
function mutualFundsCacheKey() {
  return `${dashboardCacheKey()}-mutual-funds-table-space-v2-concall-compact-note-v1-news-company-search-v1-news-visible-feedback-v1`;
}

function dashboardCacheKey() {
  return `${currentCacheKey()}-clean-announcements-momentum-v5-insider-transaction-filter-v1-earnings-header-switches-v1-earnings-more-filters-v4-technical-scanner-table-focus-v3`;
}

// Compose column presentation with other releases without changing their version markers.
function sharedWorkspaceCacheKey() {
  return `${tableLayoutCacheKey()}-shared-workspace-saved-tabs-v8-scalable-builder-shared-navigation-spacing-v2-announcements-shared-columns-v3-subject-actions-v1`;
}

// Version the tab dialog independently of concurrent table and navigation releases.
function tabDialogCacheKey() {
<<<<<<< ours
  return `${sharedWorkspaceCacheKey()}-tab-dialog-dismiss-v1-remove-all-tabs-dropdown-v1-draft-tab-autoscroll-v1-framework-funnel-ui-v1-funnel-declutter-v1-framework-scope-bar-v1-five-minute-idea-onepager-v1-framework-cites-v1-framework-drill-emphasis-v1-funnel-fold-colours-v1-framework-drill-readability-v1-steady-header-watch-v1-ai-alerts-top-anchor-v2-client-list-no-banner-v1-framework-quant-columns-d-v1-five-minute-idea-sources-ic-numbers-pdf-g-v1-street-eps-cagr-g6-v1`;
=======
  return `${sharedWorkspaceCacheKey()}-tab-dialog-dismiss-v1-remove-all-tabs-dropdown-v1-draft-tab-autoscroll-v1-glow-ports-anchor-identity-v1-ai-compact-broker-theme-v1-company-market-columns-v1-mf-directional-v1-private-market-scope-v1`;
>>>>>>> theirs
}

function tableLayoutCacheKey() {
  return `${mutualFundsCacheKey()}-company-columns-lift-v3-insider-more-filters-v1-insider-company-first-v1-concall-assessment-recovery-v1-chatter-clean-header-v2-chatter-source-highlights-v1-chatter-text-colours-v2-drill-scroll-freeze-v1`;
}

// Keep the IPO revision independent of other dashboard release markers.
function ipoFilingCacheKey() {
  return `${mutualFundReadCacheKey()}-single-ipo-filing-link-v6-insider-ist-v1-ipo-filter-toolbar-v2`;
}

// Compose fast holdings reads with independently shipped News presentation changes.
function mutualFundReadCacheKey() {
  return `${newsCardCacheKey()}-mf-fast-cached-read-v1`;
}
