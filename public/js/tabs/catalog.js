// Navigation metadata stays available before any tab's renderer is loaded.
// Renderers use these same objects so labels, scopes and subviews cannot drift.
import { AI_ALERT_WINDOW_DAYS } from '../core/alert-window.js';

// Navigation groups share chrome while their readers retain their own routes and lifecycles.
export const TAB_GROUPS = Object.freeze({
  alerts: { id: 'alerts', title: 'Alerts', layout: 'table' },
  announcements: { id: 'announcements', title: 'Announcements' },
  earnings: { id: 'earnings', title: 'Earnings' },
  // Keep the parent distinct from the saved `news` reader route.
  'news-section': { id: 'news-section', title: 'News' },
});

export const TAB_META = Object.freeze({
  // Glow-owned sheets keep their own membership; research scope still stays visible in the header.
  portfolio: { id: 'portfolio', title: 'Portfolio', subviews: [], allowEmptyScope: true, scopeIndependent: true, savedViewAvailable: false },
  watchlist: { id: 'watchlist', title: 'Watchlist', subviews: [], allowEmptyScope: true, scopeIndependent: true, savedViewAvailable: false },
  // GLOW-OWNED: the desk's scoring framework over the tracked universe — five criteria at 0-2 plus a
  // Governance Pass/Fail gate, typed by the desk and shared. Universe-wide, so scope does not apply.
  framework: {
    id: 'framework',
    title: 'Framework',
    subtitle: 'Score every company on the desk’s framework — five criteria at 0–2 plus a Governance gate. Typed by the desk, shared.',
    // Folded into the unified Framework tab (id 'funnel', titled "Framework"): its Qualitative view and
    // deep-dive now live there. Kept routable (hidden from the tab bar) so the editable scoring grid and
    // saved/deep links still resolve. Two lists, one scorecard: the client's list and the best stocks.
    hideFromNavigation: true,
    subviews: [],
    scopeIndependent: true,
    // The header's Scope and Holding stay visible (they set the research feeds' scope); see shell.js.
    keepScopeControls: true,
    allowEmptyScope: true,
    savedViewAvailable: false,
  },
  // GLOW-OWNED: the screening funnel — a universe narrowed in named stages (market cap → sector →
  // quantitative → qualitative → valuation) to a short, high-conviction list. Every threshold is an
  // editable default; nothing is hardcoded. Scope-independent: it IS the universe screener.
  funnel: {
    id: 'funnel',
    title: 'Framework',
    subtitle: 'Screen the universe in stages down to a short, high-conviction list — then flip the table to the desk’s qualitative Framework (five criteria at 0–2 plus a Governance gate), ranked. Every threshold is editable.',
    subviews: [],
    scopeIndependent: true,
    // Keep the header still: Scope and Holding stay visible here, as on the two sheets (shell.js).
    keepScopeControls: true,
    allowEmptyScope: true,
    savedViewAvailable: false,
  },
  'ai-alerts': {
    id: 'ai-alerts',
    title: 'AI Alerts',
    navigationGroup: 'alerts',
    subtitle: `Important portfolio events from the last ${AI_ALERT_WINDOW_DAYS} days.`,
    subviews: [],
  },
  'ai-insights': {
    id: 'ai-insights',
    title: 'AI Insights',
    navigationGroup: 'alerts',
    layout: 'table',
    subtitle: 'A one-page read on each holding — what we like, what we don\'t, and a verdict.',
    // Folded into the unified Framework tab: the full "5-minute" one-pager opens from a company there.
    // Hidden from the Alerts group (it is a research view, not an alert) but kept routable so the
    // one-pager, the "Run a company" flow and saved/deep links still resolve.
    hideFromNavigation: true,
    subviews: [],
    scopeIndependent: true,
    keepScopeControls: true,
    allowEmptyScope: true,
    savedViewAvailable: false,
  },
  'ask-research': {
    id: 'ask-research',
    title: 'Ask Research',
    // Removed from the tab strip; saved research and newsletter links still resolve.
    hideFromNavigation: true,
    savedViewAvailable: false,
    subtitle: 'Ask across every dashboard tab.',
    subviews: [],
    allowEmptyScope: true,
  },
  'daily-alerts': {
    id: 'daily-alerts',
    title: 'All Alerts',
    navigationGroup: 'alerts',
    layout: 'table',
    subtitle: 'Opens on Today (IST); older retained alerts remain available through All history.',
    // No rail. This is one stream and splitting it by feed would rebuild the tabs it exists to
    // collapse — the feed filter in the toolbar does that job without costing a navigation.
    subviews: [],
  },
  'ai-recommendations': {
    id: 'ai-recommendations',
    title: 'AI Recommendations',
    navigationTitle: 'Recommendations',
    navigationGroup: 'alerts',
    // Deprioritised (20 Nov): hidden from the Alerts sub-tabs for now, module and route kept so
    // AI Insights "open one-pager" links and saved routes still resolve and it can return later.
    hideFromNavigation: true,
    layout: 'table',
    subtitle: 'Ideas to research from the universe, screened on published fundamentals — each shown with its basis.',
    subviews: [],
    scopeIndependent: true,
    keepScopeControls: true,
    allowEmptyScope: true,
    savedViewAvailable: false,
  },
  'bookmarks': { id: 'bookmarks', title: 'Bookmarks', subtitle: 'Your saved research, kept together.', subviews: [], allowEmptyScope: true, scopeIndependent: true, savedViewAvailable: false },
  'earnings-hub': {
    id: 'earnings-hub',
    title: 'Earnings Hub',
    navigationTitle: 'Results',
    navigationGroup: 'earnings',
    subtitle: 'Live quarterly results across the listed universe, updated as companies report.',
    // No sub-views: this tab is one table. The shell hides the rail entirely when this is empty.
    subviews: [],
  },
  'concall': {
    id: 'concall',
    title: 'Con-call',
    navigationTitle: 'Concall',
    navigationGroup: 'earnings',
    subtitle: 'The complete Screener concall document index, enriched with current-quarter third-party analysis.',
    // No sub-views: the shell hides the rail entirely when this is empty and the table spans the
    // full width. The schedule is an overlay, not a second page.
    subviews: [],
  },
  'private-market-news': {
    id: 'private-market-news', title: 'Private Market', navigationGroup: 'news-section',
    subtitle: 'Indian startup funding and M&A, across Inc42, Entrackr, ET, Mint and a dozen more.', subviews: [],
    // GLOW-OWNED: the scope applies here. Portfolio is the family's private companies. It is a
    // saveable view like its News siblings (Public Market, Public Chatter) — so it appears in the
    // "Build a Tab" picker. Dropping savedViewAvailable:false was the whole fix for the missing option.
    allowEmptyScope: true,
  },
  'public-chatter': {
    id: 'public-chatter',
    title: 'Public Chatter',
    navigationGroup: 'news-section',
    subtitle: 'What retail is actually discussing, across ValuePickr, TradingQnA and Google News.',
    // Coverage and Telegram are simple tabs inside this page.
    subviews: [],
    // Telegram has no company scope, so an empty watchlist must not hide the page. Coverage keeps
    // its own scope-aware empty state.
    allowEmptyScope: true,
  },
  'breakouts': {
    id: 'breakouts',
    title: 'Screens',
    subtitle: 'Daily technical scoring and captured prices across the NSE 500 and every listed holding — 16 rules, 24 points.',
    subviewNavigation: 'tabs',
    subviews: [
      { id: 'momentum-scanner', label: 'Momentum Scanner' },
      { id: 'strong-breakouts', label: 'Strong Breakouts' },
      { id: 'technical-scanner', label: 'Technical Scanner' },
      { id: 'fii-accumulation', label: 'FII Accumulation' },
    ],
  },
  'super-investors': {
    id: 'super-investors',
    title: 'Super Investors',
    subtitle: 'Superstar-investor and institutional holdings, quarter on quarter and month on month.',
    subviewNavigation: 'toolbar',
    subviews: [
      { id: 'superstar-investors', label: 'Superstar Investors' },
      { id: 'institutions', label: 'Institutions' },
    ],
  },
  'news': {
    id: 'news',
    title: 'News',
    navigationTitle: 'Public Market',
    navigationGroup: 'news-section',
    subtitle:
      'Company news, updated automatically. Opens on Today (IST); choose another period up to 30 days or This month. ' +
      'Undated stories have their own filter; older news stays saved in All Alerts.',
    subviews: [],
  },
  'ipos': { id: 'ipos', title: 'IPOs', navigationGroup: 'announcements', subtitle: 'Official public-issue filings, including unlisted issuers. Newest filings first.', allowEmptyScope: true, subviews: [] },
  'corp-announcements': {
    id: 'corp-announcements',
    title: 'Corp Announcements',
    navigationTitle: 'Corporate Announcements',
    navigationGroup: 'announcements',
    subtitle: '',
    subviews: [],
  },
  'corporate-actions': {
    id: 'corporate-actions',
    title: 'Corporate Actions',
    navigationGroup: 'announcements',
    subtitle: 'One deduplicated feed of NSE actions, enriched with Screener ratios, terms, prices and additional records.',
    subviews: [],
  },
  'nse-filings': {
    id: 'nse-filings',
    title: 'NSE Filings',
    // Retain saved filing routes and source history without a separate tab button.
    hideFromNavigation: true,
    subtitle: 'Search captured NSE filing history by company or ticker, with live updates.',
    subviews: [],
  },
  'insider-trades': {
    id: 'insider-trades',
    title: 'Bulk/Block Deal',
    navigationGroup: 'announcements',
    subtitle: '',
    subviews: [],
  },
  'mutual-funds': {id:'mutual-funds',title:'Mutual Funds',subtitle:'Fund returns, category comparisons and company ownership.',layout:'table',subviewNavigation:'tabs',subviews:[
    {id:'company-holdings',label:'Company Holdings'}, {id:'all-schemes',label:'All Schemes'}, {id:'category-performance',label:'Category Performance'}
  ]}
});
