import { researchTabs, bookmarks } from '../tabs/registry.js';
import { TAB_GROUPS } from '../tabs/catalog.js';
import { CORE_NAV, isNavShown, setNavShown, showAllNav, resetNav } from '../core/nav-visibility.js';
// ui/shell.js — the generic app chrome: header, workspace dropdown, top tabs, left rail,
// and the content host that every tab/portfolio module mounts into. This file owns the
// workspace/tab registry; individual tab modules stay ignorant of navigation entirely.

import { $, escapeHtml } from '../core/dom.js';
import { state, subscribe, setScope, setRoute, saveLastRoute } from '../core/state.js';
import * as router from '../core/router.js';
import * as live from '../core/live.js';
import * as watch from '../core/watch.js';
import * as refreshRegistry from '../core/refresh.js';
import { tabBar, segmentedToggle, statusControl, emptyState } from './components.js';
import { coverTableResults } from './loading.js';
import { closeDrill, closeModal, closeWorkspace, openModal, watchlistEmptyPanel, previouslyOwnedEmptyPanel, holdingEmptyPanel } from './screener.js';
import { SCOPES, scopeLabel, scopeToggleLabel, holdingMembership, holdingScopeEmpty, offeredHoldingOptions, effectiveHoldingCategory, holdingSignature, watchScopeSize } from '../data/scope.js';
import { WATCH_LISTS, watchList, setWatchList, onWatchListChange, isPreviouslyOwned } from '../core/watch-list-choice.js';
import { holdingCategoryLabel } from '../data/holding-categories.js';
import { setHoldingCategory, onHoldingChange } from '../core/holding-filter.js';
import * as watchlist from '../core/watchlist.js';
import * as scopeLists from '../core/scope-lists.js';
import * as coverage from '../data/coverage.js';
import { startFamilySession } from '../data/family-session.js';
import { bindFamilySyncLifecycle } from '../data/family-sync-lifecycle.js';
import { openScopeEditor } from './scope-editor.js';
import { mountHostTicker } from './host-ticker.js';
import { mountThemeToggle } from './theme-toggle.js';
import { BOOKMARK_ICON } from './bookmark-button.js';
import * as sourceBeacon from './source-beacon.js';
import * as notifications from './notifications.js';
import * as newsletter from './newsletter.js';
import * as workspace from '../core/workspace.js';
import { enterView, hasTableReading, captureTableReading } from '../core/view-reading.js';
import { VIEW_ID, VIEW_SOURCES } from '../data/workspace-shared.js';

// The nav model in one place: each workspace an ordered list of tab modules. Every module's
// `meta.subviews` supplies the rail/rail-dropdown items — nothing here is duplicated per module.
//
// PORTFOLIO ANALYTICS IS GONE, AND HIDING IT WAS THE MISTAKE THAT PRECEDED DELETING IT.
//
// It was four modules over an ILLUSTRATIVE ledger — invented quantities, invented costs, real
// prices — and it was kept `hidden: true` so that a saved `#/portfolio/...` link would still
// resolve to the page it named rather than falling through to Research Central. That reasoning
// protected a bookmark and created a trap: with no workspace switcher in the chrome there was
// nothing on the page that led back, and inside the Munshot host there is no address bar to edit,
// so a reader who arrived — from an Ask Research citation, which listed the workspace as an
// evidence source and linked straight into it — was stuck on a screen of made-up money.
//
// The only portfolio fact this dashboard carries now is the BOOK: the 142 company names synced
// from the family repository, which is what the Portfolio scope filters by. See js/data/coverage.js.
// An unknown workspace falls through to Research Central below, so an old `#/portfolio/...` link
// lands on a working page and the URL is corrected — that is the intended behaviour, not a
// regression to guard against. The four modules, the FIFO engine and the mock ledger are in git
// history at d3bba30 if a REAL ledger is ever wired.
//
// AI ALERTS IS FIRST, AND FIRST IS LOAD-BEARING. `handleRoute` falls back to `ws.tabs[0]` for
// an unknown or absent tab, so the order of this array IS the default landing page — there is no
// second place recording it that could disagree.
const WORKSPACES = [
  { id: 'research', label: 'Research Central', tabs: researchTabs },
];

let contentHost = null;
let currentTabModule = null;
let chromeDisposers = [];
let headerDisposer = null;
let topTabs = null;
let subviewTabs = null;
let lastNavItems = [];
let lastNavArgs = null;
// GLOW-OWNED (founder, 9 Dec 2026): TWO MAIN TABS, PUBLIC MARKET AND PRIVATE MARKET. A tab whose meta
// says market: 'private' belongs to Private Market; every other tab is Public Market. The switch above the
// section tabs shows one market's tabs at a time and remembers the last tab opened in each.
const marketOf = (t) => (t?.meta?.market === 'private' ? 'private' : 'public');
const MARKET_HOME = { public: null, private: 'private-market-news' };
const lastTabByMarket = { public: null, private: null };
let shellRenderRequest = 0;
let releaseRouteLoading = null;
const customModules = new Map();
let workspaceDisposer = null;
let workspaceFrame = 0;
let viewDraft = null;
// The Holding membership the mounted view was painted under, so a book sync that moves companies in
// or out of the chosen category — or removes its last company, so it reads as All — repaints it.
let paintedHoldingSignature = 'all';
// The Bookmarked companies (and the names they were starred under) the mounted view was painted
// with. The watchlist also notifies on its own status — a sync confirming the reader's add, an
// outbox draining — and remounting the tab for that hid a correct table behind the route cover for
// a frame with nothing changed, under a reader who had just added the company.
let paintedWatchlistMembers = '';
const watchlistMembers = () => watchlist.all().map((entry) => `${entry.ticker}\u0001${entry.name || ''}`).sort().join('\u0002');
const savedTabsUI = () => import('./saved-tabs.js');

function workspaceTabs(ws) {
  return [...ws.tabs, ...[...workspace.snapshot().tabs.filter(view => view.id !== viewDraft?.view.id), ...(viewDraft ? [viewDraft.view] : [])].map(view => {
    const cached = customModules.get(view.id);
    if (cached) cached.module.meta.hideFromNavigation = viewDraft?.view.id === view.id;
    if (cached && cached.revision === view.revision && cached.definition === JSON.stringify(view)) return cached.module;
    const readingSignature = JSON.stringify([view.source, view.subview, view.params, view.reading]);
    if (cached?.readingSignature === readingSignature) {
      cached.module.meta.title = view.title; cached.module.meta.navigationTitle = view.title; cached.module.meta.savedView = view;
      cached.revision = view.revision; cached.definition = JSON.stringify(view);
      return cached.module;
    }
    const source = ws.tabs.find(tab => tab.meta.id === view.source);
    let ui, reader, applied = false;
    const module = {
      meta: { ...(source?.meta || {}), id: view.id, title: view.title, navigationTitle: view.title, navigationGroup: null, hideFromNavigation: viewDraft?.view.id === view.id, subviews: source?.meta.subviews || [], allowEmptyScope: source?.meta.allowEmptyScope || !source, savedView: view,
        readingKey: `${view.id}:${(cached?.generation || 0) + 1}` },
      async load() { ui = await savedTabsUI(); if (source) reader = await source.load(); },
      render(ctx) {
        if (source) {
          if (!applied) { reader.applySavedView?.(view.reading.extras, view.reading); applied = true; }
          const readerCtx = { ...ctx, savedView: module.meta.savedView, savedViewKey: module.meta.readingKey, get isCancelled() { return ctx.isCancelled; } };
          readerCtx.setParamsQuiet = next => { ctx.setParamsQuiet(next); readerCtx.params = next; };
          source.render(readerCtx);
        }
        else {
          ctx.root.innerHTML = ui.blankTabHtml(view);
          ctx.root.querySelector('[data-saved-choose]').addEventListener('click', () => editSavedTab(module.meta.savedView));
        }
      },
      destroy() { source?.destroy?.(); applied = false; },
      getSavedView() { return reader?.getSavedView?.() || {}; },
    };
    customModules.set(view.id, { revision: view.revision, definition: JSON.stringify(view), readingSignature, generation: (cached?.generation || 0) + 1, module });
    return module;
  })];
}

async function editSavedTab(tab = null, seed = null) {
  const ui = await savedTabsUI();
  ui.openTabEditor({ tab, seed, onPreview: beginViewDraft, onSaved: view => router.navigate({ workspace: 'research', tab: view.id, subview: view.subview, scope: state.scope }) });
}

function beginViewDraft(view, original = null) {
  const previous = viewDraft;
  const returnRoute = viewDraft?.returnRoute || router.parseHash();
  const base = original || viewDraft?.original || null;
  viewDraft = { view: { ...view, id: previous?.view.id || `view-${crypto.randomUUID()}` }, original: base, returnRoute };
  router.navigate({ workspace: 'research', tab: viewDraft.view.id, subview: view.subview, scope: state.scope, params: view.params });
  if (previous) handleRoute(document.querySelector('#app'), router.parseHash());
}

async function publishViewDraft() {
  const draft = viewDraft, module = currentTabModule;
  const emptyScope = !module && !!contentHost.querySelector('[data-watchlist-add], [data-watch-list-bookmarked], [data-holding-reset]');
  if (!draft || router.parseHash().tab !== draft.view.id || (!emptyScope && module?.meta.id !== draft.view.id)) return;
  const button = document.querySelector('[data-builder-save]'), status = document.querySelector('[data-builder-status]');
  // Source controls must be mounted before capturing. No partial empty definition
  // can replace the view while its original reader is still loading.
  if (!emptyScope && draft.view.source && !hasTableReading(contentHost) && !contentHost.querySelector('[data-ai-search], [data-news-search], [data-live-section-tabs]')) {
    status.textContent = 'Wait for this view to finish opening, then save its filters.'; return;
  }
  button.disabled = true;
  const ui = await savedTabsUI();
  const seed = emptyScope ? { scope: state.scope } : await ui.captureSavedTab({ root: contentHost, source: draft.view.source, scope: state.scope, subview: state.subview, params: router.parseHash().params, module });
  const saved = { ...draft.view, ...seed, id: draft.original?.id || draft.view.id };
  const result = await workspace.edit({ op: 'put', tab: saved, expected: draft.original?.revision ?? null });
  if (viewDraft !== draft) return;
  button.disabled = false;
  if (result.confirmed || result.pending) {
    viewDraft = null;
    // Pin the tab on this device, exactly as "+ Add tab" does: custom tabs are optional ("More") by
    // default, so without this a tab someone just built would drop out of their own nav on leaving it.
    setNavShown(saved.id, true);
    router.navigate({ workspace: 'research', tab: saved.id, subview: saved.subview, scope: state.scope });
    // New drafts keep their ID when published, so no hashchange is needed.
    handleRoute(document.querySelector('#app'), router.parseHash());
  } else status.textContent = result.error || 'This tab could not be saved. Your filters remain here.';
}

async function addSavedTab() {
  const ui = await savedTabsUI(), tab = currentTabModule;
  const saved = tab?.meta.savedView, source = saved?.source || tab?.meta.id;
  const readingContext = { scope: state.scope, subview: state.subview, params: router.parseHash().params };
  ui.openTabEditor({ seed: { title: '', source: VIEW_SOURCES.includes(source) ? source : 'corp-announcements', subview: state.subview, scope: state.scope }, draftOnly: true,
    onPreview: beginViewDraft, onSaved: view => { setNavShown(view.id, true); router.navigate({ workspace: 'research', tab: view.id, subview: view.subview, scope: state.scope }); },
    captureCurrent: VIEW_SOURCES.includes(source) ? async () => ui.captureSavedTab({ root: contentHost, source, ...readingContext, module: saved ? tab : await tab.load() }) : null });
}

async function saveReaderFilters(tabModule, resolved, current) {
  const ui = await savedTabsUI();
  const seed = await ui.captureSavedTab({ root: contentHost, source: current.source, scope: resolved.scope, subview: resolved.subview, params: router.parseHash().params, module: tabModule });
  const result = await workspace.edit({ op: 'put', tab: { ...current, ...seed }, expected: current.revision });
  const status = document.querySelector('[data-workspace-status]');
  if (status) status.textContent = result.confirmed ? 'View saved for everyone.' : result.error || 'View changes are waiting to be shared.';
}

function renderSavedControls(root, tabModule, resolved) {
  const mount = root.querySelector('#saved-view-mount'), saved = tabModule.meta.savedView;
  const building = !!viewDraft && viewDraft.view.id === saved?.id;
  root.querySelector('[data-app-content]').toggleAttribute('data-building-tab', building);
  root.querySelector('[data-add-saved-tab]').disabled = building;
  mount.toggleAttribute('data-builder-mount', building);
  mount.hidden = !saved;
  contentHost.toggleAttribute('data-saved-view', !!saved);
  if (mount.hidden) { mount.innerHTML = ''; return; }
  if (viewDraft?.view.id === saved.id) {
    const sourceTitle = WORKSPACES[0].tabs.find(tab => tab.meta.id === saved.source)?.meta.title || '';
    mount.innerHTML = `<div class="saved-view-head" data-view-builder><div><div class="tab-builder-label">Building a tab <span>Unsaved</span></div><h2>${escapeHtml(saved.title)}</h2><p>Select filters in the live view below. Click <strong>Save tab</strong> when ready to share it with everyone.</p><p class="tab-builder-source">${escapeHtml(sourceTitle)} · Scope and Holding follow the filters above</p><p data-builder-status role="status"></p></div><div class="saved-tab-actions"><button type="button" data-builder-choose>Change view</button><button type="button" data-builder-cancel>Cancel</button><button type="button" class="tab-save-primary" data-builder-save>Save tab</button></div></div>`;
    mount.querySelector('[data-builder-save]').addEventListener('click', () => void publishViewDraft());
    mount.querySelector('[data-builder-choose]').addEventListener('click', async () => {
      const ui = await savedTabsUI(), draft = viewDraft;
      const reading = await ui.captureSavedTab({ root: contentHost, source: saved.source, scope: state.scope, subview: state.subview, params: router.parseHash().params, module: tabModule });
      if (viewDraft !== draft) return;
      ui.openTabEditor({ seed: { ...saved, ...reading }, onPreview: beginViewDraft, draftOnly: true });
    });
    mount.querySelector('[data-builder-cancel]').addEventListener('click', () => {
      const route = viewDraft.returnRoute; viewDraft = null;
      router.navigate({ ...route, scope: state.scope });
    });
    return;
  }
  mount.innerHTML = `<div class="saved-view-head"><div><h2>${escapeHtml(saved.title)}</h2>${saved.source ? `<p>From ${escapeHtml(WORKSPACES[0].tabs.find(tab => tab.meta.id === saved.source)?.meta.navigationTitle || WORKSPACES[0].tabs.find(tab => tab.meta.id === saved.source)?.meta.title || saved.source)}</p>` : ''}</div><div class="saved-tab-actions">${saved.source ? '<button type="button" data-save-reading>Save filters</button>' : ''}<button type="button" data-edit-saved>Edit tab</button><button type="button" data-remove-saved>Remove tab</button></div></div>`;
  mount.querySelector('[data-save-reading]')?.addEventListener('click', () => void saveReaderFilters(tabModule, resolved, tabModule.meta.savedView));
  mount.querySelector('[data-edit-saved]')?.addEventListener('click', () => void editSavedTab(tabModule.meta.savedView));
  mount.querySelector('[data-remove-saved]')?.addEventListener('click', () => {
    const saved = tabModule.meta.savedView;
    openModal(`<div class="saved-tab-editor"><h2>Remove ${escapeHtml(saved.title)}?</h2><p>This removes the shared tab for everyone. Source records remain available in their original table.</p><div class="saved-tab-actions"><button type="button" data-remove-cancel>Keep tab</button><button type="button" data-remove-confirm>Remove shared tab</button></div><p data-remove-error role="status"></p></div>`);
    document.querySelector('[data-remove-cancel]').addEventListener('click', closeModal);
    document.querySelector('[data-remove-confirm]').addEventListener('click', async () => {
      const result = await workspace.edit({ op: 'remove', tabId: saved.id, expected: saved.revision });
      if (result.confirmed || result.pending) { closeModal(); goTab('alerts'); }
      else document.querySelector('[data-remove-error]').textContent = result.error;
    });
  });
}

export function mount(root) {
  workspaceDisposer?.();
  releaseRouteLoading?.(); releaseRouteLoading = null;
  topTabs?.dispose();
  topTabs = null;
  subviewTabs?.dispose();
  subviewTabs = null;
  root.innerHTML = shellTemplate();
  contentHost = $('#content-host', root);

  scopeLists.migratePortfolioToWatchlist();
  wireStaticHeader(root);
  coverage.onChange(({ changed }) => {
    syncHoldingControl(root);
    if (changed && (state.scope === 'portfolio' || (state.scope === 'watchlist' && isPreviouslyOwned()) || holdingSignature() !== paintedHoldingSignature) && !currentTabModule?.meta.scopeIndependent && !['ask-research', 'ai-alerts'].includes(state.tab) && !document.querySelector('[data-scope-editor]')) {
      setTimeout(() => { if (!currentTabModule?.meta.scopeIndependent) handleRoute(root, router.parseHash()); }, 0);
    }
  });
  // Read-only, one names-only request per minute while visible. The existing
  // Refresh button also ticks this poller; no production jobs are dispatched.
  live.register('family-portfolio', { intervalMs: 60000, fetcher: async () => {
    const result = await coverage.refresh();
    if (result.error) throw new Error(result.error);
    return result;
  } });
  live.start('family-portfolio');
  bindFamilySyncLifecycle();
  startFamilySession();

  // "Data flowing in", lower-left. Page-level chrome with the same lifetime as the alert stack:
  // mounted once, outside `#app`, so a route change never tears it down. It reads the source
  // registry only when it is opened — nothing here loads a feed. See ui/source-beacon.js for why
  // it is here rather than back in the header the Sources button was removed from.
  sourceBeacon.mount();

  // Always-on poller so the header pill re-renders on a cadence even when nothing else is
  // polling. `synthetic: true` keeps it out of `getLastDataTick()` — it asks no server anything,
  // so counting it as a data confirmation would let the pill claim freshness it has not got.
  live.register('heartbeat', { intervalMs: 20000, fetcher: async () => Date.now(), synthetic: true });
  live.start('heartbeat');

  // App-wide feed watchers. These keep the results and con-call pollers alive whatever tab is
  // open, which is the only way an alert can fire while the reader is looking elsewhere.
  watch.start(live);

  // WHILE THE WATCHLIST SCOPE IS OPEN, THE WATCHLIST IS THE ROW SET.
  //
  // Every other control that changes what a scoped tab shows goes through the router, so the tab
  // re-renders. The star does not — it writes to `localStorage` from inside a table's own click
  // handler — and under Watchlist scope the only thing you can do with it is UNSTAR, which takes a
  // company out of the scope. Without this the row stayed on screen, hollow-starred, belonging to a
  // scope it had just left: the state was right and only the screen disagreed, which is the shape
  // of bug this codebase keeps finding.
  //
  // Deferred by a tick because the change arrives mid-`repaint()`, and remounting the tab out from
  // under the handler that is painting it is a different bug for the same money.
  watchlist.onChange(() => {
    if (currentTabModule?.meta.scopeIndependent) return;
    // A star is a Bookmarked edit; Previously owned is the family's book and does not move with it.
    if (state.scope !== 'watchlist' || isPreviouslyOwned()) return;
    // The editor deliberately batches its repaint until it closes, so several additions can be
    // made without the route remount closing the modal after the first click.
    if (document.querySelector('[data-scope-editor]')) return;
    if (watchlistMembers() === paintedWatchlistMembers) return;
    setTimeout(() => {
      if (state.scope === 'watchlist' && !currentTabModule?.meta.scopeIndependent && watchlistMembers() !== paintedWatchlistMembers) handleRoute(root, router.parseHash());
    }, 0);
  });

  scopeLists.onChange((scope) => {
    if (currentTabModule?.meta.scopeIndependent) return;
    if (state.scope !== scope || document.querySelector('[data-scope-editor]')) return;
    setTimeout(() => {
      if (state.scope === scope && !currentTabModule?.meta.scopeIndependent) handleRoute(root, router.parseHash());
    }, 0);
  });

  router.start((rawRoute) => handleRoute(root, rawRoute));
  workspaceDisposer = workspace.onChange(() => {
    cancelAnimationFrame(workspaceFrame);
    workspaceFrame = requestAnimationFrame(() => {
      const route = router.parseHash(), ws = WORKSPACES[0];
      const tab = workspaceTabs(ws).find(tab => tab.meta.id === route.tab);
      const status = workspace.status(), message = root.querySelector('[data-workspace-status]');
      if (message) message.textContent = status.pending ? (status.error || 'Changes are waiting to be shared…') : status.error ? 'Shared tab sync unavailable. Checking again…' : '';
      if (message && status.rejected.length) {
        message.textContent = status.error || 'A shared edit could not be saved.';
        const draft = status.rejected.at(-1), review = document.createElement('button');
        review.type = 'button'; review.className = 'workspace-review'; review.textContent = draft.intent.op === 'put' ? 'Review unsaved tab' : 'Dismiss';
        review.addEventListener('click', () => {
          if (draft.intent.op === 'put') {
            const latest = workspace.snapshot().tabs.find(tab => tab.id === draft.intent.tab.id);
            void savedTabsUI().then(ui => ui.openTabEditor({ tab: latest ? { ...draft.intent.tab, revision: latest.revision } : null, seed: draft.intent.tab,
              onPreview: beginViewDraft, onSaved: view => { workspace.dismissRejected(draft.intent.id); router.navigate({ workspace: 'research', tab: view.id, subview: view.subview, scope: state.scope }); } }));
          } else workspace.dismissRejected(draft.intent.id);
        });
        message.append(' ', review);
      }
      if (tab) {
        renderTopNavigation(root, ws, TAB_GROUPS[tab.meta.navigationGroup]?.id || tab.meta.id);
        if (VIEW_ID.test(route.tab) && currentTabModule !== tab) handleRoute(root, { ...route, scope: route.scope || state.scope, subview: tab.meta.savedView.subview, params: tab.meta.savedView.params });
        else if (VIEW_ID.test(route.tab) && root.querySelector('.saved-view-head h2')?.textContent !== tab.meta.title) {
          renderSavedControls(root, tab, route); document.title = `${tab.meta.title} · Glow Central Research`;
        }
      } else if (VIEW_ID.test(route.tab) && status.confirmed) {
        if (currentTabModule?.meta.id === route.tab) goTab('alerts'); else handleRoute(root, route);
      }
    });
  });
  workspace.start();
}

function shellTemplate() {
  return `
    <header data-app-header data-app-frame class="mx-auto max-w-[1400px] px-6 pb-4 pt-8">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="market-brand-row">
        <div data-brand-mark class="sattva-product-brand">
          <img class="sattva-wordmark" src="/assets/brand/glow-ventures-wordmark.svg" width="2704" height="302" alt="Glow Ventures" fetchpriority="high" />
          <h1 class="sattva-product-caption" aria-label="Glow Central Research"><span id="brand-subtitle">Research Central · Indian equities</span></h1>
        </div>
        <div class="market-switch" role="group" aria-label="Market"><button type="button" class="market-btn" data-market="public" aria-pressed="true">Public Market</button><button type="button" class="market-btn" data-market="private" aria-pressed="false">Private Market</button></div>
        </div>

        <div class="flex flex-shrink-0 flex-wrap items-center gap-2 text-xs text-slate-500">
          <div data-scope-controls class="flex flex-wrap items-center gap-1.5"
               title="Data scope: which companies the tab you are on reports. Current portfolio is the family's book now; Watchlist is either the companies you have bookmarked or the ones the family previously owned; Universe is every listed company the feed carries.">
            <span data-scope-label class="hidden text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:inline">Scope</span>
            <div id="scope-toggle-mount"></div>
            <div id="scope-edit-mount"></div>
            <label data-holding-controls class="holding-filter-control">
              <span data-scope-label class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Holding</span>
              <select data-holding-filter class="holding-filter" aria-label="Holding type"></select>
            </label>
          </div>
          <!-- The company the Munshot host has selected, when it has selected one. Hidden and
               zero-cost otherwise, including on a static origin with no host at all. The hidden
               attribute is set as a PROPERTY by mountHostTicker rather than as a utility class,
               so an empty mount cannot leave the header's gap-2 showing a gap with nothing in
               it. (No backticks in here: this comment lives inside a template literal.) -->
          <div id="host-ticker-mount" hidden></div>
          <div id="status-mount"></div>
          <div class="header-personal-controls">
            <button type="button" data-theme-toggle class="theme-toggle" aria-label="Dark mode" aria-pressed="false"></button>
            <a data-header-bookmarks class="header-bookmarks" href="#/research/bookmarks">${BOOKMARK_ICON}<span>Bookmarks</span></a>
            ${newsletter.buttonHtml}
            ${notifications.bellHtml}
          </div>
        </div>
      </div>
    </header>

    <nav data-app-nav data-app-frame class="mx-auto max-w-[1400px] px-6" aria-label="Research navigation">
      <div class="workspace-navigation"><div id="tabbar-mount" class="min-w-0"></div><button type="button" class="saved-tab-add" data-nav-more aria-haspopup="dialog" aria-label="Show or hide sections" title="Show or hide sections" hidden>More <span data-nav-more-count></span></button><button type="button" class="saved-tab-add" data-add-saved-tab aria-label="+ Add tab" title="Add tab">+ <span>Add tab</span></button></div>
      <div class="workspace-status" data-workspace-status role="status"></div>
    </nav>

    <div data-app-content data-app-frame class="mx-auto max-w-[1400px] px-6 py-6">
      <div id="subview-mount" class="mb-5"></div>
      <!-- #dashboard-main is the capture root the host asks for on dashboard.capture.visual
           (js/core/host-capture.js). It is the CONTENT region deliberately: the header's scope
           toggle and status pill are this app's own chrome, and a picture of the tab is what the
           host is asking for. (No backticks in here: this comment is inside a template literal.) -->
      <main id="dashboard-main" class="fade-in min-w-0">
        <div id="saved-view-mount" hidden></div>
        <div id="content-host"></div>
      </main>
    </div>`;
}

// ---- Header: parts that never change across route changes ----------------------------------

/**
 * One status control where there used to be a search box, a Sources button, a Live chip and an
 * Updated chip. It now says Connected because the timestamp belongs to the newest active feed,
 * not to every data set in the dashboard.
 *
 * The two chips said different things about the same subject and neither was quite true: the green
 * one tracked the 20-second heartbeat, which asks nothing of any server, and the white one tracked
 * page load and never moved again. They are now one pill on `live.getLastDataTick()` — the last
 * time a poller actually confirmed something — with the page-load time as the fallback for before
 * any poller has ticked.
 *
 * The pill is deliberately passive. Source/freshness explainer popups were removed from the
 * dashboard; Refresh and the appearance toggle share this compact header cluster.
 */
function wireStaticHeader(root) {
  const addTab = root.querySelector('[data-add-saved-tab]');
  addTab?.addEventListener('click', () => void addSavedTab());
  root.querySelector('[data-nav-more]')?.addEventListener('click', openNavMore);
  root.querySelectorAll('[data-market]').forEach((btn) => btn.addEventListener('click', () => goMarket(btn.dataset.market)));
  headerDisposer?.();
  // THE HOLDING FILTER IS CHROME, LIKE THE SCOPE (GLOW-OWNED). One choice in the header narrows every
  // scoped tab and every shared tab built with Add tab; data/scope.js applies it. A change repaints
  // the current view in place — no history entry, so Back never revisits a narrowing since undone.
  const holdingSelect = root.querySelector('[data-holding-filter]');
  syncHoldingControl(root);
  const onHoldingSelect = () => setHoldingCategory(holdingSelect.value);
  holdingSelect.addEventListener('change', onHoldingSelect);
  const offHolding = onHoldingChange(() => {
    syncHoldingControl(root);
    // The Portfolio and Watchlist sheets keep their own lists; repainting them would only close a
    // cell editor the reader may be typing in.
    if (currentTabModule?.meta.scopeIndependent) return;
    keepDraftReading();
    handleRoute(root, { ...router.parseHash(), scope: state.scope });
  });
  // THE WATCHLIST'S LIST IS CHROME TOO (GLOW-OWNED): Bookmarked or Previously owned, picked from
  // the menu on the Watchlist segment. A change repaints the current view in place, exactly as the
  // Holding choice does; data/scope.js applies it.
  const offWatchList = onWatchListChange(() => {
    // The Portfolio and Watchlist sheets keep their own lists, as on a Holding change: only the
    // toggle's own label moves there, so a cell editor the reader is typing in stays open.
    if (currentTabModule?.meta.scopeIndependent) { renderScopeToggle(root, state.scope); return; }
    keepDraftReading();
    handleRoute(root, { ...router.parseHash(), scope: state.scope });
  });
  const offTheme = mountThemeToggle(root.querySelector('[data-theme-toggle]'));
  const offNotifications = notifications.mountBell(root.querySelector('[data-notification-bell]'));
  const offNewsletter = newsletter.mountButton(root.querySelector('[data-brief-button]'));
  const status = statusControl({
    getTimestamp: () => live.getLastDataTick(),
    subscribeTick: live.onGlobalTick,
    onRefresh: () => watch.refreshNow({ tab: currentTabModule?.meta.savedView?.source || state.tab, scope: state.scope, subview: state.subview, params: router.parseHash().params }),
    getRefreshKey: () => JSON.stringify([state.tab, state.scope, effectiveHoldingCategory(), watchList(), state.subview, router.parseHash().params, refreshRegistry.registered().map((r) => r.id)]),
    subscribeContext: (fn) => { const off = subscribe(fn); const offRegistry = refreshRegistry.onChange(fn); return () => { off(); offRegistry(); }; },
  });
  $('#status-mount', root).innerHTML = status.html;
  // NOT `chromeDisposers` — that list is flushed on every route change, and this control is part
  // of the static header. Putting it there would stop its clock the first time the reader changed
  // tab, leaving a pill frozen on whatever it last said.
  const offStatus = status.wire(root);

  // The host's selected company, for the same reason and with the same lifetime: the host can
  // change its selection while the reader is on any tab, so this subscription belongs to the
  // header rather than to whichever tab happens to be mounted.
  const offHostTicker = mountHostTicker($('#host-ticker-mount', root));


  headerDisposer = () => {
    holdingSelect.removeEventListener('change', onHoldingSelect);
    offHolding();
    offWatchList();
    closeWatchListMenu();
    offTheme();
    offNotifications();
    offNewsletter();
    offStatus?.();
    offHostTicker?.();
  };
}

// ---- Route-dependent chrome: workspace dropdown, rail, top tabs, scope toggle ---------------

function handleRoute(root, rawRoute) {
  if (viewDraft && rawRoute.tab !== viewDraft.view.id) viewDraft = null;
  const ws = WORKSPACES.find((w) => w.id === rawRoute.workspace) || WORKSPACES[0];
  const tabModule = workspaceTabs(ws).find((t) => t.meta.id === rawRoute.tab) || (VIEW_ID.test(rawRoute.tab) ? null : ws.tabs[0]);
  if (!tabModule) {
    ++shellRenderRequest;
    currentTabModule?.destroy?.(); currentTabModule = null;
    releaseRouteLoading?.(); releaseRouteLoading = null;
    enterView(null); contentHost.removeAttribute('data-active-tab'); contentHost.removeAttribute('data-saved-view');
    root.querySelector('#saved-view-mount').hidden = true;
    root.querySelector('[data-app-content]').removeAttribute('data-building-tab');
    root.querySelector('[data-add-saved-tab]').disabled = false;
    renderTopNavigation(root, ws, null);
    setRoute({ workspace: ws.id, tab: rawRoute.tab, subview: null, scope: rawRoute.scope || state.scope, params: rawRoute.params || {} });
    contentHost.innerHTML = emptyState({ title: workspace.status().confirmed ? 'This shared tab is unavailable' : 'Loading shared tab…', message: workspace.status().error || 'The workspace will check its saved tabs automatically.' });
    if (!workspace.status().confirmed) void workspace.sync();
    return;
  }
  const subviews = tabModule.meta.subviews || [];
  const requestedSubview = rawRoute.subview || tabModule.meta.savedView?.subview;
  const subviewValid = subviews.some((s) => s.id === requestedSubview);
  const subview = subviewValid ? requestedSubview : subviews[0]?.id || null;
  const scope = rawRoute.scope || state.scope;

  // Tab-owned filter params ride along in the query string so a filtered view is shareable.
  // The shell doesn't interpret them — it just preserves them across route changes.
  const resolved = { workspace: ws.id, tab: tabModule.meta.id, subview, scope, params: { ...(tabModule.meta.savedView?.params || {}), ...(rawRoute.params || {}) } };

  if (state.scope !== scope) setScope(scope);
  setRoute(resolved);
  router.replaceRoute(resolved);
  saveLastRoute(router.buildHash(resolved));

  renderRouteChrome(root, ws, tabModule, resolved);
  mountTab(root, tabModule, resolved);
}

function editScope(root, scope) {
  openScopeEditor({
    scope,
    // Closing the editor commits one route repaint. A zero-delay deferral lets the generic modal
    // finish clearing its own focus trap before the tab starts creating new controls.
    onChanged: () => setTimeout(() => handleRoute(root, router.parseHash()), 0),
  });
}

function renderRouteChrome(root, ws, tabModule, resolved) {
  disposeChrome();
  renderSavedControls(root, tabModule, resolved);
  const bookmarksLink = root.querySelector('[data-header-bookmarks]');
  bookmarksLink.href = router.buildHash({ workspace: ws.id, tab: bookmarks.meta.id, scope: resolved.scope });
  if (tabModule === bookmarks) bookmarksLink.setAttribute('aria-current', 'page');
  else bookmarksLink.removeAttribute('aria-current');
  // Grouped readers share framing from the first navigation paint, including while
  // their renderer loads or the selected scope is empty.
  const group = TAB_GROUPS[tabModule.meta.navigationGroup];
  root.dataset.navigationGroup = group?.id || '';
  root.dataset.readingLayout = (group?.layout || tabModule.meta.layout) === 'table' ? 'table' : 'standard';

  const subtitleEl = $('#brand-subtitle', root);
  if (subtitleEl) subtitleEl.textContent = `${ws.label} · Indian equities`;

  // Portfolio → Watchlist → Universe, widest last. That is the reader's own priority order and it
  // reads left to right as "mine, watched, everything"; reversing it would put the least specific
  // answer first, which is what the old two-option toggle did.
  renderScopeToggle(root, resolved.scope);
  // Personal saved records keep their original company membership after a portfolio exit.
  const sheet = ['portfolio', 'watchlist'].includes(tabModule.meta.id);
  // GLOW-OWNED: the sheets and the Framework family keep their own company lists, so scope does not
  // narrow them, but the header stays put. Hiding Scope and Holding there made the whole bar jump
  // whenever the reader opened Framework. Only Bookmarks keeps the template's hidden selector.
  const ownList = sheet || tabModule.meta.keepScopeControls === true;
  const scopeControls = root.querySelector('[data-scope-controls]');
  scopeControls.hidden = tabModule.meta.scopeIndependent === true && !ownList;
  scopeControls.title = sheet
    ? 'Research scope for the research feeds. Portfolio and Watchlist sheets keep their own company lists.'
    : ownList
      ? `Research scope for the research feeds. ${tabModule.meta.title} keeps its own company list, so the scope does not narrow it.`
      : 'Data scope: Current portfolio, Watchlist (Bookmarked or Previously owned) or the complete Universe.';
  root.querySelector('[data-holding-controls]').title = sheet
    ? 'Holding type for the research feeds. Portfolio and Watchlist sheets keep their own company lists.'
    : ownList
      ? `Holding type for the research feeds. ${tabModule.meta.title} keeps its own company list, so the holding type does not narrow it.`
      : 'Holding type: narrows this tab to the companies the family holds that way (Direct Equity, PMS…), inside the scope. All shows every company.';
  const editMount = $('#scope-edit-mount', root);
  // Current portfolio and Previously owned are the family's book: viewed, never edited here.
  const viewOnly = resolved.scope === 'portfolio' || (resolved.scope === 'watchlist' && isPreviouslyOwned());
  const viewLabel = resolved.scope === 'portfolio' ? 'View current portfolio' : 'View previously owned companies';
  const viewTitle = resolved.scope === 'portfolio' ? 'View holdings from Family Office' : 'View the companies the family held and now holds none of, from the Family Office statements';
  editMount.innerHTML = `
    <button type="button" data-scope-edit aria-label="${viewOnly ? viewLabel : `Edit ${escapeHtml(scopeLabel(resolved.scope))} companies`}"
      title="${viewOnly ? viewTitle : `Add or remove companies from ${escapeHtml(scopeLabel(resolved.scope))}`}"
      class="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-white hover:text-indigo-600 hover:ring-indigo-200">
      <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        ${viewOnly ? '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z"></path><circle cx="10" cy="10" r="2"></circle>' : '<path d="M4 16h3l8.5-8.5a2.1 2.1 0 0 0-3-3L4 13v3Z" stroke-linecap="round" stroke-linejoin="round"></path><path d="m11.5 5.5 3 3" stroke-linecap="round"></path>'}
      </svg>
    </button>`;
  const editButton = editMount.querySelector('[data-scope-edit]');
  const onEdit = () => editScope(root, resolved.scope === 'watchlist' && isPreviouslyOwned() ? 'previous' : resolved.scope);
  editButton.addEventListener('click', onEdit);
  chromeDisposers.push(() => editButton.removeEventListener('click', onEdit));

  // THE WORKSPACE SWITCHER IS GONE FROM THE CHROME.
  //
  // It picked which set of tabs existed — Research Central's five, or Portfolio Analytics' four —
  // and sat next to a scope toggle whose second option is also called "Portfolio". Two controls,
  // one word, and a genuine double-take every time. With only one workspace offered there is
  // nothing left to pick, so the control goes and the tab bar takes the full width.
  //
  // Portfolio Analytics itself is untouched and still routes; see WORKSPACES above.

  // Grouped readers use their existing tab routes as subtabs. Keep the strip mounted across
  // reader, subview and scope changes so keyboard focus and horizontal scroll survive.
  const navigationId = group?.id || resolved.tab;
  const subviewItems = group
    ? ws.tabs.filter((t) => t.meta.navigationGroup === group.id && !t.meta.hideFromNavigation)
      .map((t) => ({ id: t.meta.id, label: t.meta.navigationTitle || t.meta.title }))
    : (tabModule.meta.subviews || []).map((s) => ({ id: s.id, label: s.label, badge: s.badge }));
  const activeSubview = group ? resolved.tab : resolved.subview;
  // These views keep their route metadata while owning a compact selector in their toolbar.
  const hasSubviews = subviewItems.length > 0 && tabModule.meta.subviewNavigation !== 'toolbar';
  const useSubviewTabs = hasSubviews && (group || tabModule.meta.subviewNavigation === 'tabs');
  const subviewMount = $('#subview-mount', root);
  subviewMount.dataset.navigation = group ? 'group' : useSubviewTabs ? 'tabs' : 'views';
  if (!useSubviewTabs || subviewTabs?.tab !== navigationId) {
    subviewTabs?.dispose();
    subviewTabs = null;
  }
  subviewMount.classList.toggle('hidden', !hasSubviews);
  if (!hasSubviews) {
    subviewMount.innerHTML = '';
  } else if (useSubviewTabs) {
    if (subviewTabs) {
      subviewTabs.bar.update(activeSubview);
    } else {
      const bar = tabBar({ tabs: subviewItems, activeId: activeSubview,
        onSelect: group ? goTab : goSubview, label: `${group?.title || tabModule.meta.title} views` });
      subviewMount.innerHTML = bar.html;
      subviewTabs = { tab: navigationId, bar, dispose: bar.wire(subviewMount) };
    }
  } else {
    const subviewPicker = dropdownMenu({
      key: 'subview',
      kicker: 'View',
      valueLabel: subviewItems.find((s) => s.id === resolved.subview)?.label || '',
      items: subviewItems,
      activeId: resolved.subview,
      onSelect: goSubview,
      title: `Switch between ${tabModule.meta.title} views`,
    });
    subviewMount.innerHTML = `
      <div class="w-full max-w-[15rem] rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        ${subviewPicker.html}
      </div>`;
    chromeDisposers.push(subviewPicker.wire(subviewMount));
  }

  // Keep the strip mounted across routes: replacing it resets horizontal scroll and drops
  // keyboard focus on every selection, including changes to the scope or subview.
  renderTopNavigation(root, ws, navigationId);

  document.title = `${tabModule.meta.title} · Glow Central Research`;

  watch.ensureRunning();
}

function renderTopNavigation(root, ws, navigationId) {
  const shared = workspace.snapshot();
  // Which market the reader is in follows the tab on screen, so a deep link lands in the right one.
  const activeTab = workspaceTabs(ws).find((t) => t.meta.id === state.tab) || workspaceTabs(ws).find((t) => t.meta.id === navigationId || t.meta.navigationGroup === navigationId);
  const market = marketOf(activeTab);
  if (activeTab && activeTab !== bookmarks) lastTabByMarket[market] = activeTab.meta.id;
  root.querySelectorAll('[data-market]').forEach((btn) => {
    const on = btn.dataset.market === market;
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-active', on);
  });
  root.dataset.activeMarket = market;
  const privateMarket = market === 'private';
  const sharedOrder = !privateMarket && (shared.navigationRevision ?? shared.revision) > 0 ? shared.order : null;
  const allItems = [...new Map(workspaceTabs(ws).filter((t) => t !== bookmarks && !t.meta.hideFromNavigation && marketOf(t) === market)
    .map(t => {
      const parent = TAB_GROUPS[t.meta.navigationGroup], id = parent?.id || t.meta.id;
      return [id, { id, label: parent?.title || t.meta.navigationTitle || t.meta.title, saved: !!t.meta.savedView }];
    })).values()];
  // The desk opens on Alerts/Portfolio/Watchlist; the rest are added from the "More" picker. A hidden
  // section the reader is actually on (a saved link or a redirect) still shows, so the page is reachable.
  lastNavItems = allItems;
  lastNavArgs = { root, ws, navigationId };
  // Saved custom views (e.g. "Capital Raise", "Mergers") are OPTIONAL like every non-core section —
  // they live in the "More" picker, not the default nav (founder, 24 Nov: only the four core by default).
  // A view the reader is on still shows (deep links, the one they just made), and creating one pins it
  // on that device (addSavedTab → setNavShown), so it never vanishes from under the person who made it.
  // Private Market's few tabs always show; the More picker and Add tab belong to Public Market.
  const optionalIds = privateMarket ? [] : allItems.filter((i) => !CORE_NAV.includes(i.id)).map((i) => i.id);
  updateNavMore(root, optionalIds);
  const addTab = root.querySelector('[data-add-saved-tab]');
  if (addTab) addTab.hidden = privateMarket;
  const tabItems = privateMarket ? allItems : allItems.filter((i) => isNavShown(i.id) || i.id === navigationId);
  const draft = viewDraft && !privateMarket ? { id: viewDraft.view.id, label: viewDraft.view.title } : null;
  const signature = JSON.stringify([market, tabItems, draft]);
  if (topTabs?.workspace === ws.id && topTabs.signature === signature) {
    topTabs.bar.update(navigationId, sharedOrder);
  } else {
    const focusedId = document.activeElement?.closest('#tabbar-mount [data-tab-id]')?.dataset.tabId;
    const scroll = root.querySelector('#tabbar-mount [data-tab-list]')?.scrollLeft || 0;
    topTabs?.dispose();
    // Saved events are reached from the header beside the appearance control.
    const bar = tabBar({ tabs: tabItems, activeId: navigationId, onSelect: goTab, label: privateMarket ? 'Private Market sections' : 'Research sections', orderKey: privateMarket ? null : ws.id,
      sharedOrder, onOrderChange: privateMarket ? null : intent => workspace.edit(intent), draft });
    const tabBarMount = $('#tabbar-mount', root);
    tabBarMount.innerHTML = bar.html;
    topTabs = { workspace: ws.id, signature, bar, dispose: bar.wire(tabBarMount) };
    tabBarMount.querySelector('[data-tab-list]').scrollLeft = scroll;
    if (focusedId) tabBarMount.querySelector(`[data-tab-id="${focusedId}"]`)?.focus({ preventScroll: true });
    bar.update(navigationId, sharedOrder);
  }
}

// The "More" button carries how many optional sections are hidden, and disappears when there are
// none to add. It opens the section picker below.
function updateNavMore(root, optionalIds) {
  const btn = root.querySelector('[data-nav-more]');
  if (!btn) return;
  btn.hidden = optionalIds.length === 0;
  const hidden = optionalIds.filter((id) => !isNavShown(id)).length;
  const count = btn.querySelector('[data-nav-more-count]');
  if (count) count.textContent = hidden ? `· ${hidden}` : '';
}

function rerenderNav() {
  if (lastNavArgs) renderTopNavigation(lastNavArgs.root, lastNavArgs.ws, lastNavArgs.navigationId);
}

// Pick which optional sections show in the menu. The core three always show; toggling is device-local
// and changes nothing about routes, data or the shared tab order — a hidden section stays routable.
function openNavMore() {
  const labels = new Map(lastNavItems.map((i) => [i.id, i.label]));
  const optionalIds = lastNavItems.filter((i) => !CORE_NAV.includes(i.id)).map((i) => i.id);
  const rowHtml = (id) => `<label class="nav-more-row"><input type="checkbox" data-nav-toggle="${id}"${isNavShown(id) ? ' checked' : ''}><span>${escapeHtml(labels.get(id) || id)}</span></label>`;
  openModal(`<div class="nav-more">
    <div class="nav-more-head"><h3>Show sections</h3><p>Choose which sections appear in the menu. Alerts, Portfolio and Watchlist always show; hidden sections stay here and in saved links.</p></div>
    <div class="nav-more-list">${optionalIds.map(rowHtml).join('') || '<p class="nav-more-empty">No extra sections.</p>'}</div>
    <div class="nav-more-actions"><button type="button" data-nav-showall>Show all</button><button type="button" data-nav-reset>Reset to default</button></div>
  </div>`, { size: 'default' });
  const el = document.querySelector('.nav-more');
  if (!el) return;
  const sync = () => el.querySelectorAll('[data-nav-toggle]').forEach((cb) => { cb.checked = isNavShown(cb.dataset.navToggle); });
  el.querySelectorAll('[data-nav-toggle]').forEach((cb) => cb.addEventListener('change', () => { setNavShown(cb.dataset.navToggle, cb.checked); rerenderNav(); }));
  el.querySelector('[data-nav-showall]')?.addEventListener('click', () => { showAllNav(optionalIds); rerenderNav(); sync(); });
  el.querySelector('[data-nav-reset]')?.addEventListener('click', () => { resetNav(); rerenderNav(); sync(); });
}

function disposeChrome() {
  for (const dispose of chromeDisposers) {
    try {
      dispose && dispose();
    } catch (err) {
      console.error('[shell] chrome cleanup failed', err);
    }
  }
  chromeDisposers = [];
}

function mountTab(root, tabModule, resolved) {
  shellRenderRequest++;
  paintedHoldingSignature = holdingSignature();
  paintedWatchlistMembers = watchlistMembers();
  const reqId = shellRenderRequest;
  releaseRouteLoading?.(); releaseRouteLoading = null;
  // A drill panel, modal or workspace opened on the previous view must never survive a route
  // change — it would be showing a row that is no longer on screen. `silent` because the URL
  // is already being rewritten by the navigation that triggered this; letting the overlay run
  // its own onClose would have it fight that write.
  closeDrill();
  closeModal();
  closeWorkspace({ silent: true });

  // A SCOPE NARROWED TO NOTHING IS ANSWERED HERE, ONCE, FOR EVERY TAB.
  //
  // An empty watchlist is a fact about the SCOPE, not about any tab — nine tabs would otherwise
  // each need their own version of the same sentence, and nine copies is nine chances for one of
  // them to say something slightly different (or to render "no results match your filters" over a
  // list the reader has simply never added to, which sends them hunting for a filter to clear).
  //
  // The shell stays generic: it is not interpreting the tab, it is answering a question the header
  // control it owns has just been used to ask.
  const mountable = tabModule.meta.allowEmptyScope === true || !(resolved.scope === 'watchlist' && watchScopeSize() === 0);
  // A holding category that leaves no company in this scope is answered here too, once — not by
  // fifteen tables each saying "no results match your filters" about a filter in the header.
  const held = mountable && tabModule.meta.allowEmptyScope !== true && !tabModule.meta.scopeIndependent ? holdingMembership() : null;
  const holdingEmpty = !!held && holdingScopeEmpty(resolved.scope);
  const nextModule = mountable && !holdingEmpty ? tabModule : null;

  // THE TEARDOWN IS DECIDED AGAINST WHAT WILL ACTUALLY BE MOUNTED, not against the tab the route
  // names — and the first version of this got that wrong in a way that was invisible until two
  // navigations later.
  //
  // Landing on an alerts tab with an empty watchlist takes the branch below, so the module was
  // already `currentTabModule` and `currentTabModule !== tabModule` was false: nothing was
  // destroyed. Its subscriptions stayed live, its in-flight collect finished, and it painted its
  // own table into `contentHost` — which by then belonged to Breakouts. The reader saw Breakouts'
  // chrome over General Alerts' rows, on a page where nothing had thrown and no state was wrong.
  // Exactly the lifecycle failure the module contract in CLAUDE.md is written about, arrived at
  // from the one direction the contract does not cover: a tab the shell decided not to mount.
  if (currentTabModule && currentTabModule !== nextModule) {
    try {
      currentTabModule.destroy?.();
    } catch (err) {
      console.error(`[shell] destroy() failed for "${currentTabModule.meta?.id}"`, err);
    }
  }
  currentTabModule = nextModule;

  if (holdingEmpty) {
    contentHost.innerHTML = holdingEmptyPanel({ tabTitle: tabModule.meta.title, label: held.label, scope: resolved.scope, covered: held.holdings.length > 0 });
    contentHost.querySelector('[data-holding-reset]')?.addEventListener('click', () => setHoldingCategory('all'));
    return;
  }

  if (!nextModule && resolved.scope === 'watchlist' && isPreviouslyOwned()) {
    // Previously owned is the family's book, so there is nothing to add: the panel says so and
    // offers the bookmarked list instead.
    contentHost.innerHTML = previouslyOwnedEmptyPanel({ tabTitle: tabModule.meta.title });
    contentHost.querySelector('[data-watch-list-bookmarked]')?.addEventListener('click', () => setWatchList('bookmarked'));
    return;
  }

  if (!nextModule) {
    contentHost.innerHTML = watchlistEmptyPanel({
      tabTitle: tabModule.meta.title,
    });
    // This is the same editor as the pencil in the header, opened explicitly for Watchlist. The
    // empty state stays on the page the reader chose, and closing after an addition remounts that
    // page with the newly populated scope.
    contentHost.querySelector('[data-watchlist-add]')?.addEventListener('click', () => editScope(root, 'watchlist'));
    return;
  }

  const ctx = {
    scope: resolved.scope,
    subview: resolved.subview,
    root: contentHost,
    live,
    data: state.data,
    params: resolved.params || {},
    get isCancelled() { return shellRenderRequest !== reqId; },
    // Tabs call this to push their own filter state into the URL without touching routing.
    // history.replaceState does NOT fire hashchange, so the router would never see the new
    // params — we re-mount the tab body explicitly. Chrome doesn't depend on params, so only
    // the panel is rebuilt, and a chip click leaves no history entry to back out of.
    setParams(next) {
      const route = { workspace: state.workspace, tab: state.tab, subview: state.subview, scope: state.scope, params: next };
      router.replaceRoute(route);
      saveLastRoute(router.buildHash(route));
      mountTab(root, tabModule, route);
    },
    // Same URL write, but WITHOUT re-mounting the panel. For state that lives in an overlay
    // rather than in the page body: the Deep Dive mirrors its open company and internal tab
    // into the URL so the view is shareable and survives a reload, and re-mounting on every
    // internal tab click would tear down the very overlay doing the writing.
    setParamsQuiet(next) {
      const route = { workspace: state.workspace, tab: state.tab, subview: state.subview, scope: state.scope, params: next };
      router.replaceRoute(route);
      saveLastRoute(router.buildHash(route));
      ctx.params = next;
    },
  };

  // The route chrome (including the newly active tab's visual state) is now in the DOM.
  // Yield to the browser so the reader gets instant visual feedback of their click, then run the
  // heavy data parsing and DOM rendering of the tab content itself.
  // Keep old controls out of reach during that yield: otherwise a fast follow-up search can
  // edit a table that the queued render is about to replace. The current tab still owns its DOM
  // and view state; only the temporary cover is removed before the latest render runs.
  if (contentHost.children.length) releaseRouteLoading = coverTableResults(contentHost.parentElement, contentHost);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => setTimeout(runRender, 0));
  } else {
    setTimeout(runRender, 16);
  }

  async function runRender() {
    if (shellRenderRequest !== reqId) return; // Reader clicked away before this frame
    try {
      // Load only the requested interface. The cover remains until it is ready;
      // shared collectors and retained data continue independently of navigation.
      if (tabModule.load) await tabModule.load();
      if (ctx.isCancelled) return;
      releaseRouteLoading?.(); releaseRouteLoading = null;
      contentHost.setAttribute('data-active-tab', tabModule.meta.id);
      enterView({ root: contentHost, key: tabModule.meta.readingKey || null, source: tabModule.meta.savedView?.source || tabModule.meta.id, preset: tabModule.meta.savedView || null });
      tabModule.render(ctx);
    } catch (err) {
      if (ctx.isCancelled) return;
      releaseRouteLoading?.(); releaseRouteLoading = null;
      console.error(`[shell] render() failed for "${tabModule.meta?.id}"`, err);
      contentHost.innerHTML = emptyState({ title: 'This panel hit a snag', message: String(err?.message || err), icon: '⚠️' });
    }
  }
}

// ---- Navigation intents (all funnel through router.navigate so the URL stays canonical) -----

/**
 * Jump to a workspace's first tab.
 *
 * Nothing in the chrome calls this now that the switcher is gone, and it stays because it is the
 * one place that knows how to enter a workspace correctly — first tab, first sub-view, scope
 * preserved. Whatever brings Portfolio Analytics back calls this rather than reinventing it.
 */
// eslint-disable-next-line no-unused-vars
function goTab(tabId) {
  const ws = WORKSPACES.find((w) => w.id === state.workspace) || WORKSPACES[0];
  // Clicking the active parent retains its selected reader and filters. Entering from another
  // section opens the group's first reader; explicit subtab selections still change readers.
  const activeModule = workspaceTabs(ws).find((t) => t.meta.id === state.tab);
  if (TAB_GROUPS[tabId] && activeModule?.meta.navigationGroup === tabId) return;
  const tabModule = workspaceTabs(ws).find((t) => t.meta.id === tabId || t.meta.navigationGroup === tabId) || ws.tabs[0];
  router.navigate({ workspace: ws.id, tab: tabModule.meta.id, subview: tabModule.meta.savedView?.subview || tabModule.meta.subviews?.[0]?.id || null, scope: state.scope });
}

// Public Market | Private Market: open the tab last used in that market, else its first tab.
function goMarket(market) {
  const ws = WORKSPACES.find((w) => w.id === state.workspace) || WORKSPACES[0];
  const tabs = workspaceTabs(ws).filter((t) => t !== bookmarks && !t.meta.hideFromNavigation && marketOf(t) === market);
  const current = workspaceTabs(ws).find((t) => t.meta.id === state.tab);
  if (current && marketOf(current) === market && current !== bookmarks) return;
  const remembered = tabs.find((t) => t.meta.id === lastTabByMarket[market]);
  const home = remembered || tabs.find((t) => t.meta.id === MARKET_HOME[market]) || (market === 'public' ? workspaceTabs(ws).find((t) => t.meta.id === router.DEFAULT_ROUTE?.tab && marketOf(t) === 'public') : null) || tabs[0];
  if (home) goTab(home.meta.id);
}

// Filter params belong to a specific sub-view, so switching sub-view (or tab, or workspace)
// clears them. Only a scope change keeps them — the same filters still make sense.
function goSubview(subviewId) {
  router.navigate({ workspace: state.workspace, tab: state.tab, subview: subviewId, scope: state.scope });
}

function goScope(scope) {
  keepDraftReading();
  router.navigate({ workspace: state.workspace, tab: state.tab, subview: state.subview, scope, params: router.parseHash().params });
}

// ---- THE SCOPE TOGGLE AND THE WATCHLIST'S LIST MENU (GLOW-OWNED) ---------------------------------
//
// Current portfolio → Watchlist → Universe, widest last. The Watchlist segment carries a caret:
// pressing it switches to Watchlist (on the list last chosen, Bookmarked by default) and opens a
// small menu offering Bookmarked and Previously owned, each with its count. While Watchlist is
// active the segment names the chosen list, so which of the two the page is narrowed to is visible
// at a glance; its width is fixed for the longer name, so the header does not move when the list
// changes. Read the active scope by its `data-value`, never by the label.
let watchMenuPending = false;
let watchMenu = null; // { el, button, off }

function renderScopeToggle(root, scope) {
  const toggleMount = $('#scope-toggle-mount', root);
  if (!toggleMount) return;
  toggleMount.__dispose?.();
  const listName = isPreviouslyOwned() ? 'Previously owned' : 'Bookmarked';
  const toggle = segmentedToggle({
    options: SCOPES.map((value) => value === 'watchlist'
      ? { value, label: scope === 'watchlist' ? listName : scopeToggleLabel(value), width: 8.5, menu: true,
        short: scope === 'watchlist' ? (isPreviouslyOwned() ? 'Prev. owned' : 'Bookmarked') : scopeToggleLabel(value),
        title: `Watchlist — ${listName}. Press to choose Bookmarked or Previously owned.` }
      : { value, label: scopeToggleLabel(value), width: value === 'portfolio' ? 7.75 : 5, short: value === 'portfolio' ? 'Current' : scopeToggleLabel(value) }),
    activeValue: scope,
    onChange: goScope,
    onMenu: (value, button) => {
      if (state.scope !== 'watchlist') { watchMenuPending = true; goScope('watchlist'); return; }
      if (watchMenu) closeWatchListMenu();
      else openWatchListMenu(button);
    },
  });
  // A keyboard reader who just chose a list keeps their place: the re-rendered segment takes focus back.
  const focused = toggleMount.contains(document.activeElement) ? document.activeElement.closest('[data-value]')?.dataset.value : null;
  toggleMount.innerHTML = toggle.html;
  toggleMount.__dispose = toggle.wire(toggleMount);
  if (focused) toggleMount.querySelector(`[data-value="${focused}"]`)?.focus({ preventScroll: true });
  if (watchMenuPending && scope === 'watchlist') {
    watchMenuPending = false;
    const button = toggleMount.querySelector('[data-segment-menu]');
    if (button) requestAnimationFrame(() => openWatchListMenu(button));
  } else if (watchMenu && scope !== 'watchlist') closeWatchListMenu();
}

function openWatchListMenu(button) {
  closeWatchListMenu();
  if (!button?.isConnected) return;
  const current = watchList();
  const counts = { bookmarked: watchlist.size(), previous: coverage.previouslyOwned().length };
  const notes = {
    bookmarked: 'Companies starred on any table',
    previous: 'Held directly, via PMS or AIF — now at zero',
  };
  const el = document.createElement('div');
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', 'Watchlist list');
  el.dataset.watchListMenu = '';
  el.className = 'watch-list-menu';
  el.innerHTML = WATCH_LISTS.map(([id, label]) => `
    <button type="button" role="menuitemradio" aria-checked="${id === current}" data-watch-list="${id}" class="watch-list-option">
      <span class="watch-list-check" aria-hidden="true">${id === current ? '✓' : ''}</span>
      <span class="watch-list-text"><span class="watch-list-name">${escapeHtml(label)}</span><span class="watch-list-note">${escapeHtml(notes[id])}</span></span>
      <span class="watch-list-count" data-watch-list-count>${counts[id]}</span>
    </button>`).join('');
  document.body.append(el);
  const place = () => {
    const r = button.getBoundingClientRect();
    const width = el.offsetWidth || 260;
    el.style.top = `${Math.round(r.bottom + 6)}px`;
    el.style.left = `${Math.round(Math.max(8, Math.min(r.left, window.innerWidth - width - 8)))}px`;
  };
  place();
  button.setAttribute('aria-expanded', 'true');
  const choose = (id) => {
    closeWatchListMenu({ focus: true });
    if (!setWatchList(id) && state.scope !== 'watchlist') goScope('watchlist');
  };
  const onClick = (e) => { const option = e.target.closest('[data-watch-list]'); if (option) choose(option.dataset.watchList); };
  const items = () => [...el.querySelectorAll('[data-watch-list]')];
  const onKey = (e) => {
    const list = items(), at = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeWatchListMenu({ focus: true }); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus(); }
    else if (e.key === 'Tab') closeWatchListMenu();
  };
  const onOutside = (e) => {
    if (el.contains(e.target) || button.contains(e.target) || e.target.closest?.('[data-segment-menu]')) return;
    closeWatchListMenu();
  };
  el.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  watchMenu = { el, button, off: () => {
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
  } };
  (el.querySelector('[aria-checked="true"]') || el.querySelector('[data-watch-list]'))?.focus({ preventScroll: true });
}

function closeWatchListMenu({ focus = false } = {}) {
  if (!watchMenu) return;
  const { el, button, off } = watchMenu;
  watchMenu = null;
  off();
  el.remove();
  if (button?.isConnected) {
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus({ preventScroll: true });
  }
}

// A tab being built keeps the filters chosen so far when the scope or holding repaints it.
function keepDraftReading() {
  if (viewDraft && currentTabModule?.meta.id === viewDraft.view.id && (hasTableReading(contentHost) || contentHost.querySelector('[data-ai-search], [data-news-search]'))) {
    const reading = captureTableReading(contentHost);
    reading.extras = currentTabModule.getSavedView();
    viewDraft.view = { ...viewDraft.view, reading, subview: state.subview, params: router.parseHash().params };
  }
}

function syncHoldingControl(root) {
  const select = root.querySelector('[data-holding-filter]');
  if (!select) return;
  // Only the categories some company carries are offered (the book's lines and the family's private
  // companies), so the list follows the book as it syncs; a category no company carries reads as All.
  const options = offeredHoldingOptions(), key = options.map(([id]) => id).join(',');
  if (select.dataset.options !== key) {
    select.innerHTML = options.map(([id, label]) => `<option value="${id}">${escapeHtml(label)}</option>`).join('');
    select.dataset.options = key;
  }
  const category = effectiveHoldingCategory();
  select.value = category;
  // Narrowed is a state the reader must be able to see at a glance, on every tab — and the value is
  // in the title too, for the icon-sized form Ask Research's one-row header uses.
  select.toggleAttribute('data-active', category !== 'all');
  select.title = `Holding: ${holdingCategoryLabel(category)}`;
}

// ---- Small local dropdown, used by the sub-view picker -------------------------------------
// (Not in ui/components.js because it's specifically about app navigation chrome, not a
// general-purpose primitive other tabs would reuse.)

function dropdownMenu({ key, kicker, valueLabel, items, activeId, onSelect, title = '' }) {
  const html = `
    <div class="relative" data-dd="${escapeHtml(key)}">
      <button type="button" data-dd-trigger ${title ? `title="${escapeHtml(title)}"` : ''} class="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50">
        <span class="min-w-0">
          <span class="block truncate text-[11px] font-bold uppercase tracking-wider text-slate-400">${escapeHtml(kicker)}</span>
          <span class="block truncate text-sm font-bold text-slate-900">${escapeHtml(valueLabel)}</span>
        </span>
        <svg data-dd-chevron class="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="m5 8 5 5 5-5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <div data-dd-menu class="scrollbar-thin absolute left-0 right-0 z-30 mt-1 hidden max-h-80 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-slate-200">
        ${items
          .map(
            (item) => `
          <button type="button" data-dd-id="${escapeHtml(item.id)}" class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
              item.id === activeId ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'
            }">
            <span class="truncate">${escapeHtml(item.label)}</span>
            ${item.id === activeId ? '<span class="ml-auto shrink-0 text-indigo-600">✓</span>' : ''}
          </button>`
          )
          .join('')}
      </div>
    </div>`;

  function wire(root) {
    const wrap = root.querySelector(`[data-dd="${key}"]`);
    if (!wrap) return () => {};
    const trigger = wrap.querySelector('[data-dd-trigger]');
    const menu = wrap.querySelector('[data-dd-menu]');
    const chevron = wrap.querySelector('[data-dd-chevron]');

    function toggle(open) {
      menu.classList.toggle('hidden', !open);
      chevron.style.transform = open ? 'rotate(180deg)' : '';
    }
    function onTriggerClick(e) {
      e.stopPropagation();
      toggle(menu.classList.contains('hidden'));
    }
    function onMenuClick(e) {
      const btn = e.target.closest('[data-dd-id]');
      if (!btn) return;
      toggle(false);
      onSelect(btn.dataset.ddId);
    }
    function onDocClick(e) {
      if (!wrap.contains(e.target)) toggle(false);
    }
    function onKeydown(e) {
      if (e.key === 'Escape') toggle(false);
    }

    trigger.addEventListener('click', onTriggerClick);
    menu.addEventListener('click', onMenuClick);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeydown);

    return () => {
      trigger.removeEventListener('click', onTriggerClick);
      menu.removeEventListener('click', onMenuClick);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeydown);
    };
  }

  return { html, wire };
}
