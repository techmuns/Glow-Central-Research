# CLAUDE.md — working rules for this repo

**Glow deployment:** Read [docs/GLOW-TEMPLATE-SYNC.md](docs/GLOW-TEMPLATE-SYNC.md) first. Its statement-book adapter, credentials, palette and extra tabs supersede the Sattva-specific workbook/activation notes retained below.

**Shared interface parity (14 October 2026):** Follow Sattva's shared navigation, readers and
features; Portfolio and Watchlist are Glow's only extra top-level tabs. Keep both sheets and
Glow's own holdings, watchlist and stored edits. The global research scope selector stays
visible on the sheets without changing their membership. The current parity contract in
`docs/GLOW-TEMPLATE-SYNC.md` supersedes older tab-retention and scope-hiding notes below.

**Holding filter (28 October 2026, GLOW-OWNED):** the header's Holding select beside Scope
applies to every scoped tab and every Add-tab view. `core/holding-filter.js` holds the choice;
`data/scope.js` applies it, so new scope code inherits it. Never add a per-tab Holding control.
It offers only categories some company carries (book lines and the family's private companies);
a remembered category none carries reads as All. All changes nothing; sheets keep their own
membership. See `docs/GLOW-TEMPLATE-SYNC.md`.

**Current portfolio and the Watchlist's two lists (5 November 2026, GLOW-OWNED):** the Portfolio
scope reads **Current portfolio** (the Portfolio TAB keeps its name). Pressing **Watchlist** switches
to it and opens a menu: **Bookmarked** (the shared watchlist, the default) or **Previously owned** —
every company the family held directly, through PMS or through an AIF and now holds none of, with
its last-held date. While Watchlist is active the segment names the chosen list (fixed width; read
the active scope by `data-value`, never its label). `core/watch-list-choice.js` holds the choice (device-remembered, like Holding);
`data/scope.js` applies it under the scope id `watchlist`, so `scopeTickers`/`scopeMatcher`/
`filterByScope`/`watchScopeCompanies()` answer the chosen list and every scoped tab inherits it. Never
read `watchlist.all()/size()/tickers()/has()` for scope membership — that is Bookmarked only. The list
is built by `scripts/lib/previously-owned.mjs` (from `build-book.mjs`) into
`portfolio-companies.json → previouslyOwned` from the book's dated trades and capital-gain lots plus
nil-balance AIF funds. A company is listed only where EVERY account that traded it confirms the
zero (a holdings statement dated after its last trade, a liquidated mandate's tape, or a nil
balance); the rest are named under `unconfirmed`. `coverage.previouslyOwned()` drops anything the
current book holds again, so a re-bought company moves back to Current portfolio automatically.
The Holding choice reads each entry's former `holdingCategories`. The eye beside the toggle opens a
read-only view. `verify-previously-owned.mjs` and `verify-previously-owned-ui.mjs` are the tests.

Glow’s All Schemes view opens by default. Its search bar offers the feed’s category labels;
multiple categories combine by OR, while typed words narrow the selected schemes. Keep chips
removable and preserve selections across repaints. `js/ui/fund-search.js` owns the control;
the shared table uses its predicate for rows, counts and export.

Corporate Announcements offers company-name/ticker suggestions through the existing Worker
`/api/stock-search` route, supplemented by saved companies. Selecting a company filters by its
verified exchange identity, not headline mentions. Keep the removable selection through feed
repaints, and apply the same company, free-text, date and filing-type filters to rows, counts and
export. Scope remains explicit; unavailable search retains local matches. Search does not certify
that a company's latest filing has been captured or trigger collection/model work.

Read this before touching anything. `docs/SPEC.md` has the product detail;
`docs/DATA-CONTRACTS.md` has every JSON shape.

**Reading defaults (updated 15 September 2026):** News and All Alerts open on Today.
All Alerts search respects the visibly selected date interval. Use All history or a company
"See all" link for older evidence; typing a search must not silently bypass the interval.
When a large table applies filters, show pulsing empty rows while preserving its dimensions and
controls. Small local filters remain immediate. Background refreshes retain usable matching rows;
pending reads with no matching rows show placeholders until they complete or fail.
Scope, tab and full-view filter changes cover the previous view until its replacement is ready,
so a follow-up interaction cannot target controls that are about to be replaced.
Both offer Today, Last 3/7/14/30 days, This month (IST) and undated records. All Alerts also keeps
All history / Older than 30 days and its separate Upcoming horizon; company "See all" links open
the complete company history. These are display defaults, not deletion or collection rules.
All Alerts streams newly received rows directly inside Till Today, with no separate live banner.
The first screen enters one row every 110ms (at most 12 staged rows); the complete filtered model
is immediately available to counts, search and export. Reduced motion, changed filters and hidden
pages bypass the entrance queue. Existing visible-page 90-second checks and source cadence remain
unchanged. All Alerts retains its original reading anchor across overlapping feed paints
and the bounded post-paint measurement window; fresh reader input cancels correction.
`verify-reading-anchor-ui.mjs` covers late row geometry and cancellation independently of
source data. Keep the full-data scroll-position assertion strict. Initial history and scope changes establish baselines; only later new identities get
NEW badges. Receipt time stays separate from publication time. Preserve chronological ordering,
reading anchors and source coverage details in Sources.
IPO Filings opens on Last 7 days (IST), retaining All captured and longer/undated choices;
explicit company links still open that issuer's complete captured history.
News uses `recentNews`, separate from the full-history `news` reader in All Alerts / research.
`news-window.js` owns the inclusive IST presets and undated choice; This month may span 31 days.
Only overlapping archive months load, and a verified archive-derived head can avoid duplicate
monthly downloads. Keep capture/retention unchanged, preserve failed-refresh data and reader
filters, and test both recent delivery and older-history access. See the reliability contract.

**AI Alerts layout (28 October 2026, GLOW-OWNED):** Compact is the default; the heading's
Compact | Detailed switch is remembered on the device (`glow:ai-alerts:layout:v1`) and Detailed is
the existing cards, unchanged. Compact is the Detailed cards FILTERED (`js/data/ai-alerts-compact.js`,
pure): one row per company — company, CMP, market cap (shares × CMP, `sheet-market.marketCap`), the
lead item in at most 60 words, and the whole row opens its source. It leaves out the `technicals`
feed (RSI, volume, breakouts, day moves) and call/meeting date notices (con-call and earnings-call
intimations, live/recording notices, analyst meets, board-meeting intimations; transcripts,
presentations and board outcomes stay); a company left with nothing material appears only in
Detailed and is counted in the status pill's title, not in a note on the page. Repetition is folded:
a quarterly result's data, filing and write-ups are one row opening the company's own filing; a
story leads one row only; chatter snapshots lead last. The text is the card's own claim, never "Sources disagree —
check both directions below". The family's price levels stay. Counts and archive follow the rows.
`verify-ai-alerts-compact.mjs` and `verify-ai-alerts-compact-ui.mjs` are the tests; suites written for
the cards opt into Detailed through `scripts/lib/ai-alerts-layout.mjs`.
Every Compact row carries an always-visible ✕ in its top-right corner (29 October 2026): the same
device archive as Detailed's Archive button; the row leaves on transform/opacity and the rows below
close the gap with a transform-only FLIP; a keyboard press archives with no motion and moves focus
to the next row's ✕; the Archived view shows a restore control in the same place. Broker reports
open from a pill button — report icon, count, the calls in short and an explicit Show ⌄ / Hide ⌃
segment (filled when open) — on broker-led rows too, into one attached panel; pointing at the pill,
the ✕ or the panel does not light the row's "open source" cues.

**The list holds still while it updates (29 October 2026, shared; the user: "update silently in the
back and things stack on top").** Background re-checks used to re-sort every repaint (recorded live: one
update moved 57 of 67 rows, visible rows jumped 77–240px). The order follows the ranking only until the
first completed read (with holding sizes) or the reader's first scroll/touch/key/click; then a background
update never moves a listed row: content updates in place, a new company — or one whose latest material
signal is newer — stacks on top marked NEW (announced politely); a reader scrolled into the list is not
interrupted at all — arrivals WAIT behind a sticky "↑ N new alerts" pill (in Detailed's two-column grid one
card on top re-flows every card below into the other column) until it is pressed or the reader scrolls back
to the top; and only the reader's own sort,
filter, search, layout or scope change re-sorts. A row a read in flight has not re-reported is kept until
the read completes. During a re-check the ranking scores each `pending` source as its last completed read
left it (`lastSettledFeeds`), so badges and context do not flip; the status pill still shows the real
states. A private-bridge RECONNECT (`fn(-1, { reconnect: true })`, same session) keeps the public list and
re-reads sizes quietly; only a sign-out (auth-required) blanks it.

**Search is company-first (29 October 2026, shared; "icici bank" returned seven companies).**
`ui/ai-alert-search.js` is the one matcher (`matchesSearch` delegates to it): words that name a company —
name without Ltd/Limited, ticker, common exchange abbreviations (Natl, Insu, …), plurals — show those
companies, best first; a named company plus a topic needs the topic in one line of its own evidence; a
plain topic needs every word together in ONE field (two-letter words and up), never words scattered
across different reports. Weaker matches are counted as "mentions", one click away. The box is an ARIA
combobox with a keyboard typeahead (↑/↓/Enter/Esc) and marked matches; the browser's own × is hidden.
`verify-ai-alert-search.mjs` and the Compact UI suite are the tests.

**Scope switches paint at once (29 October 2026, shared).** The tab keeps each scope's last view in
memory (same IST day, membership and session; cleared on any private-book invalidation) and, the first
time, narrows the ranked Universe view (`narrowReport`, provisional: replaced, never merged). Feed rows
are DATA — a function on a `FEEDS` row made every offline save throw `DataCloneError` for a week — and
every whole-history loop in the assembly and ranking is a yielding step. See
`docs/AI-ALERTS-SCOPE-SWITCH-2026-10-29.md`.

**Broker reports (28 October 2026, GLOW-OWNED):** the `broker-reports` alert source reads
`public/data/broker-reports.json`, built on the runner by `scripts/build-broker-reports.mjs` from the
Telegram research channel's artifact after every collection (`broker-reports-refresh.yml`, hourly
fallback) — never the 10 MB archive in the browser. `js/data/broker-reports-shared.js` parses each
post into one report per broker and company: broker, rating and target only where printed, stated
upside/downside, the cited words verbatim, the post link. A stance exists only with a printed rating
word; no target is derived from an upside. Names resolve through `scripts/lib/company-index.mjs` with
a group-company refusal (M&M Financial is not M&M); unresolved names are counted. Material: an
initiation, a downside or bearish call, a rating change against the broker's previous rated report,
a stated target/rating revision, or two or more brokers in the 14-day window. Compact shows a
company's broker views as one summary row (or a line under its lead) that lists each report on demand.

AI Alerts' Newest first section is a bounded scrolling timeline. It shows all current card
records, loads older retained evidence on demand through one shared history read, and keeps a
reader's row anchored when new events arrive. Preserve the recent ranking window, source/type
filters, view/account cleanup and no-model-work-on-scroll contract. See the 28 September timeline
section in `docs/INTELLIGENCE-RELIABILITY.md`; it supersedes the older four-row preview notes.

**Navigation (28 September 2026):** Ask Research is removed from the customer tab registry.
AI Alerts is first/default. Old Ask Research routes redirect to AI Alerts with scope and query
parameters intact; feature flags must not restore the tab. Retained research-component tests use
`scripts/lib/research-ui-fixture.mjs`, never a customer-facing registration switch. Shared research
APIs, stored conversations and the in-flight upgrade guard remain unchanged.

**Navigation (12 October 2026, GLOW-OWNED):** two desk sheets, **Portfolio** and **Watchlist**, sit
straight after AI Alerts, followed by Corp Announcements, News and then All Alerts. AI Alerts stays
first and default. Both sheets are scope-independent (each IS the list it is named for). See
*Portfolio and Watchlist — the desk's two sheets* below before changing a column.

**The Framework popup's 5-Minute Idea is generated ONCE for the whole desk (26 November 2026,
GLOW-OWNED; the user: "once a 5 minute stock idea is generated it should be there for every user").**
`data/framework-idea.js` reads the shared store (`/api/framework-idea`), then the committed archive
(`public/data/framework-ideas/`, written by `framework-ideas-archive.yml` after every save), then this
device's mirror. A read has four answers — found / none / unreadable / no-store — and only a successful
read may say "none"; the block opens on "Looking for a saved copy…", never on Generate; a generation
outlives its popup and saves itself; Regenerate is two-step. **A change to any module under
`public/js/` must advance a segment in `public/sw.js`** — #1600 did not, and every returning reader
kept the old popup. `verify-framework-idea.mjs` and `verify-framework-idea-ui.mjs` are the tests;
`docs/DATA-CONTRACTS.md` → *The shared 5-Minute Idea reports* has the shapes.

---

## Hard rules

Public Chatter correction (21 September 2026): `chatter-sentiment.js` owns the customer summary
of source tags. Both directions present means Mixed; a single direction needs a majority of all
mentions with no opposing tags; missing/inconsistent counts are Unconfirmed. Preserve the raw
provider aggregate separately. This supersedes older instructions to repeat its company band.
Chatter evidence on AI cards opens `public-chatter?open=mentions` with the exact topic and company.
Snapshot dates must not be described as individual publication dates. Verify with
`verify-chatter-sentiment.mjs` and `verify-chatter-reliability-ui.mjs`.
Mention cards read newest first by parsed source publication time, with undated items last.
Scrolling reveals older cards and, in captured history, older months; keep the buttons for
keyboard access and explicit retries. Refreshes preserve the reader's visible mention.

1. **Follow `AGENTS.md`: create a `codex/*` branch and pull request for every change.**
   Never commit, push or reset directly on `main`. Address review feedback and merge after
   required checks pass, respecting review gates and the user's production-action limits.
   **Label a finished pull request `merge-when-green`** and it squash-merges itself when the Verify
   run for its head commit passes (`.github/workflows/merge-when-green.yml`); without the label it
   waits for somebody to notice the green run. Leave the label off anything unfinished or held.
2. **No deployment build step, no bundler, no framework, no npm dependencies for the app itself.**
   Vanilla ES modules, served as static files. If you find yourself adding a `package.json`
   for the front-end, stop — that's out of contract.
   (Node 22 scripts under `scripts/` that refresh data are fine and expected.)
   **This binds `scripts/` too**: there is no `package.json` anywhere and no `node_modules`. When a
   script needs a capability, build the small version of it in `scripts/lib/` rather than reaching
   for a package — `xlsx-read.mjs` reads .xlsx workbooks with `node:zlib` and a tag scanner, because
   a one-off data import is not the thing that should introduce a dependency tree. `npx wrangler`
   and `npx playwright` are invoked on demand and installed nowhere.
3. **Everything must run by opening the static site.** Verify before pushing:
   `python3 -m http.server 8080 -d public`, then drive it with Playwright.
   Zero console errors is the bar.
4. Tailwind is precompiled into committed `public/css/tailwind.css`; never reintroduce the browser
   compiler. After changing utility classes, regenerate it with:
   `npx --yes tailwindcss@3.4.17 -c tailwind.config.cjs -i scripts/tailwind-input.css -o public/css/tailwind.css --minify`.
   The source entry is `scripts/tailwind-input.css`; the content/font config is
   `tailwind.config.cjs`. Commit the generated stylesheet. The on-demand CLI is a maintenance
   tool, not an app dependency or a deployment step.
5. Support light and dark themes. The header toggle remembers the reader's choice; without a
   saved choice, follow the operating system. Use the shared theme tokens for surfaces, text,
   borders and semantic states, including dialogs and new tabs. Printing stays light.
6. **Current data and continuous history are a standing user requirement across every tab.**
   Opening or returning to the dashboard must automatically revalidate the relevant feeds;
   background collection must retain history and recover missed intervals where possible.
   “Connected” is not proof of freshness or completeness. Never conceal stale, failed or
   partial checks behind “Up to date”. This explicitly includes NSE Filings and all four
   Insider Trades categories. Follow `AGENTS.md` and the acceptance criteria in
   `docs/INTELLIGENCE-RELIABILITY.md`; disclose any unverified coverage or source limitations.

---

## Stack

| Concern | Choice |
| --- | --- |
| Markup | `public/index.html`, single entry |
| CSS | Committed precompiled Tailwind + a small `:root` token block in `index.html` |
| Fonts | Inter 400–800 (body), Plus Jakarta Sans 600–800 (headings, `.font-display`) |
| JS | Vanilla ES modules, `<script type="module" src="js/app.js">` |
| Data | JSON in `public/data/`, refreshed by Node 22 scripts in `scripts/` via GitHub Actions |
| Hosting | Cloudflare Worker (`worker/index.js` + `wrangler.jsonc`) serving `env.ASSETS` |

---

## File layout

```
public/
  index.html                  design tokens, fonts, compiled CSS link, #app mount, overlay roots
                              (drill z-50 < workspace z-55 < modal z-60)
  css/tailwind.css            generated Tailwind utilities; committed and served as a static asset
  js/
    app.js                    bootstrap: load all JSON, then mount the shell
    core/
      state.js                global state + localStorage + pub/sub
      watchlist.js            THE WATCHLIST — a set of COMPANIES, not of rows, and ONE list for the
                              whole desk rather than one per browser. Backs the star in every table
                              AND the Watchlist scope; see the scope section below
      watchlist-people.js     WHO IS ADDING — the shared contributor roster behind the dropdown,
                              plus which of those names THIS device adds under
      research-sheet.js       THE DESK'S RESEARCH SHEET, this browser's copy — every value typed into
                              the Portfolio and Watchlist tabs, plus an outbox; the shared watchlist's
                              arrangement (GLOW-OWNED, see *Portfolio and Watchlist*)
      router.js               hash routing (#/ws/tab/subview?scope=)
      live.js                 live-update polling engine
      watch.js                app-wide feed watchers -> the header notification inbox
      store.js                IndexedDB payload cache + conditional fetch (see the caching section)
      sdk.js                  THE Munshot Dashboard SDK client — one, built at import time
      host-context.js         the host's session token + selected company, and `authHeaders()`,
                              the ALLOW-LIST that decides which requests may carry the token
      host-capture.js         the host's two requests: capture.visual (PNG Blob) + capture.snapshot
      format.js               number/date/currency/relative-time helpers
      dom.js                  $, $$, escapeHtml, el, empty
    ui/
      screener.js             THE SCREENER KIT — build tabs from this
      visual.js               avatars, tiers, status pills, signal dots, legend
      sources.js              data-source registry — the canonical list of every feed and its honest
                              status; read by the beacon below and by each tab's provenance surfaces
      watchlist-attribution.js  "Who is adding this?" — the prompt on every addition to the shared
                              watchlist. A growing dropdown of everyone who has added before, so the
                              first add types a name and every add after it is one key
      twitter-sources.js      "Edit Twitter Sources" — add/remove the X accounts whose posts join
                              the News feed. Opened from the beacon's Twitter / X family
      source-beacon.js        "DATA FLOWING IN" — the lower-left beacon: one launcher, one popover,
                              every source in the registry as a vertical list beside a diagram of them
                              converging on the Sattva square. NOT the header's old Sources button;
                              see the section below
      host-ticker.js          the company the HOST has selected, as one header chip. Absent, not
                              empty-stated, when it has selected none — this app is not ticker-bound
      notifications.js        the header bell and notification inbox
      sheet-cells.js          the Portfolio / Watchlist cells: typed vs default vs derived, and how each
                              sorts and exports (GLOW-OWNED)
      sheet-editor.js         the one cell editor behind both sheets — a popover on <body>, so a
                              15-second price repaint cannot take the value being typed (GLOW-OWNED)
      sheet-chrome.js         the sheets' status pill, "How this is derived" modal and company search
      alert-note.js           how the optional AI summary reads on a card, a row and an export cell
      export.js               generic exceljs-from-CDN "Export Excel" helper
      components.js           chrome primitives (tab bar, toggle, search…)
      shell.js                header + tabs + sub-view picker + content host + tab registry
    concall/
      scans.js                the WHOLE Con-call tab, live off StockScans (scores are THEIRS)
                              — the scan table, with no schedule or feed-status header chips
      deep-dive.js            the Deep Dive panel: trigger a run on the SEPARATE Concall Deep Dive
                              dashboard, mirror its progress, render its report (also THEIRS)
    investors/
      filed.js                the REAL half of Institutions — filed shareholdings off Trendlyne
      live.js                 the WHOLE Superstar Investors view — real filed books off Finology
    data/
      scope.js                THE THREE SCOPES in one place — portfolio / watchlist / universe,
                              and the one `filterByScope()` every forScope() is built on
      watchlist-shared.js     pure shape + identity rules for the shared watchlist, imported by
                              worker/watchlist-store.mjs too — one definition of what a company,
                              a contributor and an edit are
      research-sheet-shared.js  THE DESK'S EDITABLE FIELDS — one definition of a sheet field, a company
                              key and an edit, imported by worker/research-sheet-store.mjs too
      research-sheets.js      the Portfolio and Watchlist ROWS: statement defaults, typed values and
                              live figures joined, every derived figure with the sentence behind it
      sheet-market.js         the sheets' market join — CMP, 1D/1M, market cap, sector, dividends,
                              splits and the Nifty 500 (live, then captured), never typed or stored
      sheet-math.js           pure date / XIRR / dividend / split arithmetic for the sheets
      daily-alerts.js         RETAINED HISTORY across NINE feeds. Derived: no file, no route of its own
      ai-alerts.js            EXPLAINABLE seven-day company priority over Daily/General readings
      alert-drivers.js        WHICH INVESTOR QUESTION a tracked topic bears on — earnings assumption,
                              valuation or thesis. One mapping, read by the AI Alerts card
      alert-developments.js   ONE DEVELOPMENT, ONE ITEM — folds a filing's exchange copies and the
                              publishers' reports of it into one item led by the filing; read by
                              AI Alerts (cards) and All Alerts (rows). See the section below
      alert-claims.js         a filing's own claim (`filingClaim`, `sourceStatement`, `clip`,
                              `isTypeOnly`) — shared by the card sentence and the fold
      alert-notes-shared.js   THE OPTIONAL SUMMARY CONTRACT — document types, source text and
                              refusals; imported by worker/alert-notes-store.mjs too
      alert-notes.js          the browser half: batches the on-screen questions to /api/alert-notes
      coverage.js             THE BOOK — the 142 companies the Portfolio toggle means, and the
                              19 it cannot cover. NOT the ledger; see the section below
      technicals.js           loads + scores the live feed once, caches it
      earnings.js             same, for the earnings feed (+ legacy-summary adapter)
      chatter-live.js         the live chatter feed: mention counts + sentiment, split by
                              whether the slug resolved to a symbol we cover
      institution-holdings.js real filed shareholdings, by institution (Trendlyne)
      finology-shared.js      pure shape guards + deriveMoves — imported by worker/finology.mjs
      sentiment-shared.js     pure shape guards + the slug->NSE resolver for the chatter feed
      super-investors.js      the live super-investor feed: list, then every book, four at a time
      deep-dive.js            transport for the Concall Deep Dive dashboard — a click costs a run,
                              so nothing in here fires on its own
      universe.js             screener-export -> legacy universe shape adapter
      telegram-posts.js       posts from the monitored public Telegram channel, on Public Chatter's
                              Telegram section. Source publication times and check times stay separate;
                              see docs/TELEGRAM-INGESTION.md for delivery and coverage limits
      twitter-news.js         X/Twitter posts, converted into the EXISTING news article shape so
                              they join the same News list — not a second feed
      filings.js              the News / Announcements / Insider feed: snapshot first, then a
                              bounded live walk for whatever it is missing
      nse-filings.js          THE NSE LIVE ANNOUNCEMENTS FEED, scoped per company — live off our
                              Worker proxy, committed snapshot beneath it, rows carry a resolved ticker
      filings-shared.js       markdown-table parser + shape-tolerant normalisers, shared with
                              worker/muns.mjs
    scoring/
      tech-scoring.js         16-rule / 24-point technicals model (ported verbatim)
      earnings-scoring.js     15-rule / 21-point result quality + growth model
      rule-meta.js            per-rule provenance, keyed META[tabId][ruleKey]
    research/
      estate.js               ASK RESEARCH'S EVIDENCE REGISTRY — fourteen adapters over the tabs' own
                              modules; loads, resolves the question, then reads; fits to the budget
      evidence-shared.js      the ONE provider-facing packet shape, imported by worker/research.mjs too
      renderer.js             the DOM-based markdown subset model prose is rendered through
    core/twitter-handles.js   THE X ACCOUNT LIST — normalisation, dedupe, and a device-local overlay
                              over the committed twitter-handles.json. `adding` and `active` are
                              different claims; see the section below
    tabs/                     ai-alerts, daily-alerts, ask-research, earnings-hub, concall, public-chatter, breakouts,
                              super-investors, news, corp-announcements, nse-filings, insider-trades
      corp-announcements.js   CORP ANNOUNCEMENTS — ONE TAB, TWO VIEWS: Announcements (the stream) and
                              Corporate Actions, switched on the title row. The stream is served a ranked
                              page at a time by the announcement index, with Category and Market cap
                              filters; see docs/ANNOUNCEMENT-RELEVANCE.md
      corp-announcements-views.js  the two views and the title-row switch both view modules share
      corporate-actions.js    the Corporate Actions VIEW — a sub-view, not a tab; its retired tab id
                              `corporate-actions` is aliased to the view by LEGACY_TABS in ui/shell.js
      ai-alerts.js            ranked company insight cards, strongest evidence first
      portfolio.js            PORTFOLIO — the family's public direct holdings (listed, outside every
                              PMS mandate) as one editable sheet; live columns never typed (GLOW-OWNED)
      watchlist.js            WATCHLIST — the shared watchlist as the same sheet, fewer columns, plus
                              an editable Source column (GLOW-OWNED)
      daily-alerts.js         GENERAL ALERTS — one newest-first historical stream across the research
                              feeds, with direction + importance reasons and feed freshness
      filings-tab.js          the shared body of the last three — one renderer, three column sets
  data/                       technicals.json, atr-history.json,
                              market-news.json + market-news/<YYYY-MM>.json (head + archive),
                              earnings-live.json, mc-ticker-map.json, result-returns.json,
                              earnings-calendar.json, universe.json,
                              portfolio-companies.json (THE BOOK — names and sectors, the only
                              portfolio data here), mock/*.json
                              sheet-history.json (Nifty 500 closes + dividends/splits for the
                              Portfolio and Watchlist sheets; GLOW-OWNED)
scripts/
  sync-family-book.mjs        THE BOOK'S SOURCE — reads techmuns/Sattva-Family's positions file, one
                              line per equity ISIN, into fixtures/family-book.json, then re-resolves
  resolve-portfolio-companies.mjs  the fixture's ISINs -> NSE symbols, collision-guarded; every
                              hand-checked table keyed by ISIN
  fixtures/family-book.json   the committed copy of the family repository's book: isin, name, sector
  scrape-technicals.mjs       the live pipeline (Yahoo EOD + NSE delivery %)
  gen-mock-earnings.mjs       seeded generator for the synthetic earnings set
  import-amc-portfolio.mjs    AMC monthly portfolio workbooks -> institution-holdings.json
  lib/xlsx-read.mjs           .xlsx reader built on node:zlib alone, no npm dependency
  lib/company-index.mjs       company name -> NSE symbol, token-wise, collision-guarded
  scrape-filings.mjs          walks the universe for news and insider trades (NOT announcements)
  scrape-bse-announcements.mjs  the whole exchange's filings, read by DATE — ~20 requests
  scrape-mc-news.mjs          Moneycontrol's market-wide stocks news (curl, NOT fetch)
  scrape-rss-news.mjs         Business Standard, Mint, Economic Times, Investing.com — their own
                              RSS, merged into the SAME capture (curl: two of the four 403 on fetch)
  lib/news-store.mjs          THE MARKET-NEWS CAPTURE ON DISK — a bounded head plus a shard per
                              month. Both news scrapers write through it and both MERGE
  scrape-telegram.mjs         posts from a public TELEGRAM channel, read from each message's own
                              page. No credential and no dependency: the channel's t.me/s/ preview
                              is off and the Bot API has no history method, so the permalink is the
                              public fallback; validated embeds supply source publication times
  scrape-twitter.py           THE ONE PYTHON SCRIPT — posts from the monitored X accounts, via
                              twscrape, on a runner. Read the section below before touching it
  scrape-institution-holdings.mjs  REAL filed shareholdings, per fund, off Trendlyne
  lib/trendlyne.mjs           the Trendlyne page parser, pure and testable offline
  stub-chatter.mjs            replays a captured chatter payload, so a verify run needs no egress
  scrape-sheet-history.mjs    Nifty 500 closes since 2005 + every dividend and split of each sheet
                              company, from Yahoo -> public/data/sheet-history.json (GLOW-OWNED)
  verify-ui.mjs               the pre-push checklist, driven with Playwright
  lib/                        indicators.mjs, liquidity-estimators.mjs
.github/workflows/technicals-refresh.yml   weekdays 07:00 IST; EOD prices and derived snapshots
.github/workflows/family-book-sync.yml     06:00 IST daily + repository_dispatch from the family repo;
                                           keeps the book in step with techmuns/Sattva-Family
.github/workflows/price-move-verify.yml    hourly through the Indian day; asks the Muns market-data
                                           endpoint about every flagged move the scrape could not verify
.github/workflows/screener-concalls-refresh.yml  every 15 min incremental + daily full authenticated
                                           Screener concall index; immutable Actions artifact, no commit
.github/workflows/company-news-refresh.yml every 2 hours around the clock (06:11 IST onwards) portfolio, Sunday 06:11 universe; free Google News + Upstox, gate 2h/14 a day
.github/workflows/insider-trades-refresh.yml weekdays 19:00 IST; insider-trades universe capture
.github/workflows/announcements-refresh.yml weekdays 20:00 IST; BSE date-indexed filings
.github/workflows/nse-announcements-refresh.yml hourly in Indian hours; the NSE snapshot fallback
                                           (the live route /api/nse-announcements is the primary read)
.github/workflows/rss-news-refresh.yml     hourly; the four RSS publishers. Shares the
                                           `market-news-capture` concurrency group with
                                           market-news-refresh.yml — both merge into one file
.github/workflows/telegram-refresh.yml     ten-minute target + durable dispatch; recent posts publish
                                           before history. Public mode needs no Telegram account
.github/workflows/twitter-refresh.yml      every 30 min + workflow_dispatch from the dashboard when
                                           a reader adds an account; posts from the monitored handles
.github/workflows/sheet-history-refresh.yml weekdays 08:13 IST; the dividend/split/index history behind
                                           the Portfolio sheet's TSR, XIRR and alpha (GLOW-OWNED)
worker/watchlist-store.mjs    THE SHARED WATCHLIST'S durable record — SQLite in the provisioned
                              CaptureRegistry class under one fixed object name. Intents, not lists
worker/watchlist.mjs          GET/POST /api/watchlist — private-cacheable, ETagged, same-origin writes
worker/research-sheet-store.mjs  THE DESK'S RESEARCH SHEET — one row per (company, field) on the fixed
                              object research-sheet:v1 of CaptureRegistry. Intents, server-stamped
worker/research-sheet.mjs     GET/POST /api/research-sheet — private, ETagged, same-origin, rate-limited
worker/benchmark-quote.mjs    GET /api/benchmark-quote — the Nifty 500's level now, for the sheet's alpha
worker/alert-notes.mjs        POST /api/alert-notes — the alerts' AI "So what?" line, same-origin, bounded
worker/alert-notes-store.mjs  THE NOTES' durable record — SQLite in the provisioned CaptureRegistry class
                              under alert-notes:v1, keyed by the text each note was written from
worker/index.js               asset serving + POST /api/live-prices + GET /api/earnings
                              (+ ?fields=prices) + /api/earnings-calendar + /api/concalls
                              + /api/super-investors (+ /{slug})
worker/research.mjs           Ask Research's provider bridge: selects the server-only Claude or Muns credential, bounds the request on
                              public/js/research/evidence-shared.js and streams the answer back as NDJSON
worker/research-claude.mjs    direct Claude Messages SSE adapter, cached instructions and explicit completion
worker/http.mjs               content ETags, 304s and CORS — shared with any local stand-in
worker/mc.mjs                 the Moneycontrol client + normaliser, shared with scripts/
worker/stockscans.mjs         the StockScans con-call client (vocabulary lives in public/js/data/)
worker/finology.mjs           the AUTHENTICATED Finology client — holds env.MUNS_TOKEN, never the browser
worker/muns.mjs               the AUTHENTICATED news / insider clients — same token
worker/bse-ann.mjs            BSE's DATE-indexed announcement feed — open, no credential
worker/nse-ann.mjs            NSE's LIVE announcements RSS — parser + name->symbol resolver, pure and
                              shared with the scraper. Browser can't read NSE (CORS null); Worker can
worker/mc-news.mjs            Moneycontrol's market-wide news listing — parser only; nothing on
                              the edge can fetch it, so only the Action ever calls this
worker/rss-news.mjs           the four RSS publishers behind the same tab — parser + feed list,
                              pure and offline-testable. Mint and Economic Times 403 a Worker
                              exactly as Moneycontrol does, so this is Action-only too
worker/github-actions.mjs     the AUTHENTICATED workflow_dispatch client — holds env.GH_DISPATCH_TOKEN,
                              never the browser. Lets the news button START the scrape it cannot do
wrangler.jsonc
docs/SPEC.md                  product spec + roadmap
docs/DATA-CONTRACTS.md        every JSON file's shape, units, source, cadence
docs/HANDOFF.md               live-vs-mock inventory, architecture map, deploy, known gaps
```

---

## Module interface contract

Bookmarks (`tabs/bookmarks.js`) is a personal saved-record view, reached from the header beside Dark mode. Its
`scopeIndependent: true` metadata hides the global scope controls; `allowEmptyScope: true`
keeps saved companies accessible even after a portfolio exit or empty Watchlist. The notebook's
company filters apply to saved identities. This is the explicit exception to the feed-scope rule
below. `core/bookmarks.js` owns its separate durable browser store, and `ui/bookmark-button.js`
supplies event actions; the company watchlist star keeps its existing meaning. See the notebook
contract in `docs/DATA-CONTRACTS.md`. Never put bookmarks into the pruned feed cache.

Every file in `js/tabs/` exports exactly this. The shell is generic and knows nothing about any
individual tab beyond this contract.

```js
export const meta = {
  id: 'earnings-hub',
  title: 'Earnings Hub',
  subtitle: 'One line describing the tab.',
  subviews: [{ id: 'latest-results', label: 'Latest Results', badge: 12 /* optional */ }],
};

export function render(ctx) {}   // ctx = { scope, subview, root, live, data }
export function destroy() {}     // detach listeners/pollers; called on nav away
```

- `ctx.scope` is `'portfolio' | 'watchlist' | 'universe'` — **every tab must visibly reflect it.**
  Never write `scope !== 'portfolio'` to mean "everything": that was correct with two scopes and is
  silently wrong with three. Ask `js/data/scope.js` — `scopeTickers()` returns the Set to filter by
  or `null` for "this scope does not narrow".
- `ctx.root` is the content host, already cleared.
- `ctx.data` is the loaded data set, keyed as in `DATA_SOURCES` (see `app.js`).
- `ctx.live` is the live engine.
- `render()` is called on every route change within the tab (sub-view or scope change too),
  so it must be safe to call repeatedly.
- `destroy()` is called only when navigating to a *different* tab. Unsubscribe and
  `live.stop()` there.

**A subscription that outlives one `render()` may not be guarded by anything captured inside it.**
`render()` runs again on every scope and sub-view change — that is the contract above — so a handler
written as `const mine = token; feed.onChange(() => { if (mine !== token) return; paint(); })`, set
up once behind an `if (!unsub)`, is alive until the reader touches the scope toggle and dead
afterwards. It cost the three filings tabs exactly that: the feed went on to 40 companies and 4,583
rows while the screen stayed at 21 and the pill still read *21 companies*. **Nothing threw, nothing
failed, and no state was wrong** — only the paint stopped, which is the version of this bug that
looks like a broken API and gets diagnosed as one. Guard on the thing the lifecycle actually owns
(`ctxRef`, set by every render and cleared by `destroy()`), and re-read the current ctx inside the
handler rather than closing over the one that happened to be current at subscribe time.

**To add a tab:** create the module, then add it to the `WORKSPACES` array in
`js/ui/shell.js`. That's the only registration point.

**AI Alerts is first, and first is the default landing page.** `handleRoute` falls back to
`ws.tabs[0]` for an unknown or absent tab, so the ORDER of the `WORKSPACES` array is the default —
there is no second place recording it that could disagree with the array. Reordering that array
moves the landing page, which is the intended way to move it.

**There is one workspace and no switcher.** Research Central's tabs are the whole nav.
Portfolio Analytics was the second and is deleted — it was `hidden: true` for a while, routable
but not clickable, and that is exactly what trapped a reader who followed an Ask Research citation
into it: no switcher meant nothing on the page led back. An unknown workspace now falls through to
`WORKSPACES[0]` and `router.replaceRoute` corrects the URL, so an old `#/portfolio/…` link lands on
a working page. **Never add a route the chrome cannot navigate away from** — see *Portfolio means a
list of names* below.

---

## Design tokens

Defined in `:root` in `public/index.html`. Use them; don't invent new colours.

**The brand ramp is indigo → purple → pink.** Emerald / amber / rose are *semantic only* —
they mean pass / partial / fail. Never use a semantic colour to mean "branded", and never use
indigo to mean "good".

| Token | Value | Meaning |
| --- | --- | --- |
| `--brand-500` | `#6366f1` | indigo — brand ramp start |
| `--brand-600` | `#4f46e5` | indigo-600 — links, actions, active nav |
| `--brand-mid` | `#a855f7` | purple — brand ramp middle |
| `--brand-end` | `#ec4899` | pink — brand ramp end |
| `--accent-600` | `#4f46e5` | indigo-600 — accent for links/actions |
| `--positive` | `#059669` | emerald — pass |
| `--caution` | `#d97706` | amber — partial |
| `--negative` | `#e11d48` | rose — fail |
| `--hard-fail` | `#be123c` | rose-700 — hard fail |
| `--neutral` | `#64748b` | slate — n/a |
| `--page-bg` | `#f8fafc` | page background |

The Sattva Ventures wordmark supplied by the user is in `public/assets/brand/`; use the
complete wordmark for product introductions and its compact A/V mark beside existing labels.
These artwork colours are the user's branding exception to the UI colour ramp. Keep source
status colours semantic. The header, Ask Research, source panel, loading screen and favicon
share these assets, which must remain available through the service-worker cache.

The interface gradient, used on the scope toggle thumb and the freshness hero card:
`bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500`.

Conventions:
- Surfaces are white, `rounded-2xl`, `shadow-sm`, `ring-1 ring-slate-100`.
- Page background carries three radial gradients (violet TL, pink TR, sky BR), all ≤ 12%.
- Content column is `max-w-[1400px] mx-auto px-6`.
- `font-variant-numeric: tabular-nums` on every number-bearing cell.
- Tables scroll horizontally **inside their own container**; the page body must never scroll
  sideways. `overflow-x: hidden` on `html` *and* `body` is a backstop, not the mechanism —
  it's on `html` because the parked drill panel is `position: fixed` and `body` can't clip it.
- **Sub-views normally use one dropdown, and the content spans the full column.**
  Breakouts / Technical opts into `meta.subviewNavigation: 'tabs'`: Momentum Scanner is first
  and default, followed by Strong Breakouts, Technical Scanner and FII Accumulation. The shell
  preserves this horizontal strip across view/scope changes, with manual keyboard activation
  and overflow controls on narrow screens. Inline subview switches elsewhere remain supported.
  There used to be a 240px left rail above 1024px and a dropdown below it. The rail cost the
  content 240px of its 1400px, permanently, to show at most four short labels — while the tables
  beside it are the widest things here and were scrolling inside their own containers to fit what
  was left. Measured: removing it takes Breakouts from a 248px inner scroll to **none**, Super
  Investors from 380px to 116px, Portfolio Overview from 453px to 189px. Two presentations of one
  control was also two things to keep in step, and the narrow one was already doing the whole job
  on the width that needed it most. A tab with `subviews: []` renders **no picker at all** — the
  shell hides `#subview-mount` and skips wiring it. Its kicker reads *View*, not the tab's title,
  because the section head immediately below prints that title as the page heading.
  **A tab may also declare `meta.inlineSubviews: true`**: the shell hides its picker card but keeps
  routing the sub-views (URL segment, first-view fallback, legacy aliases), and the tab draws its own
  compact switch inside its section head. Two consumers, one flag: Mutual Funds — a two-option tray
  beside the as-on pill, routed through `router.navigate` exactly as the picker is — because the
  card cost ~90px above a table whose whole point is the rows; and Corp Announcements, below. A
  second spelling of the same declaration landed the same morning and was folded into this one,
  because a shell honouring either is two predicates over one question.
  **The picker's menu is `position: absolute` below its card, so its wrapper must never carry
  `overflow-hidden`** — that clips the menu into invisibility while every click handler goes on
  working, which is a control that looks broken and tests as fine.
  **Corp Announcements is the second consumer, and it draws the switch on its own title row**
  through `sectionHead`'s `titleAside` (`viewSwitchHtml` in `js/tabs/corp-announcements-views.js`,
  plain hash links, nothing to wire). The reason is measured: the
  card was ~70px of chrome for a choice between two words, on a tab the owner wants to open on
  its table. `sectionHead`'s `compact` flag goes with it — no description line (the sentence leads
  the provenance panel instead), a tighter margin — and `scoreTable`'s `toolbarExtra` slot is how
  a tab's own filter control joins the filter row rather than occupying a band above the table.
- Long-running lists get `.scrollbar-thin`; panels that mount fresh get `.fade-in`.

---

## The screener kit — `js/ui/screener.js` + `js/ui/visual.js`

**Build every tab out of these. Do not hand-roll a table, a stat row or a detail panel.**

`visual.js` is the shared vocabulary: `avatarFor(name)` (deterministic gradient + initials),
`scoreTier(pct)`, `scoreBadgeClass(pct)`, `tierLabel`, `tierColor`, `statusPill(status)`,
`signalDots(signals)`, `legendStrip()`, `STATUS_DOT`.

`screener.js` is the furniture:

| Component | Use |
| --- | --- |
| `statStrip(cards)` | the 4-up KPI row. Card 4 **must** be `{ hero: true, … }` — the gradient freshness card. Any card may carry `help: { title, body }` for a `?` explainer modal. **Not mandatory**: the Earnings Hub deliberately has none — see below. |
| `topCards({ title, items, valueFormat, onSelect })` | the Top-10 hero grid. `valueFormat: 'score'` renders `value/max` coloured by tier; `'metric'` renders one formatted number coloured by `tone`. |
| `scoreTable(config)` | the workhorse: search, filter select, watchlist, sort, export, sticky head, row click. |
| `openDrill(config)` | right-slide detail panel (singleton), 480px. For one row's detail. |
| `openWorkspace(config)` | full-screen overlay (singleton), `max-w-[1200px]`, with its own tab strip. For analysis that needs room — see below. |
| `openModal(html, { size })` | centred modal (singleton). `size`: `default` \| `wide` \| `magazine`. |
| `table.updateRows(keys)` | rebuild named rows **in place** after their data changed, leaving the row set — and so the reader's search, filters, watchlist and sort — untouched. For data landing on a mounted table: a live quote arriving over an EOD column is the reference case, and the watchlist star is the second. Not the same as a repaint: `repaint`'s fast path *moves* existing `<tr>` nodes, so invalidating the markup cache alone changes nothing on screen. |
| `rankedList(config)` | a compact ranked panel — heading, note, up to `limit` rows of `{ name, sub, value, tone, badge }`. The small sibling of `topCards`, for a page that needs several small rankings side by side rather than one hero grid. **`key` is required** where more than one is rendered, or `wire()` binds the first panel's handler to every panel's rows — a click that works and opens the wrong thing. |
| `sectionHead`, `pendingPanel` | title block and the honest "no data yet" panel. `sectionHead` takes **`meta`** (right of the title) and **`controls`** (a left-aligned row of its own beneath it) — see below. |

**There is no roadmap card.** A dashed *"Wiring roadmap · Not built. Listed so the gap is visible
rather than implied"* strip used to close most tabs. The gaps it listed are written down in
`docs/SPEC.md` under each tab's *Still to come*, which is where a roadmap belongs — a permanent
block of what a tab does **not** do, sitting under the thing it does, is chrome competing with
content. `roadmapStrip()` and the older `comingSoonStrip()` are both deleted; do not reintroduce
either. Listing a gap in the spec is the rule that survives.

**A tab may opt out of the stat strip, and out of sub-views.** The Earnings Hub is one dense table
and nothing else: no stat cards, no ribbon, no sub-view picker. Public Chatter also omits its four
summary cards; coverage, post count/source split, mood and scrape timing now sit in a muted footnote
after both tables. **General Alerts is the third**, and
it went furthest: no description, no cards, one pill. Three of its four cards counted rows the
table directly beneath them already lists — *Alerts 0*, *Updates 89* — and the fourth printed a
date; the paragraph above them restated per-feed facts the coverage panel states per feed, by name.
The pill carries the Indian trading date on its face, because this is the one tab defined by a DAY.
**Breakouts / Technical is the second, on all three
sub-views** — each opened with two or three counts plus the gradient freshness
hero, above the table those counts describe, and most of it was already on screen a few pixels
lower: *"Breakout candidates 21 of 586"* is the line under the chip bar and *"Strong breakouts 0"*
is the count on the Strong chip itself. The rule that survives is not
"every tab has a stat strip" — it is **status should be legible without another interaction**.
There it lives in a small passive Live label in the section head. It does not open a provenance
popup; full source metadata remains in the source registry and export disclosures. A tab with
`subviews: []` gets no sub-view picker — the shell hides that row and skips
wiring it.

The standard tab body, in order:

```js
ctx.root.innerHTML = `
  ${sectionHead({ title, description, meta: scopeSummary({ scope: ctx.scope, count, noun }) })}
  ${stats.html}          // statStrip — 4 cards, 4th is the gradient hero
  ${cards.html}          // topCards — omit where no ranking is meaningful
  ${table.html}          // scoreTable
  ${legendStrip()}       // only on tabs that render signal dots
`;
stats.wire(ctx.root); cards.wire(ctx.root); table.wire(ctx.root);
```

`scoreTable` essentials — `rows`, `key(row)` (the ROW's id), `watchKey(row)` (the COMPANY's, for
the star — defaults to `key`), `name(row)`, `sub(row)`, and
`columns: [{ label, get(row), html?, align?, sortable?, sortValue? }]`. `html: true` means
`get()` returns trusted markup, so **escape inside it yourself**. Optional: `showScore` +
`score(row) => { points, max, pct, redFlag? }`, `showSignals` + `signals(row) => [{ label, status }]`,
`filters`, `searchable`, `initialSort`, `onRowClick`, `link`, `exportName`.

Score and Signals are **opt-in**. A tab with no scoring model leaves `showScore` off rather
than rendering empty score furniture.

**Layout knobs, for wide numeric tables.** Defaults give the screener look; the Earnings Hub is
the only consumer that changes all four, because it carries ten numeric columns:

| Option | Default | Effect |
| --- | --- | --- |
| `showRank` | `true` | `false` drops the leading `#` column. The watchlist star does **not** go with it — it moves inside the identity cell, because the watchlist filter needs a per-row control. |
| `nameAfter` | `0` | How many of `columns` render *before* the identity column. `1` puts a date or ID column first. |
| `nameMaxPx` | `null` | Hard px cap on the identity column. `truncate` alone will not stop a long sub-line widening the table — a `<table>` in auto layout sizes to its widest content, so the cap on the inner block is what makes the ellipsis engage. |
| `dense` | `false` | `px-2` instead of `px-4`, and `tracking-normal` instead of `tracking-wider` on the headers. Worth ~110px across ten columns. |
| `wrapHeads` | `false` | Lets a heading stack onto two lines instead of forcing its column as wide as the label. On a wide numeric table **the headings, not the figures, are what overflows** — "Jun 26 Holding %" is far wider than "2.8%". Worth ~230px across thirteen columns. |
| `showAvatar` | `true` | The gradient mark in the identity cell. It costs ~46px, and on a table wide enough that company names would otherwise truncate, the name is what the reader is scanning for. |
| `filters` | `null` | One config, or an **array** of them. An array renders several `<select>`s that AND together — "PAT grew" and "Consolidated only" are different questions and folding both into one dropdown would make them mutually exclusive for no reason. |
| `initialView` | `null` | Seed search / filters / watchlist-only / sort from a previous instance's `view` (which the table now returns). A tab that rebuilds on live data must pass this, or the reader's state is discarded every time a row arrives. |
| `stickyHead` | `null` | A CSS length that makes the table body its own vertical scroller, e.g. `'max(320px, calc(100vh - 300px))'`. **This is what makes the sticky `<thead>` work.** `sticky` positions against the nearest *scrolling* ancestor, and `overflow-x: auto` on the wrapper makes that wrapper the scroll container in both axes — so without a height the head sticks to a box that never scrolls while the page scrolls underneath it. |

Reach for these only when the alternative is a horizontal scrollbar at 1440px. Measure before and
after — `[data-table-scroll]`'s `scrollWidth` vs `clientWidth` is the number that matters, and
`verify-ui.mjs` asserts it for the Earnings Hub (ten columns) and for Institutions (thirteen).

### `meta` versus `controls` — where a tab's chips go

`sectionHead` has two slots and they are not interchangeable.

- **`meta`** is the right-aligned block beside the title. Right for one small pill that is the
  same on every sub-view — a Live pill, a scope summary, both.
- **`controls`** is a **left-aligned row of its own**, under the heading block. Use it the moment
  the set of chips **differs between sub-views**.

The reason is that `meta` lives in a `justify-between` row, so whether it renders beside the title
or wraps under it depends on how wide the chips and the description happen to be — and both of
those change with the sub-view. On the Earnings Hub the chip row sat left, under the title, on
Latest Results and jumped right, beside the title, on Earnings Calendar, because the second view
drops the YoY/QoQ toggle and has a shorter description. Nothing was conditional; the wrap point
simply moved.

**Controls that move when you use them read as a different page rather than another view of one.**
A row of its own cannot wrap, so it cannot move. `verify-ui.mjs` measures the controls row's `x`
on both Earnings Hub sub-views and asserts they are equal and aligned to the title.

### The star marks a COMPANY, and `key` is not `watchKey`

`key(row)` identifies a **row**. `watchKey(row)` identifies the **company** on it, and defaults to
`key` because on a screener the two are the same ticker.

They are not the same everywhere, and pretending they were is what the watchlist used to store: the
ticker on Breakouts, Moneycontrol's `scID` on the Earnings Hub, `company|time|document` on Con-call,
a composite of the cells on the three filings tabs. **Four vocabularies in one set**, which could not
answer the one question a watchlist exists to answer — which companies — and which is exactly what
the Watchlist scope needs.

Three consequences, and all three are load-bearing:

1. **A table whose rows are events must pass `watchKey`.** Three announcements from one filer are
   three rows and one watched company.
2. **Starring one row restains every row of that company.** The click handler marks every row
   sharing the watch key stale, not just the one clicked — otherwise the other two would show the
   opposite of what is stored, which is the same control-disagrees-with-its-state failure that
   `staleKeys` exists to close, arrived at from the other side.
3. **A row with no company gets NO STAR**, not a dead one. Superstar Investors (Finology discloses a
   company name and no symbol) and Public Chatter's unresolved half both pass `watchKey: () => null`.
   A star that filed a name where a symbol is expected would match nothing for ever, and a star that
   silently does nothing is worse than a control that is not offered.

### Honesty rules for the kit

These are not style preferences — they are why the dashboard can be trusted:

1. **Never fabricate a number to fill a component.** If a feed hasn't landed, render
   `pendingPanel()` and drop the ranking grid.
2. **Signals must be direct readings**, e.g. "revenue YoY > 0", not a modelled judgement. A
   real points-based score only appears once its model is built and documented.
3. **Label derived figures as derived.** Super Investors' holding value is
   `holding % × market cap` and says so in the drill panel — filings disclose a percentage,
   never a rupee amount.
4. **Every `?` help modal states what is mock and what is live**, and which prompt wires it.
5. **Never attribute invented words to a real person.** This is a harder line than the mock-data
   rule and it is not negotiable by labelling. Synthetic *numbers* about a real subject are fine
   when marked: the earnings figures sit against real companies, and the Super Investors holdings
   sit against real, named investors, both under an unmissable ribbon. Synthetic *speech, views or
   rationale* attributed to a named real person are not fine at any labelling level, because a
   screenshot travels without the ribbon and the quote survives as something they said. So:
   con-call speakers and analysts are fictional, forum handles are fictional, and
   `superinvestors.json` carries positions with **no** `rationale` / `quote` / `thesis` field —
   deliberately, so there is nothing to render. If a field would read as something a real person
   said or thought, drop the field.

   **The Telegram feed is the other side of this rule and does not weaken it.** Public Chatter's
   Telegram section carries a real public channel's actual posts, reproduced verbatim and linked
   back to the message they came from. That is the only honest way to put somebody's words on this
   dashboard: quote them, attribute them, link them, and add no judgement of ours. The synthetic
   Telegram groups with invented handles that this rule was written about are deleted and stay
   deleted, and so does the pump-risk heuristic that scored them. Reproducing is allowed;
   inventing, summarising and scoring are not.
6. **Synthetic numbers must be unmistakable wherever they surface.** Earnings Hub is the
   reference: an amber ribbon on every sub-view, a freshness card reading "Mock data · generated
   `<date>` · not a filing time" rather than a fake filing time, an amber note in the drill, an
   amber banner as row 1 of every exported sheet, and a `mock` row in the Sources modal naming
   the generator script. All five read one flag derived from the payload — see *Mock data that
   has to behave like real data* below. **A number that leaves the dashboard must carry its
   provenance with it**: an exported workbook is the one artefact nobody can see a ribbon on.

`wire()` returns a disposer when it registers anything global. Call it in `destroy()`.
**Always escape data-sourced strings** with `escapeHtml` from `core/dom.js`.

### The workspace overlay — `openWorkspace`

When one row's detail needs more than the 480px drill panel — several views over the same
entity, a transcript, charts side by side — use the workspace. The Con-call Deep Dive is the
reference consumer.

```js
openWorkspace({
  title: company.name,
  subtitle: `${ticker} · ${sector} · ${quarter}`,
  avatarName: company.name,          // drives the gradient avatar
  badges: [statusBadge, mockBadge],  // trusted markup, rendered beside the title
  actionsHtml: '',                   // trusted markup, top-right
  tabs: [{ id, label, badge?, render: () => html, wire?: (panel) => {} }],
  activeTab: 'summary',
  onTabChange: (id) => ctx.setParamsQuiet({ ...ctx.params, view: id }),
  onClose: () => ctx.setParamsQuiet(withoutDeepDiveParams),
});
```

Rules that make it behave:

- **`render()` is lazy and repeated.** A tab's `render()` runs when it is first shown and again
  on every return to it, so it must be cheap and side-effect-free. `wire()` gets the freshly
  rendered panel.
- **ESC and × close it; a backdrop click does not.** A workspace holds real state — a scrolled
  transcript, a search term — and a stray click outside should not discard it.
- **Scroll is locked** on `<body>` (`.workspace-open`) while it is open.
- **Stacking is drill (z-50) < workspace (z-55) < modal (z-60)**, so a modal opened from inside
  a workspace lands on top. The ESC handler checks for an open modal and defers to it.
- **`closeWorkspace({ silent: true })`** skips the `onClose` callback. The shell uses it on route
  change, where the URL is already being rewritten by the navigation.
- **Mirror its state into the URL with `ctx.setParamsQuiet()`, never `ctx.setParams()`.**
  `setParams` re-mounts the tab body, which would tear down the very overlay doing the writing.
  `setParamsQuiet` writes the URL and saves the route without re-mounting. Because the shell
  closes every overlay on mount, the owning tab is responsible for **reopening from the URL**
  after each paint — that is what makes `?deepdive=TICKER&view=comparison` survive a reload and
  work as a shared link.
- `refreshWorkspace()` re-renders the current panel in place, for when the data behind it
  changes (a keyword edit).

### Chrome primitives — `js/ui/components.js`

Navigation furniture only: `tabBar`, `railNav`, `segmentedToggle`, `searchInput`, `liveBadge`,
`scopeSummary`, `pill`, `badge`, `scorePill`, `filterChips`, `toolbar`, `emptyState`,
`skeleton`, `spark`, `tooltip`, plus the legacy `statCard` / `sectionHeader` / `dataTable`.
Prefer the screener kit for anything inside a tab panel.

### Adding a scoring model — the pattern prompts 5–7 should follow

**Two models now sit on this contract:** `tech-scoring.js` (16 rules / 24 points, ported verbatim
from LKP) and `earnings-scoring.js` (15 rules / 21 points, built here). They share every shape, so
the screener kit consumes both with zero special-casing. Copy their shape rather than inventing a
new one — earnings is the cleaner reference for a model written from scratch.

1. **The model lives in `js/scoring/<pillar>-scoring.js`** and exports:
   - `ACTIVE_RULES` — `[{ key, label, category, criteria, fn }]`
   - `scoreCompany(c)` → `{ company, breakdown, totalPoints, totalMax, scorePct, hardFails, naCount, tickerError? }`
   - `TOTAL_MAX` — the model's declared maximum, computed as `ACTIVE_RULES.reduce(… r.fn({}).max)`
     so it can never drift from the rules themselves.

   Each rule `fn(c)` returns `{ points, max, status, value, note }` where `status` is one of
   `pass | partial | fail | hard_fail | na`. **Missing input must return `na` with the rule's
   `max`** — never a zero that reads like a real measurement. A rule with no data costs the
   company those points and says so in the drill.

   `na` is also the right answer for input that is *present but meaningless*: earnings returns it
   for the other-income and tax-rate ratios when PBT ≤ 0, and for operating-profit-vs-PAT growth
   when either side is an operating loss. Taken literally that last rule rewards a collapse —
   operating profit falling from +466 Cr to −268 Cr scores −157%, which "beats" a PAT down −208%
   and would hand an operating-loss quarter full marks for earnings quality. **Check every
   ratio-of-growth-rates rule for that failure mode**, and give the `na` branch a `value` string
   showing the raw numbers so the drill still explains itself.

2. **Provenance lives in `rule-meta.js` under `META[tabId][ruleKey]`**:
   `{ source(company), calculation, clientLogic, ourLogic }`. One file, one entry per model —
   `META.technicals`, `META.earnings`. (`RULE_META` remains exported as an alias of
   `META.technicals` so the technicals drill needed no change.) A non-null `ourLogic` is what
   turns the drill panel's Implementation chip amber — set it whenever the implementation
   deviates from the stated logic, and explain how. Four earnings rules carry one.

3. **The data layer lives in `js/data/<feed>.js`**: fetch once, score once, cache, and expose
   `load() / all() / byTicker() / meta() / forScope()`. Tabs must never rescore on a sub-view or
   scope change — filter the cached list. If `app.js` already loads the payload at bootstrap,
   export a `prime(payload)` so the module seeds its cache instead of refetching.

4. **The tab turns scoring on** by passing `showScore` + `score(row)` and `showSignals` +
   `signals(row)` to `scoreTable`, and adds `legendStrip()`. Until a real model exists, leave both
   off — see the honesty rules above.

Score points may be fractional (ADX 20–25 scores 0.5; the earnings tax-rate rule scores 0.5).
Format with a helper, don't assume integers.

A gap between two percentages is measured in **percentage points**. Use a `pp` formatter —
`fmtSigned(gap) + ' pp'` renders the doubled unit "+2.0% pp".

### Reproducing someone else's analysis — the StockScans rule

The Con-call tab's live half shows a **result score**, a **sentiment tier** and **highlight
bullets** that StockScans computed, not us. That is allowed, and it is the user's explicit choice.
What makes it honest is that the boundary never blurs:

1. **Do not re-band, re-scale or recompute.** `resultTierOf()` in `js/data/stockscans-shared.js`
   uses StockScans' own cut-points (80 / 60 / 40 / 20), lifted from their client. A band of our
   invention under their score would read as their judgement and be ours.
2. **Say it is not ours on every surface — the claim, not the brand.** The sub-view description,
   the Live pill's modal, the drill's Provenance group and row 1 of the exported sheet all say the
   scores are a third-party research provider's and that this dashboard adds no scoring of its own.
   The export banner matters most — a workbook leaves the page without its chrome.

   **The provider's brand is deliberately not printed on any customer-facing surface.** It is named
   in the code, in `docs/DATA-CONTRACTS.md` and in the module names, and every row links straight to
   their own page for that call — but the UI says "the research provider", not the trade name. These
   are two different obligations and only one of them is about honesty: the reader is owed the fact
   that the judgement on screen is not this dashboard's, which is stated in full everywhere. Which
   supplier produced it is a commercial matter and the owner's call. **Never trade the first away
   for the second** — dropping the name is fine, dropping "not ours" is not, and `verify-ui.mjs`
   asserts the pair together on the panel and in the drill: no brand anywhere, the disclaimer
   everywhere.
3. **`pending` is not zero.** A call joins the feed when it is *held* and gains its analysis some
   minutes later. Until then the score is null and renders `pending`, exactly as it does upstream.
   A zero would claim they assessed it and found it worthless.
4. **Link, do not reproduce — and check that the link resolves.** Full summaries and transcripts
   stay on StockScans; rows deep-link to their reader. We surface their index, not their content.
   **This is also why the con-call rows are inert.** They used to open a drill panel restating the
   score, the tier and the highlights already in the columns beside them — all of it theirs — so its
   only unique content was the link out, which is now a column. A per-company panel about somebody
   else's analysis, under our chrome, is the one place that line blurs. The attribution it carried
   moved to the Live pill, which is the same resolution the Earnings Hub took.

   **A constructed deep link must be verified against the upstream before it ships.** `docUrl()`
   built their *company* route, `/company/<id>/<type>/<period>/<file>`, in which every segment is
   required — and the scan payload carries no period at all, so the segment was always missing and
   **every link on the tab 404'd**. It looked like a link, it behaved like a link, and it had never
   once resolved. Worse, the artefact of the failure was *their* 404 page, which reads as "their
   document is gone" when the document was fine and the URL was ours. Their reader has a second
   entrance that takes only the document key — `/document/<file>` — which is what their own
   transcript button uses and what we use now, because it cannot be built short. `curl -o /dev/null
   -w '%{http_code}'` on one real row is the whole test; the suite asserts the route shape.
5. **One definition of the vocabulary.** `public/js/data/stockscans-shared.js` is pure and is
   imported by `worker/stockscans.mjs`, so the browser and the Worker cannot drift about what
   "Strong" means.

The same rules apply to any feed where the *analysis* is someone else's rather than the
*measurement*. **Institutions is the second consumer**: a shareholding filing discloses a share
count and a percentage of the company and never a rupee amount, so the ₹ value beside every
holding is Trendlyne's derivation — reproduced unchanged, headed "Value (Trendlyne)", and split
from the filings in the drill's Provenance group. `scrape-institution-holdings.mjs` refuses to
write the file unless its own total matches the one Trendlyne print on the page, which is how a
parse that silently dropped a row would be caught rather than shipped.

**Concall Deep Dive is the third**, and the strongest case: the whole artefact is theirs, not one
column of it. See below.

**Superstar Investors is the fourth**: the holding percentages are the companies' own filings, and
the ₹ value beside each one is Ticker Finology's derivation from a percentage and a market cap —
headed *Value (Finology)*, reproduced, never recomputed. The single figure this dashboard computes
on that feed is the quarter-over-quarter change, and it is headed *Change (derived)*.

### Rolling ninety books up into one screen — `quarterSummary()`

The Quarterly Changes in-page tab exists so a reader does not open ninety books one at a time. It
is a cross-book roll-up: who bought what, who sold what, and where more than one tracked investor
moved on the same company. *All Investors* is the default before it and contains only the investor
cards. *Data Table* follows Quarterly Changes and contains the full disclosed-positions table with
its search, filters, watchlist control and export. Keeping those three jobs in separate tabs avoids
making the investor directory a long preamble to a wide table. The roll-up replaced three stat
cards, two of which described the *feed* (how many books loaded, what they total) rather than
answering anything, and a third that was a pair of counts with no names attached — so the only way
to act on it was to open the books.

`quarterSummary({ include, limit })` in `js/data/super-investors.js` is the whole of it, and it is
a roll-up of `deriveMoves` rather than a new model. **Four numbers it refuses to invent**, each of
which is the obvious feature request:

1. **No rupee size on any move.** `valueCr` is Finology's derivation of what a position is worth
   *now*, not what was traded. Ranking "largest buys" by it answers *"who holds the biggest
   position that also grew"* and prints a rupee figure for a trade nobody disclosed. Increases and
   reductions are ranked in **percentage points of the company**, which is the only size the filing
   states.
2. **No size at all on a new or exited position.** `deriveMoves` leaves `deltaPp` null for both on
   purpose. New entrants are ranked by the stake they now disclose; exits carry the stake last
   disclosed, worded *"was 4.02%"*, never a delta.
3. **"Exited" is not "sold".** Below the disclosure threshold a real holding vanishes from the
   pattern, so every surface says *no longer disclosed*.
4. **Consensus is a COUNT, not a signal.** *"Bought by more than one investor"* says how many
   tracked investors added or newly disclosed the same company. Not weighted, not scored, not a
   recommendation.

**The books are not all on the same quarter**, because each is compared against its own two most
recent published ones. `pairs` reports how many (latest, prior) pairs the roll-up spans so the head
can say so instead of implying one clean boundary, and a book publishing a single quarter is
counted as not comparable rather than reading as an investor who did nothing.

**The head prints how many books CONTRIBUTED, out of how many are comparable.** Under a narrowed
scope "5 new across 87 comparable books" is true and sounds like 87 investors moved on five
companies; *"across 33 of 87"* cannot be read that way.

**Every company row opens the complete cross-investor detail.** The five-row cards abbreviate
three names to `+1` and a largest-move row necessarily names only the investor who produced that
move; neither is enough to answer who else holds the company. The popup reads `allHoldings()` and
lists every tracked investor whose own latest/prior pair contains it, including unchanged holders,
with the two filed stakes, derived change and current Finology value. A position absent from both
comparison quarters is old history and stays out; a current one-quarter disclosure stays in and is
labelled not comparable.

**`scopeFilter(ctx)` is one predicate, used by the summary AND the table under it.** Two predicates
over the same question is what had the filings tabs reporting different sets in two places on one
screen.

### Finology's two endpoints disagree about a name

The list says *"Abakkus Fund - Sunil Singhania"*; the book says *"Abakkus Fund - Sunil Singhania
Portfolio, Shareholdings & Investments."* — their page title, SEO suffix and all. The cards always
read the list, so the table beneath them and its investor filter were showing a different string
for the same person, and three of those suffixes in one summary row is unreadable. `displayName()`
resolves it from the list for every derived view, so one person is one string on the page. It is
**not** a regex that strips the suffix: the list is the authoritative display name, and a pattern
match would quietly fail the day they reword it.


### Two fund feeds on two dates — the Mutual Funds rule (GLOW-OWNED)

The Mutual Funds tab reads **two** fund sources, and the whole design turns on never letting a
figure cross between them.

All Schemes opens by default. Its left search box also offers the feed’s category labels as
suggestions: multiple picked categories are combined by OR, and typed words narrow those schemes.
The chips can be removed or cleared; no separate classification dropdown can silently narrow the
search. `js/ui/fund-search.js` owns this control, and the table uses its one matching predicate for
rows, counts and export. Selections survive filter/measure repaints.

| | Category Performance | All Schemes |
| --- | --- | --- |
| source | `public/data/mf-weekly.json`, a committed weekly workbook | AmfiBeas, read live from the browser |
| as on | its own stated date | its own, **later**, date |
| schemes | ~620 curated direct-plan growth | ~1,850 — the direct plan of each (see below) |
| category median | **published by the workbook** | **published per cohort**, on its own date |
| benchmark | a **published INDEX**, per category | the scheme's own **CATEGORY** — no index exists |
| peer rank | none | published, within its own cohort |

**A 14-August index return under a 4-September fund return is a comparison nobody measured.** It is
the same error as dating a price move by the capture rather than the session, and it is the one that
would be easiest to commit here, because the obvious feature request is "put the *benchmark* on the
All Schemes table too" — and there is no *index* to put there. So the two live on separate
sub-views, each printing its own as-on date on its own face, and each provenance panel says in words
that they are different snapshots and that an index benchmark lives only on the other one.

All Schemes keeps its heading compact: the Live pill carries the date, and its existing details
modal carries the source and methodology. Do not repeat that explanation as a paragraph above the filters.

**BUT "NO INDEX" IS NOT "NOTHING TO COMPARE WITH", AND FOR A LONG TIME THIS TAB READ THEM AS THE
SAME THING.** All Schemes showed fifteen columns of returns and ranks with no comparator at all, on
the reasoning above — which was right about the workbook's index and wrong about the feed, because
AmfiBeas publish `categoryAverage`, `categoryMedian` and `excessVsMedian` **per cohort, on the same
NAV date**, and the view was simply asking for `fields=compact`, which omits them. A return with
nothing beside it is a figure the reader cannot act on: +3.9% over three months is a good quarter or
a bad one entirely according to what the rest of the category did. **When a comparison looks
impossible, check whether the source already publishes it before concluding the reader cannot have
one** — the cost here was one query parameter (`fields=full`, ~610 KB gzipped against ~205 KB) and
the answer had been in the payload the whole time.

Everything else follows the rules this file already runs on, and four are worth naming:

1. **The medians are the workbook's; recomputing them is the PARSE CHECK, not the output.**
   `scripts/import-mf-weekly.mjs` recalculates every published median from the scheme rows it
   parsed and **refuses to write the file** if one has moved — a dropped or double-counted row moves
   the middle, so a median that still reconciles is a check on every row above it. All 208
   reconcile on the shipped workbook. The number that ships is always the published one. The same
   rule holds on the live half, one step further: even the *gap* is theirs (`excessVsMedian`), so a
   rounding of ours cannot disagree with the two figures printed beside it.
2. **A category the workbook prints no index for is COMPARED ANYWAY, and the whole weight of the
   rule moves onto the label.** Smart Beta is the one — 70 schemes, no index row. This used to show
   *"none published"* and no comparison, which is honest and answers nothing; a reader cannot tell a
   good year from a bad one without something beside the number. So `benchmarkFor()` falls back to
   an index from **the workbook's own master sheet**, defaulting to the Nifty 500 TRI it prints
   first under all eleven sectoral and thematic sheets, changeable by the reader to any of the 36.
   **`paired: false` travels with it and every surface that shows it says the workbook makes no such
   pairing**: the benchmark cell, the reference row above the schemes, the picker, the provenance
   panel and row 1 of the export. Nothing is fetched, computed or imported from outside that
   workbook. The failure to watch for is a comparator that reads as the source's own — which is why
   the suite asserts the four labels rather than the comparison. Where a sheet prints several
   indices the **TRI** is used, because a fund's NAV carries reinvested dividends and a Total Return
   Index is the like-for-like comparator; that is a stated choice, printed in the cell's own title.
3. **An asset class the workbook does not cover is NAMED, not drawn empty.** It publishes no debt,
   commodities or fund-of-funds sheet. An empty "Debt" group reads as a claim about the market
   rather than about a spreadsheet — the same rule as the book's nineteen lines with no NSE symbol.
   The live feed does cover them, on its own date, and the provenance panel says where.
4. **NOTHING ON THE TAB SHOWS A REGULAR PLAN, AND AN ETF IS NOT A DUPLICATE.** The workbook is
   direct-plan by construction; the live feed returns both plans of every scheme, so the table
   listed each fund twice under two NAVs differing only by the distributor's trail. `directOnly()`
   in `js/data/fund-returns.js` keeps the direct row of each `(fundName, option, classification)`
   group — all three **exact**, because a key that stripped "Reg"/"Direct" out of the text folds
   *Aditya Birla SL **Regular** Savings Fund* into *Aditya Birla SL Savings Fund*, two different
   funds. **The obvious spelling of this rule — "drop every regular row" — deletes all 234 ETFs**,
   which the source files as `regular` because a listed unit has no plan to choose. So the rule is
   *direct where the source lists one*: a group with no direct member is kept as it is. Same shape
   as `dedupeGroup` in the family book — the duplicate goes, the row that exists only once does not.
   **Two more things the source's own labelling makes necessary, and both are visible on screen
   without them**: it lists 31 schemes twice under two ids with every figure identical (both are
   direct, so both survived and painted one under the other — `foldIdenticalRows()` keeps one, and
   only ever folds rows identical in *every rendered figure*), and it names hundreds of direct-plan
   rows `…-Reg(G)`, the regular plan's label on the direct plan's row, against its own `plan` field
   — the trailing **plan** marker is dropped from the displayed name and nothing else, with
   `sourceName` keeping the string as it arrived. `meta()` carries `total`, `universe`,
   `hiddenRegular`, `singlePlan` and `foldedDuplicates` as five separate fields, none reached by
   subtracting another, and the toolbar offers **no plan filter**: it could only answer with
   "direct" and an empty "regular".

**ACTIVE / PASSIVE IS THE FIRST CONTROL IN THE TOOLBAR ON BOTH SUB-VIEWS, AHEAD OF THE
CLASSIFICATION, AND IT IS THE ONE PLACE A SCHEME IS SHOWN SOMEWHERE OTHER THAN THE BUCKET ITS SOURCE
CHOSE.** The owner's
first cut is whether a scheme is run by a manager or tracks an index, because the two are not
comparable on one table, and the source's own buckets do not draw it. Measured on the 16 September
2026 feed: 19 direct-plan *Nifty Midcap 150* index funds and ETFs sat under `Equity : Mid Cap`
beside 100 actively managed mid-cap funds, 13 more under `Small Cap`, seven under `Multi Cap`, and
target-maturity index funds across seven debt buckets — every one ranked, by the source, against
stock-pickers. Her own workbook files all of them under one Index & smart beta sheet. So
`classifyLive(classification, name)` in `js/data/mf-taxonomy.js` reads the scheme's OWN NAME —
SEBI requires a tracker to carry the index it tracks, the same fact `factorsOf` already rests on —
and a name-stated tracker the source filed under an ACTIVE category is SHOWN under `Index & smart
beta` (or `Exchange traded` for a listed unit), in a category labelled `Index · Mid Cap` whose id
is the source's own with the kind appended, so it can never collide with the bucket it left.
`management` is read off the GROUP (`PASSIVE_GROUPS`), so both feeds answer from one definition and
the workbook's Smart Beta sheet is passive without a second table. Four things keep it honest, and
the suite asserts each: **the source's own word wins where it gives one** (a scheme filed as `Index
Funds` is passive on its say-so and is never re-filed, whatever its name says); **the source's
classification stays on the row, in the search text and in the export**, and `refiled.from` names
it; **the chip, the sub-line and the provenance panel say why the scheme moved**; and **its rank and
category median are left as the source's own cohort** — a mid-cap index fund's `7/52` is still its
rank among the source's mid-cap funds, active ones included, and every cell of such a row says so.
The Active / Passive counts describe the whole feed and never move; the classification counts
beneath describe the tree the cut leaves, because the cut sits above them. `Growth`-style option
words and factor words such as *Value* are not passive signals: an actively managed value fund is
active. `node scripts/verify-mf-taxonomy.mjs` is the offline test and needs no server.

**AND "WHICH OF THESE ARE THE MOMENTUM FUNDS" IS A REAL QUESTION NEITHER SOURCE CAN ANSWER.**
AmfiBeas file all 645 passive equity schemes as `Equity : Index`, `Equity : Index Funds` or
`Equity : ETFs` and stop there; the workbook files all 70 of them as one Smart Beta sheet. So the
classification tree — however deep — cannot surface momentum, quality, value, low volatility, alpha
or equal weight, and for a while the only way to find them was to type the word into a search box.
`FACTORS` / `factorsOf()` in `js/data/mf-taxonomy.js` read the word out of **the scheme's own name**,
which is where SEBI requires the tracked index to be stated, and the chip row says so on its own
face. Three things keep that admissible: it is a **separate axis** (a momentum fund's classification
is untouched and the suite asserts it), a scheme matching nothing is **not in a strategy** rather
than in a nearest one, and `Growth` is deliberately **not** a factor — it is the option suffix on
nearly every name in both feeds, so a pattern for it would match the universe and say nothing.

Strategy counts follow the current asset class, group, category, and search selections/text.
They exclude the strategy filter itself so other valid strategies remain available. An active
strategy with no matches stays listed with a zero and can be cleared; it must never keep a
whole-feed count under Debt or disappear while still filtering the table. Even a single available
strategy stays selectable.

**THE TABLE IS THE PAGE, AND THE CHROME ABOVE IT IS ONE HEADING ROW AND ONE TOOLBAR.** The owner's
ask: give the table and the filters the space. So the shell's sub-view picker card is replaced by
`viewSwitch()` — All Schemes | Category Performance as a tray in the heading row (`meta.inlineSubviews`,
above) — Category Performance's three-line description moved into the provenance panel behind its
as-on pill (moved, not deleted: the medians and index returns being the workbook's, and the gap being
the one derived figure in percentage points, are its first two entries, and the gap columns say *pp*
on their face), and `fitTableToViewport()` gives the table the height the chrome actually leaves,
measured from the scroller's own top after each paint and on resize, the same measurement General
Alerts' `fitStreamToViewport` makes rather than a `calc()` that guesses at the chrome's height.

**THE FILTERS ARE ONE TOOLBAR OF FIXED-WIDTH SLOTS, AND NOTHING IN IT MOVES WHEN YOU USE IT.** They
were four rows of chips — Active / Passive, Classification with the group chips appearing beside it
once a class was pressed, a Category strip scrolling sideways behind two arrows, and Strategy — and
the owner's complaint was the one *meta versus controls* already names: press a chip and the block
reflows, chips appear where there were none, counts change width, the strip loses its place, and
what you were reading is somewhere else. `filterToolbar()` in `js/tabs/mutual-funds.js` renders one
row: the Active / Passive tray, then cascading `<select>`s for asset class, group, category and
strategy, then the Show tray and a Clear button. Every slot is present all the time, each select is
as wide as its slot rather than its longest option, and Clear is rendered `invisible` rather than
omitted, so the suite can assert that every slot's box is identical before and after a choice. Each
dropdown lists what the ones to its left leave, and each also works alone: with no class chosen the
Group and Category lists show every option under a heading per class, and picking one fills the
dropdowns to its left so the path reads left to right. The four categories the owner's workbook
leads with still come first within their heading, and nothing is merged. The workbook sub-view uses
the same toolbar without the Category and Strategy slots, because there the category is the row.

**AND THE LAST STATE OF SELECTION IS RETAINED.** The owner's ask (17 September 2026): leaving the tab
reset every control, and so did a reload, so a reader who had narrowed 1,850 schemes to the dozen
they follow rebuilt that selection on every visit. `js/data/mf-filter-memory.js` keeps the whole of
it on this device under `sattva:mf-filters:v1` — the Active / Passive cut, asset class, group,
category, strategy, the Show toggle, each table's search text and sort, the search box's category
chips and the reader's benchmark choices — written on every change and again on the way out
(`destroy()`, `pagehide`, a hidden page), because the kit mutates a table's sort and search in
place and reports neither. `destroy()` therefore resets only what belongs to one visit: the drill,
its table view and the mount. Three rules keep it honest, and the offline test and the browser
suite assert each: **a saved value is re-checked against the loaded feed before it is applied**
(`reconcileHierarchy` keeps a group only under its class and a category only under its group, and
a chip only while the feed carries that label — a stale value would narrow the table to nothing
under a toolbar reading *All*, the control-disagrees-with-its-state failure); **the shape is
validated field by field**, so a private window, a cleared site or an older build's value resolves
to the defaults rather than throwing; and **it is a display preference, not data** — capture,
counts and the export's disclosure line read none of it, exactly as the remembered filing-type
selection on Corp Announcements. Clear is remembered too: it writes the defaults, it does not
delete the key.

**THE CLASSIFICATION TREE GOES THREE LEVELS DEEP ON ALL SCHEMES AND TWO ON CATEGORY PERFORMANCE**,
because there the third level **is** the row: a category control above a table of categories is the
same control twice. All Schemes offers the **Category** dropdown immediately, without requiring a
group first. Small Cap, Mid Cap, Flexi Cap, and Large Cap lead the live choices within their heading;
remaining categories retain the source's labels, told apart by their class · group heading. The
dropdown narrows with the chosen classification/group, keeps its choice through repaints, and
category selection filters the same rows used by search, counts, and export.
Exchange-traded funds are their own group rather than a corner of `Index & smart beta`, because
listed-versus-open-ended is a distinction the source draws and because 25 gold ETFs under a heading
about equity factor strategies is a heading that is simply wrong. A bare head with no tail (`Debt`,
`Hybrid` — 360 schemes) is **`Not sub-classified`**, not `Other`: the second reads as a bucket the
source chose, the first as the absence it is.

**THE HEATMAP'S CLASS STRINGS MUST BE WRITTEN OUT IN FULL.** `js/ui/mf-heatmap.js` picks a cell
background from a small set of Tailwind classes, and the stylesheet is precompiled by **scanning the
source text** — so `` `bg-emerald-${step}` `` yields a class that exists in the DOM and in no
stylesheet. The cell renders with no background, nothing throws, no test fails, and the heatmap is
simply invisible. Every class is a literal in an array for that reason; adding a step means writing
the whole class and rebuilding the stylesheet (hard rule 4).

**And the shade is the only derived reading on the tab, so it explains itself one click away.**
A scheme's cell is shaded by where it sits among the schemes in its own category over that period —
a count, not a model, the same kind of reading as the peer rank on the other sub-view — and a
category's cell by the size of its gap to its own index, in the stated `GAP_BAND_PP` bands. The
legend says which, in words, **in the provenance panel behind the as-on pill** rather than in a
block under the table: three blocks used to bracket this view — a coverage paragraph, the legend and
a five-sentence derivation note — and between them they were the tallest thing on a screen whose
point is the table. That is the resolution this file has taken four times (the Earnings Hub ribbon,
Portfolio's provenance block, the market-news freshness card, the con-call schedule chips): **move
the explanation behind a control that still states the claim, and never delete the claim.** Every
sentence is still there and the suite asserts each one is one click away. A percentile is used rather than a distance from the
median because the distances are not comparable between periods: a week's spread across a category
is a fraction of a point and five years' is tens of points, so one set of percentage-point
thresholds would paint every 1W cell neutral and every 5Y cell saturated — a heatmap brightest
wherever the window is longest, which is a fact about the calendar rather than about the funds.

### Mutual Fund holdings — our own collector (GLOW-OWNED, 20 December 2026)

techmuns/AmfiBeas stopped on 26 Nov 2026. `scripts/collect-mf-holdings.mjs` builds the same feed
files from open data (captn3m0/india-mutual-funds-info, MIT; its data files only) once a day from the
5th to the 25th, in full on the 26th, and for share counts only on the 1st (`mutual-funds-refresh.yml`); the page and retained store are
unchanged. A fund house is published only when its newest month passes five checks (month-end date,
weights ≈100%, valid ISINs, no unexplained fund drop, share-count jumps explained by a split or bonus);
otherwise it stays at its last good month with the reason on the Coverage row. Reviewed exceptions:
`scripts/fixtures/mf-holdings/exceptions.json`. A month the store already holds is never re-sent. A
site that forbids programs (Jio BlackRock, Bandhan's terms) is never read directly: a person drops its
file into the `mf-holdings-drops` release of the PRIVATE repository `techmuns/glow-mf-drops`, read with
the read-only `MF_DROPS_TOKEN` (a release on this public repository would republish the file, so it is
refused), as the house's own `.xlsx` unchanged (`scripts/lib/mf-amc-workbook.mjs`, 21 Dec 2026) or
the open data's CSV. No gap house's site clearly
allows a program (see the MF doc), so no direct reader exists. Never commit raw files. See *Our own holdings collector* in
`docs/MUTUAL-FUNDS.md`; `verify-mf-holdings.mjs` and `verify-mf-amc-workbook.mjs` are the tests. The All Schemes / Category Performance
returns API (`fund-returns.js`) still reads AmfiBeas's returns and stopped at 25 Nov 2026.

### The macro series store — two tabs that measure nothing (GLOW-OWNED)

Macro Research and Economy & Macro are the last tabs in the bar, after every Sattva tab, and they
are Glow's own: a port of the two pages of the same names from the GlowVentures family-office cockpit
(`techmuns/GlowVentures`, `src/pages/MacroResearch.tsx` and `Economy.tsx`), rebuilt on the screener
kit with no chart library — `js/ui/series-chart.js` draws line, area, bar and scatter as inline SVG.

**Every figure comes from a stored series that somebody else harvested.** `public/data/series/` is a
copy of the store `npm run harvest` writes in that repository — a manifest (`index.json`) carrying
each series' metadata AND its precomputed returns table, plus the observations, one file per
calendar year for a daily series and one `series.json` for a monthly or annual one.
`.github/workflows/series-refresh.yml` copies it here every morning after their nightly harvest,
which needs `GLOWVENTURES_READ_TOKEN` because that repository is private; without the token the
copy ages and the tab prints the harvest time so nobody mistakes it for today's. **The same rules
as the con-call feed apply, because the analysis is theirs**: returns, spans, 52-week ranges and
stale flags are reproduced, never recomputed; a horizon a series cannot reach back to is an em
dash, never a zero and never a shorter window relabelled; a yield reports basis points, not a
percentage; a row the spec asks for and nothing serves is *named* with the reason, never drawn as a
sample figure. The three transforms the tab does apply — a range slice, a coarser resample that
takes each period's last observation, and a rebase-to-100 for overlays in different units — are
presentation, and each says so on screen where it is applied.

**The release calendar is the one route this adds to the Worker.** `worker/econ-calendar.mjs`
proxies TradingView's calendar endpoint, which needs Origin and Referer headers a browser cannot
set and no token. It fetches every window in seven-day slices and merges on the event id because
one response is silently capped at 2,000 rows — a slice still at the cap is reported as incomplete
above the table — and it caches one bundle per host in `caches.default` (the `edgeKey` rule: the
account's Workers share one cache). Surprise is actual less consensus only where both are
published, with a sign and **no verdict**; an unranked release stays unranked; a release with no
announced time is shown on the source's own date with no clock.

**ONE SUB-VIEW OF MACRO RESEARCH IS NOT A SERIES AT ALL — FPI Activity, and it is the reference
case for a level that has to be read as a flow.** It is a fixed template table of what foreign
portfolio investors bought and sold in Indian government securities, SDLs, corporate bonds and
equities, read from NSDL's own FPI Monitor into `public/data/fpi-activity.json`. The split that
governs it: **equity is PUBLISHED** — NSDL print net investment for the day, month, financial year
and calendar year, and nothing here sums it — while **debt is DERIVED**, being the change in NSDL's
published *outstanding investment* between two reporting dates, which a maturity also moves and is
therefore **not the same measurement as net purchases**. Every surface says which it is, including
the CSV's first line and row 1 of the workbook. Debt is the **general investment route** only:
folding in the long-term, VRR or FAR limits would make a reallocation between two limits read as a
purchase. Equity carries **no outstanding figure** because these reports publish none, and a window
whose opening level was not captured is an em dash **naming the date** — never differenced against
an older level, which would span sessions and read as one day's trading. Three more rules travel
with it: **the general-limit row is aligned by NSDL's own published identity rather than by
position**, because its columns move between reporting dates under an unchanged header (18 August
2026 prints eight cells, 17 August seven — read positionally, that day reports an investment of
₹145 crore); **the captured days must sum to NSDL's published month** or that month is not claimed
complete; and **the whole table needs about a dozen anchor levels, not one per trading day**,
because a flow over any window is the difference of two of them. The derivation reproduces a desk
circular to the crore and `scripts/verify-fpi-activity.mjs` freezes that fixture. See
`docs/DATA-CONTRACTS.md` → *FPI activity*.

**Scope does not apply to either tab and the head says so.** They are market-wide series, not
per-company feeds; the pill reads *Market-wide · scope does not apply* and no row carries a
watchlist star (`watchKey: () => null`). AI Alerts is the landing page and the first tab; the Glow
macro tabs remain near the end of the bar. Keep the first registered tab and `router.DEFAULT_ROUTE`
aligned when changing the landing page.

**Never ask the store for a year it does not hold.** `fetchPoints` reads only the chunks inside the
manifest's `first`/`last` span, and a missing chunk resolves to nothing rather than throwing — but a
404 on the network is still a console error, and zero console errors is the bar. Today no daily
series has a gap inside its span (checked against every directory when the tabs were built); if the
harvester ever leaves one, write the list of years each series holds at copy time and read it
before fetching, rather than tolerating the 404.

### The family office book — the number Ask Research answers with (GLOW-OWNED)

**`public/data/book.json` is the family's real, consolidated book, and it is not built here.**
techmuns/GlowVentures reads the PDF statements each wealth platform issues, reconciles them, and
bakes the result into a generated file (`src/data/glowData.ts`, `npm run build-book` there).
`scripts/build-book.mjs` reads the generated arrays out of that file and writes the subset this
dashboard renders, as plain JSON, with the same nulls in the same places; `scripts/check-book.mjs`
refuses the file unless it reconciles; and the daily GlowVentures copy
(`.github/workflows/series-refresh.yml`, the same clone that brings the macro series store) runs
both and commits the result. Three consumers read it: `js/data/book.js` (the module), the **Family
Book** tab (`js/tabs/family-book.js`), and Ask Research's `portfolio` source, whose packet is built
in `js/research/book-packet.js` and wrapped by one small hunk in the upstream `estate.js`.

It replaced the illustrative FIFO ledger as the answer to *"what is my portfolio worth"*, because
Ask Research was answering that question with **₹5.49L, up 19.91%** — twelve invented positions —
while the book stood at ₹710 Cr. The mock ledger still drives the hidden Portfolio Analytics
workspace, under its *Illustrative ledger* pill; it is no longer an evidence source.

Four rules, and each is a rule the rest of this file already runs on:

1. **Count each `dedupeGroup` once.** The same AIF folio is reported on two family members'
   statements with identical figures. Every row is kept — an owner's view shows each statement as
   printed, and the row says *also reported under* the other member — but a CONSOLIDATED figure
   counts the holding once, exactly as GlowVentures' `dedupedPositions` does. `book.counted()` is
   that set; `book.positions()` is every row. Anything that spans more than one owner reads
   `counted()`, and `check-book.mjs` fails the file when the counted sum is not the upstream
   headline to the paisa, or when a group has one member (a broken dedupe, not an absent
   duplicate).
2. **A null is not zero.** A depository does not know what shares cost; an AIF unit has no price
   per unit. Sixty rows carry no cost, and they render as an em dash whose title says *not zero* —
   because a zero cost reads as a 100% gain, and a summed zero reads as a cheaper book.
3. **The ring-fenced promoter holding is outside the book on both dashboards.** GlowVentures keeps
   it out of `BOOK_POSITIONS` and on its own page; it travels here as `ringFenced[]`, is named in
   the provenance modal with its value, and is in no total, no weight and no packet figure.
   `check-book.mjs` fails the file if it is also inside `positions`.
4. **The statements' figures are the figures; the one derived number is labelled.** Value, cost,
   P&L and return are each platform's own marks on its report date, which is printed on every row.
   The tab derives exactly one figure — **EOD mark (derived)**, quantity × the technicals feed's
   close, listed symbols only — and the heading, the cell title, the drill and the packet all say
   so. The listed/private split is GlowVentures' own per-row `marketSide` (`sideOf()` in
   `js/data/book.js`; null is neither half), summed from the rows, never `total − listed`.

**Statements the client sends the desk directly (12 November 2026, GLOW-OWNED).** When the client
hands over a statement newer than the one GlowVentures has read (first case: Sky Capital Rising Titans
Fund I, folio SKY003, NAV at 30 September 2026, while upstream still carried it at cost from August),
transcribe its fund- and folio-level figures into `scripts/fixtures/client-statements.json` — never
the PAN, address, contacts, bank, demat or nominee details, and never the PDF itself. After each daily
rebuild, `series-refresh.yml` runs `scripts/apply-client-statements.mjs` (`scripts/lib/client-statements.mjs`):
it checks the transcription adds up (units = allotments, units × NAV = value, drawdowns = drawn),
replaces that account's rows in `book.json` and `managers.json` with one row per unit series, moves
the headline, split, count and managed value by exactly the difference, marks every row and account
with `clientStatement`, and lists it under `clientStatements`. It retires itself (`superseded`) once
upstream reads a statement of the same or a later date, never moves `book.asOf`, and is idempotent.
`check-book.mjs` and `verify-client-statements.mjs` are the tests.

**The daily sync must not stop on one new line (28 October 2026).** `series-refresh.yml` failed on
every run for weeks — two new PMS lines had no ISIN, upstream moved the listed/private split to
`marketSide`, and the managers build refused a nil mixed-engagement account and closed or
statement-less mandates — so no book, manager or macro series update reached the dashboard. A
line with no ISIN now goes under `awaitingIdentity` in `portfolio-companies.json` (named, outside
the research identities, accounted for in the weight reconciliation); an `unknown` account is placed
when all its members name one kind; a PMS mandate with no holdings statement passes only with the
upstream's own `noPositionsReason` on every account or a residue under the ₹1,000 floor. Anything
else still stops the build. Check the workflow's latest run, not its schedule.

**Scope on this tab.** The book is the book under Portfolio and Universe alike — there is no wider
universe of the family's positions to widen to — and the pill says so. Watchlist narrows to the
rows filed under a starred symbol, and an empty watchlist still shows the book (`allowEmptyScope`).
The scope toggle's *Portfolio* definition (`js/data/coverage.js`, the 142-line direct-equity
statement) is **unchanged**: the book has 293 rows with an NSE symbol across 49 accounts, and
redefining every research tab's Portfolio filter by it is a product decision, not a sync.

### ALL HOLDINGS | DIRECT EQUITY — the Family Book's two views (GLOW-OWNED)

`meta.inlineSubviews: true`, the switch on the title row through `sectionHead`'s `titleAside`
(`family-book-views.js`, plain hash links) — the third consumer of that flag, for the reason the
first two had it. **All Holdings is the tab as it was**: every row on every statement, every asset
class, one row per (security, account). **Direct Equity** (`family-book-equity.js`) narrows to
`assetClass === 'Equity'` and consolidates by COMPANY, because "how much SBI do we own" is one
number and the book files it as five. Both read the same `counted()` rows, so they cannot disagree,
and `directEquity()` / `directEquityTotals()` in `js/data/book.js` are the one rollup.

**WHAT IS SUMMED IS SUMMABLE, AND WHAT IS NOT IS NOT.** Quantity, value, cost, unrealised P&L and
dividends are rupees and shares and are summed. A RETURN, A PRICE and AN IRR are none of those:

1. **A sum over a nullable column is a sum over the rows that carry a figure, and it says so.**
   Twenty-five companies carry no cost on any statement, so `costedValue` is the market value of
   just the rows the cost covers — measured, ₹128.11 Cr of the ₹222.00 Cr equity book — and the
   return is struck on that, never on the whole. `costRows` / `rowCount` is on every row and in the
   card's own note. The same rule one level down: **average cost divides by the shares the cost
   covers**, never by the whole quantity, which would print an average cheaper than anybody paid.
2. **A PUBLISHED IRR IS REPRODUCED, NEVER BLENDED** — the Finology rule, arrived at from the other
   side. Two of the family's providers compute a per-position money-weighted return; where a
   company sits in several of their accounts each publishes its own (Blue Jet is 96.01% in one book
   and 99.52% in another, because they bought on different days). `irrOf` carries every figure with
   the account that printed it; the cell prints the one figure where they agree and the RANGE where
   they do not, and `single` stays null. A mean of two IRRs is not an IRR — the arithmetic that
   would make one needs the cash flows, not the answers.
3. **A TOTAL RETURN NEEDS EVERY DIVIDEND.** They are on 71 of 300 rows, so a total return over some
   of a company's accounts' dividends understates while looking complete. It is computed only where
   every row of that company carries both a cost and a dividend figure — 32 companies — and is a
   dash everywhere else, with the coverage in the title.
4. **CMP AND MARKET CAP ARE NOT GLOWVENTURES FIGURES AT ALL**, and are headed and titled as this
   dashboard's. The statements print a mark per account on that account's own report date, which is
   neither actionable nor one number per company; these two come from the technicals capture and
   carry its bar date. Same split, same reason, as the EOD mark on All Holdings.
5. **FIRST BUY IS THE LOT REGISTER'S, NOT THE TAPE'S.** `heldSince` — the oldest unit still held —
   is populated on three positions, so nearly every company shows a dash whose title says why. The
   transaction tape starts at the financial year (see *The dated evidence* in
   `docs/GLOW-TEMPLATE-SYNC.md`), so reading its earliest buy as a first buy would date a holding
   from 2019 to April 2026. **Last trade** is the newest row ON THAT TAPE and says so; a company
   with none was not traded in the window, which the cell, the drill and the footnote all state.

**The drill is the company across the desk**: position by owner and account (each statement line's
own quantity, average cost, cost, P&L, return, published IRR, dividends and report date), then the
dated trades, the capital-gain lots with the purchase date each sale was settled against, and the
dividends — each income row labelled `declared` / `received` / `receivable reversed` off the
statement's own columns, because a dividend statement books one dividend three times and a
−₹86,750 line reading "dividend" looks like a feed printing a mistake.

**`book-ledger.json` is fetched by this view and by nothing else.** 630 KB against the book's
420 KB, so the rows live in their own file and `book.json` carries only the meta every coverage
sentence is said from. All Holdings, Ask Research and every other reader of `js/data/book.js` never
touch it; `verify-direct-equity-ui.mjs` asserts both halves of that.

`node scripts/verify-direct-equity.mjs` is the offline test (the rollup against the shipped book,
plus constructed books for the refusals the real one cannot exercise today) and
`scripts/verify-direct-equity-ui.mjs` drives the two views in a browser.

**AND A COLUMN THAT IS ALWAYS EMPTY READS AS MISSING DATA.** `technicals.byTicker()` returns the
SCORED object, whose measurements are one level down under `.company`, so `byTicker(sym)?.cmp` is
`undefined` for every ticker in the feed. The Family Book's *EOD mark (derived)* column and Ask
Research's portfolio packet both asked for it and both got nothing — measured, an em dash on all
166 listed holdings, with a title saying the symbols were not in the capture. Nothing threw, no
count was wrong, and the only artefact was a column that had never once had a value in it, which
is indistinguishable from a feed that does not carry the field. **`technicals.rowFor(ticker)` is
the named accessor for a measurement** and is what all three read now; the browser suite asserts
the CMP column is POPULATED rather than merely present, because "the column exists" is exactly what
was true the whole time.

### The family's managers — My Managers on Superstar Investors (GLOW-OWNED)

**Changes leads Superstar Investors in every scope**, with My Managers / All Investors sub-tabs
and This month / This quarter / 6 months / 1 year / ITD filters. My Managers and All Investors
remain separate directory tabs after Changes; Data Table stays fourth. `js/investors/changes.js`
shows dated PMS transactions and matched bulk/block deals first, with holdings comparisons in an
expandable table. `js/data/investor-changes.js` owns period boundaries, exact entity joins and
historical closed-quarter comparisons. ITD means all retained records and explicitly may not reach
inception. Dated trades and holding observations are never totalled together.

The manager dataset remains `public/data/managers.json`, built by `scripts/build-managers.mjs`
from the same GlowVentures checkout that brings the family book. `scripts/sync-bulk-deals.mjs`
ingests only public bulk/block rows from Sattva's Screener capture into the existing
`insider-trades.json`; the scheduled workflow invokes it when Glow’s own four-category capture is unavailable. Successful Glow captures publish their own bulk/block metadata. Failed or
older bulk captures retain the previous rows and source date with an error. Client per-company
refreshes also preserve the bulk/block history. Match complete normalised legal names only;
ambiguous identities and generic strategy aliases must not attribute an entity's trade.

Five rules, and every one is a rule this file already runs on:

1. **A move is a change in QUANTITY between a mandate's two newest statements, never in value.**
   Value moves with the price on a day the manager did nothing; the quantity on the statement is the
   primitive. The weight of the mandate and its change are derived on the statements' own market
   values and are headed *derived* everywhere. A new position has no prior weight and an exit no
   current one, so neither is given a size — the same refusal as `deriveMoves`.
2. **"No longer on the statement" is the wording, and the trades say why.** Unlike a >1% disclosure,
   a PMS statement lists every holding, so an absence is a sale or a corporate action — and every
   move carries the dated trades in its window (from the transaction statement, with the settlement
   amount the statement prints) and any corporate action recorded there, so the panel can say
   *sold 2,12,444 in 3 trades for ₹3.68 Cr* rather than guess.
3. **Only PMS mandates enter the roll-up.** An AIF publishes no portfolio (SEBI requires none from a
   Category II or III fund), so its card carries what the fund prints — units, returns, bridges,
   commitments, distributions — and a fund that also files >1% stakes links to its Finology book,
   through a hand-checked `FINOLOGY_INVESTORS` table the build verifies against the superstar
   snapshot. A mutual fund's disclosure is a share of the fund, so the family's share of an
   underlying is derived per row and never summed into anything.
4. **The file reconciles or is not written.** Managed value plus the direct remainder must equal the
   book's headline to the paisa, each `dedupeGroup` once and never across two managers; a fund with no
   valuation carries the statement's reason and is never rendered as ₹0.
5. **Which document is authoritative is GlowVentures' decision, mirrored.** Holdings come from the
   appraisal, else the SEBI investor report, else the holdings statement; trades from the transaction
   statement, else the investor report — the order `src/lib/ledger.ts` reads them in there — and a
   row printed on two issues of a statement is counted once by the same identity.
6. **Every row is dated, and says which kind of date it carries.** The owner asked "how dated is the
   information?" of a screen that printed *between 10 Jul and 10 Aug* once at the top and nothing on
   the rows. A comparison row now prints the two dates it was measured on — the two statement dates
   for a mandate, the two quarter-end pattern dates for a public investor — and a trade date only
   where the statement carries one (`trades.first` / `trades.last`; a shareholding pattern carries
   none and the row says so). *Source read* is the separate date this dashboard last read the
   source and is never merged with either. A move never borrows a day it was not given.

**The coverage audit is behind the provenance door, not on the page.** It was a full-width amber
block reading *Coverage & unresolved gaps · 119 of 119 books need attention* above the holdings, in
the colour this dashboard reserves for a partial figure; the owner asked for it to go. It opens from
*How this is derived* beside the freshness chip, every row of it, and `ensureHoldingsFresh()` still
revalidates its sources on mount — moved, not deleted, and the age stays stated on the page.

### Portfolio and Watchlist — the desk's two sheets (GLOW-OWNED)

**Companion-table parity (15 October 2026):** shared additions and improvements must reach
both Portfolio and Watchlist in the same change, including controls, presentation, research
columns, editing, live refresh and export. Verify both tables. Keep their intentional field
differences below: holding fields belong to Portfolio; Source and planned entry price belong
to Watchlist. Both populated tables put their Add action immediately before Export Excel.

The desk asked (12 October 2026) for its portfolio and its watchlist as two tables, in its own
columns and its own wording, with every field typed by hand except the ones the market answers, and
for those to move with the market. They are the second and third tabs, after AI Alerts.
`js/tabs/portfolio.js` and `js/tabs/watchlist.js` draw them; `js/data/research-sheets.js` builds the
rows; `js/core/research-sheet.js` keeps the typed values. Both declare `scopeIndependent: true` and
`allowEmptyScope: true`: each tab IS the list it is named for, so the scope toggle is hidden there as
it is on Bookmarks, and an empty watchlist is a table to add to rather than the shell's empty panel.

**Which rows.** The Portfolio is the family's **public direct** book: `book.counted()` rows whose
asset class is Equity and whose engagement is not PMS, less the lines the committed
`portfolio-companies.json` marks `listed: false` (warrants, preference shares), consolidated per
company by `book.directEquity()` — one row per company, every statement line under it. The `listed`
flag is read from `coverage.baseHoldings()`, never from the Family session's names-only projection,
which does not carry it (that let the warrant and preference lines in: 37 rows against 35). A
holding bought after the latest statement is added by hand (`add-row`) and leaves view the moment a
statement carries the same key. The Watchlist is the shared watchlist (`core/watchlist.js`),
added to and removed from through the existing Watchlist editor and its *Who is adding this?*
prompt — there is no second list.

**Three kinds of figure, and a reader can tell them apart without hovering.**

1. **Live, never typed:** CMP (the minute capture through `breakout-live.js`, the completed daily
   close standing in and marked `close`, a quote the live check could not confirm marked `saved`),
   market cap (shares outstanding × CMP; Screener's printed figure, said not to move, where no share
   count is held), 1-day and 1-month return, current value (quantity × CMP; the statement's own
   value, marked `stmt`, only while the quantity is the statement's), TSR including dividends, alpha
   over the Nifty 500, XIRR, weight, upside on CMP, expected IRR on the buy price. CMP and market cap
   are read-only although the desk's list did not name them: they are the market's inputs to every
   live column, and a typed CMP would make every return on the row a claim about a price nobody saw.
2. **Typed by the desk**, shared: name, sector, Source (Watchlist), date bought, quantity, buy price,
   amount invested, target amount, target weight, pending amount, intrinsic value, methodology,
   reference — and, on the Watchlist only, `entryPrice`, the buy price its Expected IRR is measured
   from, set inside that cell. A gold dot marks a typed value, a hollow one an edit not yet accepted.
3. **Defaults**, muted and dotted until somebody types over them: the statements' quantity (moved
   onto today's share basis for a split or bonus after the statement date), their average cost
   (over the shares a cost covers, never the whole quantity), the lot register's oldest date
   (`heldSince`), and the formulas — amount invested = quantity × buy price, target amount ↔ target
   weight through the public-direct total, pending = target − invested. A typed value always wins and
   says who typed it and when; Reset returns the cell to its default.

**Date selectors.** Date bought and Reference year and date open native calendars and save as soon
as a date is selected, with no separate Save button. Other cell editors retain Save. The date panel
focuses Edited by first so a reader can correct attribution before opening the calendar. Purchase
dates end at today in IST; reference dates allow future years through 2100. References retain their text
wire contract so earlier financial-year notes survive unchanged. The editor shows an earlier note
until a date is selected or the reader explicitly clears it; opening and closing an untouched
calendar must not erase that note. New dates are stored as ISO dates and displayed as DD-MMM-YY.
Excel imports retain reference notes under the existing text contract and normalize actual date
cells to ISO dates, including future reference years.

**Fill down (15 October 2026).** A populated editable cell has a corner handle: drag down to
copy its raw value through the current filtered/sorted rows, or focus the handle and use Down
then Enter. `ui/sheet-fill.js` previews the range, scrolls through mounted pages and commits
through `research-sheet.editMany()` on release. Escape cancels; Undo restores previous typed
values/defaults while preserving later differing edits. Both sheets share this behavior. Market
figures and company identity have no handle. A changed view, missing selected row or changed
selected typed value cancels the gesture; live table repaints wait until it ends. Bulk edits use the existing durable
outbox and bounded shared-save batches. Verify with `scripts/verify-research-sheet-ui.mjs`.

**Excel clipboard (15 October 2026).** Both sheets accept Ctrl/Cmd+V at a focused editable cell
or its value editor. A copied rectangle follows the current filtered/sorted rows and rendered
column order, including unmounted rows. Parse Excel's quoted TSV as values, then validate every
cell before queueing the range through the same durable outbox. Read-only columns, invalid
values and ranges beyond the table refuse the whole paste with a specific message. Blank cells
clear manual overrides; defaults remain defaults. Undo restores prior typed values/defaults
while preserving later differing edits. Clipboard HTML is never executed; no row membership or
market/source data is changed. Ordinary single-value text editing and the calendar stay available.

**One record per company, shared by both tabs.** An intrinsic value is a view about a company, and
when a watched company is bought its fair value, target and methodology must move with it, so both
tabs read one record keyed by `sheetKey` (the NSE symbol, else `ISIN:<code>`). `entryPrice` is the
one exception, so a planned entry on the Watchlist can never rewrite the Portfolio's cost. The
record lives on the Worker — `/api/research-sheet`, `worker/research-sheet-store.mjs` on the fixed
object `research-sheet:v1` of the provisioned `CaptureRegistry` class, no migration — under the
shared watchlist's rules: edits are INTENTS (`set`, `clear`, `add-row`, `remove-row`) applied to the
sheet as it is now, times are the server's, a read is `private` and ETagged, a write is same-origin
and rate-limited on the watchlist limiter under its own key prefix, a failed read is never an empty
sheet, and the outbox is replayed over each snapshot. A static origin (404/405/501) is `local`: edits
stay in this browser, the pill says so, and the first shared sheet that answers receives them.
**A colleague's edit reaches an open sheet within twenty seconds** (a third of the watchlist's
minute, because the desk types into a sheet while others read it), at once when the page is shown
or the window regains focus, and before a cell editor opens; an editor nobody has typed in follows
the newer value, and one somebody has typed in keeps the typing and names who changed the cell.
Affordable on Workers Free because the object holds the snapshot in memory between edits — an
unchanged check reads no SQLite rows — replaced only after an edit's transaction commits.

Seven refusals, and every one is a rule this file already runs on:

1. **A missing input is named, never zero.** Most statements print no purchase date and many no
   cost, so TSR, XIRR and alpha read *Needs Date bought* until the desk types one. The table is
   honest about that rather than computing from a guessed date.
2. **Dividends are counted only where they can be.** Every ex-date after the date bought, per
   current share × the quantity, from Yahoo's history in `sheet-history.json` — and only when that
   history was read. Otherwise the TSR excludes them and says `excl. div` on its face.
3. **Alpha is in percentage points against the Nifty 500 PRICE index** (`^CRSLDX`), from its close on
   or before the date bought to its level now (`/api/benchmark-quote`, else the last captured close,
   labelled). No total-return series for the index is reachable from here, so the title says the
   index carries no dividends while the TSR does.
4. **XIRR is money-weighted** (Excel's 365-day convention, dividends as dated flows) and a holding
   period under a year is marked `<1y`, because it annualises a short run.
5. **The weight's denominator is the rows on the screen**: current value ÷ the sum of public-direct
   current values. PMS is excluded by construction, and a row with no value is left out by name.
6. **Nothing here touches the Portfolio scope or the book.** `portfolio-companies.json` stays names
   and sectors, the scope toggle's Portfolio is unchanged, and the sheet is not Portfolio Analytics
   returning: no quantity or cost is invented — each is a statement's or a named person's.
7. **An export carries the provenance.** Each typed or defaulted column is followed by its
   *typed / default* marker, and row 1 says which figures are live and which are the desk's.

**Excel round trip (15 October 2026).** Both sheets place **Upload latest** directly after
Export Excel. Keep the visible workbook format unchanged. `ui/sheet-workbook.js` adds a very-hidden
`_Glow upload` sheet with the exported company keys, headers and editable-cell baselines. The upload
validates the whole file before queueing changed manual cells through the same shared research-sheet
outbox. Unchanged defaults and colleagues' unrelated edits stay intact; live columns and provenance
markers are never imported. Duplicate/unknown identities, changed headings, invalid inputs and
conflicting newer manual values reject the file with a readable error. Blank typed cells clear that
override; omitted rows leave desk state intact. Uploads use a fresh dashboard export, keep the ticker /
ISIN column, and require the shared sheet to answer. Failed saves remain queued with a visible error.
No membership or source-capture changes occur. Cell editors omit routine instructional paragraphs;
validation and concurrent-edit warnings remain visible, and provenance stays in cell tooltips.

**`public/data/sheet-history.json` is deliberately NOT named `portfolio-history.json`.** That name
belonged to the deleted Portfolio Analytics equity curve; `verify-ui.mjs` asserts it 404s, the
technicals job still stages it if it exists, and the backlog recovery treats it as a technicals
file. `scripts/scrape-sheet-history.mjs` (`.github/workflows/sheet-history-refresh.yml`, weekdays
08:13 IST, committed straight to main) writes the Nifty 500's daily closes since 2005, every dividend
and split of each public-direct and watched company, and recent closes for companies the technicals
capture does not price. A company Yahoo cannot answer keeps its last entry, marked retained, and is
named in `failed` (today the three SME holdings), so *no dividends* and *could not read* stay
different answers.

`node scripts/verify-research-sheet.mjs` (contract, store, arithmetic, routes; offline) and
`scripts/verify-research-sheet-ui.mjs` (two devices against the real store, a static-origin device,
the editor, the defaults and every refusal) are the tests.

### The team brief — two emails a weekday, built at the edge (GLOW-OWNED)

**Investor reading updated 26 October 2026:** new GitHub-prepared portfolio editions and
HTML previews use `newsletter-editorial.mjs` and `newsletter-investor-email.mjs`. Material
events lead in at most three byte-bounded emails, with grounded summaries, supported impact,
unknowns and explicit unread/partial states. Reference records, wrong-entity matches and
copies stay in the verified complete PDF/source history. Changed versions and unknown new
evidence must remain visible. Source reading is prioritised with an oldest-job fairness slot;
readable evidence is selected before the summary allowance. Existing provider allowances,
edition windows, encrypted GitHub state and frozen legacy recovery plans remain intact.
See [NEWSLETTER-INVESTOR-BRIEF.md](docs/NEWSLETTER-INVESTOR-BRIEF.md); this supersedes the
older inline-packing/counts-only fallback rules below for new editions.

**Delivery updated 23 September 2026:** size-bound the entire edition, including Glow’s extra
calendar and holdings tables, using `newsletter-email.mjs`. Each part must stay within 90,000
UTF-8 bytes and link to its saved complete PDF. **Threading updated 7 October 2026:** each
recipient/edition uses one dated subject and a fresh first-part root; later parts send Muns
`inReplyTo` and `references` using the returned `data.messageId`. Keep part labels in the body.
Stop unlinked parts when no valid root is acknowledged; retain unsent story eligibility. Preserve
Glow’s reported ledger and commit only acknowledged part identities with delivery progress.
See `docs/GLOW-TEMPLATE-SYNC.md` → *Newsletter delivery parity* for the full contract.

The complete PDF uses `worker/newsletter-pdf-layout.mjs`: measured tables, repeated headings,
section bookmarks, contents links and bounded continuation of long notes. Keep every holding,
source link, actual check time and failure state. Saved emailed PDFs remain immutable; the design
applies to new sends and PDF previews. `verify-newsletter-pdf.mjs` runs inside newsletter CI.

The **Newsletter** button beside the header bell subscribes the desk to two Glow Ventures-branded
emails a weekday, each leading with the portfolio companies (one block per company, every link
opening in a new tab) and following with the market scan: the **morning brief** at 08:00 IST (what happened overnight — the US close, Asia this
morning, Brent, gold, silver, the dollar index and USD/JPY, plus every filing and story about a
DIRECT holding since the previous evening) and the **evening brief** at 16:00 IST (the trading day).
`docs/DATA-CONTRACTS.md` → *The team brief* has the routes, the shapes and the window rule. Seven
rules, and every one of them is a rule this file already runs on:

1. **"Direct ones" means `portfolio-companies.json`**, the Portfolio scope's own file, and nothing
   wider. Fund units, AIFs and the ring-fenced line are outside it there and outside it here.
2. **Every figure carries its own state and time.** Indian indices prefer the official NSE snapshot and BSE Indices' dated Sensex chart,
   with the existing server-side Upstox token and exact cash-index identities.
   A separate Upstox batch covers S&P 500, Dow, Nikkei and Hang Seng; other index families,
   futures and spot instruments are never substituted to fill a gap. Provider delays remain visible.
   Yahoo supplies an additional cross-check/fallback. A corroborated exchange quote survives
   a third-provider outlier; unresolved disagreements withhold affected figures.
   Yahoo global daily changes prefer the internally consistent published quote tuple, with an
   exact price/identity/currency/timezone match. Mark it quoted daily change, never independently
   cross-checked or a dated historical reference. Cash indices retain a dated-bar fallback and
   contradiction check; currencies and rolling futures must not substitute a differently fixed
   historical bar. Indian indices retain exchange/calendar validation (Yahoo's reported Nifty
   change was also wrong). Never use `chartPreviousClose` from a five-day range. Missing or
   inconsistent comparisons remain withheld. Published feed delays cannot be labelled Live. Closed-provider disagreements
   withhold the level too. Dates, providers, delayed/earlier observations, single-source coverage
   and failures stay visible in HTML, text and PDF. A stored fallback retains its own date.
   Nasdaq Composite's missing closing comparison may be enriched from the public Nasdaq COMP
   EOD history only when its current level and both session dates match Yahoo, and the history's
   own net change agrees. Keep the original quote/clock and label the change's source separately;
   this confirms the level across providers, not an independent second reading of the change.
   See `docs/NEWSLETTER-MARKET-ACCURACY.md`; run `verify-newsletter-markets.mjs` with the existing
   newsletter and browser suites. This supersedes the older Yahoo-only market-scan contract.
3. **The stories carry no new reading.** Topic is the desk's thirty keywords folded onto the seven
   Munshot topics; mood is `announcementSignal()` over a filing's own subject, and a published
   headline is Neutral because nothing on this dashboard reads sentiment off one. The footer says so.
4. **The alarm is the scheduler, and a claim precedes every send.** No cron slot exists on the
   account and GitHub's schedule does not fire, so the object's alarm sends. `wake()` moves its
   clock forward in a transaction before reading a quote and `deliver()` claims `<day>:<edition>`
   before the first email, so a replayed alarm sends nothing and one morning brief a day is a
   property of the store. An edition reached three hours late is recorded `missed`, not sent at lunch.
5. **The credential is `MUNS_TOKEN` on the Worker, and its absence is a named state.** Sends go to
   `POST https://devde.muns.io/email/send/raw` with exactly one of `html`/`text`; without a token
   the delivery is recorded `no-token` per recipient and the panel names the secret in one line. A
   reader's own session token may stand in for a send through `/api/newsletter/send`, passed as a
   value and never stored.
6. **The panel stays minimal**: your address with Subscribe / Unsubscribe, the list with × and one
   add field, Preview Morning · Evening. No name field, no edition ticks, no send times, no send
   buttons, no log — the owner asked for the simplest control, and those stay on the routes.
   **That one field takes the whole team**, because adding six people one at a time is six rounds of
   type-and-click for an edit the contract could always carry in one (`newsletterIntents`, up to
   `NEWSLETTER_INTENT_BATCH`). `normaliseEmailList()` in `newsletter-shared.js` reads a paste split on
   newlines, commas or semicolons and reduces a mail client's `Name <a@b.in>` to the address. Three
   rules hold it up and each is one this file already runs on: **nothing is dropped silently** — a
   token that is not an address is returned verbatim, refuses the whole paste and is NAMED, because a
   mistyped address vanishing from a list of six would read as five being all that was pasted;
   **the note counts the server's own outcomes**, so "6 added · 1 already on the list" is what
   happened rather than what was sent; and **a multi-line paste is rewritten to a comma-separated one
   as it lands**, since a single-line `<input>` strips newlines rather than separating on them and
   would sanitise two addresses into one that never existed, silently.
7. **Nothing is fetched on page load.** The panel reads `/api/newsletter` when opened; a static
   origin is told it has no newsletter, never shown an error.

**Daily-email policy, corrected 22 October 2026:** only reports published inside the printed
edition window may be emailed. Never include historical backlog, late-captured old reports or
missed editions as catch-up. Preserve all source history on the dashboard. Refuse delivery before
any send above six parts, without truncating eligible current records. Recheck frozen recovery
plans: retire historical or oversized editions without further sends, preserving evidence.
This supersedes the earlier email catch-up rules below; retained source readers still cover archives.

**Bounded delivery, corrected 23 October 2026:** a legitimate current edition can exceed
six inline emails (the morning report had eight), so blocking alone is not successful
delivery. Keep full HTML/text/PDF readers intact. New busy editions send one clearly labelled
overview with the complete immutable PDF, including every eligible source and table. The
GitHub sender verifies the exact published PDF before provider I/O. Short inline editions
remain within six emails; historical/oversized frozen plans stay retired and claims survive
upgrades. The linked report's keys are acknowledged only after its email is accepted.

1. **The store keeps a ledger of what the desk has been sent** (`newsletter_reported`), keyed by
   each item's own identity — the exchange's `newsId`, NSE's `filingKey`, the trade's
   `insiderTradeIdentity`, `move:<ticker>|<session>` — never by a count or a capture clock. Only a
   send that REACHED somebody writes it; a test copy or a preview never does.
2. **The printed edition window is the email boundary.** The reported ledger cannot widen it.
   A newly captured old record stays in history, regardless of whether an earlier email carried it.
3. **NSE's retained day files are read, not only the RSS** — `public/data/nse-filings/<day>.json`,
   the days the index lists and no other, resolved against the book by name.
4. **Trades and price moves are stories too**: bulk, block, SAST and insider rows from the insider
   archive with `insiderSignal` (now `public/js/data/insider-signal.js`, pure, re-exported by
   `daily-alerts.js` so there is one definition), day-dated and printed *day only*; and a holding
   past General Alerts' own ±5% bar, from the breakout capture's closing quote in the evening and
   the completed daily bar in the morning, keyed by session so the two never repeat each other.
5. **TradingView's symbol tags are not a name match.** A sector story is tagged with every bank in
   it — measured, eight of one day's stories under SBI were about the NSE IPO — so a headline joins
   under `matchPortfolioNews` or when tagged with at most two symbols including the holding's.
6. **Routine filings are counted, not listed** (`announcementTypeOf`'s routine type), so the
   per-company cap — material rows first, then the newest — cannot spend itself on newspaper copies.

**AND THE WEEK AHEAD IS ON THE PAGE, OUTSIDE THE LEDGER.** The owner's ask (18 September 2026): the
two things a reader would otherwise learn after the fact were an ex-date or record date on a holding
and a result or con-call due. Each brief now closes the portfolio half with **On the calendar** —
every result, con-call and meeting scheduled on a holding from the brief's day through the next
seven (`CALENDAR_DAYS`), from Screener's portfolio calendar (the authenticated capture the Earnings
Calendar and All Alerts already read, through `readScreenerConcallCollector`) and Moneycontrol's
committed results calendar, one row per event however many sources name it — and **Corporate
actions**, the ex-dates, record dates and book closures inside the same week from the capture the
Corporate Actions view lists, in the source's words. Four rules, each one this file already runs on:
**a calendar is not news, so neither section goes through the ledger** — an event stays on the page
until its date has passed and nothing in it is marked *not in the previous brief*; **an unreadable
calendar is *not known, not empty*** — the Screener read needs `GH_DISPATCH_TOKEN` on the Worker and
its absence is printed as `no-token` on the sources line, never as a quiet week; **interest and
redemption dates are an issuer's debt instruments, not the equity the book holds**
(`DEBT_ACTION_TYPES`), counted on the page and never listed; and **nothing is derived from a purpose
string** — a dividend's amount, a split's ratio and a bonus's terms are reproduced as the source
printed them. `readCalendar` / `readActions` in `worker/newsletter-brief.mjs`; the offline suite
drives both with a Screener stub and constructed captures.

**NEWS ACCURACY AND COST (24 September 2026, GLOW-OWNED).**
[Grounded news summaries](docs/NEWSLETTER-NEWS-AI.md) adds OpenAI news-only extraction and saved
notes, company/product/role grounding, stronger review for ambiguous cases, optional impact and
a transactional $1/day, $25/month news allowance. Keep pending work, source links and history.
The existing filing/PDF Claude path remains separate. Do not fallback to unbudgeted news calls
when OpenAI fails. Run `verify-newsletter-openai.mjs` with the other newsletter checks.

**News summaries on a Bedrock-only deployment (3 December 2026, GLOW-OWNED).** Glow carries no
OpenAI key, only the Bedrock `CLAUDE_KEY`, so a news story in the brief used to get no AI summary
at all (the client's Lupin note). `newsAiEnabled(env)` is now `openaiConfigured(env) ||
bedrockConfigured(env) || env.NEWSLETTER_NEWS_AI_PROVIDER === 'openai'`, and `newsModelCall` routes
to OpenAI where it is configured, else to a bounded Claude-on-Bedrock call (`bedrockNewsCall`) that
reuses the filing path's `claudeCredential`/`bedrockConfig` and `parseModelJson`. It stays a NEWS
call under the SAME allowance: the Bedrock tokens are reserved against the shared `$1/day ·
$25/month` news budget at `NEWS_BEDROCK_PRICE` before the request, and a call handed no budget is
refused (`news-budget-unavailable`) — so the "no unbudgeted news calls" rule above holds on Bedrock
too, and the filing/PDF Claude path keeps its own separate, unbudgeted call. The repeated-news
grouping pass (`newsletter-events.mjs`) stays gated on `openaiConfigured` for the shared-budget
`newsModelCall` and falls to its own direct `bedrockConfigured` Claude call otherwise, so a
Bedrock-only deployment both groups and summarises without an OpenAI key. `brief.ai` reports the
combined coverage of both summary pipelines (`requested` counts every story reading, `answered` the
ones that got a note). `verify-newsletter-openai.mjs` exercises both the OpenAI and Bedrock routes.

**SOURCE CONTENT BEFORE AI NOTES (24 September 2026, GLOW-OWNED).** The first five steps of
[Newsletter source reading](docs/NEWSLETTER-SOURCE-CONTENT.md) supersede the earlier headline-only
contract. The existing newsletter object discovers captured portfolio filings/news hourly and
retains pending document jobs independently of browsers and the sent-item ledger. Read NSE XBRL
facts directly; supply full official PDFs (including scans) to the existing Claude transport;
extract supported accessible publisher article bodies. Keep supporting source passages and read
states. Unread, restricted and oversized sources never masquerade as complete reads.

Never fold filings on a headline prefix, category or time proximity alone. Preserve separate
transactions, including CEAT's 23 September Lanka loan conversion and Tyresnmore investment.
Document identity or matching specific evidence can establish copies; conflicting facts and
uncertain generic filings stay separate. Every source link and delivery identity survives.
The writer receives source facts and produces what happened, possible impact and relevant
unknowns. HTML, text and PDF retain source-read coverage and actual document check times. Public
previews never run paid extraction or summarisation. `verify-newsletter-content.mjs` covers the
queue, document transports, original CEAT facts and end-to-end output; keep the existing newsletter
and UI checks. The independent AI review pass, second provider and shared dashboard summaries
remain outside this first phase. Do not claim live model/OCR accuracy from fixture-based tests.

**PRICE-MOVE EXPLANATIONS (24 September 2026, GLOW-OWNED).** Each newsletter price card carries
one short “Why it moved” line and, when supported, a dated source link. The separate bounded
writer in `worker/newsletter-price-reasons.mjs` reuses the same Bedrock credentials and read
document facts. Evidence retrieval is independent of the sent-story ledger and email caps;
use the observed session, never the build date. Admit only timed, directly attributed company
sources after the previous trading close and no later than the quote or cash-market close.
Reported reasons require an explicit directional source passage; possible drivers remain
unconfirmed. Unknown causes, unread documents, failed checks and omitted evidence stay visible.
Do not infer buying interest or profit-booking from the return. The preview remains free of paid
AI. Run `verify-newsletter-price-reasons.mjs` alongside the existing newsletter suites.

**Repeated news, updated 21 September 2026:** `newsletter-events.mjs` now checks reworded news
before the separate AI-notes request, using the same module as Sattva. One bounded 30-second
Bedrock call per built send examines at most 80 reports / 96,000 UTF-8 bytes, with at most 24,000 bytes of HTML-escaped source rows per company to keep a merged update small enough for email, with whole-company
selection and no truncated source text. Only complete, disjoint known-ID partitions pass;
all-pairs company, attribution, 24-hour, figure and stage guards reject unsafe proposals. The
model must keep new or conflicting developments separate. News-only groups no longer use token
overlap; unchecked reports use exact syndication. The existing filing/exchange-copy path remains.
Store the resulting event IDs on the brief rows before creating notes so every render has stable
membership. All original headlines, summaries, links and ledger keys survive. The sources line
and delivery summary disclose checked coverage or failure. Public previews invoke neither AI
pass. This groups within an edition; it does not suppress later reworded reports semantically
across editions. The existing confirmed-delivery ledger still owns that history. Run
`verify-newsletter-events.mjs`; its public Engineers India fixture and model stubs check contracts
and retention, not live model accuracy.

**One development, one update (29 October 2026, supersedes the news-only grouping above):** the
28 October evening brief printed City Union Bank's results as nine items — its filing and eight
reports — because one group quoting "9%" beside "10%" voided the entire grouping reply and the
loop then stopped. The same cheap pass (`gpt-6-luna` through the news allowance, Bedrock where
OpenAI is not configured) now partitions each company's filings AND news together, ids only;
`clusterStories` folds a checked group across kinds, so a results filing, its press release,
presentation, board outcome and every report of it are one update led by the read filing, with
every link kept. A proposed group is checked by `compatibleEventMembers` (company, relation,
24 hours, money amounts within 5% after unit normalisation, opposite stages in headlines) and
only that group is split when it fails; an omitted or repeated id stays separate; a failed batch
no longer stops the next. Deterministic copy paths keep the strict `compatibleReports`. Nothing
is written by the model and no row, key or link is dropped. `city-union-results-2026-10-28.json`
in `verify-newsletter-events.mjs` is the regression; fixtures prove contracts, not live accuracy.
The 29 October morning brief still repeated results (Capri, Sasken, Vedanta): between two reports
of results, `compatibleEventMembers` compares amounts only per measure (metric + standalone/
consolidated + period from each amount's clause), so different metrics no longer split a group
while two different profits for one quarter still do; and `unifyEvents` in `clusterStories` joins
checked groups through verified copies and a same-period results filing (`resultsPeriod`: results,
release, presentation, standalone/consolidated, either exchange — never a notice, call, transcript,
subsidiary's or revised/resubmitted results, nor an outcome naming a transaction).
`morning-results-2026-10-29.json` is that regression.
**The inbox keeps the broadsheet's emphasis (29 October 2026):** every tier leads each update in bold
beside a 3px rule — green for a positive direction, red for a negative one or a TROUBLE risk topic —
with topic/direction tags and "to watch / positive" counts on the edition line and company headings
(`updateTone` in `newsletter-company-reading.mjs`). Publisher headlines never get a direction; board
notices to consider a dividend get none; titles naming no event are muted. Market colours unchanged.

**AND THE DESK'S NUMBERS COME BEFORE THE WORLD'S.** The customer's second ask: full tables and a
summary of the portfolio's performance on the session and of the major Indian indices, above the
global market scan. **Portfolio today** (the morning brief: *previous session*) is every listed
holding with a quote for the session, best to worst — `readSessionQuotes` is the ONE read the ±5%
stories and this table share, so they cannot disagree about a price — with a count line (quoted of
listed, up, down, flat, median, best, worst) and a rupee day change derived from the family book's
statement quantities (`bookQuantities`: equity rows with a symbol, each `dedupeGroup` counted once,
the statements' own date range printed beside it). Four refusals, each a rule this file already
runs on: a holding with no quote is COUNTED and never shown flat; a holding with no statement
quantity is priced at nothing and says so; the rupee change is headed *derived* and *not a
statement figure* wherever it prints; an unread price feed names its reason rather than drawing a
flat day. **Indian markets** is the India group of `MARKET_ROWS` — Nifty 50, Sensex, Nifty Bank,
Nifty Midcap 100, Nifty Smallcap 100, Nifty 500, Nifty IT, India VIX — as its own table, and the
global scan no longer repeats it. The order of the sheet is now: the summary line, the portfolio
companies, the week ahead (calendar, corporate actions), the portfolio on the session, the Indian
indices, the global scan, the sources line. Measured on the 18 September morning brief: the HTML
grew from about 130 KB to about 200 KB; Gmail clips a message above roughly 100 KB behind *View
entire message*, which the old sheet already crossed — if the desk reads in Gmail, cap the table
before shrinking anything else.

### Two disclosures that look identical — the Institutions rule

Institutions is also where a subtler failure lives, and it is not about *whose* number it is but
about *what it measures*. Two kinds of fund sit behind one picker:

| `disclosure` | Who discloses | The percentage is | The ₹ value is |
| --- | --- | --- | --- |
| `shareholding` | the **company**, quarterly, to the exchanges | how much **of the company** the fund owns | Trendlyne's **derivation** |
| `portfolio` | the **fund**, monthly, by the AMC | **% to NAV** — how much **of the fund** is in the company | the AMC's **own published figure** |

Both render as "2.5" against a company name. One is a large stake in a business; the other is a
small slice of a fund. **They are inverse measurements and there is no arithmetic that relates
them** — so nothing sums, averages or ranks across the two, and the view has no combined-book
figure at all. The suite asserts that no number on the page equals the sum across both.

What makes this survivable is that the difference is stated on every surface a figure reaches:
the column heading (`% to NAV` versus `Holding %`), the pill (*Disclosed* versus *Filed*), the
provenance modal, the drill's Provenance group, and row 1 of the exported sheet — which matters
most, because a workbook leaves the page without its chrome and a reader who merges two exports in
Excel has nothing else to go on.

Two things follow that are easy to get wrong the other way:

- **Do not give one kind the other's furniture.** A monthly portfolio disclosure states a weight and
  a value and no share count, so the AMC funds have **no Qty column** rather than one holding 258
  em dashes. A column of dashes says "we asked and were refused"; the honest statement is that this
  disclosure does not answer that question.
- **A blank means different things and must say which.** In a filing it is *not filed yet* — the
  company files weeks after the quarter closes and the position is still held. In a portfolio it is
  *not held* — the fund was out of the line that month. Same em dash, two tooltips, and `former[]`
  keeps a line that left the book out of the table rather than showing it at nil.

`js/data/institution-holdings.js` aliases both shapes into one vocabulary (`periods`,
`periodLabels`, `periodNoun`, `pctByPeriod`, `pct`) so the screener kit consumes them unchanged.
**Those shared names describe the shape, not the meaning** — `columnsFor()` in `js/investors/filed.js`
is the single place that decides what a percentage is called, and every consumer must branch on
`disclosure` before writing a heading.

**The Institutions Quarterly Changes tab branches before it aggregates.** It mirrors Superstar
Investors' six-panel cross-book view, but `quarterlySummary()` admits only shareholding books; AMC
portfolio weights stay under All Institutions. Every company button opens
`quarterlyCompany(key)`, which includes all relevant quarterly institution books with prior/current
stake, status, derived pp change, Trendlyne value and shares held. `Filing Awaited` is retained as a
current pending disclosure and excluded from move counts — never turned into no longer disclosed.

### An upstream you CANNOT proxy — the same-zone Worker rule

Every other upstream here is proxied through our Worker, for politeness and for somewhere to stand
when it fails. The chatter API is not, and the reason is a platform rule rather than a preference.

**Cloudflare refuses a subrequest from one Worker to another Worker's `*.workers.dev` hostname on
the same account** — error 1042, *"Worker tried to fetch from another Worker on the same zone,
which is not allowed"* — and surfaces the refusal as a **404**. A `/api/chatter` route was written,
deployed, and returned 404 in production while `curl` returned 200 from the identical URL.

Three things to take from it:

1. **A 404 from an upstream is not proof the upstream is missing.** The tab said *"check that the
   API is deployed"* and the API was deployed, healthy, and answering. Diagnosis went to the one
   place with nothing wrong. When a named failure state can be produced by two very different
   causes, the message has to admit both — see `unavailablePanel` in `js/tabs/public-chatter.js`.
2. **`wrangler dev` versus the deployment is the test that settles it.** Identical code, variable
   and URL: locally it returned all 219 entries, deployed it returned a 404. That eliminates path
   construction, configuration and the upstream in one comparison, and leaves only *where the
   request is made from*. Run it first whenever an upstream behaves differently in production.
   The natural experiment was in the code too — moneycontrol.com, stockscans.in and devde.muns.io
   all worked, and the single `*.workers.dev` upstream was the single failure.
3. **The fix is where the call is made from, not what it sends.** The browser calls it directly, as
   it already does the Concall Deep Dive Worker. If a future upstream on this account genuinely
   needs proxying — to hold a credential — use a **service binding** (`"services"` in
   `wrangler.jsonc`) or give it a **custom domain**. Another `fetch()` cannot work.

**Carry the requested URL into the failure.** The first version recorded only a status code, and a
bare "404" is unfalsifiable: it cost a long investigation during which the upstream was healthy and
answering 200 to `curl` the whole time, while nothing on screen said which address had been asked
for. A failure state that cannot be diagnosed from its own artefact is half a failure state.

Calling from the browser cost nothing here, and that is a fact that was checked rather than
assumed: the API sends `access-control-allow-origin: *`, exposes `ETag` via
`access-control-expose-headers`, and answers `If-None-Match` with a bodyless 304 — so
`conditionalJson` and the device store behave exactly as they did against our own route. **Verify
those three headers with `curl -D-` before moving any feed to the browser**; without an exposed
ETag the client cannot revalidate and every poll becomes a full download.

### Three feeds whose SHAPE is not ours to pin — the filings rule

News, Corporate Announcements and Insider Trades all come from the Muns API, and when they were
wired **not one of them could be probed**: the only token available locally was a ten-character
placeholder, and all three answer 401/403 without a real one. So they were built against a written
contract rather than an observed response, and everything about them assumes that contract is
approximately right rather than exactly right.

That is survivable, and this is what makes it survivable:

1. **Read by shape and by candidate key, never by one guessed field name.**
   `js/data/filings-shared.js` tries a list of plausible keys for each field and keeps the untouched
   record beside the normalised one. A rename upstream costs one column, not the tab. This is the
   Deep Dive rule (*render by shape, not by field name*) applied to a payload nobody has seen.
2. **A field that is absent stays null.** It renders as an em dash with a title saying the source
   did not carry it. Nothing is defaulted, and a date that cannot be parsed is **not** today's — it
   is blank, and the row sorts last rather than first.
3. **Insider trades answers with MARKDOWN, not JSON** — the only upstream here that does. Its
   columns are therefore *unknown at build time*, so the table is built from whatever headers the
   markdown declared, in their order, under **their headings**. Renaming "Acq/Disp" to "Action"
   would put our word on their data and would hide a column the day they add one.
4. **Nothing is summed and nothing is scored.** No total quantity, no total value, no sentiment, no
   materiality flag. A quantity written `1,20,000 (pledged)` is not a number; adding those up either
   throws or, worse, quietly produces one. These tabs have no model behind them, so `showScore` and
   `showSignals` stay off rather than rendering empty score furniture.
5. **The credential is a session JWT, so it EXPIRES.** Unlike a static key, a working deployment
   starts returning 401 on a day nobody changed anything. `unauthorised` is its own named state all
   the way to the screen and says so in those words, because the first instinct on a sudden 401 is
   to look for a bug in the request.
6. **A route builds its own query string; a caller must never patch a `?` onto one.** The date range
   was built once as `` `&from=…&to=…`.replace('&', '?') `` and appended to all three routes. Correct
   for the two path-parameter routes and wrong for `api/news?q=…`, which then carried **two question
   marks** — and that parses, fetches and returns **HTTP 200**. The Worker read `q` as
   `"RELIANCE?from=2026-07-18"` and `from` as absent, so every company was searched for as that
   literal string and the tab filled with the same generic market news for all forty of them. Only
   the route knows whether it already has a query string, so only the route may append to it.
7. **Search by the company NAME, and append nothing to it.** `?q=JAYNECOIND` returns three results,
   mostly price widgets; `?q=Jayaswal Neco Industries` returns twenty about the company; adding
   "share price results" ranks an unrelated IPO story second, because the extra words are themselves
   terms the engine ranks on. The scrape and the browser walk send the identical query so the
   snapshot and the live walk cannot disagree about what a company's news is. The ticker remains
   what a row is filed under and what the device cache is keyed by — only the search term changes.
8. **One definition of "still needs asking about", used by the queue AND by the request.** There
   were two: the queue took every company whose rows were stale, and the request then returned early
   for any company that had rows at all. So the walk counted down through forty companies **without
   sending a request**, the strip said "reading 40 more companies" throughout, and nothing was ever
   revalidated once its window expired. Two disagreeing predicates over the same question is the
   shape to look for; the fix is that there is only one.
9. **`origin` is derived, never assigned.** Four places wrote to it and it read `null` for the whole
   of a live walk — which the pill renders as *"Live"* over rows that came off the device. It is now
   computed from what is painted and what the server confirmed **in this session**, so it cannot
   drift from them. Bytes this device kept from an earlier visit read *Cached*: they have a real
   `checkedAt` and they have not been checked now, and those are different claims.

**Nothing here walks on a page load.** See *Work the reader has to ask for* above: these are the
reference consumers of that rule, and the three measurements in it are all from these feeds.

**The universe is served from a committed snapshot, not from a live fan-out.** These upstreams are
per-ticker and capped at ~60 requests a minute, so 603 companies live is ten minutes of somebody
else's service on every visit. `scripts/scrape-filings.mjs` pays that once on a schedule and commits
the result; the live routes remain for companies the snapshot misses and for refreshing one on
demand, bounded at `LIVE_LIMIT` with the shortfall printed on screen. The scrape walks **the book
first**, so a run cut short by the rate limit or an expiring token has covered the holdings rather
than whatever starts with A.

### A BORROWED FLAG IS NOT A MATERIALITY RULE — what the keywords replaced on announcements

The tracked keywords reach Corp Announcements too, matched against the filing's own subject and
BSE's own sub-category (*"Award of Order / Receipt of Order"*, *"Resignation of Director"*, *"Credit
Rating"* are the exchange's words for exactly what this desk tracks). Two things about how, and the
second is the point.

**It REPLACED a gate rather than sitting beside one.** `announcementSignal()` already had a
materiality rule and `js/data/news-keywords.js` is not allowed to become a second one over the same
question — that is the pattern this codebase keeps having to un-write. So there is one predicate
with stated inputs: a tracked keyword, **or** the directional rule matched. The directional rule
keeps its own materiality, because a dividend record date and a credit-rating upgrade carry no
tracked keyword and must not quietly stop mattering.

**And BSE's own `critical` flag came out of it.** It is still reproduced on every row and in the
export — it is theirs and a reader is owed it — but it no longer decides what General Alerts calls
important. Measured on the retained capture: it marks **1,147 of 3,942 filings (29%)**, of which
1,074 match nothing else, and **881 of those are AGM notices**; the rest are board-meeting
intimations and new listings. It is a *calendar* flag. Borrowing it as our gate made **a third of
the whole exchange** high-importance, which is the same noise the keywords were brought in to
remove, one tab over. High importance on this feed went from **32% of filings to 11%**.

`BSE_CRITICAL_IS_MATERIAL` exists so that decision is one visible, reversible constant rather than
an expression — flipping it to `true` restores the old behaviour exactly. **Direction is untouched**:
the narrow negative/positive rules over the filing text are unchanged, and the suite asserts a
downgrade is still negative, a dividend still positive and an AGM still neutral.

**AND TWO KEYWORD READINGS ARE CANCELLED BY THE FILING'S OWN WORDS** (`announcementSignal`,
23 September 2026). Over three retained days, **108 filings were high-importance only because
"Acquisition" matched the NAME of SEBI's (Substantial Acquisition of Shares and Takeovers)
Regulations** — a holder's Regulation 29/31 shareholding disclosure, six of them on book companies —
and **9 only because "Receipt of Order" matched an order a court, tribunal or tax officer passed**,
filed under the exchange's own "Award of Order / Receipt of Order" label (Sasken's GST appeal twice).
So `SAST_HOLDING_DISCLOSURE` drops Acquisition — only on the DISCLOSURE half of the regulations
(`SAST_DISCLOSURE_MARKER`: Regulations 29/31/10, a disclosure, shareholding, pledge or inter-se
transfer), never where `ACQUISITION_COMPLETED` says an acquisition completed, and never on an open
offer, its public announcement or letter of offer, which IS a takeover — and `LEGAL_ORDER` drops Order
and Receipt of Order; the reason string names what was dropped and why. A tax demand or penalty is still read, as a negative, by the
enforcement rule, and "(excluding taxes)" on a supply order does not trip it. News is untouched: the
same two traps measured 6 of 706 order headlines and no SAST headlines across 80,580 stories.
`LEGAL_ORDER` is exported and is also the KPI layer's definition, so the alert and its KPI row
cannot disagree about which filings are orders. **Measured on the ranking itself**, same captures,
before and after: 7 fewer Portfolio cards (95 → 88) and 11 fewer Universe cards — every one a
Regulation 29/31 disclosure, a promoter's own share purchase or Sasken's GST appeal — and no card
added or lost for any other reason.

**The Topic column took the Sub-category column's place**, exactly as News' took the Outlet
column's: `rowSub` already prints the sub-category under every subject, so the column was a second
copy of it. The sub-category keeps its own filter and its place in the export. **The strict
"names the company" filter option is dropped here** — a BSE filing *is* the company's own
statement, so the question does not arise.

### ROUTINE FILINGS ARE SWITCHED OFF BY DEFAULT, AND THE SWITCH IS VISIBLE — the filing-type rule

**Superseded on the Corp Announcements table (October 2026).** The desk then asked for every filing
to stay visible, with routine and administrative items ranking lower rather than disappearing. The
Announcements view no longer has the Filing types switch: it orders filings by investor relevance
within each day and offers a Category multi-select over the shared master list, starting at All
(`docs/ANNOUNCEMENT-RELEVANCE.md`). `announcement-types.js` still reads one type per filing for the
brief's routine count, the alert notes and the AI Alerts type filter, and the measurements and rules
below remain the reasoning behind that reading.

Corp Announcements carries a great deal nobody at the desk acts on, and the desk said so in its own
words: *"somebody has lost their physical shares, so the company has to upload a document saying
that we have been converting physical shares into demat"*. Measured on the shipped captures
(17 September 2026): of 5,251 retained filings, **981 are newspaper copies** of filings already
made, **436 are mutual-fund NAV declarations**, and the certificate-loss and demat notices sit inside
BSE's catch-all `General` sub-category — which is why a sub-category filter alone could never remove
them. **1,542 rows (29%) are routine**, and every one of them was in front of the reader.

**That 29% is a fact about those three days, not about the rules, so nothing may assert it as a
floor.** `ANN_KEEP_DAYS` keeps three days and which three is the calendar's business: the same rules
over 15-17 September read 147 of 2,085 (7%), because newspaper copies cluster after a results
deadline (981 in the first window, 93 in the second) and the NSE half is a live window that is
nearly empty overnight. `verify-announcement-types.mjs` asserted `routine / shipped > 0.1` and went
red on `main` with nothing wrong and no fix available except waiting for the market. What it asserts
now is what is ours: every shipped row whose own EXCHANGE LABEL carries a confirmed routine marker
must read as routine, which fails the moment a marker leaves `RE.routine` or an exchange renames a
label, on any week's capture.

So `js/data/announcement-types.js` reads ONE TYPE per filing and the Announcements view offers the
types as a **multi-select the reader switches on and off, remembered on this device**, with
*Routine & administrative* switched off until somebody switches it on. Five rules hold it up, and
each is a rule this file already runs on:

1. **The label is READ, not judged.** It comes from the exchange's own sub-category (BSE) or subject
   (NSE) where that says something, and only then from the filing's subject line — never from the
   document, which is never opened. `announcementTypeOf()` returns `from` and `text`, and the cell's
   tooltip prints them: *"Read from the exchange's own sub-category: Newspaper Publication."* It is
   the Topic column's rule (a word in a headline, not a verified event) applied to a second axis.
2. **First rule wins, and the order is part of the definition.** A newspaper copy of a results
   advertisement is routine before it is a result. The list in that file IS the order; a new type
   goes in at the position that makes its collisions resolve the right way, and the offline test
   asserts the collisions that were checked.
3. **A filing no rule recognises is `other`, never a nearest guess.** `General`, `Updates` and
   *"Please find attached"* say nothing, so they stay under *Other updates* — and that type is
   never hidden by default, because "unclassified" is not "unimportant".
4. **The hiding is visible.** The control's face prints how many rows the selection hides for the
   selected period (*"12 of 13 · 1,599 hidden"*), a switched-off type keeps its count in the
   checklist, Reset is there whenever the selection is not the default, and row 1 of the export
   names the types it excludes. A control that makes rows disappear with nothing on screen saying
   so is indistinguishable from a broken feed — the same rule as AI Alerts' archive.
5. **It is a TABLE filter, drawn by the tab, IN THE FILTER ROW.** The type predicate is the second
   entry in the table's `filters`, marked `hidden` so the kit draws no `<select>` for it; the
   **Filing types** slot beside the period dropdown (`scoreTable`'s `toolbarExtra`) is its control
   and re-applies it by dispatching `change` on the hidden slot. That is what lets search, the count
   label, the empty message and the export all read one predicate — two predicates over the same
   question is the pattern this file keeps having to un-write. It was a band of thirteen chips
   above the table for a day, wrapping onto two lines on the owner's screen; it went the way the
   Mutual Funds chip rows went the same morning — one fixed-width slot, a checklist behind it,
   nothing that moves when you use it. The checklist is appended to `<body>` and positioned
   `fixed` from the button's rectangle, because the table card clips its overflow and
   `#dashboard-main` animates a transform: an absolutely positioned menu inside either is the
   clipped-picker failure named above.

**What is stored is the set switched OFF** (`sattva:announcement-types:v1`, `{ hidden: [...] }`),
not the set switched on: a type added to the vocabulary later then appears switched on rather than
silently hidden by a stale saved list, and an explicit empty set ("show everything") is kept apart
from "never chose", which gets the default. **This is a display default, not a collection or
deletion rule**: capture, retention, All Alerts and the provenance panel read none of it.

### AN EXPLANATION WITH NO DOOR IS WORSE THAN NO EXPLANATION — where provenance is reached from

`cfg.provenance` was built by all three filings tabs, `openProvenanceFactory` built a handler, and
**nothing ever called it**. `sourcesModalHtml()` was exported and imported by nobody;
`sourceGroups()` was named only in a comment. All of it was correct, maintained, and unreachable.

That is a worse state than absent, because unreachable content **reads as documentation of a working
feature**: the registry looked like the canonical home for provenance, and this file said so — *"the
Sources button and its popup are gone from the chrome… canonical provenance remains in the source
registry"* — while the registry had no way in at all. The second half of that sentence was a promise
the app did not keep.

**The fix is a door, not the old chrome back.** Both decisions that removed the chrome stand
unchanged: the header carries no Sources button, and every status pill is a passive `<span>` that
opens nothing. What was wrong was never that the pill stopped opening a modal — it was that nothing
else opened one either.

- **The source registry** is reached from a **footer**, one muted line under the content column,
  except in Ask Research, where **Sources** in the compact conversation toolbar opens the same
  registry. Ask Research hides its footer and floating badge so neither occupies answer space.
- **Each filings tab's own provenance** is reached from one muted line **under its table**. It is
  wired rather than pruned because it carries what no static registry can: the **measured coverage
  for the rows on screen** — how many companies answered, how many had nothing, how many could not be
  read. The denominator rule says that number stays REACHABLE, not that it stays on the page.
- **`sourcesModalHtml()` is a function called on open**, which is what lets a static footer reach
  live figures without going stale. That is the same rule that killed the old hand-typed source
  array; see *Data sources* above.

**The footer lives inside a template literal in `shell.js`, so it may contain no backticks.** The
comment beside it says so because writing one there terminates the literal and takes the whole page
down — which is exactly how this footer broke on its first attempt.

### ASK THE AXIS THE DATA IS PUBLISHED ON — the rule that fixed announcements

The paragraph above is what these three tabs were built on, and for two of them it is still true.
For corporate announcements it was solving the wrong problem, and the way it looked wrong is worth
keeping.

The committed snapshot reached **118 companies** and the tab said so honestly — the pill printed the
denominator, the shortfall was on screen, `failed` was populated. Everything was accurate and the
coverage was still a fifth of what it should be. The obvious remedy is to shrink the window: show
one day instead of a year. **That buys nothing.** The date range is a *parameter* on a per-company
request — `?fromDate=…&toDate=…` — so one day for 603 companies is still 603 requests, the same ten
minutes and the same truncation, with a year of history thrown away for it.

**What was actually wrong was the axis.** The upstream is indexed by *company*: "what did this
company file". BSE publish the identical filings indexed by *date*: "what was filed on this day",
across every listed company, in one paginated feed. Measured: **886 announcements for the whole
exchange in about two dozen requests**, against 603 requests that reached 118 companies. No
credential either, so it cannot fail the way a session JWT fails.

So: **when a feed is rate-capped per request and you need breadth, do not tune the request — check
whether the upstream publishes the same facts under a different key.** Narrowing a window on an
entity-indexed route is optimising a parameter that was never the cost. Changing the index is the
whole win. The tell is that the thing you want is *n × m* and the endpoint charges you for *n*: ask
whether anyone charges for *m* instead.

Three things follow, and each is load-bearing:

1. **`coversUniverse` in the snapshot is what switches the walk off, and only that.** A date-indexed
   capture makes an absence meaningful — a company with no rows filed nothing — so the per-company
   walk becomes not merely unnecessary but wrong, since it would spend the rate limit rediscovering
   that. **It must never be inferred from a row count**: a count cannot tell "nobody filed" from "we
   ran out of budget", which is the exact confusion this change exists to end. The snapshot declares
   it or the walk runs.
2. **`strCat=-1` is a 200 that means a market-wide request was wrong.** Without a scrip code, the
   obvious "all categories" value answers HTTP 200 with the bare string `"No Record Found!"`, and an
   empty `strCat` answers 200 with zero rows. Neither is an empty day. Market-wide capture therefore
   names every official category, rejects malformed result shapes and fails rather than replacing a
   good file with an empty one. With a verified six-digit `strScrip`, the same `-1` wildcard returns
   that company's complete result set and is used for bounded historical backfill. Both paths validate
   every page and declared total before advancing coverage.
3. **The window is a SIZE limit, not an editorial one.** A weekday carries ~900 filings across the
   exchange, so a month is ~22,000 rows and roughly 16 MB of committed JSON that every visitor
   downloads. `ANN_KEEP_DAYS` (default 3) is a ceiling on bytes, and the file says so. Older filings
   are not less true; BSE still hold them, and widening it is one variable and one re-run.

### AN UPSTREAM NEITHER THE BROWSER NOR THE WORKER CAN READ — the market-news rule

Every other upstream here is reachable from somewhere we control: the browser calls the chatter API
directly, the Worker proxies Moneycontrol's *API* and StockScans and Finology. `www.moneycontrol.com`
is the first one that is reachable from **neither**, and the way that was established is the point.

| Reader | Result |
| --- | --- |
| `curl` + a browser user-agent | **200**, 598 KB, articles present |
| node `fetch`, bare user-agent | **403**, 24-byte body |
| node `fetch`, user-agent + accept | **403**, 24-byte body |
| node `fetch`, the full sixteen-header browser set (`sec-fetch-*`, `sec-ch-ua`, …) | **403**, 24-byte body |
| **a Cloudflare Worker under `wrangler dev`** | **403**, 24-byte body |

**It is TLS/HTTP2 fingerprinting, not headers**, so tuning headers is time spent on the wrong thing —
and the Worker result is what settles the architecture, because it removes the proxy route that every
other credentialed or awkward upstream here uses. Note that `api.moneycontrol.com`, which
`worker/mc.mjs` uses for the earnings feed, does **not** do this: it is the `www` host only, so "we
already read Moneycontrol" is not evidence that this will work.

Three consequences, and the third is the one that matters to the reader:

1. **A GitHub Action on a normal runner is the only thing that can read it**, so the feed is a
   committed capture and `scripts/scrape-mc-news.mjs` shells out to `curl`. `worker/mc-news.mjs`
   stays pure and takes `fetchImpl` as a parameter, which is what lets the parser be tested offline
   without knowing anything about that.
2. **A committed capture is worth nothing until it is deployed** — and **finding out WHICH path
   deploys it is part of the check.** `wrangler.jsonc` serves `public/` through the Worker's
   `assets` binding, so a committed JSON file reaches readers only when a deploy runs.
   `.github/workflows/deploy.yml` was written for that, and on this repository it **has never run**:
   measured, every one of its runs completed in six or seven seconds with the deploy job *skipped*,
   because `CLOUDFLARE_API_TOKEN` is not set. The site is nonetheless current to the minute — a
   commit pushed at 07:58 was serving at 08:0x — because **Cloudflare's own Git integration**
   watches the branch and deploys without any of it.
   So the rule has two halves. *Check that a scheduled capture has a path to the live site before
   believing its cadence* — and then **check which path**, because a workflow reporting success
   while skipping its only real job is indistinguishable from one that works, and the docs went on
   naming the wrong publisher for days. It now prints which mode it is in on every run.
3. **The refresh button must not claim what it cannot do.** It checks whether a *newer capture*
   exists — one conditional GET, usually a bodyless 304 — and says so in those words. So two times
   are printed and never combined: *when Moneycontrol was last read* (how fresh the news is) and
   *when this browser last checked* (whether we hold the newest capture). A twenty-minute-old capture
   confirmed one second ago is fresh in one sense and stale in the other, and one "updated just now"
   would let the second stand in for the first — the same failure as the header's two competing chips.

**And the listing page carries no date on any story.** Verified: no date, time or timestamp element
anywhere on it. The publisher's time lives on each story's own page, so it costs one request per
story, is budgeted (`MCNEWS_DATE_LIMIT`), and the newest are done first. A story the budget did not
reach keeps `publishedAt: null` and the card says *time not published* in those words — an em dash
is right in a date column where the heading supplies the noun, and wrong on an editorial card where
nothing else on the row says what the missing thing was. **It is never stamped with `firstSeenAt`** —
that is when the *scraper* saw the story, it is a fact about us rather than about the story, and it
is kept in its own field so the two cannot be confused. Ordering does not depend on it either way:
Moneycontrol's own article id is in every URL and increases with publication, which is also why it is
the merge key — a headline gets edited after publication and a title-derived key would then read as a
second story.

**SO "REFRESH" HAS TO MEAN SOMETHING ELSE, AND THE HONEST VERSION IS TO ASK THE RUNNER TO RUN.**
The first version of the button could only check whether a newer *capture* had been published, and
it said so — correct, and still not what a reader means by refresh. The runner is the only reader
that works, so the button now dispatches `market-news-refresh.yml` through
`worker/github-actions.mjs` (`POST /api/market-news/refresh`) and watches it (`GET
/api/market-news/run`, free).

**AND THEN IT WAS NO BUTTONS ON THE PAGE AT ALL.** The freshness card — control, a sentence about
the scheduled job, a result line — was a full-width white block above a list whose headlines are the
whole point, and it went the way the Earnings Hub's ribbon and Portfolio's four-line block went:
**move the explanation behind a control that still states the claim, and never delete the claim.**
What is left in the heading is one chip. The provenance modal behind it carries every word, and the
Fetch button now lives inside that modal — removed from the chrome, not from the app.

**A GREEN "LIVE" IS A CLAIM ABOUT DATA AND MAY NOT BE PAINTED UNCONDITIONALLY.** That is precisely
what the header's old green chip did: it tracked a heartbeat that asked no server anything and read
*"just now"* whether or not a byte had been confirmed in an hour. So this chip is green and reads
`Live` only while the capture is younger than the schedule's own worst case (90 minutes — the job
runs half-hourly in the window that works and hourly outside it); past that it turns amber and
prints the age instead, and with no capture it says so. The suite asserts the colour against the
measured age, in both directions.

**IT WAS TWO BUTTONS FOR A WHILE, AND THAT WAS THE WRONG READING OF THE DEEP DIVE RULE.** A free
*Check for new stories* sat beside the metered *Fetch*, on the reasoning that what costs and what
does not must be separate controls. But that rule exists so a reader is never *forced to spend* to
get a free answer — and here they never were: the twenty-minute poll already makes that cheap check
unprompted, and the fetch has always ended by making it too. So the free button bought nothing a
reader was not already getting for nothing, and cost two controls that looked like they did the
same job. **Separating cost is not the same as surfacing it twice.**

The free read is not gone, it is **folded in**: the one button reads the capture first and, if a
scheduled run has already published one this browser lacks, reports that and starts nothing. Only
then does it dispatch. Strictly better than either button alone, and the failure states are
unchanged — which is the part that had to survive the simplification.

That makes this the second consumer of the Deep Dive rules, and they arrive unchanged:

1. **What costs and what does not are separate routes, and only one of them is POST.** Nothing
   dispatches on a page load, on a render, or on a poll — a GET that started a scrape could be
   fired by a prefetcher or a link preview. A dispatch also reads the latest run first and does
   nothing if one is going: their concurrency group would queue a duplicate harmlessly, so this is
   about never being the thing that started a run nobody needed.
2. **Reproduce their vocabulary — where you show it at all.** `queued` / `in_progress` /
   `completed` and the `conclusion` are GitHub's words, and nothing here paraphrases them. But the
   panel no longer narrates them: a reader who pressed one button wants one answer, and a running
   commentary plus a link out to the run is a lot of small text for *"how many stories did I get"*.
   The button reads `Fetching…` and the strip then says how many arrived. **A failure still gets a
   sentence** — `no-token` names a command an operator needs — because that is the one state where
   the detail is the whole value.
3. **The token lives on the Worker**, and the repository, workflow and ref are fixed *server-side*
   so the route cannot be pointed elsewhere by anyone who finds it. One fine-grained token, one
   repository, one permission — *Actions: read and write*.

**And the outcome must never confuse a finished RUN with new stories on the SCREEN.** The scrape
commits only if it found something, and `public/` reaches readers only after a deploy then runs.
So a completed run is not an answer on its own, and a deploy that *started after* the run finished
is the evidence that something was committed — its absence is the evidence that nothing was. That
one extra read is what lets the button say **"Moneycontrol was read just now — nothing new to
publish"**, which is the one honest version of a sentence this tab could never say before (see
*Never claim "nothing is new"* above: the 20-minute poll has no index to ask, and still cannot).
`landed`, `nothing-new`, `publishing`, `published`, `publish-failed`, `failed` and `timed-out` are
seven different statements and the note makes exactly one of them — with `timed-out` never worded
as a failure, because a run outlasting our patience has not failed.

**A static origin is not a broken deployment, and the status that proves it is not the obvious one.**
`python3 -m http.server` answers a POST with **501 Unsupported method**, not 404 — measured, after
the first version of the check looked for 404/405 and reported the sandbox as an upstream failure.
So 404, 405, 501 *and any non-JSON reply* all read as `no-worker`, which says the scheduled run
every 20 minutes is unaffected rather than sending an operator after a token that was never missing.

**AND IN THE END GITHUB'S SCHEDULER HAD TO BE TAKEN OFF THE CRITICAL PATH ENTIRELY.** Relaxing the
cron was the obvious remedy and it is the one the measurements refuted: `*/20 * * * *` fired **12
times against 124** over 41 hours (10%), and after being relaxed to `*/30` across a 12-hour window
it fired **zero times against ~11** in the next 5.7 hours. Tuning a schedule that is not being
honoured is tuning the wrong thing.

**`workflow_dispatch` is not throttled at all** — six dispatches in one day each started a run
within *seconds* of the POST. So the cadence should come from **a scheduler that works driving the
trigger that works**: `scheduled()` in `worker/index.js` dispatches the workflow through the same
`dispatchWorkflow` the button uses, which already declines when a run is in flight.

**AND THE CLOUDFLARE CRON THAT WAS MEANT TO DRIVE IT COULD NOT BE REGISTERED — AN ACCOUNT LIMIT,
NOT A PER-WORKER ONE.** `triggers.crons` was added and the build said:

```
✗ Trigger configuration for "sattva-central-research" was only partially updated:
    Cron schedules:
      - This account has reached the Workers Free limit of 5 cron triggers per ACCOUNT.
```

Five slots, shared across every Worker on the account, already spent. So the trigger never existed
and the handler was never called — three ticks passed with `lastAutomatic: NONE`.

**Two things in that failure are worth keeping.** First, the limit is per *account*: a Worker with
no crons of its own can still be refused, so "this Worker has none" is not a reason to expect one to
register. Second, **a red build here does not mean the site is stale.** `wrangler deploy` uploads
the script and *then* configures triggers, so the code went live on a build that reported failure —
the log even says "Successful trigger changes were not rolled back". The inverse holds too: a green
build is not what proves a trigger registered. Check the thing itself (`lastAutomatic`), never the
build's colour.

`scheduled()` stays in place: it costs nothing without a trigger and starts working the moment a
slot is freed or the plan is upgraded, with no code change.

**AND THE PAGE NO LONGER DEPENDS ON A CLOCK EXISTING AT ALL.** For a stretch the only thing that
refreshed the news was a reader pressing a button to fix a staleness they had already had to notice
— the page failing at its job and asking the reader to compensate. So opening the News tab on a
capture older than twenty minutes now starts one fetch by itself.

**That is a deliberate narrowing of "nothing dispatches on its own", not an abandonment of it**, and
the two reasons behind that rule are why it is safe here. The rule protects against *spending a
metered resource unprompted* — the Deep Dive's paid LLM runs — and against *hammering a rate-limited
service on a page load* — the forty-round-trip filings walk. This is one request to a public listing
page, on our own free runner, gated by the capture's own age and declined at the edge when a run is
already going. **A reader opening the tab is the demand signal**, and acting on it beats a blind
clock: fresh exactly when somebody is reading, nothing when nobody is. The suite asserts the gate in
both directions — a stale capture dispatches, a fresh one does not, and a second open inside the
window never dispatches again, because a failing dispatch that retried on every navigation would be
the page-load walk all over again.

**SO THE CLOCK STILL COMES FROM OUTSIDE, AS A SAFETY NET RATHER THAN THE MECHANISM.** An external cron service posts to
`/api/market-news/refresh?source=cron` every 20 minutes — the settings are in
`docs/DATA-CONTRACTS.md`. That is safe to expose because nothing in the request chooses what runs:
repository, workflow and ref are fixed on the Worker, a run in flight is declined, and the edge
cooldown absorbs a stuck pinger. `?source=` is an **allowlist of three words**, because it reaches
the workflow's `run-name` and an arbitrary string would be somebody else's text in our run list —
and because `lastAutomatic` matches on it, which is the field that answers *is the cadence holding*.

**AND A REFRESH NOBODY PRESSED HAS TO BE FILED AS ONE, OR THE FIELD MEASURING THEM CANNOT SEE IT.**
The three words are `cron` (an external scheduler), `auto` (the tab fetching for a reader who opened
it on a stale capture) and `button` (a person who had to notice the staleness first).
`lastAutomatic` counts the first two, because only the third is the page failing at its job. Filing
an auto-fetch under `button` — which is what it did for one commit — would make every unattended
refresh invisible to the one field that measures them: the same measurement gap, one layer down,
that `?source=` was added to close.

**And a cadence cannot be computed from one sample.** `lastAutomatic` searched a list of *one* run,
so it could only ever be non-null when the newest run happened to be automatic — a single button
press hid a cron that had fired minutes earlier, and the field read as though nothing unattended had
ever run. It searches `RUN_WINDOW` (10) now, about a day at the schedule's own cadence.

**The rule generalises: when a scheduler is not honouring you, stop negotiating with it.** Two
rounds were spent on the cron expression before checking whether the expression was the variable at
all. The tell was in the data the whole time — every *dispatched* run started instantly while every
*scheduled* one was late or absent, which is a fact about the trigger, not about the workload.

**AND THE SCHEDULE IS BEST-EFFORT TWICE OVER, WHICH THE PAGE USED TO OVERSTATE.** The tab said
*"refreshed automatically every 20 minutes"*, and 41 hours of run history says it was wrong on two
independent counts:

1. **GitHub sheds most of a dense cron.** `*/20 * * * *` fired **12 times against 124 scheduled —
   10%** — averaging one run every 3.8 hours. Their scheduler is best-effort on shared
   infrastructure and drops the densest schedules first, so asking for 72 runs a day is how you get
   six. **Never write a cadence into the UI from the cron expression**: the expression is a request,
   not a promise, and the only honest number on screen is when the upstream was *actually* last read.
2. **The publisher refuses the runner outside Indian hours.** Of those 12 runs, **7 were answered
   403** on the listing page, and the split by clock is total — every success fell between 10:27 and
   21:14 IST, every refusal between 20:28 and 05:29 IST. `curl --retry-delay 2` cannot help with
   that: it re-asks the same blocked address two seconds later, which is why every failing run took
   about seven seconds and produced one outcome three times.

So the cron runs every 30 minutes across the window that works and hourly outside it, a 403 gets a
real jittered backoff, and — the part that matters most — **a refusal is not a failed build.** The
scraper exits **2** for it, the workflow turns that into a warning and skips the commit, and exit 1
still means what it always meant: the markup changed, or this code is broken. Reporting a blocked
runner as a broken scraper sends somebody to read working code, and makes the failure notification
worthless when more than half of them are that.

**AND A REFUSAL WEARS TWO COSTUMES, THE SECOND OF WHICH LOOKS EXACTLY LIKE YOUR BUG.** The plain one
is a 403. The other is a **200 with an interstitial**: measured on a dispatched run, a body over
5 KB carrying no article list at all, answered in **0.6 seconds**, while `curl` from elsewhere was
getting the full 600 KB page at that same moment. `assertShape` called that *"the markup has
changed"* — the loudest thing it could say, and wrong, sending somebody to rewrite a working parser.
Same trap as BSE's `strCat=-1`: **a 200 that is not the page you asked for is not evidence about
that page.**

The discriminator has to be positive evidence rather than a guess about their challenge markup. A
Moneycontrol article URL ends `-<id>.html`, so a real listing page — however they restyle it —
carries dozens. **None at all means it is not a listing page in any form**, so it is a refusal
(`blocked`, exit 2). **Article links but no `newslist` blocks IS a redesign** (`shape`, exit 1) and
must still fail loudly, because that is the case a human has to look at. Both carry the status, the
byte count and the link count into the message, so the next one is diagnosable from its own artefact.

**A SECRET THE OPERATOR CANNOT INSTALL IS A FEATURE THAT DOES NOT SHIP, AND THE INSTRUCTION HAS TO
NAME A ROUTE THEY ACTUALLY HAVE.** The Fetch button sat in `no-token` on a live deployment, and the
only thing the page could tell them was `npx wrangler secret put …` — which wants a terminal logged
in to Cloudflare. This deployment does not publish from a terminal *or* from `deploy.yml`; it
publishes from Cloudflare's Git integration, so the honest instruction is the **Cloudflare dashboard
→ Workers & Pages → this Worker → Settings → Variables and Secrets**, which is a web form. The
command is still offered for anyone who has the terminal. **A named fix that the reader cannot carry
out is the same failure as an unnamed one** — it just looks helpful.

`deploy.yml` also syncs `GH_DISPATCH_TOKEN` and `MUNS_TOKEN` from GitHub's secret store when it is
the publish path, which it is not here. Two rules if you touch that: the presence test is **shell,
not a step-level `if:`** — the `secrets` context is not dependable there, which is why the job above
it turns one into an output first — and an unset secret must **skip rather than push an empty
string**, because a blank secret reads as configured and turns `no-token`, which names the fix, into
`unauthorised`, which describes the same state and sends the reader to reissue a token that was
never created.

**RSS looks like the easy answer and is a trap.** `moneycontrol.com/rss/*.xml` still resolve with
HTTP 200 and well-formed `<item>` blocks — `buzzingstocks.xml`, `marketreports.xml`,
`latestnews.xml` — and every one is abandoned: the newest item in each is from **April 2024**, and
`MCtopnews.xml`'s is from **2016**. A 200 with valid XML and plausible `pubDate`s is not a live feed.

**AND THE LESSON IS THE CHECK, NOT THE VERDICT — four other publishers' RSS passed it.** Read as
"RSS is dead" that finding would have cost this tab four live sources. What it actually says is
**a 200 with valid XML is not evidence a feed is live, so read the newest item's date** — and
Business Standard, Mint, Economic Times and Investing.com were each checked that way before being
wired, every one carrying an item from the same hour the check ran. They are in `FEEDS` in
`worker/rss-news.mjs`; do the same before adding a fifth, and drop one whose newest item goes stale,
because a publisher abandoning a feed does not take it down — they stop writing to it, and nothing
in the response says so.

**They are Action-only for the same reason Moneycontrol is, and the measurement is what says so.**
With node's `fetch` — the Worker's reader — Business Standard and Investing.com answer 200 while
**Mint and Economic Times answer 403 with a 24-byte body**, byte-for-byte what `www.moneycontrol.com`
returns, while `curl` with a browser user-agent gets all of them at 200. Two working upstreams are
not a reason to add a Worker route the other two would 403 through.

**And the third feed did not get this treatment, because it cannot.** News is a *search* endpoint —
there is no "everything published today" request to make, only "what has been written about this
company". No axis to switch to.

**It once made the reader name the companies before it would show anything, and that was solving
the wrong half.** The reasoning was sound as far as it went — a live walk of the universe is 603
searches against a sixty-a-minute cap, so a tab that asks before it acts beats one that spends the
budget on forty companies chosen for the reader. What it missed is that the rows for a *scoped* view
are not a live walk at all: `scrape-filings.mjs` walks **the book first** on a schedule and commits
the result, so they are already in `news.json` and cost one conditional GET. Measured on the shipped
capture: **all 123 book tickers, 1,217 articles, no failures.** The picker was charging the reader
attention to avoid a cost that had already been paid.

The 07:00 IST data refresh no longer captures company news or insider trades. Company news has its
own `company-news-refresh.yml`: portfolio identities run every 2 hours, around the clock, with a
48-hour overlap, and the complete universe runs in the Sunday 06:11 IST slot. It searches Google
News (free) and reads Upstox News, not the paid Brave search behind the Muns news API, and its
`gate` job keeps walks 2 hours apart and at most 14 in 24 hours
however the run was started (see the standing budget requirement in AGENTS.md). Insider Trades has
`insider-trades-refresh.yml` at 19:00 IST. This keeps long per-company walks from racing with EOD
technicals or each other. GitHub schedules are best-effort, so a single post-paint watchdog checks
the committed capture timestamps and dispatches only an overdue workflow. It never falls back to a
forty-company page-load walk.

**THE THIRTY-DAY COMPANY-NEWS FILE IS A HEAD, NOT A RETENTION LIMIT.** Before that head is rebuilt,
every portfolio row is merged into `public/data/company-news/<YYYY-MM>.json`; its index holds the
stable company identities and a watermark per reviewed query. An empty or smaller response never
retracts a captured article. ISIN identities let private, BSE-only, demerged and unresolved-symbol
holdings participate without being given a fake ticker. Warrant security lines map to the underlying
company instead of duplicating its news. Identity enrichment lives in
`scripts/company-news-identity-overrides.json` and is factual, reviewed data—former names, brands,
subsidiaries, aliases and domains are never inferred from search results. Collection keeps every
usable upstream row; keyword, materiality and scope readings happen only after capture.

So News now loads like the other two — snapshot on mount, nothing per company — and the walk is
still the Refresh button's. **The rule that survives is the one that was always doing the work: a
landing sends no per-company request.** Asking the reader first is the answer when there is nothing
to paint, not when there is.

**An empty search result is not an article.** The scrape records a company it searched and found
nothing for as a single all-null row — 62 of them in the shipped capture — and rendering those put
62 "(untitled)" articles on screen that no upstream ever published. The company is still *covered*,
which is a different fact and one the coverage note still counts: **searched-and-empty, never-asked,
and could-not-be-read are three different answers** and none of them is an article. `keepRow` on the
shared renderer is where a tab says what a row of its own has to carry.

**AND A COMPANY THAT ANSWERED "NOTHING" HAS TO BE WRITTEN DOWN, OR IT READS AS ONE YOU NEVER
ASKED.** The scrape wrote only companies that had something — `if (rows.length) byTicker[t] = …` —
so a company with no trades vanished from the file entirely, indistinguishable from one the run
never reached. `outstanding()` then counted it unchecked for ever. Measured on the shipped insider
capture: the tab said **"51 companies have not been checked since"** about 51 companies that had
all been checked and genuinely have no trades, and offered to re-search them on every visit. It is
the *third* answer going missing, and the honest fix is to record it: `empty: [tickers]` in the
snapshot, excluded from `outstanding()`, so the four states are distinct in the file — **in
`byTicker`** had something, **in `empty`** was asked and had nothing, **in `failed`** could not be
read, **in none of the three** was never reached. Insider's outstanding fell 51 → 3, and the 3 are
real failures.

Two things follow that are easy to get wrong:

- **`covered` counts companies that ANSWERED, not companies that had something to say.** Those are
  different numbers, `withRows` is the second, and both are written so neither has to be reached by
  subtraction. The guard that stops a bad run overwriting a good snapshot compares `covered`,
  because that measures the run rather than the news.
- **Strip the upstream's `raw` field BEFORE asking whether a row carries anything.** `raw` is the
  whole record again, it is never committed and it is never null, so a predicate written to catch
  all-null placeholders passes every row when it runs first. Measured: 46 placeholders went
  straight back into the file under the predicate added to remove them, and the run reported
  "123 of 123 companies" — a number that looked like the fix working.

**THE FILINGS HEAD IS ONE QUIET FRESHNESS LABEL.** Recent captures say `Up to date`; older captures
print their measured age, and a missing timestamp says `Updating`. Internal retry states and words
such as `Partial` do not appear in customer chrome. Coverage, failures and per-company last-good
retention remain in the provenance panel, and the watchdog starts recovery automatically.

**The denominator moved into that chip; it was not dropped.** `scopeSummary`'s sentence is
reproduced whole in the chip's `title` and again in its modal, because the rule was always that the
number stays REACHABLE — 23 rows look complete until you know the book is 142 — and never that it
occupies the top of the page. `scopeTitle()` is the one place that wording lives now, and it still
compares companies with companies.

**AND `covered` COUNTING ANSWERS RE-OPENED THE HOLE THE GUARD WAS THERE TO CLOSE.** Once it meant
"companies that answered" rather than "companies with rows", an upstream timing out stopped looking
like a bad run: every company answers *nothing*, `empty` absorbs them all, `covered` stays at the
full list, and the guard waves the snapshot through. Measured on one scheduled news run against a
healthy one an hour earlier — **77 companies with news → 23, 1,536 rows → 450, and `covered` was
123 both times.** So `withRows` is guarded too, proportionally (half) rather than absolutely,
because that number legitimately drifts — a company has news this week and none next — and a strict
"never fewer" would block almost every honest run. **Widening what a number means widens what it
can hide**; check every guard that reads it.

**A coverage gap the reader cannot account for reads as a broken fetch.** "Portfolio · 61 of 142
companies with articles" is true and says nothing about whether the other 81 were searched — and
they were. The strip states the account instead: *"123 of 123 companies in scope were searched, 46
of them had no articles in the last 30 days. A further 19 book lines carry no NSE symbol."* Every
clause drops out when its number is zero rather than printing a nil, and a date-indexed capture
says something different in its own words, because it asked the exchange rather than the companies
and "searched" is the wrong verb for it.

**A company that could not be read is not a company with nothing.** Failures are kept per ticker,
counted in the pill, and written into the snapshot under `failed`. Rendering them as zero rows would
report an outage as an absence of events — the same error class as a count of zero from a failing
endpoint (see *And a count of zero is not always a count*).

### THIRTY WORDS THAT MAKE A SEARCH FEED USABLE — the tracked-keyword rule

**Attribution update:** `docs/GENERAL-ALERTS-POOL.md` supersedes the historical name-heuristic and
unknown-name scoring rules below. `company-news-attribution.js` separates query provenance from
confirmed/uncertain/reviewed-unrelated relationships. Uncertain news stays in company searches;
only confirmed news can support AI scoring. Topic matching is not company verification.

`public/js/data/news-keywords.js` is the desk's own vocabulary and the only definition of it. Both
News surfaces filter by it, and General Alerts uses it as the materiality rule for company news.

**It exists because the news upstream is a SEARCH BY COMPANY NAME, and names collide.** Measured on
the shipped capture: 11,060 stories across 559 companies, of which a company called *iDream Film*
collects Bollywood reunion coverage and *GOCL* collects "stock on fire". Filtering by the thirty
keywords leaves **2,889 rows — a 74% cut** — and every one of the thirty fires at least twice, so no
entry in the vocabulary is dead weight. That is the whole feature: the upstream supplied the company
name, and this supplies the "+ keyword" half of what the desk actually tracks.

**Do NOT read "company name + keyword" as a query to send.** 559 companies × 30 keywords is 16,770
requests against a sixty-a-minute cap — four and a half hours for one pass, on a feed the scrape
already covers in one request per company. This is *Ask the axis the data is published on* arrived
at from the other side: a search endpoint has no cheaper axis, so the answer is to spend nothing
extra and classify the capture that is already paid for.

Five rules, and the first is the one that could have been got wrong quietly:

0. **A headline match, not a standfirst one, is what promotes a story.** The publisher chose the
   headline; a standfirst is a paragraph that happened to contain the word — and several outlets
   fill that field with a **related-links strip**, so one Business Today sidebar mentioning *"CEO
   steps down"* was tagging unrelated stories about MCX and aircraft leasing as *Resignation*.
   Nothing was wrong with the pattern; the field it read was not that story's summary. Measured:
   3,278 stories carry a tracked keyword somewhere, 1,990 carry one in the headline. **The FILTER
   still matches both** and the chip is muted when the match was standfirst-only — exploring a feed
   and asserting a company needs attention are different jobs, and only the second is a claim.
0. **Both halves, or it is not an alert.** A keyword on its own is half the desk's rule: the search
   returns a *name* match, so a story carrying a tracked word that does **not** carry the company is
   a story about somebody else, and promoting it puts another company's order win at the top of this
   company's card — the exact noise the keywords were brought in to remove, re-introduced one layer
   up. Such a row is **not dropped and keeps its tags**; it stays in the timeline at low importance
   and the reason says which half failed. `null` still counts: an unverifiable name is not a failed
   one. The heuristic's known limit is a **generic industry word** — a story about *Indo Tech
   Transformers* reads as naming *Transformers & Rectifiers* — so this narrows the noise, it does
   not end it.
1. **A keyword is a TOPIC, never a direction.** `tabs/news.js` carries no sentiment of ours over
   somebody else's reporting and that is untouched: *Lawsuit* is something a company can be on
   either side of, *Approval* can be somebody else's. So every company-news event in General Alerts
   stays **directionally neutral exactly as it was**, and what a match changes is **importance** —
   which is the question the desk's list was written to answer. The suite asserts the direction is
   still neutral on *Fraud* and on *Sued*, in those words.
2. **A match is a word in a headline, not a verified event.** Every reason string says "matched the
   tracked keyword X" and never "the company won an order".
3. **The desk's words are reproduced; the patterns are ours and are narrower.** `label` is the term
   as given and is what every surface prints; `test` is what matches, and a `note` says where the
   two differ — a bare `\btrials?\b` matched 26 stories, mostly free-trial boilerplate and one
   album release; a bare `\bfire\b` matched "Under Fire", "stock on fire" and a wrestling billing;
   `\bquits?\b` matched "quit California". Each narrowing is asserted as a narrowing rather than
   described.
4. **The filter always offers "No tracked keyword".** A filter that can only narrow to what it
   recognises can never be checked, and a pattern that is quietly too narrow looks exactly like a
   quiet week. That option is how a miss gets found, and the suite asserts tracked + untracked is
   the whole set.
5. **`namesCompany` marks a row and never drops one.** It is the other half of "company name +
   keyword" and it is a heuristic: it reads `false` for a company known by a brand its search term
   omits (GOCL trading as Gulf Oil is the case in the shipped data), so silently excluding on it
   would discard real coverage on a guess — measured, 332 of 3,221 matches. It is **three answers,
   not two**: `null` where there is no search term to check against, because "we cannot tell" and
   "it does not" are different claims. The strict reading is offered as its own labelled filter
   option and is never applied behind the reader's back.

**The Topic column took the Outlet column's place rather than being added beside it.** The outlet
was already in every row's sub-line, so the column was a second copy of it, and the headline is
capped at 780px precisely because two stories truncate to the same string below that. The outlet is
still in the sub-line, still its own filter and still a column in the export.

**Every filter option carries a MEASURED count**, computed from the rows in scope — the same rule
`sourceGroups()` follows. A reader can see that *Order* is twelve rows before spending a click, and
can see a keyword matching nothing today.

**The market-wide half gets the same filter minus the strict option**, because "names the company"
is unanswerable on rows that carry no company, and a control that silently means something else on
one half of a tab is worse than an absent one.

### The one hand-rolled list — when a row is editorial rather than a record

`js/tabs/market-news-view.js` is the single place in this dashboard that does not build its rows out
of `scoreTable`, and the exception is narrow enough to state exactly.

**The kit models a record with columns.** Every other feed here is one: a company, a score, a date, a
percentage — cells the reader compares down the column. A news story is not that shape. Its row is a
thumbnail, a headline and a standfirst, and the headline **is** the row; forcing it into a table made
a headline share its width with a date column and a section chip, which is the ranking exactly
backwards. So this tab reproduces the publisher's own card — image left, headline, standfirst, then a
muted line of time / section / premium — and **the whole card is the anchor**, because a news list
where only a small arrow is clickable makes the reader hunt for the one live pixel. `target="_blank"`
with `rel="noopener noreferrer"`, since the destination is not ours.

Opting out of the kit does **not** opt out of what the kit was protecting, and all four are kept by
hand here:

1. **A screenful first, then the rest under `requestIdleCallback`.** 600 cards is far more DOM than
   600 table rows, so mounting it all up front would block the main thread on every visit.
   `data-rows-pending` on the section is the honest signal that stories are outstanding, and the
   suite waits on that attribute rather than sleeping.
2. **Keys derived from content** — the publisher's article id — never from a position. Same rule, and
   the same failure it prevents, as *Performance on large tables*.
3. **The count and the export read the ARRAY, never the DOM.** A fill still in flight must not be
   able to truncate a workbook or under-report the result of a search.
4. **Every string escaped.** These are somebody else's headlines arriving over the network.

Two things it must do that a `scoreTable` would have done for free, so they are easy to forget:
**rebuild only the list when the reader types** (a full repaint takes the focus and the caret out of
the search box they are typing into), and **own the scroll position** — a capture landing must not
throw the reader back to the top, and a *new filter* must, because a new filter is a new list.

**Do not read this as licence to hand-roll the next table.** The test is whether the row is a record
with columns or a piece of editorial. Everything else in this dashboard is the first.

**And the third time it bit, nothing was being drawn at all — it was a BUTTON counting.** The news
Fetch button reports how many stories a run brought in, and measured it as
`articles.length - before`. The capture is trimmed to `KEEP` (600) and in production it is always
full, so **a story arriving pushes the oldest off the end and the length does not move**: live,
capture 10:24 → 10:41 gained id `14019028`, dropped one, count 600 both times, and the button
announced *"Moneycontrol was read just now — nothing new to publish"* over a story that had
genuinely arrived. The one case the control exists for was the one case it could never report.

So the rule generalises past tables: **wherever "did anything change" is asked of a bounded
collection, compare identities — never sizes.** A cache with a ceiling makes the count a constant,
and a constant cannot answer the question. The fixture must model the full cache too, or the test
passes for the same wrong reason the code did: the suite now swaps three stories in and three out,
asserts the count is unchanged, and would have failed the old logic.

### Work the reader has to ask for — the on-demand rule

**A feed that costs one request PER COMPANY may not run on a page load.** News, Corporate
Announcements, Insider Trades and Superstar Investors are all of that shape: forty companies is
forty round trips against somebody else's rate-limited service, and ninety-one for the investor
books. There is no cheap tick — no index endpoint, nothing to 304 — so the pattern that works for
the results feed and the con-call scan does not transfer, and applying it anyway is what made these
tabs feel broken rather than slow.

Three measurements, all from the same afternoon, and each is a different consequence of the same
mistake:

1. **A dead upstream turned a slow tab into a stopped one.** With `devde.muns.io` not answering at
   all, the Worker spent its full retry budget on every company — 93.5 seconds each, measured — so
   a landing counted forty companies down over a **quarter of an hour** and painted nothing.
2. **And it starved the rest of the page.** A browser allows about six connections per origin; four
   held open by a hung walk is two thirds of the budget. The Superstar Investors grid could not
   fetch its own committed snapshot — a **static file** — for forty-four seconds.
3. **The walk was work nobody asked for.** Every visit re-read forty companies to discover, almost
   always, that nothing had changed.

So the split is:

| | Runs | Costs |
| --- | --- | --- |
| the committed snapshot | on a schedule, committed to the repo | one conditional GET per visit, 304 when unmoved |
| the live walk | **only when the reader presses Refresh** | one request per company, bounded by `LIVE_LIMIT` |

`js/core/refresh.js` is the registry, deliberately separate from `js/core/live.js`: that one is a
poller and this one is explicitly not. A tab registers on mount and unregisters on destroy, so the
button re-reads **what is on screen** rather than everything the dashboard can reach.

Four rules, and the honesty ones matter most:

- **Never claim "nothing is new".** These routes have no index, so whether anything has been filed
  cannot be known without asking every company. What the strip prints is a statement about *us* —
  *"Showing the filings captured 11 minutes ago. 63 companies have not been checked since."* — and
  the reader decides whether to spend the requests. A page that said "you are up to date" would be
  asserting something nobody measured.
- **The result must reach the screen, and it must survive its own repaints.** Rows land while the
  walk runs and every arrival repaints the panel, so the button the click handler is bound to is
  gone by the time there is anything to report. The label lives in the module and the next paint
  renders it; holding it on the node meant the control vanished mid-walk and came back reading
  *"Check for new"* — the one thing it could not truthfully say.
- **"Still reading…" is a fourth outcome, and not a failure.** A walk can outlast the header
  button's patience while proceeding perfectly well. Reporting that as *Couldn't check* is a
  failure claim about work that has not failed; reporting it as *Up to date* is a freshness claim
  about a check that has not finished.
- **An empty cache still walks, once.** A deployment whose scheduled capture has not run has
  nothing to paint, and a table saying "press Refresh" is worse than a slow one. The strip says the
  read is automatic, so the reader knows it was not theirs.

**Bound every hop.** The Worker's Muns client had the registry's numbers — 30s × 3 attempts with
backoff — which is 93 seconds before a failing company can say so; it now runs under an absolute
`DEADLINE_MS`, exactly as `worker/finology.mjs` does. The browser bounds its own request too, at
`REQUEST_TIMEOUT_MS`, because a connection held past the Worker's own budget is worth more than the
answer.

### An upstream that needs a credential — the Finology rule

Every other source here is open. The super-investor API is not: it wants
`Authorization: Bearer …`. That changes three things.

1. **The token lives on the Worker and the browser never sees it.** `env.MUNS_TOKEN`, injected in
   `worker/finology.mjs`, exactly as `/api/live-prices` proxies Munshot. A token shipped to the
   client is a token published — there is no "obfuscated" version of this that is not that.
   `npx wrangler secret put MUNS_TOKEN` in production, `.dev.vars` locally (gitignored).
   `env.MUNS_BASE` redirects the upstream so a verification run never scrapes their production.
2. **A missing or rejected token is its own state, named on screen.** `no-token` and
   `unauthorised` are things an operator fixes, and the view says which command fixes them;
   `unreachable` / `upstream` are things to wait for. Collapsing them into one "could not load"
   wastes the only information that makes the failure actionable. Upstream failures come back as
   **200 with `ok: false` and a `reason`** — the request to our Worker succeeded — cached for 15
   seconds rather than the six hours a success gets, so a corrected token takes effect at once.
3. **A failed read is never an empty result.** `holdings: []` only ever travels with `ok: false`
   beside it, and the card says so. An investor who holds nothing and an investor whose book 500'd
   must never render the same.

   **AND A FAILED RE-CHECK IS NOT A FAILED READ — that distinction is the whole of `failureFor`.**
   `loadBook` keeps a book it already holds when a later read fails, which is right, and records
   the failure beside it, which is also right. `failureFor` then reported the two as one thing, so
   a card could ask "is there anything to show for this investor?" and get *yes* from `book()` and
   *no* from `failureFor()` in the same breath. Measured with the upstream answering 502 over the
   shipped ninety-book capture: **ninety cards printing "This book could not be read", each one
   directly under its own "as of Jun 2026" line** — read off the very book the message said could
   not be read — and one coverage line reading *"90 books loaded · 0 unavailable · 90 book reads
   failed"*. Nothing threw, no count was wrong and no state was lost; every figure was sitting in
   memory and the paint asked the wrong question. So the two questions are two functions and
   neither may answer for the other: **`failureFor(slug)` is a GAP** (no book at all — say so, and
   never as an empty book), **`uncheckedFor(slug)` is a FRESHNESS condition** (a real book of a
   known age), counted apart as `meta().failedBooks` and `meta().uncheckedBooks`. Anything that
   reads one of those counts must be checked against the other — `investorCoverageState` reports
   an unchecked book as retained rather than as evidence that could not be included.

And two that come from the upstream being a live scrape rather than an API over a database:

- **Cache hard and fan out on the client.** Shareholding data moves once a quarter, so the edge
  holds six hours and each book is stored on the device under its own tag. The list is one request
  and each book is another, walked **four at a time** with the view painting as they land. A
  `?full=1` that fetched every book in one request would turn a cold cache into sixty simultaneous
  page reads on their service.

  **"The edge holds six hours" was a comment and not a mechanism for a long time, and that is the
  most expensive kind of bug in this file.** `caches.default` was consulted by `/api/earnings`,
  `/api/earnings-calendar` and `/api/concalls` and by neither investor route; all they carried was
  a `cache-control: max-age=21600` header, and the client fetches with `cache: 'no-cache'`, which
  revalidates unconditionally and so never reuses it. Every reader with a cold device store made
  the upstream scrape finology.in ninety-one times. **A caching claim in a comment is worth
  nothing — check that a route actually reads and writes the cache**, and `x-sattva-cache` on the
  response is how you check it: `live` on the first request and `hit` on the second, or it is not
  cached.
- **An outage is not a reason to show nothing.** Every other upstream here degrades to a snapshot
  and says so; this one had no fallback at all, so a restarting API replaced a perfectly good
  twenty-minute-old copy with a wall of prose. Each success is now also written to a long-lived
  `last-good` entry, and a failure serves that as a **200 with `stale: true`**, its **original**
  `fetchedAt` (restamping it would be the cache claiming freshness it does not have), a
  `staleReason` naming the failure, and a 30-second TTL so recovery reaches the screen quickly.
- **`caches.default` IS PER-COLO AND EVICTABLE, so `last-good` is a floor and not a dependable
  one.** A reader routed to a cold colo during an outage got `ok: false` for all ninety books while
  a complete committed capture of all ninety sat in this Worker's own assets. `investorRoute` takes
  a `snapshot` fallback and tries it after the edge copy: the edge entry, then
  `public/data/super-investors.json` through `ASSETS`, then — only then — a named failure. It is a
  floor and never a substitute, so it is reached only once a live read HAS failed and the edge had
  nothing, it carries the capture's **own** read time rather than being restamped, it travels as
  `stale: true`, and **a slug the capture does not hold stays `ok: false`** — answering that one
  from the file would turn "we have no copy of this" into an investor who discloses nothing, which
  is the one substitution this route exists to refuse.
- **THE AGE IS THE CAVEAT, AND ONE QUIET LABEL IS ALL OF IT THAT BELONGS IN THE CHROME.** The view
  used to carry a full-width amber block — a warning triangle, three sentences about the Worker
  serving the copy it already had, and the upstream's own error string, `/super-investors returned
  HTTP 502`, in monospace on a customer screen — over a complete, correct grid of real filed
  holdings whose only fault was being a few hours old. Amber is semantic here and means *partial*;
  a quarterly disclosure read this morning is not partial, it is current, and colouring its age as
  a fault teaches a reader to distrust figures that were never in doubt. So the claim survives in
  the form a reader can act on — `Ticker Finology · up to date` inside the six-hour source window,
  the measured age past it, `updating` with no timestamp — and the mechanism, the counts and the
  upstream's own words for the failure all move into the panel's provenance modal and the source
  registry. **Moved, not deleted**: an explanation with no door is worse than no explanation, and
  this is still not the mock ribbon — every figure under the label is a real filing, so the label
  gives the age and makes no other claim.
- **Cache the failure too, briefly.** With ninety-one requests behind one outage, a failure that is
  not cached costs every one of them its own full timeout. Both the stale answer and the hard
  failure go into the fresh key for a few seconds, so one reader pays the timeout once instead of
  ninety-one times. Measured: 12.4s for the first, 15ms for the next.
- **A retry ceiling has to match its own rationale.** The comment in `worker/finology.mjs` said "a
  short ceiling plus retries beats one long wait: the common bad case costs a couple of seconds
  rather than twenty" — above `REQ_TIMEOUT_MS = 15000` and `ATTEMPTS = 3`, which with the backoff is
  **46.6 seconds** of blank screen. It is now 6s × 2 under an absolute `DEADLINE_MS`, and the
  deadline is the guarantee that matters: each attempt gets what is *left* of it, so a slow first
  attempt shortens the second instead of being added to it. Retrying hard into a struggling
  upstream also makes the struggle worse, ninety-one times over.
- **A blank quarter is not a zero.** Below the disclosure threshold a real holding is invisible in
  the filing, so `null` travels to the cell, renders as an em dash, and is excluded from totals. A
  position disappearing is *"no longer disclosed"*, not *"sold"* — and neither `new` nor `exited`
  carries a percentage-point figure, because printing ±the whole holding would invent a trade size.
  This is the same class of error as `classifyChange()` and the `op_vs_pat` rule: **check every
  place a missing value could be read as a measured one.**

### AND A QUARTER THAT HAS NOT CLOSED IS NOT A QUARTER — the worst bug this dashboard has shipped

The rule above says a blank is not a zero. It was obeyed, and the feed still told a reader that
**Madhusudan Kela had sold out of Kopran**, which was false, in a named real person's name.

Finology open a column for the **current** period as soon as the first company files into it, and
print *"Filing Due"* against every holder who has not. `num()` turns that into a `null`,
`deriveMoves` compared `quarters[0]` against `quarters[1]`, and a `null` in the newest column
became `exited` — which reaches the screen as *"X is no longer disclosed"*. Measured on the shipped
capture: Kela's **Aug 2026** column carried a figure for **1 of his 18 holdings**, so fourteen of
his positions were reported gone while his page showed Kopran at 1.72% in both March and June.
Across ninety books, **362 of 1,696 derived moves (21%) were exits** and most had never happened.

**Nothing threw, no count was wrong, and every honesty rule above was being followed.** The dashboard
reported a mass liquidation of the Indian market, confidently, with sources attached.

Four things close it, and they are deliberately independent:

1. **A filing period that has not closed is never a comparison baseline.** `isFiledQuarter()` — an
   Indian shareholding quarter ends in March, June, September or December and nothing else does.
   Measured across ninety books: columns labelled with a quarter-end month are a median **87%**
   filled, columns labelled with any other month a median **6%** and never above 33%. Those are two
   populations, not one noisy one. `filedQuarters` is computed once in `normalisePortfolio` so every
   consumer asks the same question, and the open column is still rendered — it is carried as
   `pending`, not dropped.
2. **Their own word wins where they give one.** A cell noted *Filing Due* is `awaiting`, whatever
   the calendar says. `num()` erased that string; `cellNote()` keeps it, exactly as `parseChange`
   keeps Trendlyne's *Filing Awaited*.
3. **An exit needs the source's own corroboration, per row.** Finology publish a current value
   beside every holding and it is their answer to this exact question: Kopran reads *Filing Due*
   and **₹19.71 Cr**, while Choice International — which he really has left — reads **0.00**. So a
   missing percentage is only called an exit when the value agrees. Of the exits surviving fix 1,
   142 carry a zero value and 40 a real one — and those 40 include LIC "leaving" Reliance
   Communications after two identical quarters at 4.13%, still valued at ₹9.01 Cr.
4. **`awaiting` is not a move.** `daily-alerts.js` filtered `action !== 'held'`, which was the right
   spelling of "something happened" while `held` was the only non-event and became silently wrong
   the moment a fourth state existed — an outstanding filing would have been raised as a *negative*
   alert reading *"X's holding was awaiting…"*. `isMove()` names what IS a move, in one place. Same
   shape, same fix, as `scope !== 'portfolio'`.

**A STATISTICAL GUARD WAS TRIED FIRST AND WAS WORSE.** Refusing any book where more than half the
positions exit at once catches a bad column — and refused Dolly Khanna, whose book sits on the 1%
disclosure threshold, so several positions dropping off in a quarter is her normal pattern, visible
in every quarter of her history. **A threshold over a real distribution silences a real answer.** The
value rule is the source's own statement about the same row, so it never has to guess.

**AND THERE WERE TWO CLASSIFIERS.** `changeOf()` in `js/investors/live.js` held its own copy of the
five branches over `quarters[0]` and `[1]`, so the Data Table would have gone on printing
*Undisclosed* against a company whose drill panel and alert had both been corrected. One fix, three
correct surfaces, one still visibly wrong. `classifyHolding()` is now the only one, and
`filedPair()` the only place the pair is chosen.

**The general rule: a column is not a period, and the newest column is not the current one.** Before
comparing two columns of anybody's data, ask what has to be true for both to be complete — and
where the source itself answers that question, in words or in a figure, read its answer instead of
inferring one.

### ONE ROUTE, TWO UPSTREAMS — an absent half is not an empty half

`/api/concalls` assembles two things that have nothing to do with each other: StockScans' analysed
con-call rows, and the authenticated S Screen dashboard's portfolio calendar, captured into an
immutable Actions artifact and read back through the GitHub API. They fail independently, and for
a long time each one's failure emptied the other's feed.

**Both failures arrived as `[]` inside an `ok: true` 200.** The artifact read has its own timeout,
rate limit and token, and `readCachedScreenerCollector` catches every one of them and returns
`capture: null` — which the payload turned into `portfolioUpcoming: []`. And when *StockScans* was
the half that failed, the route fell back to the committed `concall-scans.json` snapshot, which is
a capture of StockScans alone and **has never carried a calendar at all** — so the key was simply
missing, and `|| []` in the browser finished the job. All Alerts' Upcoming view went from 52 rows
to zero on an outage in a feed it does not read.

**And the emptiness persisted, which is what made it look like a bug in the calendar rather than in
its neighbour.** The response is stored in IndexedDB under the server's own ETag, so a reload
repainted the empty calendar and every subsequent poll 304'd against it. Nothing threw, no count
was wrong, the failure WAS reported in `meta.screener.status` — and the rows were gone anyway.

Eight rules, and the first is the one this codebase already had written down three other ways:

1. **A read that did not happen is absent; only a successful read may be empty.** The route sends
   `portfolioUpcoming: null` where the capture is unavailable, and the snapshot-fallback branch
   states that `null` explicitly rather than leaving the key missing. The browser retains what it
   holds when the payload carries no array. Same rule as `failed` rather than empty books in the
   investor snapshot, `empty: []` beside `failed: []` in the filings captures, and `null` versus a
   Set from `scopeTickers()`.
2. **The retained copy lives in its own device entry**, `concalls:portfolio-upcoming`, never as a
   patched copy of the response — `core/store.js` holds the server's own bytes under the server's
   own tag, and that pairing is the entire basis for trusting a 304. Same arrangement, same reason,
   as `nse-filings:history` beneath the shrinking live NSE window.
3. **A retained calendar is dated to its own capture and says it is retained.**
   `meta.portfolioUpcomingRetained` and `meta.portfolioUpcomingCheckedAt` are separate from the
   response's `checkedAt`, because these rows can be older than the payload that carried the rest
   of the page; the All Alerts feed reads that flag as its own leg of the incomplete predicate and
   its coverage note says the latest check could not read the dashboard. Restamping them would be
   the retained copy claiming a freshness nothing vouched for. **A live read that never happened
   is not a confirmation either**: a reload against an unreachable Worker paints the stored
   response, whose own `meta.screener` said `ok` when it was written, so anything short of a 304
   or an ingested 200 marks the calendar retained. Test for that positively —
   `conditionalJson` reports the server's real status and reserves `0` for a request that never
   completed, so a 503 arrives as 503 and a `status === 0` guard lets every server-side failure
   through, and so does testing only `build()`: the poller's own failures are swallowed by
   `live.js`, so an outage beginning after the page loaded would never be reported at all. Every
   revalidation path marks it. **A 304 lifts the mark** — it says the representation we hold is
   current, calendar included — and it has to, because recovery through an unchanged ETag carries
   no content change, so nothing else would ever clear it and the feed would report failed while
   every poll succeeded; the 304 branch therefore notifies subscribers **when and only when it
   lifted one**, since an ordinary unchanged tick must still repaint nothing.
4. **Only an ADOPTED calendar is a confirmed one, and every correction must reach subscribers.**
   `confirmed` answers one question — did this read vouch for what is now painted — so a payload
   carrying no calendar, and one whose calendar was refused as stale, both leave it false. Setting
   it on any successful response let the older response certify the newer held rows it had just
   been refused for. And a correction nobody is told about is the correction not happening:
   `live.js` catches the poller's throw without invoking subscribers, so the failure path notifies
   directly, and `hasChanged` compares the collector's own rendered health (`status`,
   `collectorLatestFailed`, `portfolioUpcomingAvailable`) as well as the rows.
5. **`confirmed` is about the READ; `retained` is about the ROWS.** One flag for both was wrong in
   both directions. Gated on `rows.length` it let a legitimately empty capture report a failed
   check as current; set unconditionally it claimed, on a first visit with an unreachable route,
   that an empty result was "the retained rows from the last successful capture" — inventing a
   capture this device had never made. So the read's outcome gates the feed's status and the rows'
   provenance gates the sentence, and a verified-empty calendar is restored from the device like
   any other: an empty dashboard is an answer, and dropping it lets an older response resurrect
   events that were correctly cleared.
6. **A supplied calendar older than the one held is not an update.** The response and the calendar
   are written to the device under separate keys, so a quota failure on the large one leaves a
   newer calendar beside an older response and the next reload would adopt the older over it —
   and write it back. Compare only where both sides date themselves; an undated capture cannot be
   ordered and is taken as given, exactly as `isNewerThanHeld` refuses to rank an unstamped
   snapshot.
7. **Retention is not a merge, and an empty successful read must still clear.** A forward calendar
   legitimately shrinks as its dates pass, so a successful read always replaces — a shorter one
   included — and `[]` from a healthy capture means the dashboard has nothing scheduled, which is
   an answer. `scripts/verify-portfolio-calendar.mjs` asserts both directions; a retention rule
   that could never go back to nothing would be the mirror of the bug it fixed.
8. **An availability transition is itself a change.** `meta.portfolioUpcomingSupplied` is a fact
   about the response and `retained` is the claim made to a reader; neither derives from the other,
   and `hasChanged` compares `supplied` so a calendar going missing — or coming back with the same
   rows — reaches subscribers. Otherwise the coverage chip keeps printing the previous answer until
   All Alerts' own next collection, which is a stale label on a correct feed: the failure mode this
   whole section is about, one layer up.

The failure is cached too, at `CONCALL_SCREENER_FAIL_TTL_S` (15s) rather than the 60s success
window: every reader sits behind one edge entry, so an uncached failure costs each of them their
own timeout while a success-length one pins a degraded schedule on every screen long after the
artifact is readable again. Same split as the Finology client's `ok: false` window.

### Triggering someone else's pipeline — the Deep Dive rule

The Con-call table's last column dispatches a run on a **separate** analysis service, watches it,
and renders the report it produces. Everything in *Reproducing someone else's analysis* applies —
reproduce, never recompute; say whose it is on every surface; retain the primary filing links —
plus rules that only arise when you can make another service *do work*:

1. **Separate what costs money from what does not, and hold that line everywhere.** `POST
   /api/analyze` is unauthenticated and every accepted call starts a real LLM run; `GET
   /api/summary` and `GET /api/report` are free. So **nothing that costs a run ever fires on render
   or from a poller**. Every named call row gets the action; a ticker is sent when available but
   is not required, because the service also accepts the company name. The Deep Dive row button
   is the explicit run command: that one click opens live progress and dispatches exactly once,
   with no second setup/URL/force screen. There is no
   re-run control in the report, so an incidental click inside a finished analysis cannot force a
   paid refresh. Reopening calls `resume(slug)`, which only polls; their API would dedup a second
   `POST` anyway, but not asking at all is the version that cannot cost a duplicate run.
   **The free index, by contrast, IS fetched unprompted** — once per page load, never polled — so
   a row can say *"report ready"* instead of making the reader pay to discover it exists. Getting
   that backwards in either direction is the bug: polling their trigger, or charging for an answer
   already sitting there.
2. **The loading window is their screen, not one of ours.** A run takes minutes, and their API
   sends exactly one field while it runs: a bare `stage` key. Their own dashboard turns that into a
   sentence, a percentage and a seven-step checklist using the table in `js/analyze.js`; that table
   is copied into `js/data/deep-dive.js` and this panel draws the same screen. Reproducing their
   vocabulary is the rule (same as the StockScans tiers) — writing our own wording for "extract"
   would be describing their pipeline in our words and would drift the moment they changed it.

   Two failure modes, both of which happened here. Rendering the raw key shows the reader
   "EXTRACT". And **inventing a message where the payload has none** is worse: the panel printed
   "Waiting for the pipeline to report in…" because `message` does not exist in their response, so
   it implied nothing was happening while the stage beside it said the transcript was being read.
   The stage IS the information. `unknown` right after dispatch is KV lag, not failure — it is
   simply the first step of their checklist, never an error and never an empty report.

   The panel also carries nothing their screen does not: no elapsed clock, no trail of stages, no
   slug, no paragraph about how long runs take.
3. **Render by shape, not by field name, because the schema is not ours to pin.** `report`'s shape
   lives in their repo. Sections render **in their own key order** — reordering is editing their
   report — and each is drawn from what it *is*: uniform short scalars become a table, prose-
   carrying arrays become cards, flat objects become definition grids. Only `meta` is special-
   cased (provenance), plus two cosmetic hints (`*_url` links, `quote` blockquotes). A section they
   add next month arrives laid out rather than dropped. Escape every string and only ever make an
   anchor from an `http(s)` value — this is external content and none of it may reach the DOM as
   markup.
4. **Never show one company's or one call's report under another row.** The panel is titled from our
   row and the report identifies itself through `meta.ticker` and `meta.sources.concall_date`. A
   ticker contradiction or a call date different from the selected row is called out; only an
   exact source-URL match or the exact same date may be filed against the row. The
   remembered and saved indexes carry the row id, not just the ticker, so two calls by one company
   cannot reattach to each other's work. Rendering a mismatch under a banner is recoverable; filing
   it under the row would keep serving the wrong call from disk with no upstream left to correct it.
5. **What cost money to produce is kept, and a failed re-check never deletes it.** Everywhere else
   here a cache saves bytes; this one saves a metered run. Their store drops a report after about a
   fortnight, and before this that expiry took ours with it — reopening a company analysed last
   month landed on a new-run screen, so the only way back to an analysis already read was to pay for
   it again. Now every finished report goes to IndexedDB under their slug, reopening paints from
   there with **no request at all**, and the re-check happens behind it. `unknown` from that check
   means their copy is gone, which is exactly when ours is the only one left; a network error means
   we could not ask. Neither may replace the saved report with a new run; only a row click with no
   exact saved or ready copy dispatches.
6. **A free read must not wear a metered read's clothes.** Reattaching used to open on the run
   screen — *"Starting the analysis… 5%"* and the seven-step checklist — over a plain GET on a
   report finished an hour earlier. Nothing was being spent and the screen said otherwise, and a
   reader cannot tell those two apart by looking. So a reattach opens on a state that says no run is
   being started, and only a status their API reports as in flight promotes it. Derive the screen
   and the request branch from **one** resolved value, so the sentence and the behaviour cannot
   drift apart.
7. **A company match is not enough to fill a call's blank analysis.** The free summary index carries
   Concall Deep Dive's own `result`, `verdict`, `headline` and `tags`. A document-only row may show
   those fields unchanged only when `quarter_confirmed` and `transcript_available` are both true,
   the report quarter matches the quarter implied by the call date, and every row for that ticker in
   that quarter has one distinct call date. More than one date is ambiguous, so every candidate
   stays blank. Deep Dive publishes no 0–100 equivalent and its verdict is not StockScans' sentiment
   tier: no score is filled, and the badge is visibly `DD · …` under **Sentiment / View**. Portfolio,
   Watchlist and Universe narrow rows after this market-wide identity check, so a narrower scope can
   never make an ambiguous report appear exact.

The base URL is internal configuration in `window.SATTVA_DEEPDIVE_URL`; it is never printed or
editable in the customer-facing panel. `localStorage['sattva:deepdive-base']` still overrides it so
`verify-ui.mjs` can point the whole run at a stub and never touch — or spend against — production.

### One tab, one provenance — and how it got that way

The Con-call tab used to carry six sub-views behind a left rail. Two were live off StockScans; the
other four ran on a **synthetic transcript corpus with fictional speakers**, because no open source
gives us full transcript text. Holding that line took an amber ribbon on one half, a green Live
pill on the other, `LIVE_SUBVIEWS` routing the two through separate code paths, and a rule that
neither half's poller could repaint the other.

The four synthetic views are gone, and so is the machinery: the tab is one live table,
`subviews: []`, no picker, no ribbon, and no schedule/status chips. **That is the preferred resolution whenever
a tab acquires two provenances** — not a better ribbon. If the real transcript feed is ever wired
(BSE publishes filed transcript PDFs), the keyword engine and the Deep Dive workspace are in git
history at `8e31eec..` and would come back pointed at real text.

**The Super Investors tab is the second application, and it went the same way.** Fund Flows ran on
`superinvestors.json` / `institutions.json` — real investor and fund names against generated
positions, under an amber ribbon — and that was defensible while nothing else on the tab was real.
Once Superstar Investors went live off Finology and Institutions went live off Trendlyne and the AMC
workbooks, the tab had one synthetic surface sharing a rail with two genuine ones. So the sub-view
went, and with it `js/data/investors.js`, `js/investors/deep-dive.js`, `gen-mock-investors.mjs` and
three mock payloads. Every number under Super Investors is now somebody's disclosure, the tab has no
ribbon anywhere, and the suite asserts the deleted modules 404 on the served site so a stale import
cannot quietly come back. AMFI publish the real monthly flow figures if that view is ever wanted
back.

The rule that survives: **never put a live number and a synthetic one in the same panel**, and
prefer removing the synthetic one to labelling it. Twice now the right move has been deletion, and
both times the tab got simpler rather than poorer.

### Mock data that has to behave like real data

`earnings.json` is synthetic but built to the exact contract of the real feed, and the tab is
wired as if it were live. The pattern for any feed in that state:

- Put the honesty switch **in the data**, not in the code. `meta().isMock` is derived from the
  payload's `source` field containing "mock". Every marker — the amber ribbon, the freshness card,
  the drill note, the export banner — reads that one flag, so swapping the file in flips all of
  them at once and no marker can be left behind.
- Generate it from a **seeded** script committed to `scripts/`, so the file regenerates
  byte-identically and a diff means a real change.
- Keep real what can be real. Names, tickers, sectors and market caps come from `universe.json`;
  only the financials are invented, and the ribbon says exactly that.
- Document the swap in `docs/DATA-CONTRACTS.md` under a "Wiring the real feed" heading — the list
  of files to touch, in order.

### Remembered table column order

`ui/column-order.js` enhances every table with pointer dragging and Alt + Left/Right;
Alt + Home restores the default. `data-column-layout` identifies custom tables, while
`columnLayoutKey` can override a shared renderer's default identity. Preferences stay in
this browser's local storage, independently per route/table and across scopes, refreshes and
reloads. Date-stamped exports must not create a fresh layout every day. Cleared or disabled
browser storage cannot provide permanent retention; a failed save is disclosed visibly.

Keep this presentation-only: do not change source rows, searches, exports or collection.
Only the drop moves mounted cells; pointer movement updates a header indicator. The single
child-list observer handles new/replaced rows before paint and disconnects for its own writes.
Do not add per-row listeners or full-dataset work. Grouped headings move with their descendants;
individual child columns move within their group so month attribution remains correct.
Preserve semantic cell styles (never style the identity cell by its current position).
Sorting buttons may opt into heading drags with `data-column-drag-handle`; ordinary header
links and controls keep their own interactions. A completed drag must not trigger sorting.
Verify with `verify-column-order-ui.mjs` and `verify-column-order-upgrade-ui.mjs`.

### Performance on large tables

`scoreTable` handles 1,700+ rows because of four things — keep them if you touch it:
- listeners are **delegated** on `<thead>` / `<tbody>`, never per row;
- row markup is **position-independent** (rank comes from a CSS counter, the click target carries
  the row key) and cached by key, so it is built once;
- a repaint whose row set the DOM already contains **moves existing `<tr>` nodes** instead of
  re-parsing HTML. That is what keeps a 535-row sort at ~30ms instead of ~150ms;
- **the first paint carries a screenful and the rest streams in.**

That last one is the big one, and the profile that found it is worth repeating. Mounting the
Earnings Hub blocked the main thread for **866–1,536ms** on every visit. A CPU profile blamed
`segmentedToggle`'s `position()` — the scope toggle — for 606ms of it, which is nonsense on its
face: it reads `offsetLeft` for a sliding thumb. That read is a **forced synchronous layout**, and
the layout it forced was the 1,722-row table underneath. Add ~350ms of string building and the
whole cost was the table, charged to whoever touched the DOM next. Every millisecond of it was
spent on rows nobody could see; the viewport holds about thirteen.

So `bodyHtml(list, from, to)` takes a range, the initial markup carries `FIRST_PAINT_ROWS` (40), and
`wire()` appends the rest in adaptive slices of at most 80 rows under `requestIdleCallback` (with a
timeout, so a backgrounded tab still finishes). Measured tab-to-tab: **~900ms of blocked main
thread → 36–75ms.**

A later Chrome DevTools interaction trace found two remaining costs. The Tailwind browser compiler
spent **285ms** rescanning newly inserted tab markup, and the scope thumb's `offsetWidth` /
`offsetLeft` reads forced another **114ms** layout. Tailwind is now a committed 50.7KB stylesheet
(about 9KB gzip), and the three equal-width scope segments place the thumb by index with a CSS
transform. On the same localhost trace, cold LCP moved **237ms → 159ms**, tab INP **77ms → 39ms**,
and Public Chatter's route LCP **690ms → 89ms**; CLS remained good (0.00 before, 0.02 after). These
are lab measurements, not field data.

Four rules if you touch it:

1. **This is not virtualisation and must not become it by accident.** Every visible row ends up in
   the DOM. Ctrl-F, screenshots, `scrollHeight` and the accessibility tree all behave as before.
2. **Anything that reads the row set reads `current`, the array — never the DOM.** The export does,
   which is why a fill still in flight cannot truncate a workbook. A row count taken off `<tbody>`
   would be a lie for a few hundred milliseconds.
3. **`data-rows-pending` on the section is the honest signal that rows are outstanding**, and it is
   removed when none are. `verify-ui.mjs` waits on it rather than racing the fill. If you add a
   consumer that needs the settled table, wait for that attribute — do not sleep.
4. **The reorder fast path needs every row present**, so it only engages once the fill has
   finished; mid-fill a repaint rebuilds. That is fine, because a rebuild is now a screenful.

The scroll listener that flushes the remainder when the reader reaches the end of the painted rows
attaches only while a fill is outstanding and removes itself when it finishes — so a caller that
drops `wire()`'s disposer still leaks nothing.

**THE WINDOWED LIST PLACES A HELD ROW FROM MEASURED HEIGHTS, NEVER FROM THE ESTIMATE.**
`js/ui/windowed-list.js` keeps a prefix-sum geometry of row heights and carries the estimate for any
row it has not measured — replaced row objects, a fresh mount, a resize. The rows painted above a
held record render at their real height at once, so a scrollTop computed from the estimate landed
the reader rows away from their record until the next frame's `measure()` corrected it. That frame
was where All Alerts' own `restoreTablePosition()` ran: it put the record back against the real
layout, and the deferred measurement then re-anchored from a geometry that no longer described the
DOM and scrolled to a different row. A reader on row 13 landed on row 10, every time the row objects
were replaced — the "visible row moved 110px / 194px" failures that stopped a third of capture PRs.
`place()` paints the window, measures it in the same task and only then sets scrollTop; the layout
read costs nothing extra, because the placement forces one anyway. `verify-windowed-list-ui.mjs`
asserts it with a real browser and no data file: an update that replaces every row, the same update
followed by the caller's own re-anchor, and a mount at a saved row.

**AND THE SAME GAP WAS STILL OPEN ONE PAINT EARLIER.** That closed the update path and left the
scroll path: a paint that mounted rows still measured them on the next frame, so between the two
the geometry carried the estimate over rows the DOM was already showing at their real height, and
anything that read the anchor in that gap read the wrong record. The failures went on at a third of
runs (111px / 195px), and a trace that wrapped the scroller's `scrollTop` setter on 17 September
2026 showed why: an update replacing every row object landed while the reader was at the end of the
history, so rows 0–39 went back to the 120px estimate; the scroll to the top painted them at 82–99px
and deferred the measurement; the suite's scroll to 900 arrived before that frame; and the deferred
`measure()` re-anchored on the estimate — row 7 for row 10 — and wrote 705 for 900. The refresh then
preserved the wrong row faithfully, which is what made the movement read as the refresh's. The NEW
badges were not it: every trace had them long expired, and the list already held a badge appearing
or vanishing above the viewport, before an update or without one — cases 6 and 7 in the suite, kept
as guards. So every paint now ends in `settle()`: measure what was painted in the same task and put
the held record back from measured heights — on the viewport path, the update path, `refresh()` and
the first mount alike — and `measure()` on the next frame is left for what lands after the task, a
caller's mutation observer decorating the rows it was just handed. Case 5 in the suite is the trace
made deterministic, and it fails on the code before this.

**The third one has a trap, and it cost the watchlist star.** Invalidating a row's cached markup
does nothing on the fast path, because the fast path re-parses no HTML at all — it moves nodes
that are already there. Starring a row leaves the row *set* unchanged, so `rowHtmlCache.delete()`
dropped the string and the `<tr>` in the DOM kept its hollow `☆` for ever. The state was real —
the watchlist filter counted the row, the export carried it, a reload drew it starred — and the
only thing that disagreed was the control you had just clicked.

So **per-row state now goes through `staleKeys`**, and `replaceStaleRows()` swaps those `<tr>`
nodes in place on the reorder branch (the full-rebuild branch clears the set, since it reads the
watchlist fresh). If you add any other per-row state to the markup, mark it stale the same way —
dropping the cache entry is only half of it.

**And `key(row)` must be derived from the row's CONTENT, never from its position.** The whole fast
path rests on a key meaning the same row from one paint to the next; an index in the key breaks that
the moment the row set changes. It broke News: the key was `` `${ticker}-${date}-${i}` `` on a table
that grows while the live walk runs, so every arrival shifted the indices, `RELIANCE-2026-08-12-7`
came to mean a different article, and the `<tr>` cached for the old one was moved into its place.
Measured: **741 rows, zero repeated (ticker, headline) pairs in the data, 160 repeated pairs on
screen** — the same headline two and three times while others were missing, with the row count still
exactly right. It reads as a duplicating API and the API is innocent, and **counting rows will never
catch it** — the suite compares them instead. Where rows have no natural id, key on the fields that
identify one (URL, or the joined cells) and suffix a counter for genuine content duplicates: the
failure to close is one key meaning two different rows, never two keys meaning one row.

**It happened a second time, from the other direction, and the symptom looked nothing like the
first.** The con-call table keyed on `(companyKey, when)` — which is unique right up until the
research provider holds **two analyses of one call**. Supriya Lifescience's 14 Aug 11:00 call is in
the feed twice, scoring 50.4 and 50.3 against two different documents; both are theirs and both are
real. One key, two rows. `repaint` holds the existing `<tr>` nodes in a `Map` keyed by row key, so
the second displaced the first, the removal loop never visited the first, and it **stayed in the DOM
for ever** — a scored call sitting at the top of *Awaiting analysis*, out of sort order, through
every filter and every sort. Measured: 28 rows under a filter matching 27.

Three things to take from it:

1. **Uniqueness is a property of the data, not of the field names.** `(company, time)` reads like an
   identity and is not one. Ask what the upstream can legitimately hold two of before trusting a
   composite key — the id here now includes the document, with a counter behind it.
2. **The failure is silent and the state is correct.** Nothing threw, no count was wrong, the feed
   held exactly the right rows, and only one `<tr>` disagreed with all of it. The same class as the
   subscription bug at the top of this file, and it is diagnosed the same way: **compare what is
   drawn against what the feed holds**, never count it.
3. **A `Map` keyed by something that might collide is the mechanism, so close that too.** `repaint`
   now falls through to the rebuild if it sees a duplicate key — in the DOM or in the incoming row
   set — instead of quietly painting the wrong thing. A caller with a bad key gets a slower paint,
   never a lie.

### A PER-ROW CACHE IS KEYED ON THE ROW OBJECT — and a projection that copies a row defeats it

`docs/PERFORMANCE-HOT-PATHS-2026-09-17.md` has the measurements. The rule that survives:

1. **A pure function of a row is memoised on the row object, in a `WeakMap`.** Rows are replaced,
   never edited — verified parts arrive frozen — so the object is an exact key and the entry dies
   with the row. `attributionFor`, `classifyStory`, `newsEventTopics`, `newsPublicationDay`,
   `articleUrlKey`, `insiderTradeIdentity` and the insider tab's row key all work this way; each
   checks the one or two fields it reads, so the single normaliser that edits a row it built is
   still read correctly. A text-keyed FIFO alone is not enough on a full history: 65,536 entries
   against 81,921 rows evicts exactly as fast as a pass walks it, and a full pass hit nothing.
2. **A projection that spreads a row into a new object must itself be memoised on its inputs**, or
   every cache below it misses at once. `portfolio-publisher-news.js` rebuilt every projected story
   as a fresh object whenever the publisher capture moved, and one switch from AI Alerts to All
   Alerts re-read the whole history — a 4.7-second main-thread task with every per-row cache in
   place. `withTradeCategory` returns a row that already carries its category unchanged for the
   same reason: a cumulative archive merge that copies every row it keeps can never hit twice.
   **`toFeedRow`'s projection is the third** (`projectedEvent`, 23 September 2026): it spread every
   event of every feed into a new object on each collection, so the development fold re-read a
   124,000-row All Alerts stream from nothing on every partial publication — 0.4–1.2s of sliced
   work per update, long enough for a new filing to reach the table after the reader had looked.
3. **A property of an object's shape is cached on the object, and the value is read live.**
   `pickField` rebuilt a flattened key map on every call — 1,920ms on one cold open of Insider
   Trades, five filter dropdowns asking ~48,000 rows five times each.
4. **Do not measure bytes with `TextEncoder.encode` per record.** `utf8Length` counts without the
   allocation; the per-part figure the integrity check reads is still the encoder's own.
5. **A cache keyed on a second object holds that object weakly, and a re-read keeps an unchanged
   object.** `attributeNewsRow` keeps one decoration per (row, identity), and its inner map was
   strong: every re-read of the company-news head parsed its 170 identities into new objects, so
   `rows()` re-attributed all 66,567 portfolio head rows and the old identities pinned every earlier
   decoration — and everything keyed on those downstream — for the life of the page. The shared
   poller re-reads every two minutes, so an open page gained 70–90MB per poll, and the 510-packet
   portfolio-research job went from flat 2-minute blocks to 4.4 → 8.8 minutes per block as the heap
   approached its limit (2 October 2026). The inner map is now a `WeakMap`, and `seedFromSnapshot`
   keeps a held identity whose content is unchanged, as the picker's merge in `setWanted` already did.

`scripts/verify-hot-path-memo.mjs` asserts every cache is invisible — same answers as a fresh
computation, live reads where promised, exact byte counts — and runs in the contracts job.

### ONE IMPLEMENTATION, TWO DRIVERS — and prepare before you announce

The caches above made a *repeat* read cheap and left the first one alone: AI Alerts' Universe
ranking was one 2.4-second task, the news readers' cold rebuilds and the collectors' first
classification of every filing landed as one-to-two-second tasks under whichever tab the reader had
moved to, and the final assembly of a full-history collection was a 2.3-second task on its own.
`docs/PERFORMANCE-HOT-PATHS-2026-09-17.md` (round two) has the measurements. Three rules close it,
and every one is a scheduling change, never a change to what is collected, matched, ordered or shown:

1. **A rebuild or a ranking is a generator; the driver decides when it runs.** `rankSteps` in
   `ai-alerts.js` and the `buildRows` / `buildCombined` generators in the three news readers yield
   once per unit of work — a company's card, a bucket of rows. `runSteps` (`core/slices.js`) drives
   one to completion now, which is the reference every consumer that must answer synchronously
   still uses; `runStepsInSlices` drives the **same generator** in ~12ms slices with a yield to
   input between them. `rankReport` is `runSteps(rankSteps(…))`, `rankReportAsync` is the sliced
   drive of the identical generator, and `verify-ai-alerts.mjs` asserts the two are `deepEqual` on
   the fixture and on a 3,000-company synthetic Universe. **Never write the sliced path as a second
   implementation** — a second implementation is a second answer.
2. **An abandoned slice resolves to nothing, never to a partial result.** `keepGoing()` is asked
   between slices — the AI Alerts tab's currency token, a reader's own revision counter — and once
   it says no the drive returns `undefined`, which every caller reads as *do not install, do not
   publish*. **`keepGoing` may not ask a reader beneath for its rows**: `base.rows()` between slices
   was itself a cold synchronous rebuild, 1.6 seconds inside a loop written to avoid exactly that.
   Compare counters.
3. **Prepare before you announce, and warm before you read.** A reader builds its combined rows in
   slices (`prepareRows()`) before it `emit()`s, so the first synchronous `rows()` a subscriber
   makes is a hit; a collector touches, in slices, every per-row reading its synchronous read and
   the assembly after it will make (`warmRows`, `warmNewsReadings`, each source's `warm`, all
   through one `touch(event, feedId)`). A preparation that throws changes nothing — the synchronous
   read still answers — so every call is `try { await prepare } catch {}`.

**And the warm-up must touch the SAME OBJECTS the read will read, or it warms nothing.** Measured
after the first round: the insider read classified every row again in one 570ms task directly
after a sliced warm-up over the same feed, the market-wide news read did the same, and the trailing
assembly matched every X post against the book cold — because `rows()` handed the read a fresh copy
of every row (`{ ...row, ticker }`) whenever its snapshot had been invalidated between the two,
`fromMarketNews` and the X / IPO adapters built a fresh event per row on every read, and
`portfolioNewsEntities` built fresh identity objects per assembly while `attributeNewsRow` is cached
per (row, identity OBJECT). A projection built fresh per call defeats every cache keyed beneath it —
the rule above, arrived at from the warm-up's side. So the projection (`projected()` in
`filings.js`), the promoted insider row (`withTradeCategory`), the market-wide, X and IPO events
(`marketNewsEvent`, `twitterRecord`, `ipoRecord`), the portfolio discovery reading (`discoveryFor`,
keyed on the source record and validated on the book's signature) and the identity objects
themselves (`discoveryEntities`) are all kept while their inputs are unchanged, and
`verify-hot-path-memo.mjs` asserts the read returns the objects the warm-up built.

### AN EMPTY DAY WAITS FOR EVERY SOURCE — the live collection after IST midnight

`docs/ALL-ALERTS-EMPTY-DAY-2026-10-02.md` has the measurements. Just after IST midnight nothing is
dated Today, so All Alerts holds its placeholders until the last source answers, and production
takes the live path until a pool is built for the new day. Every cost in the live collection is then
the reader's wait. Five rules keep it bounded:

1. **The news companion index is built once per set of inputs.** `news-working-set.js` keys it on the
   window, each capture's content digest and the publisher rows' readings, and shares it between
   operations and readers of the same day. Never rebuild it per operation.
2. **A feed read after a failed load is warmed first**, exactly as a successful one is; a cold read
   classifies the whole retained history in one task.
3. **A reader wrapper returns its base's refresh result.** `refreshFilings` reads `.available`;
   `undefined` reported the BSE feed failed on every refreshing collection.
4. **Readers that walk the whole market-news archive use `loadRemaining()`**, which announces once,
   not `loadMore()`, which announces per month and makes every news join rebuild each time.
5. **`verify-tab-performance-ui.mjs` pins the page clock after IST midnight** and measures the whole
   collection, not the first paint. Its real-clock sweep met this case only between 18:30 UTC and the
   first capture of the new day.

### THE COLLECTION IS DONE ONCE, ON THE RUNNER — the precomputed alert pool

`docs/DATA-CONTRACTS.md` → *The precomputed alert pool* has the contract. What it is: the alert
collection every reader performed in the browser (a month of captures downloaded and classified
for a period view; the retained history for the AI ranking), performed once per capture by
`scripts/build-alert-pool.mjs` on the runner and published as ONE Actions artifact per build, which
the Worker serves by byte range (`worker/alert-pool.mjs`) and the browser reads through
`js/data/alert-pool.js`. Five rules, and every one is a rule this file already had:

1. **It is derived, and the live path is untouched.** No capture, retention rule or collector
   changed. `collect({ pool })` takes a pooled feed's events from the pool only while every check
   passes and loads it exactly as before otherwise; a pool that cannot be read at all is the path
   the dashboard took before the pool existed. A failed read is never an empty feed.
2. **Exact, by construction and by test.** A pooled event IS the collector's event (JSON form —
   the technicals rule functions are the one thing no serialisation keeps, and nothing reads them).
   A period is the union of its day shards in the collector's own order, with the URL companions
   the news dedupe needs, so `querySourceFeeds` sees what the bounded read gives it. The AI pool
   carries the subset the ranking can read (`alert-pool-format.js` states it) and the ranking is
   asserted identical to the full history's in both scopes, card by card — apart from the source
   records a compact AI event omits by contract, which a notebook snapshot fetches from the day
   shard. `verify-alert-pool.mjs` proves all of it against the shipped captures with no egress, and
   the runner runs the member check before every upload.
3. **Verified against the deployment on every read, per feed.** The index names every capture a
   feed reads and its `revision`; `/api/capture-status` reports the same for the files this
   deployment serves (and the exchange artifact id from its own edge entry). One capture moved, or
   not reported, sends that feed — only that feed — down the live path until the next build. A pool
   built for another day is not used at all.
4. **Rows the pool cannot carry keep their feed live — and the feed modules say which.** A
   company walked or searched live in this session, or a device copy a tab loaded that the capture
   lacks, is a row only the feed module's own merge can place, so the pool declines that feed on
   that device (`holdsSessionRows()` on the news and insider readers, plus announcement lookups).
   **A per-company entry left in the device store by an earlier visit is not that.** A reader seeded
   with no company list never reads it, so a collection made now would not see it either — and
   declining on its mere presence kept every device that had ever pressed Refresh on News on the
   28 MB live news path for good, which is how the pool went live and the owner's own browser
   still downloaded the news working set on every All Alerts open.
5. **Never commit it.** The newest shard changes with every capture and the repository already takes
   two hundred capture commits a day into a 1.4 GB pack. The artifact has short retention; a member
   URL carries its artifact id, so it is immutable and the browser re-downloads exactly the shards a
   new build changed.

**What it changed for a reader.** All Alerts on Today reads one shard (about a megabyte gzipped,
125 KB at dawn) instead of the news head, the archives and the exchange captures; AI Alerts reads
thirty-odd small shards (7.7 MB gzipped in all, 74 KB for today's) and ranks from 55,000 events
instead of 200,000 — and neither classifies a single row. The notification watcher still polls the
market-news head from boot on every page; that is its own poll, not the pool's.

### Data sources

The header "Sources" modal is generated from `js/ui/sources.js`. **Adding a data source means
updating three things together**: the contract in `docs/DATA-CONTRACTS.md`, the loader in
`js/app.js`, and the entry in `sources.js` (including its honest `status`: `live` / `mock` /
`pending`).

**No figure in that registry may be typed by hand.** It is `sourceGroups()` — a function, called
when the modal opens — precisely so every count is read from the same module the tab reads. It
used to be a const array describing each feed with the numbers that were true the day the sentence
was written: *"1,319 companies in the current pull"*, *"877 in the current pull"*, *"142 companies
from the family office statement"*. Those are measurements with a date on them, printed as though
they were properties of the feed, and they read exactly like the live figures beside them — which
is what makes a stale number worse than no number.

Two rules follow, and the suite asserts both:

1. **Put the figure at the end of a sentence that survives without it.** `clause(n, '…<n>…')`
   drops the whole clause when a count is unknown, and half these feeds legitimately are — the
   Sources modal opens from every screen and most feeds load only when their tab mounts. A
   sentence built *around* a number reads as broken prose the moment it does not arrive.
2. **`num()` returns null, never 0.** A feed that has not loaded and a feed that is genuinely
   empty are different claims — the same rule as everywhere else in this codebase.

The same applies anywhere else prose meets data. The Transaction History financial-year filter had
its options typed out too, so a trade in a later year had no filter to find it; they are derived
from the ledger now.

### The source beacon — `js/ui/source-beacon.js`

The registry above has one reader-facing surface: a small launcher in the **lower-left corner**
that opens a popover listing every source, as one long vertical column, beside a diagram of those
sources converging on a single Sattva square. It exists because the most impressive true fact
about this dashboard is invisible from any one tab — that thirty-odd separate upstreams, on four
different mechanisms, feed eleven screens.

**It is not the header's Sources button coming back.** That button was removed deliberately and
stays removed: the chrome is one passive status pill and a Refresh, and provenance for a NUMBER
belongs beside that number — the owning tab's status label, its drill panel, its export banner.
None of that changed. This asks a different question (what is the whole estate?), in a different
place (out of the reading column entirely), and only for someone who went looking. `verify-ui.mjs`
still asserts the header carries no Sources button and that the status pill opens nothing.

Four rules, and the first two are the ones that keep it honest:

1. **No figure in it is typed.** Every count — sources, live feeds, families, tabs, the per-status
   legend — comes from `sourceGroups()`, called on each open and never hoisted. Same rule, same
   reason, as the registry itself.
2. **Green is a claim, so it is worded as a count.** The pill reads *"<n> live feeds"*, which is a
   statement about how many sources are WIRED to a self-refreshing feed — exactly what
   `status: 'live'` means in the registry, and a property of the plumbing. It is never a bare
   *Live*, which would read as *confirmed seconds ago* about data nobody checked. The freshness
   claim is separate, dated, and comes from `live.getLastDataTick()`; before any poller has ticked
   it says which committed captures it painted from rather than borrowing the page-load time.
   **Only live rows are green and only live rows go unlabelled** — mock, manual, on-demand and
   not-built each carry their word, because those are the four a reader must not mistake.
3. **The diagram may not invent a number either.** There is one wire per source GROUP, carrying
   that group's own icon, so the picture cannot drift from the registry; hovering a family in the
   list lights its wire and dims the rest, which is what makes the diagram answer a question
   rather than decorate one.
4. **It is a popover, not an overlay, and it animates only while open.** No backdrop, the page
   stays live behind it, so `trapFocus()` — which asserts `aria-modal="true"` — would describe
   something this is not; Escape, an outside click and focus restoration are implemented directly.
   z-30 puts it under every overlay, as the alert stack is. The panel's markup is torn down on
   close so the wires and the ~30 status dots cost nothing dismissed, every animation is
   transform/opacity, and `prefers-reduced-motion` stops the CSS ones — the SVG motes are SMIL,
   which CSS cannot reach, so those are dropped in JS instead.

Its styles are `.beacon-*` in `public/index.html`, not Tailwind utilities: it is one self-contained
component with a diagram in it, and the animations belong beside the geometry they animate. That
also means changing it needs no `tailwind.css` regeneration.

### X/Twitter is a SOURCE in the News feed, not a feature beside it

The whole of it: a reader keeps a list of X accounts, and their posts appear in the existing News
list marked *Twitter / X*. `js/data/twitter-news.js` converts each post into the article shape
`market-news.js` already produces, and the Universe half of the News tab merges the two arrays —
one list, one sort, one search, one export, **one card renderer with a single branch on
`kind === 'twitter'`**. With no accounts monitored, nothing about that tab differs from before.

**Do not build a parallel news system for it, and do not give it a tab.** The moment posts need
their own list, their own filter architecture or their own refresh control, the integration has
been lost. `docs/DATA-CONTRACTS.md` has the shapes; the rules that matter here:

1. **Nothing is scored, ranked, summarised, sentiment-tagged or mapped to a company.** A post is
   somebody's own words, reproduced. `title` is the post's text unedited — a tweet has no headline
   and writing one would put this dashboard's words on somebody's post. `line-clamp` shortens what
   is DRAWN; search and export see every word.
2. **`Adding…`, `Active` and `Account not found` are three different claims, and the second may
   never stand in for the first.** The committed `twitter-handles.json` is what the collector
   reads; a reader's edits are a device-local overlay over it. So an account this browser monitors
   is `adding` until a collection run's own capture names it — the same distinction as a cached
   paint that has not been confirmed. `Account not found` comes from the capture's `failed[]`, and
   is the collector's answer rather than a guess made in the browser. **A dispatch that fails
   because this deployment has no Worker or no token is never reported as the handle's failure**:
   that is a fact about the deployment, and turning it into "account not found" would send the
   reader to check a handle that was perfectly good.
   **Nor is being in the committed file evidence the account was read.** The collector writes a
   dispatched handle to the list BEFORE it tries to read it, so a run that added one and then
   could not sign in leaves it committed and unread — `collected` (does any capture exist at all)
   is what separates `Active` from `Adding…`, not membership of the file.
   **AND A SIGN-IN FAILURE IS NEVER SPENT ON A HANDLE.** Measured on this repository's own runner:
   X's Cloudflare answered the login with *403 — Sorry, you have been blocked. You are unable to
   access x.com*, twscrape logged *No active accounts*, and `user_by_login` then returned None for
   every handle — which the walk wrote into the capture as *account not found* against a perfectly
   good account, and committed. An outage reported as an absence, about somebody else's account.
   `active_accounts()` now stops the run before the walk when nothing signed in, and the suite
   asserts the browser half. **X sign-in from a CI runner is the hard part and is not a bug here**:
   datacentre address ranges are challenged where a home connection is not, and twscrape takes a
   proxy for exactly that.
3. **Deduplication is by the tweet id and `id` is namespaced `tw:<id>`.** The capture is capped, so
   a new post pushes the oldest off the end and the LENGTH DOES NOT MOVE — "did anything arrive" is
   answered by comparing id sets, never by counting. Same rule, same trap, as the news Fetch button.
4. **Posts carry no ticker, so they are not filtered by one** — Universe scope only, exactly as
   market-wide news is, and for the same reason.
5. **The handle rule is X's own — 1–15 of `[A-Za-z0-9_]` — and it is enforced in three places that
   may not disagree**: `js/core/twitter-handles.js`, `worker/index.js` (the value reaches a
   `workflow_dispatch` input and from there a runner's shell, so it is validated, never trusted)
   and `scripts/scrape-twitter.py`. A link to any other host is refused rather than having its last
   path segment taken as a handle.
6. **A removed account's posts leave the screen at once**, because the browser filters the capture
   by the list monitored right now rather than waiting for the next run to rewrite it.

`scripts/scrape-twitter.py` is **the one Python script in this repository** and the exception is
narrow: the retrieval library asked for (twscrape) is Python, it runs on a GitHub runner only, and
nothing in `public/`, the Worker or the Node scripts depends on it. What it produces is an ordinary
committed capture, like `scrape-mc-news.mjs` produces. It needs an `X_ACCOUNTS` repository secret;
without one it exits 3, writes nothing and warns rather than failing every half hour.

---

## What "Portfolio" means — `js/data/coverage.js`

**The scope toggle filters by the book, not by the ledger.** `public/data/portfolio-companies.json`
is the family office's listed direct-equity book — 142 companies, names and sectors only — **read from
the family's own repository** (`techmuns/Sattva-Family`, `src/data/sattvaData.ts`) by
`scripts/sync-family-book.mjs`, one line per equity ISIN, and resolved to NSE symbols by
`scripts/resolve-portfolio-companies.mjs`. It used to be a list of names typed into the resolver;
a second copy of a book that lives somewhere else can only drift, so the sync runs every morning and
on a `repository_dispatch` from that repository (`.github/workflows/family-book-sync.yml`), and
**the identity of a line is its ISIN** — every hand-checked table in the resolver is keyed by it,
because the custodian's names are cut at twenty characters and spelt differently across the family's
seventeen entities. `coverage.js` primes it at bootstrap and
exposes `holdings() / tracked() / uncovered() / has(ticker) / meta() / coverageNote()`. **Every
`forScope()` in every research tab reads it, and it is the ONLY portfolio input this dashboard
has.**

**It carries names and sectors, and it must never be widened.** The statement gave names only —
value and weight were explicitly out of scope — so a quantity, a cost or a valuation added to this
file would be invented. There used to be a second file, `portfolio.json`, an illustrative ledger
behind a Portfolio Analytics workspace; both are deleted. See *Portfolio means a list of names*
below and the table in `docs/DATA-CONTRACTS.md`.

The pencil beside the header scope toggle edits a **device-local overlay**, not either committed
file. Portfolio and Universe additions/exclusions live in `sattva:scope-lists:v1`; Watchlist edits
the same `sattva:watchlist` store as table stars. Search is a same-origin call through
`/api/stock-search`, and only the Worker reads `MUNS_TOKEN`. A Portfolio edit changes research
filters and denominators only; it must never create a ledger position, quantity or cost.

Three rules:

1. **A line with no ticker is still a holding.** Nineteen of the 142 have no NSE symbol: five
   unlisted private companies, the four Vedanta demerger entities, two warrant lines, five BSE-only
   companies and three whose symbol could not be found. They stay in the file with a `reason` and
   surface as *held but not covered*. Dropping them would silently redefine "Portfolio" as *"the
   123 we happen to have a feed for"* — the same class of error as rendering a missing value as
   zero.
2. **Always print the denominator.** `scopeSummary({ scope, count, noun, book })` renders
   *"Portfolio · 96 of 142 reported"*, and `coverageNote()` writes the long form. Ninety-six rows
   look complete until you know the book is 142, and no feed covers all of it: Breakouts reaches
   **123** — every listed line — Earnings Hub 103, Con-call 77 (plus scheduled), Public Chatter 4.
   Breakouts reaches all of them because it is the one feed whose input we control, and it only
   does since the scrape stopped reading the NSE-500 export alone (see *The universe is the index
   plus the book* in `docs/DATA-CONTRACTS.md`). Where a feed is someone else's index, the gap is
   theirs and the denominator is how the reader can tell.
3. **Resolve by script, never by hand, and let it fail on a collision.** Two book lines resolving to
   one symbol means one is wrong — *Allcargo Global* and *Allcargo Logistics* are `AGL` and
   `ALLCARGO`, and without the guard one would have inherited the other's rows. Names checked by
   hand live in the script's `CONFIRMED` table; not-listed lines live in `NOT_LISTED_EQUITY` so a
   later run cannot "resolve" a private company to a same-named listed one.

---

## Three scopes, not two — `js/data/scope.js` + `js/core/watchlist.js`

**Portfolio · Watchlist · Universe, widest last, and Portfolio is the default.** That order reads
left to right as *mine, watched, everything*. Universe was the default only because it was the
scope that needed no data loaded first, which is not a reason.

`js/data/scope.js` owns the vocabulary — `SCOPES`, `isScope`, `scopeLabel`, `scopeTickers`,
`filterByScope`, `scopeBook` — and `core/state.js` and `core/router.js` import it rather than
repeating the string pair. **A fourth scope is a change in that one file.**

### `scopeTickers()` returns a Set, or `null`, and those are not the same thing

```js
const wanted = scopeTickers(scope, holdings);   // null == "this scope does not narrow"
if (!wanted) return rows;
return rows.filter((r) => r.ticker && wanted.has(r.ticker.toUpperCase()));
```

An **empty Set is a real, correct answer** — nothing is watched yet — and must narrow the feed to
nothing. `null` means the scope does not narrow at all. Collapse the two and an empty watchlist
shows the whole universe: a scope silently meaning its own opposite.

**This is why `scope !== 'portfolio'` is now a bug wherever it appears.** It was the correct
spelling of "everything else" with two scopes and became "the book, or every listed company, but
never the watchlist" with three. Every `forScope()` in `js/data/` and every scope branch in a tab
now goes through `filterByScope`/`scopeTickers` instead, so the question is asked in one place.

### The watchlist is a list of COMPANIES, and ONE list for the whole desk

`sattva:watchlist` holds `{ ticker, name, addedAt, addedBy }`. See *The star marks a COMPANY* above
for what that changed in `scoreTable`, and `docs/DATA-CONTRACTS.md` for the shape and the legacy
prune.

`name` exists so a watched company can be **named** on a feed that does not carry it. Printing the
symbol back where a name belongs would be inventing one — the same class of error as rendering a
missing value as zero.

**IT IS NO LONGER A LIST PER BROWSER, AND THAT LOCAL ARRAY IS NOW A MIRROR.** It was `localStorage`
and nothing else, so two people at one desk kept two different watchlists and neither could see the
other's; the same person on a phone saw a third. Every device held a partial answer and none of them
said so. The shared list lives on the Worker (`GET`/`POST /api/watchlist`, `worker/watchlist-store.mjs`)
and `core/watchlist.js` keeps a copy of it, because every scope filter here asks "is this ticker
watched?" *during a render* and cannot await a network read to decide whether a row is in scope.

Four rules hold that up, and each is a rule this codebase already had:

1. **An edit is sent as what it WAS, not as the list it produced.** A whole-array PUT silently
   deletes: a tab that loaded the list an hour ago and stars one company would write its stale array
   over everything anyone else added since, and nothing would report the loss. The outbox holds
   intents and the server applies them to whatever the list is now.
2. **A failed read is never an empty list.** `adopt()` runs only on a response that carried
   companies. A 503, an aborted fetch and a static origin with no Worker all leave the list alone —
   and a **404 is not a fault**, because serving this dashboard as static files is supported and is
   how `verify-ui.mjs` runs it.
3. **`meta().origin` is derived, never assigned** — `live` only once a read in THIS session vouched
   for what is painted, `store` for bytes kept from an earlier visit, `pending` while the reader's
   own edit has not been accepted. One "connected" over all three is wrong two thirds of the time.
4. **The optimistic re-application covers clicks, not guesses.** The outbox is replayed over each
   snapshot so a reader never watches their own star being undone — but only `add` and `remove`. A
   `seed` is this device guessing that a company it still holds locally belongs on the shared list,
   and the server refuses one over any row it already holds, watched **or removed**. Painting a seed
   before it was accepted put a company somebody had deliberately dropped back on screen for a whole
   cycle, which is a stale device quietly undoing a deliberate edit.

### AN ADDITION CARRIES THE NAME OF WHOEVER MADE IT — `js/ui/watchlist-attribution.js`

A shared list creates a question a private one never had: **who put this here?** So an addition asks,
and `watchlistIntent()` refuses an unattributed `add` — enforced in the contract rather than in the
UI, where a second entry point could quietly skip it.

- **Removing does not ask**, and that asymmetry is deliberate. Unstarring is the undo for a mis-click
  and has to stay one click, so the contract permits an unattributed removal rather than inventing a
  name for it. The device's own name still rides along when there is one.
- **Every add after the first is a selection.** The roster is shared, so a new phone opens with the
  desk's names in the dropdown instead of an empty box that invites a second spelling of a name
  already on the list. `personKey()` folds case and spacing; the display name is the latest spelling
  that person typed.
- **A device nobody has identified themselves on preselects NOBODY.** Falling back to the top of the
  roster looks helpful and is the one genuinely damaging default available: the top is whoever added
  most recently *anywhere on the desk*, so a colleague on a new phone pressing Enter would file their
  add under that person's name — one person's name on another's work, invisible once it happened.
- **`addedBy: null` means nothing ever recorded who**, which is a different claim from "nobody" and
  is never printed as a name. `attributionLabel()` renders it *"Added before names were recorded"*.
  Companies carried across from a device's pre-shared local list are exactly this case: crediting
  whoever happens to be at the keyboard would be inventing an attribution.

### Two denominators that are not the same claim

Both scopes print one, per the rule above: ninety-six rows look complete until you know the list is
a hundred and forty-two. But they mean different things and `scopeSummary` words them differently:

- **the book's gap is partly permanent** — nineteen lines carry no NSE symbol, so *no feed here can
  ever show them*;
- **a watchlist entry came FROM a feed**, so its gap is only ever *this particular feed does not
  carry it*, which is a smaller and more temporary claim.

### Two feeds where the scope means something else, and they are left alone deliberately

**Two feeds carry rows with no company on them at all**, and those rows are not filtered by one:
Public Chatter's unresolved half, and market-wide news. Filtering rows that have no ticker BY
ticker would report *"your companies are not in the news"* when the truth is that nothing on those
rows says whose they are. Both keep the section whole and say why.

### Every "nothing matched" sentence is built from `scopePossessive()`

`'your holdings'` / `'your watchlist companies'` / `null` for Universe. The failure this closes is
a message that still reads *"None of your holdings has reported"* to a reader looking at their
watchlist — a sentence quietly about a different list, on a page that is otherwise correct.

### An empty watchlist is answered by the SHELL, once, for every tab except Ask Research

`watchlistEmptyPanel()` says there are zero watchlist companies and offers **Add companies to
watchlist**. The shell wires that action to the same Watchlist editor as the header pencil, without
changing the current tab or scope. The panel lives in the shell rather than in nine tabs because an
empty scope is a property of the scope, not of any tab — and because a table reading *"no results
match your filters"* over a list nobody has added to sends the reader hunting for a filter to clear.

Ask Research declares `meta.allowEmptyScope` because its catalog, per-source status and zero-row
coverage remain useful even when the list is empty. Keep that exception explicit on the module;
do not turn it into a shell-wide weakening of the empty-state rule.

**The teardown is decided against what will actually be mounted, not against the tab the route
names.** Getting that wrong was invisible until two navigations later: landing on an alerts tab with
an empty watchlist took the short-circuit branch, so `currentTabModule !== tabModule` was false and
nothing was destroyed. The module's subscriptions stayed live, its in-flight collect finished, and
it painted its own table into `contentHost` — which by then belonged to Breakouts. **Nothing threw
and no state was wrong**; the reader simply saw one tab's chrome over another tab's rows. The same
lifecycle failure the module contract at the top of this file is about, from the one direction the
contract does not cover: a tab the shell decided not to mount.

---

## AI Alerts — the explainable priority layer

`js/data/ai-alerts.js` reads `daily-alerts.js` once in retained-history mode, then groups the last
seven Indian dates by ticker. It adds no source and generates no fact. The ranking is deliberately
deterministic: importance, source materiality, recency, explicit direction, real Portfolio
membership, independent-feed corroboration, repeated material events, directional conflict and a
small sector-cluster adjustment that requires high-importance negative evidence. Stale, incomplete
and unread feeds lose points. Every contribution is retained in `scoreBreakdown` for deterministic
verification, but the card does not render scores or their arithmetic. The reader gets the evidence
and next action without ranking implementation detail.

### TIME TO INSIGHT IS THE PRODUCT'S ONLY JOB — the card's reading layer

Everything above decides WHAT to surface. `plainInsight()`, `plainHeadline()` and
`topEvidence()` decide how fast a human can take it in, and that is a separate concern with its own
failure mode: a card can be perfectly honest and still take twenty seconds to read, at which point a
page whose whole promise is *here is what needs you this morning* has failed at the only thing it
does.

**The measured problem was repetition and register.** The card printed the leading pattern's full
sentence as its insight AND again, verbatim, inside a *"Signals lining up"* panel below it, in the
feeds' own technical wording — *"Volume 4.4x its 20-day average at the 2026-09-02 close, and a
tracked investor's latest book shows selling — President Of India: reduced by 2.00pp."* One finding,
said twice, in a vocabulary a reader has to decode, above three evidence rows carrying long
timestamps, direction pills, importance pills and each rule's own reason sentence.

What replaces it is: **one claim — what the strongest event on the card actually says — and four
dated evidence rows.** Six rules hold it up, and every one of them is a rule this codebase already
had:

1. **No new fact, and no new number.** Every phrase rewords an event already on the card; every
   figure is read from a field the collector wrote — `volumeX`, `movePct`, `deltaPp`, `action`,
   `investor`, `tradeValue`, `tradePct`, `tradeShares`, `tradeCategory`, `resultBasis` and the
   filed `netProfit`/`revenue` metrics, added to the events in `daily-alerts.js` for exactly this —
   never regexed back out of a sentence. A reworded headline must not silently become a missing
   number.
2. **Co-occurrence stays co-occurrence.** A card naming two feeds names two measurements inside one
   week. Nothing here says *"sold into the tape"*, which reads as one causing the other and would be
   the invented-trade-date error the confluence rules already forbid, one layer up.
3. **Plain is not vague.** Shortening the register may never cost the reader a specific: the
   investor's name, the size of a disclosure and the basis of a growth figure all stay on the card.
4. **Only rewrite sentences this dashboard wrote.** `plainHeadline()` turns our own *"Volume 2.0x
   its 20-day average at the 2026-09-02 close"* into *"Traded 2.0x its normal volume"*, and leaves a
   publisher's headline and a con-call title untouched. Putting our phrasing on a company's own
   statement is the error the filings rules exist to prevent. Completing one of **our** lines is not
   that: *"ACTIV PINE LLP — Sell"* becomes *"ACTIV PINE LLP — Sell · ₹49.2 crore block deal"* and
   *"YOY quarterly result filed"* becomes *"Result filed (YOY) · net profit +95.0%, revenue +55.0%"*,
   because that figure is the specific a reader opens the card for and it used to sit only in the
   tooltip.
5. **A sentence may not be more specific than its evidence.** A participation reading is *"Traded
   2.0x its normal volume"* and never *"the price moved"* — that read over a card whose only tape
   event was 2.0x volume on a barely-changed close.
6. **Tone is a claim, so a volume reading carries none.** The technicals feed states in its own
   words that volume is participation and the tape does not say whether it was buying or selling.
   Colouring `4.4x` rose because it is large would be this dashboard asserting a direction its own
   feed refuses to assert — a worse error than a dull cell, and the reason a participation row's
   direction dot stays grey. Day moves and book changes ARE directional and are toned.

**AND THEN THE SENTENCE ITSELF WAS THE PROBLEM, WHICH IS THE WORSE KIND, BECAUSE THE CARD LOOKED
FINISHED (19 September 2026).** It led with the PATTERN and appended the figures behind it, so what
a reader got was the SHAPE of the evidence and never the event: *"Heavy trading, and a big holder
has been buying — 2.0x its normal volume, Vanguard Fund up 1.01pp"*, on a morning whose strongest
filing for that company was its own. Three faults in one line, and the first is the one this file
keeps having to un-write:

- **The pattern name was already a chip directly beneath it** — *Buying*, *News behind it* — so the
  sentence spent its whole length restating a label the eye had already indexed. The same
  duplication the *"Signals lining up"* panel was deleted for, arrived at from the other side.
- **The figures came from `technicals` and `investors` ONLY**, because those were the two feeds a
  phrase had been written for. A filing, a result, a story and an insider disclosure could never
  appear in the sentence at all. Measured on the shipped capture: the card for the company whose
  own filing that day was *"Biocon Secures 10-Year Supply Contract for Pertuzumab in Brazil"* said
  *"An insider and a big holder moved the same way"*, and the contract appeared nowhere in it.
- **With no pattern it fell back to our own arithmetic** — *"Sources disagree — 8 good, 6 bad"* —
  or to filler: *"That is the strongest recent risk here."* Neither is a thing that happened.

So the sentence is now **one claim and nothing else**: `leadEvent()` takes the strongest event on
the card and `plainHeadline()` states it. The chip below carries the correlation, the rows below
that carry the breadth, the count of them is in the list's own header, and nothing is said twice. A
disagreement between sources is still stated, because it changes what the reader does next — but as
the action (*"Sources disagree — check both directions below."*) rather than as a tally of ours.

**A THIRD OF THE LEADING FILINGS NAMED A FILING TYPE AND NO EVENT, WHICH IS WHY `filingClaim()`
EXISTS.** *"Press Release"* over a ten-year supply contract was not a ranking failure — the ranking
had the right record — it was the record's own subject naming the envelope instead of the letter.
Measured on the retained NSE window: **1,995 of 15,506 rows** carry such a subject (1,025 *General
Updates*, 707 *Updates*, 251 *Press Release*), and **1,911 of those 1,995** carry a description that
says what the filing actually is. BSE's side of it is the pointer subjects — *PFA*, *Please refer
the enclosed file.*, *As per attachment*. So a filing's claim is chosen, in this order, and nothing
in it is reworded:

1. **its own subject, wherever that names an event** — the shortest true answer, and theirs;
2. **the source's own description**, where the subject is only a type and the description says
   something the subject does not. NSE repeats the subject as the description on some rows and sends
   `''.` on others, so *"General Updates: General Updates"* is refused as an improvement on either;
3. **the exchange's own sub-category** as the floor — *"Award of Order / Receipt of Order"*,
   *"Resignation of Director"*, *"Credit Rating"*. BSE publish one and NSE do not, which is why it
   is the floor and not the first look.

Four things about it are load-bearing, and each was a measured mistake first:

- **Selecting is not editing.** Where NSE's description quotes the company's own title for the
  filing (*"…titled \"X\""*), that quotation IS the claim. Choosing which of their sentences to
  print is not writing one.
- **A mechanical lead-in is removed and what follows it is not.** *"<Company> has informed the
  Exchange about/regarding"* is exchange-generated — **9,622 of 15,506** retained rows carry it —
  and *"The Exchange has received"* is its BSE mirror. One of them spent **71 of 150 characters** on
  a company name the card already prints as its heading and clipped away the withdrawal it was
  announcing. A clause the strip exposes opens as a sentence; a word that capitalises itself, like
  *iPhone*, is left alone, because recapitalising a brand would be this dashboard editing a name.
- **A pointer pattern is bounded to pointer words.** Written as `please\s+(?:refer|find)\b.*` it
  swallowed a subject that says something — *"Please find enclosed herewith the disclosure
  pertaining to incorporation of two Wholly-Owned Subsidiaries"* — and the card replaced the whole
  event with BSE's one-word sub-category, *Acquisition*. Every word after *"please find"* has to be
  a pointer word for the subject to qualify.
- **Every segment has to be a type word.** *"Press Release / Media Release"* is BSE's own
  sub-category for a press release and an exact-match list of single words let it straight through.
  A subject with one real segment (*"Record Date / Book Closure"*) still names an event and is kept.

**A CLIP IS NOT A PARAPHRASE, AND IT SAYS SO.** A statement longer than `CLAIM_MAX` (150) is cut on
a word boundary with an ellipsis, and the untouched wording — with the feed that published it — is
on the sentence's own `title`, exactly as every evidence row already carries its source's own words.
A claim a reader cannot get back to in full is the one version of this that would be worse than the
subject it replaced.

**A LEAD WHOSE CLAIM IS STILL ONLY A TYPE WORD IS SKIPPED, AND ITS ROW IS KEPT.** NSE repeat the
subject as the description on some rows and publish no sub-category, so *"General Updates"* can
survive all three steps above; the card then leads with the next fact it holds. `leadEvent()`
chooses which of the card's facts leads the sentence and removes nothing: the skipped event keeps
its evidence row, and the ranking is untouched — a lower-scoring event leading the sentence does not
promote it.

**`Number(null)` IS 0 AND 0 IS FINITE**, which turned a comparison the source never carried into
*"net profit −0.0%"* — a measurement invented out of an absence, the one thing every rule in this
file exists to prevent. The fixture caught it before it shipped, which is the argument for asserting
these branches on fixtures rather than on today's capture: a sign-flip result, a pointer subject and
a block deal with a rupee value are properties of the day, not of the rule.

Two shapes follow from the same reasoning and are asserted:

- **THE SENTENCE NO LONGER CARRIES A SECOND FACT, AND THAT CLOSED A SHAPE RATHER THAN DROPPING
  ONE.** When it appended two figures they had to arrive in the order it named them: every plain
  pattern sentence put the tape first while the events are in SCORE order, so a fund book
  outranking a volume row produced *"…has been selling — Cohesion MK Best Ideas is off the
  register, 2.0x its normal volume"* — both facts true, read backwards against the clause they
  belong to, costing a second pass over a card built to save one. `READ_ORDER` and `factPhrases`
  fixed that sequence and are both deleted with the clause they ordered: one claim has no order to
  get wrong, and the second fact is the second evidence row, which carries its own source and date.
- **Four evidence rows mean four DIFFERENT sources where the card has them.** Taking the top rows
  by score alone put three rows of one feed on a card announcing four sources — *"Cohesion MK Best
  Ideas: no longer disclosed"*, *"Life Insurance Corporation: no longer disclosed"*, *"Vanguard
  Fund: no longer disclosed"*. Every row was true and the card still showed a quarter of what it
  held, three times, while the reader's actual next question — *what do the OTHER sources say?* — is
  the one thing three identical lines cannot answer.

  So `topEvidence()` hands out slots in **ROUNDS**: the strongest event from every source, then the
  second from every source, and so on, stopping at **`MAX_PER_SOURCE` (3)** from any one of them.
  Two sources share four rows two and two rather than three and one, and a card with ONE source
  shows three rows rather than filling every slot from it. `byNewestFirst` in the tab then decides
  the order they are READ in, because the header above them says *newest first* and that is a claim
  about the list.

  **IT COUNTS SOURCES THE WAY THE REST OF THE CARD DOES — `feedFamily`, not `event.feed`.** Keyed
  on the feed id it spent one slot on `announcements` and another on `nse-filings`, which are one
  source for corroboration (`feedCount`), one word on the row (`FEED_TAG`) and one family in the
  dedupe. Measured on Sky Gold's 18 September board meeting: one approval, filed to both exchanges
  under four different subjects — *General Updates*, *Outcome of Board Meeting* and two full
  statements of the same resolution — took all four rows of a card whose own header read *1 source*.
  Every row was a real record and the card still said one thing four times.

  **The cap is a display rule, and it is not a dedupe.** Four filings of one event are four records
  upstream; teaching the collector they are one changes what every reader of that feed sees, which
  is a change to `dedupe()` and not to this card. The footer counts every row the cap left out.

**AND THEN THE STRIP AND THE PARAGRAPH BOTH WENT, AT THE DESK'S REQUEST (19 September 2026).** The
four-figure strip — `Holder Out · Bad signs 5 · Sources 5 · Events 214` — and the per-question
paragraph beneath the sentence were the two blocks a reader crossed to reach the evidence, and both
were restating what the card already said. `cardMetrics()` is deleted, `card.metrics` and
`card.drivers` are no longer assembled, and the card is now the header, the sentence, and one list.

**Every figure the strip carried still has a place, and that is the rule rather than the removal.**
The leading fact was already the subject of the sentence (*"Abu Dhabi Investment Authority is off
the register"* over a cell reading `Holder Out`); the direction split is the dot on each row, which
says it per row with the row attached; `Sources` moved into the list's own header, where it
describes the list rather than sitting in a cell of its own; and `Events` stays in the footer as
*"211 more events →"*, where it is a door rather than a number. **A count that becomes unreachable
is a different change from a count that moves**, and only the second one happened here.

**Which left the row as the whole card, so the row carries the reading too** — see the section
below. One consequence worth stating: the fourth row is only affordable because those two blocks
went, and `EVIDENCE_ROWS` in the tab is where that trade is recorded.

**`cardBadge()` names the action, not the band.** A directional disagreement reads `Reconcile`
rather than `Must see`, because that is what changes the reader's next move; the band itself stays
as `data-priority` and in the filter chips. And the pattern block is now a row of CHIPS naming every
pattern, not a panel restating their sentences — it still sits above the evidence, because the
finding is read before its workings, and it still prints no score.

### THE TWO BULLETS AND THE TRIGGER CHIPS ARE RETIRED — the card is Sattva's (23 September 2026)

From 17 to 23 September every Glow card carried two bullets — *What happened* and *Earnings
assumption, valuation or thesis?* — the four-figure strip, and a **Could change · Earnings ·
Valuation · Thesis** chip group above the cards (`impactOf()` / `impactLine()`). Sattva's desk
removed the same paragraph and strip on 19 September (*"that the customer knows already"*), and on
23 September the owner asked for the two dashboards' cards to look the same. So Glow's card is now
the template's: one sentence, one list of dated rows, and the reading on the row that holds its
record (`driverReadings()` / `driverChipsMarkup()`, from `alert-drivers.js`), plus Glow's own
*KPIs in play* section below. `impactOf`, `impactLine`, `IMPACT_AXES` and the trigger chips are
deleted with the bullet they explained: a filter whose reason is no longer printed on the card
would narrow to cards that cannot say why they are there. **A later sync must not bring either
block back**, and the owner's desk brief behind them now reads off the row chips and the KPI line.

**Superseded the same evening by the customer's own request (23 September 2026):** every alert reads
as TWO bullets again — **What happened** (the lead development's LINE 1, e.g. *"Secures ₹2,600 Cr
redevelopment project in Goregaon"*) and **So what? · AI reading** (the likely earnings or valuation
implication). The retired blocks stay retired: the topic paragraph, the figure strip and the trigger
chips do not come back. The new second bullet is a different thing — an AI line under its own
contract, below — and a template sync must preserve it (see `docs/GLOW-TEMPLATE-SYNC.md`).

**Superseded on 28 September 2026:** the user now wants **Headline** plus an optional factual
**AI summary**, selected by document type, and no summary for news. See the current contract below.

### ONE DEVELOPMENT, ONE ITEM — `js/data/alert-developments.js`

The customer's reading of Puravankara (September 2026): one ₹2,600 crore redevelopment win reached
the desk as its BSE announcement, the NSE copies and a stream of publisher write-ups — seven or eight
items — and the card led with a write-up, so a corporate announcement read as generic news. Measured
on the shipped captures for its Greater Noida deal five days later: one press release, two exchange
copies and thirty reports, every one a separate All Alerts row. **Aggressive dedupe is the ask: one
event, one item, whoever reports it.** Both surfaces fold through this one module:

1. **Nothing is dropped.** Folding is presentation. Every member stays in the report, the pool, the
   search text and the export (listed with source, time and link); feed chips count what each source
   holds; `topEvidence`'s footer counts developments, never hides one.
2. **The company's own statement leads.** Where a filing is among the members it is the lead: the
   item is labelled **Corporate announcement**, names the exchanges, and opens the filing — never a
   publisher's account of it. BSE before NSE; the richer statement first.
3. **Different developments stay apart.** One company only; related-entity and reviewed-unrelated
   reports never fold; an uncertain search match may JOIN but never OPEN a development; a denial,
   cancellation or clarification never joins what it answers; disagreeing rupee figures stay separate; a second filing folds only as an exchange copy; reports are matched against what the
   development is ABOUT (its first row and its filings), so one broad story cannot chain two. The
   loose copy rules (NSE's category form, the other exchange's twin sharing event facts) need the source's
   own TIME on both rows and both exchanges NAMED — two day-only rows are "the same noon" only by our
   reading, and a row naming no exchange is no exchange's twin.
4. **Only compact fields are read**, so an AI-pool event (no source record) folds exactly as the full
   one; `verify-alert-developments.mjs` asserts it.

**28 September 2026 — announcement-first coverage:** AI Alerts keeps all filing and publisher
records before the development fold: equal generic subjects or headlines cannot delete a source.
`alert-event-facts.js` reads event kind/stage, normalized order amounts, explicit named customers,
projects/places and periods; conflicting facts keep events separate. A near-in-time order award can
match a differently worded letter of acceptance without equal headlines. Missing detail stays
unknown, so incomplete descriptions can remain separate. Every member must be compatible; a
broad article cannot bridge contradictory reports. The same rules serve All Alerts.
AI cards expose coverage as inline numbered source links (1, 2, 3) beside each headline and
evidence claim. The filing leads; each distinct destination appears once, with original
publisher/date/headline on hover and in accessible names. Duplicate capture routes share a number.
Links open their source directly; there is no expandable exchange-copy box. Refresh preserves
focus on the same source URL even when a newly arrived report changes the numbering.
A corrected filing description changes its archive identity even if its generic subject is unchanged.
`verify-announcement-sources-ui.mjs` checks this path; `verify-alert-developments.mjs` checks matching.

On the AI card: the counts behind the score read developments (thirty write-ups are one
high-importance event), evidence rows go one per development, the card's date is its newest material
development's LEAD (a late write-up does not make last week's win today's news), and the archive
identity is one per development — a further report of an archived development never revives the card;
a new development, a corrected headline or the company's filing arriving after the news does. In All
Alerts: one Till Today row per development — a filing row reads as its own shortest sufficient
statement (the company name kept; the raw subject in the title and the export), any other row as the
source's headline — with *Also · 1 exchange copy · 30 news reports* listing the members in its title,
and member-aware Date range / relationship filters and search. LINE 1 for a filing is SELECTED, never
reworded: the shortest of the lead's own texts that names four things, keeps half of what the richest
names and every rupee amount, *Intimation of* dropped (`shortStatement`). A report that joins a
development already on screen is not an arrival: no NEW badge and no announcement, only the row's
*Also* count moves; the company's own filing arriving after the news of it is a new row, because the
row is keyed by its lead. Each company's fold is kept while its rows are unchanged, so a live update
re-folds only the companies it touched (the full 263k-event history: ~3s once, ~0.3s per update). **A large stream folds in slices**
(`foldAlertRowsInSlices`, past 2,500 rows), and what the table shows while a fold is in flight
depends on why it is folding:

- **A background update over a view whose folded rows are on screen** (`settledView`) is held: the
  WHOLE view (rows, source chips and counts) stays as it was until the fold lands, then the new one
  paints whole. The race this closes was chips announcing a settled read over rows that did not yet
  hold it.
- **A change the reader made is never held** (`renderedView`: source ticks, horizon, day, scope,
  period). The control shows their choice at once and the table its loading rows until the fold
  lands, because a chip that ignores a click reads as broken.
- **A view's first rows are never held by its fold.** Until one fold of the view has landed, rows
  show unfolded as they arrive (`showingProvisional`: no "So what?" is requested for them) and fold
  in place when it does. A company's complete history is re-published as each source settles. Each
  publication restarted a cold fold, and the rows a "See all" link opens reached the screen 6.3
  seconds after they had arrived.

**A new array of the same rows is the same fold** (`sameRowSequence`): the newest completed fold
answers it, and a fold in flight for the same rows is left to finish rather than restarted.

**The fold is bounded, and the bounds are the performance contract.** Per-row readings are lazy
(`Reading`: text, tokens, claim and copy keys on first use); a filing never walks other filings'
word lists (it can join them only as a copy, found by document and time); a common word offers its
newest `CANDIDATES_PER_TOKEN` (16) developments; the best candidate is chosen without sorting; a
company's developments are reused between rankings while its rows are unchanged. Measured: the
100,005-filing AI Alerts stress fixture went 5.0s → 10.8s on the first draft and back to ~6s with
these; a real Universe history (263k events) folds in ~1.3s warm, a day in ~30ms.

### OPTIONAL AI SUMMARY — document-aware, factual and never requested for news (28 September 2026)

The latest user request supersedes the earlier two-bullet investment-implication contract: show a
**Headline** with an optional short **AI summary**. News has no summary and makes no model request.
Use only substantive filing types (results, orders, ratings, corporate actions, capital, deals,
management and regulatory changes), and only when captured detail adds information beyond the
headline. Routine, unclassified and headline-only records remain visible without the second row.
`summaryTypeOf` and `hasSummaryDetail` in `alert-notes-shared.js` gate both browser and Worker.
Generic press releases and meeting labels require explicitly substantive captured text.

The model summarises available source text in one or two simple factual sentences (220 characters),
guided by document type. It must not infer earnings, valuation, financial effects or unstated facts.
No linked document is fetched and no current fiscal-year labels are added. Preserve proposed,
approved and completed status and the different kinds of dates. A stated dividend recommendation
is a corporate-action fact, not investment advice. The linked source remains available.

The UI and exports say **AI summary**, with an available-text disclosure. If the model explicitly
returns `note: null`, or merely repeats the headline, the saved `not-needed` receipt becomes a
`skipped` client state: no blank section, unavailable warning or repeated request. Genuine failures
keep their named unavailable state. News, trades, holdings, chatter and social records never request
summaries. Both alert surfaces use the same lead and share the same content key.

The fixed object stays `alert-notes:v1`; old notes and receipts are preserved. Factual summaries use
prompt version `alert-summary:v1`, because old earnings/valuation implications cannot be relabelled
as summaries. Only model-visible source fields form the key; sector changes, related news and
refresh dates do not. Preserve permanent successful-note retention, in-flight sharing, batch dedupe,
the shared 1,200-attempt daily cap, pre-provider durable receipts and the three-attempt transient
failure ceiling. Rejected, malformed, empty and unnecessary summaries are not automatically bought
again. Genuine source corrections remain eligible; source freshness and retained history stay intact.

Read the API/data contract in `docs/DATA-CONTRACTS.md`. Run `verify-alert-notes.mjs`, the optional
summary cases in `verify-announcement-sources-ui.mjs`, and the returning-session/cache browser test.
No production model request is needed to verify this behavior.

### ARCHIVING IS A PLACE, NOT A DELETION — `js/core/ai-mute.js`

A card can be archived once it has been read. **A control that makes a card disappear with nothing
on screen saying where it went is indistinguishable from having lost it**, so the archive is a
fourth filter chip that always shows its count, every card in it carries `Restore`, and `Restore
all` is one click.

**And a record is tied to the evidence it was given for, not to the company.** A mute that simply
hid a ticker would keep hiding it through tomorrow's filing, tomorrow's block deal and tomorrow's
result — a reader would have silenced a company on Monday's evidence and stopped being told about
Friday's, with nothing saying so. That is the same failure as rendering a missing value as zero: an
absence produced by our own bookkeeping, presented as an absence of events. So the store records
WHICH evidence was dismissed (the card's strongest event id); the card returns by itself the moment
something stronger arrives, and the record lapses after the alert window it refers to.

### EARNINGS ASSUMPTION, VALUATION OR THESIS — what the evidence bears on

The card answered *what happened*. A reader opens it with a second question — **does this change
anything I believed?** — and on this desk that question has exactly three forms: the **earnings
assumption** (what the business earns), the **valuation** (what a share is worth, and how many there
are) and the **thesis** (whether it is still the business that was bought).

`js/data/alert-drivers.js` is the one mapping from the desk's tracked vocabulary onto those three,
and **the card states it on the row that holds the record** — a chip reading *Valuation ·
Shareholder distribution* under the dividend filing it came off, *Thesis · Resignation* under the
resignation filing. `driverReadings()` in the tab asks `driversFromEvent` per event, which is the
UNCAPPED primitive, so a chip can never be missing from a row that earned one.

**The row IS the link to that record**, which is the point rather than a nicety: the bucketing is
this dashboard's reading, so the record behind it has to be one click away, or it is a judgement
with no way to check it. It used to be a paragraph of linked readings under an *"Earnings
assumption, valuation or thesis?"* kicker, with a second anchor of its own to the same destination
the row already opened.

**THE PARAGRAPH WENT AT THE DESK'S REQUEST, AND THE REASON IS WORTH KEEPING (19 September 2026):**
*"that the customer knows already"*. The three questions are the same three on every card, so
naming them in prose above the evidence spent a block of the card telling a reader something they
read yesterday and the day before. The READING is what they did not know, so it moved to the row
and the prose went. Two things had to survive the move, and both are asserted: a chip sits only on
a row whose own record backs it, and a second reading for the same question on one row prints as
**+1** rather than disappearing.

It is a separate file from `news-keywords.js` deliberately. **The keyword list is the desk's; a
taxonomy of what a topic BEARS ON is ours.** Two different claims, two files, as `stockscans-shared`
and `finology-shared` are separate from the tabs that read them.

Six rules, and every one is a rule this codebase already had:

1. **It adds no fact, no number and no score.** Every driver is a topic reading already written onto
   the event by `newsSignal()` or `announcementSignal()`. Nothing here fetches, computes or ranks,
   and `rankReport`'s arithmetic is untouched — the suite asserts a card's score is identical with
   the topics stripped out. It explains a card that was surfaced anyway; it is **not** a second
   materiality gate, which is the pattern this codebase keeps having to un-write.
2. **It is still a TOPIC reading, never a direction.** `news-keywords.js` rule 1 holds one layer up:
   "Lawsuit" is a topic and the company can be the plaintiff. So the sentence says a topic **could
   change** the earnings assumption and may never be strengthened — *"improves earnings"* would be a
   direction this dashboard's own feeds refuse to assert. The suite asserts the wording in both
   directions: the sentence starts *Could change*, and carries no verdict word.
3. **The matched rule travels as a FIELD.** `announcementSignal` now returns `filingRule` beside
   `keywords`, because recovering it from `signalReason` would be regexing a value back out of our
   own prose — the error the card rules name directly — and would empty the map silently the day
   that sentence is reworded.
4. **A feed with no topic supplies no driver.** The tape, the fund books and the insider rows carry
   no topic at all; bucketing a volume ratio would be this dashboard asserting *why* somebody traded.
   `SOURCE_PHRASE` is a map rather than a list of exclusions, so a feed added later is silent by
   default instead of inheriting a phrase that happens to be wrong for it.
5. **Market-wide news and related-entity reports are excluded outright.** Market news carries no
   company — the same reason General Alerts refuses to offer it under a narrowed scope — so filing
   one under a company's valuation would attribute somebody else's story to them. A reviewed
   related-entity report is about a *different* company and the card already says so.
   `brokerage-research` is absent from the mapping for a third reason: an analyst's published view
   is a view OF the company, not an event AT it.
6. **A truncation is COUNTED, and the card no longer speaks for a question it has nothing for.**
   Two readings on one row for one question print as *"Thesis · Resignation +1"*, because a
   truncation nobody can see is the card claiming fewer things bear on the company than its own
   evidence holds. What is gone is the other half of this rule: *"Nothing tracked here bears on the
   thesis"* used to be printed, on the reasoning that a stated negative is how a reader tells a
   fund-book card from a governance one. The desk reads these three questions on every card and
   asked for the prose back, so a question with nothing behind it is now simply not named, and the
   complete per-question accounting is one click down in All Alerts. `driversOf()` still groups and
   counts them and its rules are still asserted — nothing on a card calls it.

Two bucket choices are worth stating because the obvious answer is the wrong one. **`stake-sale` is
valuation, not deals**: a block changing hands does not alter what the business earns, it alters who
owns it and what the float is. **`merger` and `acquisition` are thesis, not earnings**: they plainly
move future earnings too, but the prior question is whether the thing being valued is still the same
thing, and that is the one a reader has to answer first.

### CORRELATION IS THE PRODUCT — the confluence layer

`confluenceOf()` is what answers *"there's a volume breakout and this superstar investor has bought
it"*. Everything else in `ai-alerts.js` ranks a company by its strongest single event and then adds
a flat bonus for having several feeds — real, and **anonymous**: it says *three feeds* and never
says which three or what their combination means. A reader cannot act on an arity.

So a small fixed set of patterns is checked **by name**: accumulation, distribution, insider and
institution agreeing, a move with a story behind it, a result and a reaction, a risk cluster, and a
move nothing explains. Each states which feeds must agree, carries its own points, and **writes its
sentence out of the events it matched** rather than from a template. Where a pattern fires it leads
the card's insight — in the plain wording above — and its name renders as a chip above the evidence,
because the finding should be read before its workings.

Four rules, and every one is a rule this codebase already had:

1. **It adds no fact.** Every clause is quoted from an event already on the card, already linked to
   its own source. A pattern that cannot describe itself out of its evidence does not fire.
2. **Co-occurrence is not causation and the wording may not smuggle it in.** A filed shareholding is
   a **quarterly** disclosure and the trade behind it may be months old, so the accumulation pattern
   says *"a tracked investor's latest book shows buying"* and never *"bought today"*. Getting that
   wrong would be the `deriveMoves` error — inventing a trade date — one layer up.
3. **The legs defer to each feed's OWN published threshold.** Reading direction alone made every one
   of those thresholds a dead letter: measured, four of eight surfaced cards led with *"Life
   Insurance Corporation reduced by 0.62–0.81pp"* — a holder present in nearly every book, moving
   less than the feed's own `INVESTOR_HIGH_PP` bar for mattering. Nothing was wrong with the reading
   and the correlation was still noise. So the predicate asks for `importance === 'high'` rather
   than inventing a second threshold beside a published one.
4. **An absence is a finding, but only where it can be measured.** *A move nothing explains* is the
   most useful thing this layer says, and it may say it **only** when news, announcements and
   earnings were all read and reach the day — "nothing explains it" and "we did not look" are the
   two answers this whole dashboard exists to keep apart. The suite asserts both directions.

**The points are capped** at `CONFLUENCE_MAX`: correlation reorders the list, it does not
manufacture urgency. And **no score is printed**, exactly as nowhere else on the card prints one.

**`VOLUME_X` gave the layer something to correlate WITH.** Before it the technicals feed emitted a
row only for a ±`MOVE_PCT` close, so a volume breakout with a flat close produced nothing at all —
which is precisely the case worth surfacing, volume arriving before the price does. A company at 2x
its own 20-day average volume, or with a confirmed break above its consolidation base, is now its
own event. It is **neutral**, because volume is participation and the tape does not say whether
heavy trading was accumulation or distribution; only a confirmed base break is called positive.
Measured: 40 of 603 companies clear 2x and 16 clear 3x, so it surfaces a readable handful.

**Company news went from `FEED_WEIGHT` 0 to 6, and the arithmetic is the reason.** It was zero
because every story on the feed was neutral and low-importance and nothing separated a fraud
investigation from a namesake's film release; the keyword rule supplies that separation. At 6, a
keyword-matched story on a book company published today scores 30 + 6 + 16 + 12 = **64, exactly
`MIN_SCORE`** — so one story surfaces a company on the day it breaks and falls below the line as it
ages, and anything older needs a second feed to agree with it. News opens the door; it does not
decide what is urgent.

`coverage.js` is the only portfolio input. Do **not** use `portfolio.js` weights or conviction here:
that ledger is explicitly illustrative, and an invented position weight must never decide what a
real reader is told is urgent. Tickerless market-wide news stays in General Alerts; it cannot be
honestly assigned to a company. Single-source neutral news stays below the surfaced threshold.

Cards show the strongest three events first, a templated insight and review action, source links,
and a link to General Alerts with the existing table search seeded for the ticker. `rankReport()` is
pure and exported; test its policy branches with fixtures rather than waiting for today's capture
to happen to contain every case.

### KPIs IN PLAY — which lines of the company's OWN sector model the evidence names (GLOW-OWNED)

The desk's ask (23 September 2026): when something genuinely comes up, say which KPIs it moves for
THAT company, cleanly, with no garbage. `js/data/kpi-impact.js` answers it with a table of TRIGGERS
(order win, order cancelled, order book, capacity, network expansion, launch, USFDA inspection,
regulatory approval, equity raise, buyback, dividend, credit-rating action, plant disruption,
acquisition, divestment, payment default, business update) crossed with the company's KPI GROUP from
the desk's own sector → KPI ontology (`scripts/fixtures/sector-kpi-ontology.yaml` → `sector-kpis.json`,
see `docs/DATA-CONTRACTS.md` → *Sector KPIs*), plus a filed result's measured change and the KPIs a
con-call highlight names through the ontology's own aliases. As requested on 21 October 2026,
AI Alerts cards no longer render the “KPIs in play” heading or chips. Keep the underlying KPI
classification, search, bookmark details and export data. No model call, no request per card,
no score and no alert are added by the KPI layer. The rules below govern its retained data;
`verify-kpi-impact.mjs` checks classification and `verify-kpi-impact-ui.mjs` checks search,
evidence, failure status and the absence of the removed card row.

1. **A KPI is named only from the company's own sector list** (its group's KPIs or the 40 globals).
   The suite walks every (trigger, group) and fails on any other KPI; the engine drops it at run time.
2. **No sector, no line.** An unresolved company, a feed with no topic (tape, fund books, insider,
   chatter), market-wide news, a related-entity report and unconfirmed news name nothing.
3. **The trigger must be the company's own item, and each trap is measured on the captures**: a SEBI
   takeover-regulation disclosure is not an acquisition; a court or tax order is not an order win; a
   broker's stock downgrade is not a credit rating; "commissioning" inside an EPC order and "EIL to
   execute a greenfield refinery" are the CLIENT's plant; a hotel management contract is network, not
   an order; a dividend a board will only "consider" sets no figure; an ESOP allotment is not a raise;
   a fire, accident or explosion names an output KPI only at a production site (an office, warehouse
   or vehicle fire names none); and a capex figure names the Capex KPI alone unless the text says what
   capacity it builds ("digital capex programme" is spend, "capex to add 2 MTPA" is capacity).
4. **Operator KPIs need the operator's asset in the text.** NSE files telecom-equipment makers under
   telecom and BLS (visa services) under travel, so a rule naming ARPU or room keys `requires` the
   asset — plans, rooms, beds, MW, a refinery — or names nothing.
5. **A mention is a mention.** Aliases match only for the company's group, two-to-four-letter acronyms
   only in capitals ("NIM", not "nim"), never the stated generic words (sales, volume, yield, tariff,
   NAV, CFO, MoU), and never a highlight about what was NOT disclosed.
6. **The evidence row retains its own figures.** Removing the KPI chips must not remove a filed
   result's revenue/profit changes or its original source link.
7. **Every KPI stays in the model.** Search, bookmarks and exports read the complete list even
   though cards show no KPI chips. A filed comparison from zero (`from-zero`) remains in the
   model; a comparison the source could not make (`na`) names nothing.
8. **A failed read of the sector file is a state, not an absence — and the file is re-read while the
   page stays open.** `kpiImpact.status()` records idle, loading, ready or failed with the reason; a
   failure is said on the AI Alerts page and in the source registry, which also reads a classification
   older than nine days as a refresh that is due. Every AI Alerts check re-reads the file once the held
   copy is older than `RECHECK_MS` (60s) — a conditional GET, 304 when unmoved — and adopts a changed
   one without a reload; an unchanged payload keeps the same object, so the ranking memo survives. The
   re-read never holds up a paint: the held copy answers at once and the new one lands behind it, so
   the saved view never waits on the network (offline, a request can hang until its own timeout). A
   failed re-read keeps the copy it had and says so (*Saved copy*), never *no ontology*. The file also
   carries the classification's own gaps (`classificationFailed`, `unresolved`): either one makes the
   registry row *Partial coverage* rather than *Connected*, whatever the build time says.
9. **Events carry what the card reads.** The AI pool drops `sourceRecord`, so the earnings event
   carries `resultBasis` and `metrics` (each metric's own label, change and kind) and the con-call
   event `tags`, as fields; nothing is parsed back out of `detail`. The card's sentence reads the same
   `metrics` (`resultFigures`), which is what lets a card ranked from the pool state a filed result's
   figures exactly as the full history does. A pool built before these fields existed simply yields
   fewer chips until its next build.
10. **The takeover regulations' NAME is not a reason to doubt a completed acquisition.** The same
   exception as the materiality rule: *"Completion of acquisition of 51% stake pursuant to SEBI (SAST)
   Regulations"* keeps both its high Acquisition reading and its KPIs, while a promoter's purchase of
   the company's own shares, or the regulations named with no completed acquisition, names none.

Classification: `.github/workflows/sector-kpis-refresh.yml` runs `node scripts/classify-companies.mjs
&& node scripts/build-sector-kpis.mjs` daily, commits to `main`, and then fails naming any listed
holding left without a KPI group, or kept on a classification whose latest re-read failed
(`--check-book`) — a quiet gap would look like evidence that names no KPI. An unchanged day writes nothing but a weekly heartbeat. All 166 listed book companies and the
NSE-500 resolve today (623 exact pairs, 6 REITs by the one stated override); an SME symbol is read
without its `-SM` suffix and a company Screener files under another code is found by an EXACT name
match on Screener's own search. A company outside the book and the NSE-500 carries no row until it
is classified (`CLASSIFY_SCOPE=tracked` adds the ~1,900-name tracked universe).

### INDIRECT THEME EXPOSURE — a story about another company in a market a company sells into (GLOW-OWNED, 28 October 2026)

The desk's ask: Eli Lilly's EU recommendation for an oral GLP-1 pill bears on OneSource, which
makes injectable GLP-1 pens, though the story never names it. `js/data/theme-exposures.js` holds a
reviewed map (theme → actors, stages, segments → each exposed company's segment, role and **the
captured source that states it**). It makes a labelled copy of each qualifying market-wide story
for each exposed company, in the alert assembly beside the discovery mapping and before scope.
Read `docs/THEME-EXPOSURES.md` before changing it. The rules:

- **An exposure needs a cited source.** Gland and Biocon are not mapped for want of one.
- **Only the headline promotes.**
- **A story that names the company is its own news.** It gets no copy.
- **Copies are neutral.** The read-across is a reviewed mechanism ("a potential substitute"),
  never a predicted effect.
- **Indirect is never direct.** `attribution.status: 'theme'` is refused by `newsCanSupportAI` and
  `storyRecord`. A copy cannot corroborate, set direction, keep a card or name a KPI or driver, and
  it is never sent for story grouping.

Only decisive copies join AI cards, folded to one row per theme, day, named company and kind of
development (`themeDevelopmentKey`). One today
on a book company scores exactly `MIN_SCORE`, so it opens a card for that day only. The card leads
with `Indirect (GLP-1): …` under the *Indirect exposure* badge. Compact tags the row *Indirect ·
GLP-1* and lets the company's own evidence lead. All Alerts keeps every labelled copy. The pool's
portfolio slice keeps theme stories for book exposures (`bearsOnBook`). Its signature is
`portfolio-pool-v2` plus `themeSignature()`, so a stale slice is refused. Phase one reads only
market-wide publisher captures. Theme-axis collection and a model cause-and-effect reading are
later phases. `node scripts/verify-theme-exposures.mjs` is the test.

## Ask Research — dashboard evidence, streamed immediately

**Answer layout (6 September 2026):** use one compact toolbar, an on-demand native dialog for
conversation history, and a transcript that fills the remaining viewport. The introduction,
promise cards, permanent history column and duplicate footer are removed at the user's request.
Reading view hides dashboard chrome while keeping the active scope, history, Sources, New and
the composer reachable. The answer column is capped at 56rem with 16px body text. Only the
transcript scrolls; short/mobile frames must keep the composer visible. History retains the
storage and hosted-model disclosure. Connection failures and recovery controls remain visible.

**Current retrieval contract (6 September 2026):** the registry has 21 source
entries, including distinct Telegram, Public Chatter posts, NSE Filings, Corporate
Actions and IPOs. Explicit company research searches retained public records beyond
the displayed scope, while private portfolio-only feeds retain their scope gate.
`query-context.js` supplies a 60-day default priority window and event vocabulary;
older/undated records stay labelled and available. The provider row allowance is
18,000 characters (Worker bound 19,000), separate from full authenticated positions.
Larger combined prompts use the existing hosted route. Source and topic relevance
apply before shared row allocation; literal source previews appear before inference.
See `docs/INTELLIGENCE-RELIABILITY.md` for the investor use case and acceptance tests.
This contract supersedes the historical fourteen-source and 13,000-character details
below. The source registry, source-loading order and truthful sampling rules remain.

`js/research/estate.js` is a runtime registry, not a second copy of the data. Every adapter reads
the same module as its owning tab and always returns a catalog/status entry, even when that source
cannot be read. Row samples are question-ranked and bounded, while coverage, units, periods, as-of
metadata and live/snapshot/mock provenance remain attached. Adding or removing a dashboard source
means changing this registry and the focused Ask Research checks together; a source may fail, but it
may not disappear. Fourteen sources are registered — one per research tab a reader can open, and
never a route outside `#/research/`: the dashboard's own AI Alerts ranking is one of
them, so "which companies have the strongest evidence across tabs" is answered by the same
deterministic model the tab shows rather than by whichever company topped each feed's default order.

**Every source LOADS, then the question is RESOLVED, then every source READS — in that order.** Loads
run in parallel, each under its own deadline. The question is then resolved once against everything
that loaded — `queryPlan()` maps a symbol as typed, a company name as a phrase, or a distinctive lead
word that only one company starts with, to a ticker — and only then does each source filter its rows.
Loading and reading in one step per source meant the name index depended on which tabs the reader
happened to have visited. Rows are ranked in three tiers: the named companies' rows first, in the
source's own order; then token hits; then the source's default ordering. Scope words and dashboard
vocabulary are stop words: "portfolio" used to be a ranking token, and every AMC row carrying
`disclosure: "portfolio"` was an exact hit for a question that merely said "my portfolio".

**THE BUDGET IS MEASURED ON WHAT THE MODEL RECEIVES, AND IT IS SPENT ON ROWS.** `evidence-shared.js`
is the one definition of the provider-facing packet, imported by the browser (which fits to it) and by
the Worker (which builds the prompt from it and bounds the request on it) — the same arrangement as
`finology-shared.js`. It matters because the wire packet carries chrome the model never sees: every
source's `route`, the duplicate `catalog`, the method prose. The budget used to be measured on the
wire packet, and on real data the rowless skeleton of fourteen sources alone came to 10,242
characters against a 10,000-character budget. Every row was pushed and immediately popped, the model
received fourteen sources with `includedRows: 0`, and it answered — accurately — that the dashboard
held no company data, while General Alerts showed four rows for the company asked about. **Nothing
threw, the packet was well-formed and under bound, and the suite asserted only its size.** So:

1. The skeleton is compact — nothing derivable travels (`omittedRows` is `rowCount - includedRows`,
   `inScope` is `rowCount`), as-of times are to the minute, and General Alerts' nine feeds are one
   line each — and it may take at most `1 - ROW_RESERVE_SHARE` of the budget. Past that, summaries
   and then coverages are dropped from the largest sources first, recorded on the source as
   `trimmed`, before a single row is refused. Status, source, as-of, definition and data quality are
   never trimmed: they are the honesty of the packet. A derived business context may take 65% of a
   portfolio-reasoning budget, so beside it rows keep `ROW_FLOOR_SHARE` instead, and the context is
   refitted smaller through `fitBusinessContext`'s own order when the skeleton leaves less. With
   every source ready the two once filled 29,836 of 30,000 characters and not one row was sent.
2. Rows are admitted tier by tier across every source — every source's company rows, then every
   source's token hits, then defaults — one row per source per pass, so a named company's fourth
   alert lands before another company's first result.
3. `verify-ui.mjs` asserts against the shipped data, not a fixture: every ready source with rows in
   scope lands at least one, nothing was trimmed to make room, and a book company asked about by name
   in lower case resolves to its ticker and leads every source that carries it. **Asserting the size
   of a packet says nothing about whether it carries evidence.**

`worker/research.mjs` is the same-origin, request-bounded, rate-limited provider boundary.
**The `CLAUDE_KEY` Worker secret is an AWS Bedrock API key and selects Claude on Bedrock** through
`worker/research-claude.mjs`, using `global.anthropic.claude-sonnet-5`, streaming, 2,048 output tokens and
explicitly disabled thinking. Non-default sampling parameters are not supported by Sonnet 5.
**The 5-Minute Idea's full report (`deepDive: true`) is the one exception (17 Dec 2026, the user: "don't
limit output; detailed is fine, just no filler"):** it runs on `DEEP_DIVE_LIMITS` — 64,000 output
tokens (the model's ceiling), adaptive thinking, eight minutes to first words, thirty in all, no
250-word rule in either the system text or the output contract — and the idea store holds a report
up to 1 MB with a 35-minute claim. Ask Research keeps `QA_LIMITS`. `verify-research-claude.mjs` asserts both.
**The report and the con-call it leans on are read and written by the STRONGER model (24 Dec 2026).** `reportConfigs()`
asks `REPORT_MODEL` (`BEDROCK_REPORT_MODEL_ID` changes it) and falls back to `BEDROCK_MODEL_ID` when it is refused
or fails before a word was written; the saved report's `model` says which one wrote it. Everything else keeps the
everyday model. Reason: on the live site the everyday model filed Ajax's unnamed "close to about double digits" as a margin
target and the verdict was built on it. `namedMeasure()` now refuses a measure that neither the quote nor the question it
answers names. `company-research` calls hold 32,000 tokens at medium effort and are asked once more without thinking when cut.
A long think arrives as ONE signature event far past the 64,000-character chat bound, and was thrown away as malformed: thinking
streams use `THINKING_EVENT_CHARS`, and the final event's `fellBack` says which model was refused and why.
A promise the latest call leaves out is told to the writer as *not mentioned on the latest call*, never *dropped*: Ajax's report said its
fifth plant had disappeared while the November deck dated it H2 FY27. A list a sentence introduces is drawn with that sentence
(`keepListsWithTheirLeadIn` in `framework-idea-view.js`); no word is changed.
A report stream that stops with no ending of its own is `cut` (`writeReport` in `ai-insights-live.js`): asked once more, then an error; half a
report is never saved. A research part that failed in passing is read again with the next report after half an hour (`RETRY_FAILED_MS`).
A reading's point reaches the writer with its printed figure (`withFigure`): CEAT's report quoted June's 1.58x debt while the October slides
print 1.93x, because the point said only "debt increased". The newest figure leads.
The news reader takes an article's own news and any date or number management gives first, and the writer sees each headline: CEAT's report said
Camso had no date although its source was headed "break even by March 2027". A business being bought is read with its own revenue and profit.
Changing either rule bumps `WEB_READING_VERSION` / `DECK_READING_VERSION`, and older readings are made again with the next report.
**Facts are not thrown away for a date, and a mix slide is read by position (25 Dec 2026, CEAT).** A news fact saying "by
December 2026" where the article prints "by December" keeps the fact and loses the year (`withoutOwnYear`; the month must be in the
article), and a "so what" with its own figure loses the remark only; 15 facts, among them the CFO's on Camso, had been dropped whole.
`refused` on each reading and the run log say why items were refused. `figurePairs()` (`company-documents.mjs`) pairs the lone shares
of a picture chart with the name printed straight above each before spacing is squeezed out; a table, a chart over years or an unsure
pairing is left alone. The growth today's price needs always names the return it buys, never "holds today's price".
**The latest call is asked for twice, and slides keep their columns (25 Dec 2026, Garware).** `readCallForReport()` waits for the
reader's own `retryAt` (at most 130 s) and tries once more on a passing failure, because a report written without the latest call blamed
Garware's margin on refunds management had sized on it (₹11 crore of ₹381 crore). `asPrinted()` keeps a deck's spacing, so a plan
("50 studios", FY27E) is not read as today's count (14); each deck reading carries `latest`, the newest quarter and the year so far. An
item may take a figure from the words printed beside its quote (`printedAround`), and the run log lists what was refused.
**One P/E in a report (24 Dec 2026).** `pageValued()` (`idea-context.js`) puts the P/E, price and market cap Screener prints on
the company's own page (metric-history's `current`) on the company AND its rivals; the screen export's P/E was over 10% away for
1,581 of 3,193 companies and stands only where the page was not captured. **The PDF is roomy**: `#fwi-print` in `theme.css` has
one column, larger type and a page per main part, and the KPI table is fixed-width so the newest quarters are not cut off.
**The full report judges the BUSINESS first (22 Dec 2026, client call: "Business numbers is secondary.
It's an outcome. The first thing is basically whether you like the business or not"; "valuation commentary
should only be there in valuation").** The template (`data/idea-question.js` since 24 Dec) opens on *The business*,
keeps valuation out of What we like / don't like and in its own *Valuation* section, states an order book's
cover in years of revenue (labelled derived), and asks every point what it means for the next 3–5 years.
For the report only (`DEEP_DIVE_BACKGROUND_RULE` in `worker/research.mjs`), the writer may use background
knowledge of what the company does and how its industry works — every such sentence tagged `[Background]`,
listed in the sources as the AI's general knowledge, never used for a figure, date, order, guidance or
recent event. Ask Research keeps the stricter rule. The report question's bound is 84,000 characters.
`verify-framework-idea-view.mjs`, `verify-research-claude.mjs` and `verify-deep-dive-question.mjs` assert it.
**Forward-looking, not number-heavy (24 Dec 2026, client: "too number heavy and backward looking").** Compared on
KFin (`docs/kfin-comparison/`), the old note carried 89 figures before its key-financials table and no word of
management's plans. `data/idea-question.js` (pure) now sets a figure budget, bans year-by-year histories, adds
*Where growth comes from* (each engine Proven / Early / Hope) and *The big debate*, and forbids an entry price no
fair-value band or broker target supports. Its new evidence is **the con-call transcript**: `/api/call-reading`
(`worker/call-reading-store.mjs`, object `call-reading:v1`, AI Read's store run with its own spec) reads the
company's own exchange-filed transcript once for the whole desk — GET only looks and is free, POST reads, 60 a
day — into guidance (quantitative / qualitative, for which year), growth, business points and risks, each with
management's words and page. An item whose figure is not in its own quote is dropped (`call-reading-shared.js`);
"No guidance given" needs a whole reading that found none. The popup's *Management guidance* box
(`ui/call-guidance.js`) shows it for any company with a transcript; writing the report reads it first. It is
public text, so it may be saved and printed, unlike Screener's summary below. `verify-call-reading.mjs` and
`verify-call-guidance-ui.mjs` are the tests.
**Company research (24 Dec 2026, GLOW-OWNED; the owner: "see presentations, broker reports, web search with and
without keywords … don't limit it just to concall … MD&A … we don't wanna show back history calculations").** Before
the 5-Minute Idea is written, `data/company-research.js` asks `/api/company-research` for what the desk has read
about the company and, if it is due, starts `company-research.yml` and waits (~5 minutes the first time, then saved
for everyone in `public/data/company-research/<TICKER>.json`). `scripts/research-company.mjs` reads the annual report
(MD&A, letters, commitments, the auditor's points), the results deck AND any deck filed since, what management
promised on earlier calls against the latest one, and the news with and without keywords beside brokers' notes a
newsroom published whole, the newest rating note and the main rival's own deck and call. Rules
(`company-research-shared.js`): a point whose quote is not word for word in its document (a presentation's
tables: whose figures and most words are not on the page), or whose figure is not in that quote, is dropped and counted; a promise's outcome needs the latest call's own words ("dropped" needs that call
read whole); only our one-line points
with a short quote and the address are kept, never a document's or article's body (this repository is public). GET is
free (looks past the deployed file are rate-limited); only POST (Generate) starts a reading, only for a company in the dashboard's own lists, at most 4 at once, 40 companies a day; an unchanged document is not read
again; news after 21 days. The writer cites `[Filing: …]` / `[Web: publisher, date]`; `linkSources` puts each address
in the finished report, and a label it was never given becomes `[Background]`. The question joins the sources up,
applies a swap test, uses the newest price the dashboard holds (`newestPrice`; the screen file's can be days old, and
a gap too big for days is a split, so no price is called today's), tests the view rather than defending it, reads a target's small print, judges an acquisition by
itself, and carries no CAGR, multi-year growth or old-accounts ratio (`withoutHistory` also strips them from the data
it is handed). `docs/kfin-comparison/` has the side-by-side with ChatGPT; `verify-company-research.mjs` and
`verify-call-guidance-ui.mjs` are the tests.
**Screener's own guidance summary on the popup (22 Dec 2026, G24, GLOW-OWNED; client: "copy that part
from Screener summary … you don't have to recreate").** A box at the end of the popup
(`ui/management-guidance.js`, `data/management-guidance.js`) copies the guidance section — quantitative,
qualitative, or "No guidance given" — word for word from Screener's AI summary of the company's newest call
that the PRIVATE summary collector has saved. It is paid text, so it is ON SCREEN ONLY: drawn with textContent
for a signed-in reader the private route authorises, never in the AI report, idea store, archive or PDF, and
hidden until collection (`SCREENER_SUMMARIES_ENABLED`, off in Glow) has saved a summary. `verify-management-guidance.mjs`.
Only the shared system instructions have a five-minute prompt-cache breakpoint; customer
holdings, source readings and conversation history are sent fresh and not marked for caching.
The entire canonical provider-facing evidence packet is preserved. The key goes only to the
AWS-owned `bedrock-runtime.{region}.amazonaws.com/anthropic/v1/messages` endpoint; redirects are refused. Credentials never enter `public/`,
browser storage, a request payload or committed config.
`CLAUDE_KEY` takes precedence over `AWS_BEARER_TOKEN_BEDROCK` and the older `CLAUDE_API_KEY` alias.
These are Bedrock keys (ABSK), not Anthropic first-party keys; never send them to api.anthropic.com.
`BEDROCK_REGION` defaults to `ap-south-1` and `BEDROCK_MODEL_ID` defaults to the global
Sonnet 5 inference profile. Global inference may route across AWS regions; it is not
a guarantee of Mumbai-only processing. Only AWS-owned region endpoints are constructed.
A malformed or rejected primary key never falls back to the alias or to Muns.
A GitHub secret probe checks only GitHub; it does not verify the Cloudflare runtime
secret. The configured flag reports presence, not successful provider authentication.

Forward SSE text deltas immediately, without Muns' final-answer XML framing. Ignore thinking
and other non-text deltas; a normal completion requires `message_stop`, `end_turn` and nonempty
text. EOF, truncation, malformed frames and errors remain failures with partial text retained.
Abort a Claude request that has not produced answer text in 20 seconds; the total provider
deadline remains 45 seconds, bounded by the browser's 55-second guard. Cancel on browser stop.
Do not silently fall back to another provider after a Claude error. Timeout copy must preserve
the user's question and findings, not blame the breadth of a simple question. If no answer
arrived, show the saved literal findings outside the collapsed portfolio details.

Environments without the dedicated Claude key retain Muns' `/query-router`, with larger
prompts routed to `hosted_llm` and compact ones to `local_llm`. The Muns final-answer filter
still applies only to that provider. Neither route performs web search. Config reports the
active provider so the History drawer accurately discloses where questions and readings go.
UI-only routes and the duplicate source catalog stay in the browser.

The former `ANTHROPIC_API_KEY` binding is never sent to Muns unless
`MUNS_LLM_LEGACY_ANTHROPIC_BINDING=confirmed-muns-token` explicitly records that an operator replaced
its value with a Muns token. Values starting `sk-ant-` are rejected even under that legacy opt-in
or any Muns token binding. Never replace the legacy binding with a real Claude key; use the
dedicated `CLAUDE_KEY`. Remove the migration opt-in after installing `MUNS_LLM_TOKEN`.

**AN ANSWER IN FLIGHT OUTLIVES THE TAB IT WAS ASKED FROM.** `destroy()` used to abort every running
generation, so pressing Send and then looking at another tab — the obvious thing to do while fifteen
sources are read and an answer is written — cancelled it. The abort path puts the question back in
the composer and takes the user message out of the transcript, so what the reader came back to was
their own question sitting unsent and nothing else: the work looked like it had never happened.

A generation is module state, not DOM state, and every paint in this tab is already guarded on
`ctxRef`, so it needs no mount to finish: it keeps running, writes the answer into the session and
the device, and announces itself in the alert stack (kind `research`) when it lands while the reader
is elsewhere — keeping it running silently would be a feature nobody can see. What still cancels one
is a change to the EVIDENCE UNIVERSE, which is why each generation records the scope it was built
under: an answer assembled from the book must never land in a workspace labelled Watchlist. **Those
watchers therefore live at module level, not in `wire()`** — its subscriptions die with the mount, so
a watchlist edit made from the header while Ask Research was off screen used to invalidate nothing at
all. The suite drives this the way a reader does, with a **same-document hash navigation**: `go()`
reloads the document, which genuinely does end the request, and would pass the check for the wrong
reason.

**A typed-but-unsent question is the reader's work too**, so `draft` is persisted with the
conversation and flushed when the tab unmounts. The one thing that cannot survive is a page reload
mid-answer — the stream dies with the page — and since the question is pushed into the transcript
before the answer starts, that would leave a user message with nothing under it, reading as though
the assistant ignored it. Re-asking costs a real model run, so it is never re-sent automatically:
`normaliseSession` gives the dangling question back to the composer, exactly as an abort does, and
the phase line says why it is there.

Conversation history is stored on the device, but each submitted question and bounded evidence
packet are sent to the configured model (Claude or Muns). The UI names the active provider. Model prose is
untrusted: render it through
`js/research/renderer.js`'s DOM-based subset, never by assigning it to `innerHTML`.

**A citation is a link into the dashboard.** The model cites `[Dashboard: Page name]`; the renderer
hands the name to a resolver the tab supplies (`citeResolver` in `js/tabs/ask-research.js`), which
matches it against the source registry's tab titles and returns that tab's route in the current
scope — with `&company=TICKER` when the question resolved to exactly one company, which the answer
stores on the message so a saved conversation's links still land. **An answer saved without its
companies is backfilled on first paint** (`backfillCompanies`, through `resolveQuestionCompanies()`
in `estate.js` — the same resolver a live question uses): every conversation from before this
shipped opened General Alerts on all 21,000 rows instead of the nineteen about the company asked
for, and the fix had to reach those answers too, not only new ones. A name that matches no registered
source stays as text: a link that goes nowhere is worse than none. `?company=` is the one URL
parameter every table tab honours, through `companySeededView()` in `js/ui/screener.js`: the first
paint after it appears opens the table searched for that company, later paints keep what the reader
has typed since. General Alerts had it first (for AI Alerts cards); the others now do the same, and
Super Investors switches to its Data Table section to do it. A scope change
aborts in-flight work so evidence assembled under one scope cannot land beneath another scope's
label.

---

## General Alerts — the complete view, and the only one organised as a TIMELINE

**Current pool contract:** [GENERAL-ALERTS-POOL.md](docs/GENERAL-ALERTS-POOL.md) supersedes the
historical nine-feed, threshold-entry and mount/Refresh-only descriptions below. General Alerts
now retains available source records, including undated records and future schedules; nineteen
categories cover the source tabs. Scope is applied after collection, private/on-demand coverage is
explicit, and raw observations do not implicitly change the AI priority policy.

Every other tab here is organised by SOURCE. That is right for research and wrong for the first
thirty seconds of a morning, when the question is not *what does Moneycontrol have* but *what
happened, and does any of it need me*.

`js/data/daily-alerts.js` takes the readings, `js/tabs/daily-alerts.js` draws them, and **the tab
adds no data source**: every row comes from a feed that already has its own tab. The default data
contract remains one Indian trading date; the timeline requests `includeHistory: true`, which
keeps every retained row through today, normalizes `day`, and sorts by date then available IST time.
The table kit progressively paints that finite retained set inside its own fixed-height scroller, so
scrolling reveals older dates without a per-company walk or a new API. Full shapes and retention
bounds are in `docs/DATA-CONTRACTS.md`.

**It reads every research tab.** Earnings Hub, Con-call, Public Chatter, Breakouts / Technical,
Super Investors, News, Corp Announcements and Insider Trades. News contributes twice because the
tab owns both company and market-wide feeds. Adding a source is an entry in `FEEDS` plus a collector;
nothing else is special-cased by feed id.

### Direction and importance are separate, inspectable readings

Every event carries `direction` (`positive | negative | neutral`) and `importance` (`high | low`),
plus `signalReason` and `importanceReason`. Direction is not importance: a large disposal can be
Negative and High; a small acquisition can be Positive and Low. A badge without its reason beside
it would be an unexplained judgement.

Source-provided readings win: earnings uses the filed revenue/net-profit comparison, con-calls and
chatter reproduce their source's own bands, and price moves use the stated ±`MOVE_PCT` threshold.
Insider/investor direction is derived from the upstream transaction or disclosed holding change.
Announcements use the small exported `announcementSignal()` keyword policy and BSE's own critical
flag. Publisher news stays Neutral because a headline is not structured sentiment data.
Earnings sign changes remain words — *to profit*, *to loss*, *loss narrowed/widened* — rather than
being turned back into a misleading growth percentage. An explicit insider Transaction outranks
conflicting Mode text, and a bare regulatory “order received” is not treated as commercial work won.
Approval needs a regulator or exchange on the filing; the BSE noun forms “Receipt of … Approval”
and “Commencement of Commercial Production” are recognized without broadening that rule.

High thresholds are stated in the source registry and export: ±5% price moves; every earnings
filing; non-neutral/extreme con-call analysis; 10 chatter mentions or 100% absolute mention change;
insider activity at 1% or ₹10 crore; investor appearance/disappearance or a 1pp change; a BSE
critical filing or material announcement-rule match. “No longer disclosed” is never renamed
“sold”; public chatter is dated to its rolling snapshot, not presented as individual posts.

**`moveSeverity(pct)` is exported because it is the price-move entry rule.** A rule that only runs inside a
collector can only be tested on days the data happens to contain a big faller, which is most days
not at all — the shipped 31 Aug snapshot has seven moves past the threshold and not one of them
down. The suite asserts the predicate directly instead of hoping for a red row.

### `reachesToday` is the half that makes an empty day readable

Most of these feeds are captures on a best-effort schedule, so an empty bucket has two completely
different meanings: *nobody filed*, and *nothing has looked at today yet*. The coverage panel states,
per feed, when it last looked and whether that reaches today. Same rule as the filings tabs' *"63
companies have not been checked since"*: **never claim nothing is new.**

The customer-requested All Alerts header cleanup on 15 September keeps aggregate source-check
status and its date inside the expandable Sources panel as plain text. Do not restore the colored
coverage or pending-feed badges beside the title. The timeline controls retain the selected date;
source failures, pending reads, check times and empty-state explanations remain accurate.

It is computed differently depending on what the feed IS, and the distinction matters:

- feeds whose ROWS carry their own date (earnings, con-calls, announcements, insider, news, market news) use
  `capturedDay >= day` — a later capture still covers an earlier day;
- feeds that are ONE SNAPSHOT of one day (price moves and chatter) use **`snapshotDay === day`**,
  equals and not `>=`. `pct_change_today` is *that* day's move and no other, so reporting it under a
  different date would stamp one day's measurement with another day's label.
- investor activity is dated per investor book, using the confirmation represented by the current
  book rather than the older committed capture that may have seeded it.

Tickerless investor moves remain visible in Universe and are excluded from ticker-narrowed scopes.
Missing investor books and degraded earnings/con-call fallbacks are reported as incomplete/failed;
stale last-good investor books are treated the same way. None is allowed to make the source details
claim the feed is current. Reading a committed earnings/con-call file dates freshness to the
upstream `fetchedAt`, not to the moment this browser read the file.

The General Alerts Refresh control runs bounded revalidation for earnings, con-calls and chatter, and
one conditional request for the bulk investor snapshot. It never turns the landing page into the
Super Investors tab's ninety-one-book upstream walk.

A feed nobody has heard from yet is **`pending`**, drawn as *reading…* and never as *nothing today*:
a half-finished read must not be allowed to give a finished answer.

**EVERY HISTORICAL ROW STATES ITS DATE RESOLUTION.** `Date / time` always leads the row. A feed that
publishes a clock shows `HH:MM IST`; a feed that publishes only a date says `Day only` rather than
rendering an em dash that could mean missing data. The default sort is the normalized day plus that
time, newest first. The date dropdown narrows the already-loaded stream to today, seven days,
thirty days or older rows; it never triggers a fetch.

**AND THE STREAM'S HEIGHT IS MEASURED AT RUNTIME, NOT WRITTEN INTO A `calc()`.** `calc(100vh -
558px)` encodes the height of everything above the table, and that is not a constant: the chip row
wraps with the window, there are eight feeds under a narrowed scope and nine under Universe, and the
reader's zoom moves it too. Measured against one window it was exact; on a wider one the table
stopped ~110px short. `fitStreamToViewport()` reads `[data-table-scroll]`'s own top after the paint
and re-applies on resize, with the listener in `unsubs` so it dies with the tab.

**Do NOT correct it against `document.scrollHeight`.** There is a permanent 16px page overflow in a
sandbox with no Tailwind — `body` keeps the browser's default 8px margin because preflight never
loads, over a `min-height: 100vh` — and shrinking the table by it changes the document height not at
all, because the floor is the min-height rather than the content. Compensating bakes a sandbox
artefact into the layout and costs every real reader 16px. Measure what the element needs; do not
chase the page.

**THE CHIPS ARE ALSO THE FILTER, and `All` is `null` rather than "every box ticked".** Ticking
narrows the stream to the ticked feeds; the two states look identical on screen and diverge the
moment a feed appears or disappears, which is the same distinction `scopeTickers()` draws between
`null` and a full Set, for the same reason. Two behaviours follow: ticking every feed individually
collapses back to `All` rather than leaving a filter that only looks like one, and **unticking the
last feed returns to `All` rather than emptying the stream** — a reader who has unticked their way
to a blank page has no control on screen saying why it is blank, and *nothing today* is a claim
this page may not make on the strength of a filter the reader set. The counts on the chips describe
the FEED, not the selection, so they never move when you tick.

**Market-wide news is not offered as a filter on a narrowed scope at all.** It carries no company,
so under Portfolio or Watchlist it contributes nothing — and a permanently dead tick box is worse
than an absent one. The reason it is absent stays in the source registry: *the exclusion must be
stated*, which was always the rule, and never that it must be stated in the body.

**There is no legend strip.** Direction and importance are named directly on every row, with both
reasons alongside them; thresholds and rule provenance remain in the source registry and export.

**THE PANEL IS ONE ROW OF CHIPS — a dot, a name, a number — and the number is the part that has to
be guarded.** In history mode the number is the retained row count used by the feed filter, while
the tooltip separately names how many are on today. It was five cards in a white block, each with a
sentence and a last-read time, and it
cost about 300px above the stream it describes; it is 19px now, identical across all three scopes.
What compressing it may NOT do is let a state print as a count: **a number is a finished answer and
"has not looked at today" is the absence of one**, so that state prints the word *not checked* and
`could not be read` prints *unread*, never `0`. `feedState()` returns `short()` beside `label` for
exactly this reason, and the two are read from one place so they cannot drift. The sentence each
card used to carry moved to the chip's `title`; full source descriptions and the market-wide feed's
*"carries no company, so it cannot be narrowed"* reason remain in the source registry. The suite
asserts that a behind feed's chip contains no digit at all.

### Nothing on it walks, and nothing on it blocks on the slowest feed

The three filings feeds are seeded with **`feed.seed()`** — the committed snapshot and this device,
no per-company request. That is deliberately separate from `load()`: `load()` memoises its promise,
so a seed arriving first would hand the tab that owns the feed the seed's promise and silently
discard its company list, and the Refresh button would then re-read an empty set and ask about
nothing. `seed()` never writes `wanted`.

**`Promise.all` over independent reads is head-of-line blocking with a tidy syntax.** The first
version awaited every feed together and the timeline sat blank for as long as the slowest —
measured at 10–15 seconds on a static origin, because the chatter API is a direct call to somebody
else's service and an unreachable host takes its own time to say so. Seven feeds that had already
answered were held hostage by the one that had not. Each feed now
settles independently and the page paints as it lands, coalesced at 250ms with a **trailing throttle,
not a debounce** — a debounce would keep deferring while feeds kept landing and the page would sit
still until the slowest finished, which is the thing this exists to stop. Measured after: first paint
**~250ms**, everything settled by 3s.

**The Refresh button compares event ids, never counts.** The day rolls over, captures land, stories
drop off the end of a bounded cache — a count cannot answer "did anything change" for a collection
like that. Same rule, and the same failure, as the news Fetch button.

---

## The family's price levels — set in Glow Ventures, checked here, raised as alerts

*"When the user puts target price inside the dashboard, it should automatically also go to the Glow
Central Research dashboard. When the target price is met, it should show in All Alerts as an alert,
and automatically come to the AI Alert section."*

The family set Buy at, Sell at, Stop loss, Target and Alert above levels on their holdings in the
Glow Ventures dashboard — a separate app whose store is the reader's own browser. Every save there is
now sent here, to ONE shared list, and this Worker does the rest. Contract and shapes:
`docs/DATA-CONTRACTS.md` → `/api/price-levels`.

- **`public/js/data/price-levels-shared.js`** — the ONE definition of a level, which way it fires
  (Buy at and Stop loss DOWN; Sell at, Target and Alert above UP), what counts as reached (inclusive)
  and on what evidence. Imported by the Worker and the browser alike, so they cannot drift.
- **`worker/price-levels.mjs`** — `GET` / `POST /api/price-levels`. **The one write route here that
  another site may call:** its own origin plus exactly the origins in `PRICE_LEVEL_ORIGINS`
  (wrangler.jsonc) — the production Glow Ventures address only, so a branch preview there cannot
  write test levels into the family's real list. Rate-limited on the shared watchlist's limiter under
  its own key prefix. A refused origin gets no CORS header; an allowed one can read every failure's
  reason.
- **`worker/price-levels-store.mjs`** — SQLite on the fixed object `price-levels:v1` (binding
  `PRICE_LEVELS`, the provisioned `CaptureRegistry` class, no migration). `set` replaces, `seed` adds
  only what the list has never heard of, `clear` is kept as a record — the shared watchlist's three
  rules, for the same reason: a stale device must not overwrite or resurrect a level. **Every time is
  the Worker's**, a level fires ONCE, and every reached level is kept as history (500 rows) that
  outlives a later clear.
- **`worker/price-levels-schedule.mjs`** — the minute check, as that object's own ALARM, so an alert
  fires whether or not anybody has the page open (the account has no free cron slot; the breakout
  capture proves the arrangement). Upstox full quotes keyed on `NSE_EQ|<ISIN>`, gated on the key AND
  the ticker, today's session only. **The day's high or low counts only for a level set before that
  session opened** — a level set at 14:00 must not fire on a 10:00 high. No level waiting, no alarm;
  the next save arms it, and a read re-arms a lost one.
- **`public/js/data/price-levels.js`** — the All Alerts source `price-levels` (first among
  `ADDITIONAL_SOURCES`): one high-importance, AI-eligible row per level reached, in the family's own
  words ("Target reached — ₹250", "Stop loss hit — ₹400"). Up is positive, a Stop loss negative, and a
  Buy at NEUTRAL — the family's own entry point is neither good nor bad news on its own. It decides
  nothing about prices itself; the feed's note says how many levels wait and whether the check is
  keeping up, and names a company that arrived with no ISIN rather than guessing it.
- **AI Alerts** — `FEED_WEIGHT['price-levels'] = 18`, so a Target reached today on a book company
  scores exactly `MUST_SEE_SCORE` (30 + 18 + 16 + 6 + 12 = 82) and a Stop loss hit more; and a level
  on a book company is a `materialPortfolioEvent`, so it stays on the list for the whole review window
  after its day has passed. Row tag `LEVEL`. No driver chip and no KPI line: the family's own level is
  not new information about the company.

`scripts/verify-price-levels.mjs` holds every part to its rule — the contract, the store, the minute
check against a recorded Upstox answer, the cross-site route, the alert row and its rank. A bug pass
reintroducing seventeen defects (a touch not firing, a day-range false alert, a quote taken without
its symbol, a seed overwriting a decision, any origin writing, a failed read as an empty list, a
level that is not material, …) found every one.

## PORTFOLIO MEANS A LIST OF NAMES — and Portfolio Analytics is deleted

**The only portfolio information this dashboard holds is `public/data/portfolio-companies.json`:**
142 company lines, names and sectors, synced from the family office's own repository. No quantity,
no cost, no valuation, no P&L, no equity curve, anywhere. See *What "Portfolio" means* above.

There used to be a second thing. **Portfolio Analytics** was four modules over an **illustrative
ledger** — twelve positions with invented quantities and costs, marked to market with real prices —
a FIFO replay engine, an equity curve over 735 real trading days, XIRR, TWR and two drawdown
figures. It was honest about itself: an amber *Illustrative ledger · live marks* pill on every
sub-view, an export banner, a drill note. It is gone, and how it went is the rule worth keeping.

**1. Hiding a surface is not retiring it, and hiding it is what built the trap.** The workspace was
marked `hidden: true` so a saved `#/portfolio/...` link would still resolve to the page it named
rather than falling through to Research Central. That reasoning protected a bookmark and created
something worse: with no workspace switcher in the chrome there was **nothing on the page that led
back**, and inside the Munshot host iframe there is no address bar to edit. A reader who arrived was
stuck on a screen of made-up money with no exit. *A route with no way out of it is not a hidden
feature, it is a trap* — so a surface that is not offered must not be reachable either, and an old
link should land on a working page with the URL corrected.

**2. Something always finds an unoffered route.** Ask Research's evidence registry listed the
workspace as its fifteenth source and cited it as `[Dashboard: Portfolio Analytics]`, linking
straight in. So the ledger's invented quantities, costs, market values, XIRR, TWR and drawdown were
being **streamed to the model** and shown to the reader as dashboard evidence, and the citation was
the door into the trap. An evidence source must be a tab the reader can actually open — asserted in
`scripts/verify-research.mjs`, which requires every source's route to start `#/research/`.

**3. Prefer deletion to labelling, for the third time.** This is the same resolution the four
synthetic con-call views got and the Fund Flows sub-view got: *never put a live number and a
synthetic one in the same product, and prefer removing the synthetic one to labelling it.* A pill
cannot survive a screenshot, and a mock ₹30.7L market value under this dashboard's chrome reads as
the family's money to anyone who did not read the pill.

The four modules, `js/portfolio/lots.js`, `js/data/portfolio.js`, `portfolio.json`,
`mock/transactions.json`, `portfolio-history.json` and the two scripts behind them are in git
history at **d3bba30** — the whole FIFO engine, its two numeric identities and the back-adjustment
rules with it. If a **real** ledger is ever wired, that is where it comes back from, and the rules
that governed it (charges in the basis, dividends as income, corporate actions adjusting lots in
place, a missing mark carried at cost rather than zero) come back with it.

**Prefer a passive status label whenever a caveat is competing with the content it qualifies.**
The label must state the material condition on its face and must not open a provenance explainer.
Full source detail belongs in the registry and export disclosures. Progress on work the reader
just asked for may still appear in the body because it is feedback rather than permanent chrome;
failure panels keep their own retry control so recovery never depends on a hidden dialog.

### A close is a claim about a SESSION — the technicals feed's two dates

The price-move alert on General Alerts read *"Fell 6.7% at the close"* for Hero MotoCorp on a day it
ended down 4.6%, and *"Fell 5.7%"* for Macpower CNC on a day it ended down 1.5%. Neither number was
a close. GitHub's best-effort scheduler ran the 07:00 IST technicals scrape at **11:36 IST**, in the
middle of the session, and Yahoo's daily series includes the current session as a bar while the
market is open — so `close.at(-1)` was a mid-morning print. Worse, Yahoo had not yet published
Macpower's 1 September bar, so `close.at(-2)` was the **31 August** close and the "day move"
spanned two sessions. And the alert was dated by `generated_at`, the capture, which is the morning
AFTER the closes on the runs that happen on time.

Three rules, in `scripts/lib/yahoo.mjs`, `scripts/scrape-technicals.mjs` and `js/data/daily-alerts.js`:

1. **A bar dated today is not a close until the session has settled.** `fetchBars` drops it before
   16:00 IST (`completedBars`); every caller gets finished sessions only. The scrape now produces the
   same file whether it runs at 07:00 or at noon.
2. **A day move carries both of its dates.** `dayMove` returns `{ pct, date, prevDate, gapDays }`
   and refuses a gap wider than a holiday weekend; the file stamps `price_date` and per-row
   `bar_date` / `prev_bar_date`. General Alerts dates the move by `bar_date` and says *"at the
   2026-09-01 close"* — never by the capture, in either direction.
3. **Every move that reaches the check threshold is re-derived from the Muns market-data
   endpoint** (`scripts/lib/muns-market-data.mjs`) before the file is written. Its closes are the
   exchange's; Yahoo's are right almost always and wrong exactly where an alert looks. It rate-limits
   hard and answers a refusal as **HTTP 200 with an `Error:` body**, so the parser reads the body's
   shape, a refusal keeps Yahoo's figure and records `move_check: unavailable`, and the whole step is
   bounded to a dozen names. `node scripts/verify-bars.mjs` asserts all three.

**AND THE ENDPOINT'S QUOTA IS SMALLER THAN A DAY'S FLAGGED LIST, SO ONE RUN CANNOT BE THE WHOLE
ANSWER.** Measured: three anonymous requests answered, then every one of eighteen more — at one
every three seconds, then one every twenty, with a token, in a burst, for over ninety minutes — was
refused. Waiting inside the scrape would hold a 603-fetch run hostage to a dozen calls, and dropping
the check would put Yahoo's figure back where the alert looks. So the check is split across time and
remembered across runs:

- **`verifyMoves` asks the alert-producing names first**, paces itself, doubles its wait on every
  refusal, retries the SAME name rather than skipping it, and runs under a wall-clock budget. What is
  still unanswered when the budget ends says `unavailable` on the row — never a silent figure.
- **`public/data/price-move-checks.json` is every answer ever received**, keyed `TICKER@bar_date`.
  It is read before any request, so a name is asked about once per session, whichever job asks.
- **`scripts/verify-price-moves.mjs` comes back for the rest.** `price-move-verify.yml` runs it
  hourly through the Indian day under the scrape's concurrency group; each pass answers what it can,
  recomputes breadth and `price_date` through the shared `lib/technicals-file.mjs`, and commits only
  if a row changed. Every firing GitHub sheds costs nothing, because each pass resumes exactly where
  the last one stopped.
- **`MUNS_TOKEN` as a repository secret is the lever.** Both jobs send it as a Bearer token; an
  authenticated quota is what lets one pass answer the whole set. Without it the set is still
  answered — over the day rather than in a run — and the alert row says which figure it carries.

### A green "Live" is a claim about data — and its threshold comes from the DATA, not the cron

Breakouts' pill is the third consumer of that rule, and it got the threshold wrong first in a way
worth keeping. The scrape runs weekdays 07:00 IST (`30 1 * * 1-5`), so the obvious rule is "amber
once a scheduled run has not landed". Two things are wrong with it:

1. **A 22-hour-old END-OF-DAY capture is current.** Yesterday's close is the newest close there
   is; no scrape at any hour can produce a fresher one until the market closes again. Reporting it
   as stale describes the scraper's timetable, not the data.
2. **It keys the UI to a schedule that is not honoured** — the market-news measurements above are
   12 runs fired out of 124 scheduled. A chip that sits amber most of the week with nothing wrong
   teaches the reader to ignore it, and is then worth nothing on the day something *is* wrong.

So the threshold is the schedule's own **worst case**, the shape the market-news chip already
uses: Friday's capture is still the newest thing that exists on Monday morning, so three days is
the widest legitimate gap and `STALE_AFTER_MS` is 72 hours. `freshnessOf()` is **exported and
pure** so the suite can assert both sides of that boundary directly — the shipped snapshot only
ever has one age, so the stale branch cannot be produced by the fixture, exactly as `moveSeverity`
cannot be produced by a day with no big faller in it. A feed with **no** capture time is a third
state, `unknown`: never "live", never "stale".

**Glow removes Earnings Surprise until real data is available.** Breakouts now opens on Momentum Scanner, followed by Strong
Breakouts, Technical Scanner and FII Accumulation. Old Earnings Surprise links resolve to Momentum
Scanner through the shell’s normal fallback. The mock earnings corpus is absent from the
bootstrap, Ask Research evidence and the source registry; keep it out of active customer views.
Research keeps the missing-consensus limitation with Earnings Hub: reported growth must never be
presented as an earnings surprise.

**The technical filter chips are shared across all three views**, and they now live in
`js/tabs/technical-filters.js`. Glow built them; the template extracted them into that module, so
Technical Scanner and FII Accumulation cannot drift from Strong Breakouts' Volume Confirm, 52W
Proximity and Trend Filter definitions. Each defaults to All. Counts hold the other chip groups
fixed within the current scope; FII's holding filters are included. Keep search and score
selections across chip repaints, and keep scanner cards, exports and price-refresh candidates
within the selected chips — the cards and the export, that is: the per-tab live-quote button that
used to POST the filtered tickers to `/api/live-prices` is gone, replaced by the app-wide Refresh
registry reading one collected `/api/breakouts` capture, so there are no per-row quote candidates
left to narrow. An id no group offers falls back to that group's default rather than reaching the
predicates, where it would empty the table while the chip bar highlighted nothing.
`scripts/verify-technical-filters.mjs` covers boundary values, missing
data and empty intersections offline. Two browser checks drive them in the real app and both run:
`verify-technical-filters-ui.mjs` is the template's, serves itself and is what CI invokes directly;
`verify-technical-filters-context.mjs` exports a function that runs inside another suite's origin
against that suite's own book, and `verify-glow-parity-ui.mjs` is its caller. Keep them apart — the
two were one file once, and a template merge took the standalone half and silently dropped the call.

**A QUOTE WITHOUT A BASE IS NOT A COMPANY WITHOUT A BASE.** Strong Breakouts regrades a company from
its captured quote whenever that quote is from a later session than the daily file, and the capture
supplies a 30-session base only when Yahoo has published every bar up to yesterday's. It routinely
has not: measured at midday on 17 September 2026, **292 of 610 quotes carried no base — 87 of the
book's 166** — and `decorate()` was writing `null` over each of those companies' daily grade, so
the view read *"0 of 76 companies with a detectable base"* over a book of 166 with nothing on screen
saying where the other 90 had gone. The pill's *74/166* was honest and no reader could get from it
to the count line. `gradeFor()` in `js/data/breakout-live.js` now keeps the daily file's own
grade when the capture has no base, marked `grade_source: 'daily'` and dated by `graded_on`, and
three surfaces print that: an amber *Graded at <date> close* note on the row, a sentence under the
chips counting how many rows are graded that way and how many have no base from either source, and
two export columns naming each grade's basis. **It is the `priceInfo` rule applied to the grade**:
a completed-session measurement is kept, dated, when nothing newer vouches for the row — never
replaced by nothing. The empty table under untouched chips now says what it means — no company is
above its base high — rather than *"no companies match your filters"* to a reader who set none.
`scripts/verify-breakouts-ui.mjs` drives a quote with `base: null` through the real view. The
collector's Upstox history backup (`docs/BREAKOUT-CAPTURE.md`) is what would supply the missing
bases at source, and it is **not configured** on this repository: no `UPSTOX_ACCESS_TOKEN` secret,
no `UPSTOX_BACKUP_ENABLED` variable, so every collector run reports `upstox: not-configured` and
exits 1 on the base count by design.

---

## Running inside the Munshot host — the SDK integration

This dashboard is embedded in the Munshot host as an iframe, and the host hands it the signed-in
reader's **session token** and **selected company** over a postMessage channel. `public/index.html`
loads the SDK bundle, `js/core/sdk.js` holds the one client, `js/core/host-context.js` is the state,
`js/core/host-capture.js` answers the host's two requests, and `js/ui/host-ticker.js` is the only
thing it draws. `scripts/verify-sdk.mjs` asserts the whole of it against the **real shipped
bundle**.

**None of it is required for the dashboard to work.** Served as a plain static site — which is how
`verify-ui.mjs` drives it — there is no host, the client falls back to a no-op, and every feed
paints from its committed snapshot exactly as before. That is a supported mode, not a degraded one,
and nothing may render an error state because of it.

### Four rules, and every one of them fails SILENTLY if broken

1. **The SDK is a classic `<script>` in `<head>`, before `js/app.js`** — never `type="module"`,
   never `async` or `defer`. The bundle is an IIFE: loaded this way the global carries
   `createDashboardClientSdk`; loaded as a module it carries `{ createClient, Client }` instead.
2. **One client, built at import time.** The SDK attaches its window listener in its constructor,
   and `host:init` — the only message that ever carries the channelId — routinely lands before any
   UI exists. A client built from a mount hook can miss it, and a dashboard that missed it renders
   perfectly and never receives a token.
3. **`autoReady` stays at its default, and nothing calls `sdk.ready()`.** The SDK sends
   `dashboard:ready` itself from inside its own `host:init` handler — verified in the bundle:
   `channelId = t.channelId … options.autoReady && this.ready()`, in that order, in one message. A
   manual ready fired from a mount effect races ahead of that, goes out with a placeholder channel
   the host cannot correlate, and the connection never completes.
4. **Context is read with `getContext()` and re-synced on every `onMessage`.** Never
   `await sdk.requestContext()` — it returns a **boolean**, and awaiting it is a TypeError that
   takes the page down.

`verify-sdk.mjs` asserts each of these from the host's side: nothing is sent before `host:init`,
**exactly one** `dashboard:ready` comes back on the host's own channel, and a later
`host:context:update` repoints the view without a reload.

### Where the token may be sent, and where it may NOT

A session JWT is the reader's identity, so this is a security boundary rather than a convenience.
`authHeaders(path)` in `js/core/host-context.js` is an **allow-list**, and the default is no header:

| Target | Header | Why |
| --- | --- | --- |
| our own `api/…` routes | **yes** | same origin; the Worker forwards it to the Munshot upstream it was issued for |
| `*.muns.io` | **yes** | the issuer |
| `data/*.json` | **no** | committed static files need no credential, and one would cost them their cache entry |
| the Concall Deep Dive Worker, the chatter API | **NO** | separate deployments on other origins. Sending a reader's Munshot JWT to a third party hands it a live credential on every poll, and there is no "it is only a read" version of that |

The predicate is asserted at all six boundaries, including a hostname that merely *ends* like
`muns.io`. Add a call site by spreading `...authHeaders(path)` into its headers — never by
remembering which paths are which.

### The Worker may use the forwarded token, but only where it has none of its own

`withCallerToken(env, request)` in `worker/muns.mjs` fills an **absent** `MUNS_TOKEN` from the
caller's bearer and changes nothing otherwise. A configured secret always wins, so a deployment
that has one behaves exactly as it did. What it buys is the `no-token` state — a hard failure on
screen today that needs an operator in the Cloudflare dashboard before News, Announcements, Insider
Trades, stock search, the investor books or Ask Research can show anything.

**Read the note above that function before giving this env to a new route.** These routes share
URL-keyed edge-cache entries, which is safe only because every upstream behind them returns MARKET
data — the same filings, the same books, whoever asks. A route whose response is specific to the
caller needs its own cache key, or no cache.

### The two host requests, and the rule that governs both

`dashboard.capture.visual` returns a PNG **Blob** of `#dashboard-main`; `dashboard.capture.snapshot`
returns `{ context, selection, data }`. **Neither may throw and neither may return something the
channel cannot carry** — those two failures are indistinguishable from the host's side, because both
produce no response and then a timeout. Every path in `host-capture.js` therefore ends at a plain
object, failures included.

The 512KB cap is measured with `JSON.stringify`, so a **Blob costs ~2 bytes** and is returned
directly — Base64 is measured in full and a screenshot of a wide table blows the cap. The state
snapshot is real JSON, so it carries the route, the scope and per-source **counts**, never rows: a
snapshot that tried to be the data would be dropped on exactly the tabs worth capturing. Tabs
contribute through `registerSnapshotSource(id, fn)` rather than this module importing eleven tabs.

### The host's ticker is a chip, not a fourth scope

Every tab here is a multi-company screener whose row set is decided by the scope toggle. A host
selection silently narrowing all eleven would be a scope the toggle does not show and the reader did
not set — and the scope is the most important fact about any number on this page. So the selection
is one chip in the header that opens General Alerts filtered to that company, on the route AI Alerts
already uses.

**So there is nothing here to gate on a null ticker.** The published pattern says a ticker-bound
widget shows an empty state and sends no ticker-dependent request when the host has selected
nothing; not one widget in this dashboard is ticker-bound and not one request takes a ticker from
the host, so the honest rendering of "no selection" is **no chip at all** — never eleven tabs of
*No stock selected* over feeds that are complete without one. A null token is the same: transient
on load, permanent off-host, and never a page-level error. Where a feed genuinely cannot be read
for want of a credential, the existing `no-token` / `unauthorised` states already say so by name.

---

## Overlays are modal to the keyboard too

`openDrill`, `openModal` and `openWorkspace` all call `trapFocus()` (in `js/ui/screener.js`), which
sets `role="dialog" aria-modal="true"`, moves focus in, keeps Tab inside, and restores focus on
close. If you add a fourth overlay, use it — without it a keyboard user is left tabbing through the
page behind a panel they cannot see, and closing it drops focus to `<body>`.

Every `<th>` carries `scope="col"`. The verification suite fails if one does not.

---

## The live earnings feed — the one per-request live surface

Everything else in this dashboard is live *on a schedule*: a GitHub Action scrapes, commits, and
the site serves a file. The Earnings Hub is live *per request*. `worker/index.js` proxies
Moneycontrol behind a 30-second edge cache and the browser polls it, so a company that files at
14:32 is on screen by about 14:33 with no Action run and no rebuild.

Four rules hold it together:

1. **One normaliser, two consumers.** `worker/mc.mjs` is pure and dependency-free (`fetch` is a
   parameter), imported by both the Worker and `scripts/scrape-earnings.mjs`. That is what stops
   the committed fallback from disagreeing with the live route about shape.
2. **The proxy exists for politeness and for the fallback, not for CORS.** Moneycontrol sends
   `access-control-allow-origin: *`, so the browser could call it directly. Going through the
   Worker means a thousand readers cost the upstream one fetch per cache window, and gives us
   somewhere to serve the last committed snapshot from when it breaks — labelled `degraded`, never
   as an empty "no results".
3. **Refresh the cache on every tick; repaint only on a STRUCTURAL change.** Prices move
   constantly. An early version fingerprinted the price too, so the 1,300-row table rebuilt every
   30 seconds and threw away whatever the user had sorted. The fingerprint now covers identity and
   the reported figures only.
4. **The fingerprint must be order-independent.** The payload arrives in Moneycontrol's sort order
   while the cache is held in ours; anything order-sensitive reports "changed" on every single
   tick. It sums per-row hashes for exactly this reason.

### A percentage across a sign change is not a growth rate

169 of 1,319 companies in a full quarter — **13%** — report a profit move where the sign flips.
Moneycontrol gives all of them a plain percentage. Rendered as a coloured number they lie:

- **Loss in both periods.** Vodafone Idea's "+43%" is a loss narrowing from ₹6,608 Cr to ₹3,754 Cr.
- **Loss → profit** and **profit → loss.** A change across zero has no percentage at all.

So `classifyChange()` tags every metric with a `kind`, `pct` is null wherever no honest percentage
exists, and the UI renders a labelled pill instead of a number. This is the same failure mode as
the `op_vs_pat` rule in the earnings model — **check every growth figure for it.**

### And a count of zero is not always a count

The same trap wearing different clothes. On 14 Aug 2026 Moneycontrol's results-calendar endpoint
began answering `0` for every date in a 25-day window — HTTP 200, `success: 1`, right columns,
twenty-five rows, every count zero. The date strip rendered as em dashes on a day 235 companies
were reporting, because zero is a value a count can legitimately take and nothing distinguished
"none report" from "we could not read it".

**An upstream that returns zero on failure makes every zero ambiguous**, so the resolution has to
come from evidence rather than from the number: the committed capture holds real counts for those
dates *and names twenty companies on each*, and a count of zero above twenty named companies is
self-contradictory. `handleCalendar` in `worker/index.js` substitutes the capture's counts when the
live strip carries no non-zero count anywhere and an overlapping capture does, and says so with
`countSource`. A genuinely empty window fails that test, which is the point.

What it does **not** do is fall back to `indexId=B`, which was healthy and returning 451 where NSE
returned 258 — that is the BSE universe, a different measurement, and serving it under the previous
label would be answering a question nobody asked. **Check every counter, total and length for this
before rendering it.**

### Market cap is computed, not stored

`mc-ticker-map.json` holds the **share count**, not the market cap. The browser multiplies it by
the price on the current tick, so the column is correct now rather than as-of the last refresh.
Verified against Moneycontrol's own figure to the rupee.

### Joins that can legitimately miss

scID → ticker (1,319/1,319), ticker → market cap and industry, and (ticker, result date) → the
result-day close (1,312/1,319). Every miss renders as an em dash and the coverage note under the
table counts them. **A dash means "not joined"; it never means zero.**

### The calendar has one meaning: scheduled earnings events

The Earnings Hub keeps the two questions in separate views:

| View | Source | Meaning |
| --- | --- | --- |
| **Earnings Calendar** | `/api/earnings-calendar` | scheduled result publications and upcoming con-calls on the selected date, past or future; every row labels its event type |
| **Earnings Reported** | `/api/earnings` | who has filed this quarter and what they reported |

Do not select between them by date. On 2 Sep 2026 Moneycontrol's calendar listed Technocraft
Ventures and BSE-only Vivanta Industries, while the filings feed had only Technocraft. Switching a
today/past Calendar date to filings made a source-labelled screen display one row where the linked
source displayed two.

The result count and rows both use `indexId=All`. The first page comes from `/earnings-widget` and
the Worker follows every `/pagination/earnings-pagination` page. Screener's authenticated
`/concalls/upcoming/` list is collected across every page every 15 minutes and appended as rows
labelled **Con-call**; it is never relabelled as a result. A complete combined response has
`scheduledCount === rows.length`. A live-count/captured-list race can still disagree; omit the
rendered total in that state instead of presenting mixed observations as one fact.

The mounted calendar revalidates its selected date every minute through `core/live.js`, pauses
while hidden and checks immediately when visible again. Keep this visibility-aware poll when
adding sources: a fresh backend is not a fresh open dashboard if its first response lives forever.
Failure and recovery are visible changes even when the rows are identical: notify the mounted
Calendar after updating its error state, including the first successful retry after a 503. Keep
saved responses and their source times through route outages, and load Calendar independently of
Earnings Reported. `scripts/verify-earnings-calendar-ui.mjs` guards this recovery in both scopes.

**Calendar scope is permanent product memory, not a per-source choice.** Resolve each event to a
ticker before the client calls `filterByScope()`. Portfolio and Watchlist include only matching
tickers; Universe keeps unresolved events so coverage gaps remain visible. Never let a new calendar
source bypass this path, and never guess a ticker merely to make a narrowed scope look fuller.

The date strip has its own trap, and it is a UI one. It used to request a window around the
**selected** date, so every click merged new chips in and slid the existing ones along; then the
panel rebuild reset the scroll container to zero, its oldest date. Between them, picking a date near
the right-hand end left the reader staring at a fortnight ago with their selection off-screen. The
window is now anchored on **today** (`stripWindowFor`) and only ever grows to reach a date actually
asked for, and `keepActiveVisible()` restores the scroll offset — keeping the reader's own if the
selection is still visible in it, centring the selection otherwise. **If you rebuild a scrolling
container's innerHTML, you own restoring its scroll position.**

---

## The header and notification inbox — `js/ui/notifications.js` + `js/core/watch.js`

The header carries the brand, the scope toggle, **one** status pill and a refresh button. There
used to also be a global search box, a Sources button, a green *"Live · just now"* chip and a white
*"Updated 52 minutes ago"* chip. The two chips are the instructive removal: they made competing
claims about the same subject, and the green one tracked the 20-second heartbeat — a poller whose
"fetcher" returns `Date.now()` without asking any server anything — so it read *"just now"* whether
or not a byte had been confirmed in an hour.

- `statusControl()` in `components.js` is the replacement: `● Live · updated 4m ago`, on
  `live.getLastDataTick()`, plus a refresh button that **says what it found** (`Up to date` /
  `3 new`) rather than spinning and vanishing.
- `live.register(id, { synthetic: true })` keeps a poller out of `getLastDataTick()`. The heartbeat
  is the only one. **Freshness has to be a claim about data**, so anything that does not talk to a
  server does not get to move that clock.
- **The Sources button and its popup are gone from the chrome.** The status pill is passive.
  Canonical provenance remains in the source registry and export disclosures — and the registry is
  reached from the **page footer**, not from the header. See *An explanation with no door is worse
  than no explanation*: removing the button was right, leaving the registry with no caller at all
  was not.
  **There are two doors to it now, and that is deliberate rather than a duplicate.** The footer
  link opens the full registry as prose — the reference, at the end of the page, where a reader
  who has finished reading goes looking. The lower-left beacon (see *The source beacon*) opens a
  compact view of the same data as one column beside a diagram of it converging on the dashboard —
  the estate at a glance, from anywhere, without leaving the tab. Neither is in the header, which
  is the rule that matters; if one of them ever has to go, it is because they read as the same
  control, not because two callers of one registry is wrong.
- `live.refreshAll()` ticks every **running, non-synthetic** poller and resolves when they settle.
  It deliberately does not start stopped ones: a stopped poller belongs to an unmounted tab.

### Notifications: quiet arrivals in the header

`notifications.push({ key, kind, title, detail, href })` adds an unread item to the header bell.
The user's 15 September 2026 request replaces the old lower-right pop-up stack: arrivals never
open a panel, animate, play a sound or expire after a few seconds. One red dot indicates unread
items. Clicking the bell opens a compact list; opening alone does not mark everything read.
Opening an item or using its check marks it read; the cross dismisses it. The header also offers
Mark all as read. Escape, outside click, focus leaving the panel and navigation close the list.

Stable keys deduplicate arrivals, including previously dismissed events after reload. The existing
watcher still suppresses initial source backlogs and keeps the existing feed cadence and factual
wording. The inbox renders thirty items at a time with Show older updates; that presentation
window never deletes unread entries or source history. Read items remain until dismissed.

`core/notification-inbox.js` stores public items and read/dismiss receipts on this device, merges
receipts from other tabs, and keeps session data readable if storage fails. Private research
completion detail and session links stay in memory and clear on host-session changes; only their
dedupe/read receipts persist.
Notifications are not shared desk state and are not an archive of everything the sources publish.
The reader-opened panel is below drill/workspace/modal overlays and supports keyboard focus,
light/dark appearance, small screens and the normal returning-session upgrade path.

**The watchers run app-wide, and that is the whole point.** `startLive` / `stopLive` are owned by
the tab that shows a feed — right for a table, useless for an alert, which is only worth having if
it fires while the reader is elsewhere. So `watch.start(live)` holds its own claim on both pollers
and `watch.ensureRunning()` re-asserts it after every route change, because the tab you just left
called `live.stop()` on the same id. This is affordable **only** because both feeds are conditional:
an unchanged con-call tick is a bodyless 304 and an unchanged results tick is the ~30KB prices
projection. Without the caching layer, watching two feeds app-wide would be indefensible.

---

## Live engine — `js/core/live.js`

```js
live.register('concall-live', { intervalMs: 5000, fetcher: myDeltaFetcher });
const off = live.subscribe('concall-live', (payload) => paint(payload));
live.start('concall-live');   // in render()
live.stop('concall-live');    // in destroy(), and call off()
```

- Pollers run only while started **and** the document is visible; they pause on hidden and
  refetch immediately on return.
- Exponential backoff on error, capped at 60s. Errors never reach the UI.
- Swap mock → real by changing one argument: `live.realFetcher('/api/technicals')`.
- **`live.mockFetcher(path)` re-reads `path` on every tick and jitters its numbers.** That is fine
  for a small file whose numbers are meant to breathe, and wrong for anything else — a feed with
  real figures must poll the real route, and jittering quoted speech would invent words nobody
  said.
- **A tick that early-returns from `tick()` never reschedules.** The `!running || hidden ||
  inFlight` guard has no `finally`, so a fetcher that never settles kills the poller silently —
  no error, no tick, just a feed that quietly stops. If you write a fetcher, make sure every path
  through it resolves.

---

## Never re-download what the reader already has — `js/core/store.js`

The two polled feeds are large: the results payload is **1.1MB** and the con-call scan **450KB**,
and both are polled every 30 seconds. Every loader used to fetch with `cache: 'no-store'`, which
forbids reuse outright, so a single open Earnings Hub tab pulled **1,135KB per tick — ~136MB an
hour** to discover that nothing had changed. Fixing that is what `core/store.js` and the ETag
layer in `worker/http.mjs` are for.

Measured, end to end in Chromium: cold visit **2,388KB** → reload **5KB** → one unchanged poll
**0.3KB**.

Three mechanisms, and each is load-bearing:

1. **A content ETag on every GET route** (`withTag` / `revalidate` in `worker/http.mjs`, shared by
   the Worker and any local stand-in). A matching `If-None-Match` gets a bodyless 304.
   The tag is computed over the payload **minus the volatile keys** — `fetchedAt`, `servedAt`,
   `resolvedOnTheFly`, `unresolved`, `contentTag` itself. Miss that and the tag changes on every
   request while the content does not, and the 304 never fires. `stableJson` drops them with a
   replacer rather than a field list, so a field added next month is covered automatically.
   **The test that matters is that the tag survives an edge-cache expiry**: the Worker re-fetches
   upstream, re-normalises, re-stamps the timestamps, and must still produce the same tag.
2. **A persistent store** (IndexedDB, `js/core/store.js`). First paint comes off the device with
   no network at all; the committed snapshot is fetched last and only when the store is empty or
   the live route is unreachable. **The store holds the server's own bytes under the server's own
   tag** — never a locally patched copy. That pairing is the entire basis for trusting "you
   already have this", and price updates are folded into memory only, never written back.
3. **A prices-only projection for the results feed**, `GET /api/earnings?fields=prices` — scID →
   `[ltp, changePct]` plus a `structureTag`, ~30KB against 1.1MB. This exists because the results
   feed is the one place a conditional GET alone buys nothing: `ltp` moves on every tick during
   market hours, so the full representation genuinely changes every 30 seconds even when not one
   reported figure has. The client re-fetches the full feed exactly when `structureTag` moves,
   which is when a company has filed or revised. **The con-call route deliberately has no
   projection** — nothing on a con-call row moves on a tick, so the 304 does the whole job there,
   and a merge path that could drift from the server's truth would be complexity for nothing.

Rules:

- **Do not hand-roll the conditional request.** `cache: 'no-store'` plus your own `If-None-Match`
  is the obvious implementation and Chromium kills it: the 304 response is aborted with
  `net::ERR_ABORTED` a couple of seconds later, the fetch rejects, and because pollers swallow
  optional errors the symptom is not an error — it is a feed that silently stops updating. Use
  `cache: 'no-cache'` and let the browser send the validator. `conditionalJson` then compares the
  response ETag against the stored one **before** reading the body, so an unchanged tick still
  skips the parse.
- **`no-cache` for committed static files, never `no-store`.** `no-store` forbids reuse; `no-cache`
  revalidates and reuses. That one word was ~800KB per visit.
- **Fetch committed files through `revalidatedJson`, never a bare `fetch`.** It shares the promise
  per path, and that is a different saving from the HTTP cache: two modules asking for
  `universe.json` in the same tick have nothing to revalidate against, so both download in full.
  Measured, twice each: 163KB for `universe.json`, 249KB for `mc-ticker-map.json`. Only the promise
  is shared, never the parsed value — a later call still revalidates, so this can never serve a
  stale file, only stop the same one being fetched twice at once.
- **The shell blocks on what the first paint needs and nothing else.** `app.js` splits
  `CRITICAL_SOURCES` (the book — `coverage` backs the scope toggle and every research tab reads it
  synchronously) from `DEFERRED_SOURCES`, which start immediately and are awaited by nobody. It was
  seven files and ~825KB in front of the first pixel, including a 347KB shareholdings file read by
  one sub-view and a 232KB mock corpus read by one other. Two rules if you add a file:
  **the deferred object is mutated in place**, because `ctx.data` is the same reference every
  mounted tab holds — replacing it would leave them all with the empty one; and **the consumer
  waits, rather than rendering early.** Super Investors → Institutions does so via
  `whenDeferredData()` and `filed.load()`. An unprimed
  Institutions renders an empty book, and an empty book on screen is a claim that nobody holds
  anything.
- **Caching must never cost freshness, and it must never be able to claim freshness it lacks.**
  `meta.origin` says where this paint came from (`live` / `store` / `snapshot`) and
  `meta.checkedAt` when the server last confirmed it — a different fact from `meta.fetchedAt`,
  which is when the upstream was read. A 304 moves the second and not the first. `deliveryNote()`
  in `js/ui/sources.js` renders both, and both Live pills carry it.
- A store miss is never an error. It means "fetch it", which is what the code did before the store
  existed. Private windows and disabled storage fall back to an in-memory Map, and
  `isPersistent()` reports it so the UI can say so.

### When the wait is latency, not bandwidth — the Superstar Investors case

The layer above solves *bytes*. It does not solve *round trips*, and one feed here is bound by the
second: Superstar Investors is **ninety-one separate requests** — the list, then one page per book,
because each is a separate scrape upstream. Conditional fetching already made a return visit nearly
free in bytes (every unchanged book is a bodyless 304), and the view still took seconds to fill,
because ninety-one confirmations four at a time is twenty-three sequential waits.

So `js/data/super-investors.js` reads **everything it already has before it asks the network
anything**:

1. **Pass one** rebuilds the whole view out of IndexedDB, with zero requests, and paints. `load()`
   resolves here — the caller's `then` should fire on the paint it can already make.
2. **Pass one and a half** fills whatever the device did not have out of the **committed
   snapshot** — `public/data/super-investors.json`, every book in one file, written by
   `scripts/scrape-super-investors.mjs`.
3. **Pass two** revalidates in the background and repaints **only** the books whose bytes actually
   changed. `conditionalJson` reports a 304 as `fromStore`, so an unchanged book emits nothing at
   all — otherwise the grid would rebuild ninety times to display what was already on it.

**A DEVICE CACHE DOES NOTHING FOR A READER WHO HAS NEVER OPENED THE TAB, and that reader is the one
who waited.** The two-pass arrangement above made a *return* visit instant and left a first visit at
ninety-one requests — most of a minute of the grid filling in, and the state the tab was actually
found in, because a reader who navigates away mid-walk comes back to a half-warm cache and pays for
the rest. The snapshot is the half that was missing, and it is the same answer every other bulk feed
here already had. Measured, cold device, no `/api/` route reachable at all: **414KB (69KB over the
wire), one conditional GET, grid complete in ~1.1s.**

Two rules for it, and they are the filings snapshot's rules:

- **A book the capture could not read is ABSENT, never empty.** It goes under `failed` with a
  reason and is fetched live; writing it as a book holding nothing would report an outage as a fund
  that sold everything. The script refuses to write below 80% coverage at all.
- **The device's copy always wins over the file**, because those bytes were confirmed by the server
  later than the file was captured. The snapshot only ever fills gaps.

Three rules make that safe, and they are the same ones the store rests on generally:

- **`meta().origin` may never claim a freshness that has not been confirmed.** It distinguishes
  three: `snapshot` for the committed file, `store` for this device's cache, and `live` only once
  every painted book has been confirmed against the server **in this session**. A book the second
  pass deliberately skipped is *unconfirmed*, not confirmed — see below. The value remains the
  source of truth for stale handling, exports and verification, but Superstar Investors does not
  repeat it as a per-view status pill; refresh status and control already live in the global header.
- **A failed revalidation must not delete a book you already have.** The cached copy is a real read
  of a real filing; replacing it with "could not be read" because a later request timed out throws
  away good data to report a transient network event. Only a book with no cached copy becomes a
  failure. It must not be recorded as *confirmed* either: nothing vouched for those bytes.
- **Never replay a stored failure.** `ok: false` is cached for fifteen seconds upstream precisely so
  a corrected token takes effect at once; painting one from disk would undo that. Pass one refuses
  to seed from anything carrying `ok: false`.

**And pass two must not ask for what the server cannot answer differently.** It used to walk all
ninety-one books unconditionally, so a reader who opened the tab twice in a minute paid ninety-one
round trips to be told nothing had changed. So a book confirmed inside the current window is left
alone, and a return visit costs **one request instead of ninety-one**.

**That window comes from the filing calendar, not from a number of hours.** A super-investor's book
is assembled from the shareholding patterns companies file with the exchanges, and those are filed
once a quarter — nothing else moves it. So `revalidateWindowMs()` asks where the calendar is: inside
`FILING_SEASON_DAYS` of a quarter end companies are still filing and a book genuinely gains lines
day to day, and outside it the next thing that can change any book is the next quarter end. One hard
rule sits above both — **a confirmation older than the most recent quarter end is always re-asked**,
whatever the elapsed time says, or a long hold could straddle a quarter boundary and keep serving
last quarter's book into the new one. That is the failure this is meant to prevent, arrived at by
being too clever about avoiding requests.

Three things keep that from being a freshness claim bought on credit, and all three are asserted:

- a book **never read**, and a book carrying the server's `stale` flag, are always asked for;
- `origin` stays `store` and `checkedAt` reports the **oldest** confirmation behind what is on
  screen, not the newest — otherwise the list's own check would overstate every book beneath it;
- `refresh()` discards every confirmation and asks again, wired to a re-read control in the Live
  pill's modal. A cache that decides on the reader's behalf that a question is not worth asking
  needs a way for them to ask it anyway.

**A repaint is not free either, and per-arrival repainting is the other half of "slow".** The tab
rebuilds whichever of its investor cards, quarterly roll-up or disclosed-positions table is active
from one `onChange`, so ninety arrivals meant ninety rebuilds. Arrivals are coalesced into at most
one
repaint per `EMIT_COALESCE_MS` (a trailing throttle, **not** a debounce — a debounce would keep
deferring while books kept landing and the grid would sit still until the walk finished), and the
derived views are memoised behind a version counter so they are built once per change rather than
once per paint. The walk's final emit is immediate, so the settled state never waits on a timer.
Measured against a twelve-investor stand-in: 14 rebuilds → 2 cold, 13 requests → 1 on return.

Reach for this shape when a feed is **many small requests rather than one large one**. For a single
payload the conditional GET already does the whole job, and a second pass would be complexity for
nothing — which is exactly why the con-call route has no projection either.

---

## Where to look for what

| I need to… | Go to |
| --- | --- |
| Build a tab panel | `js/ui/screener.js` — assemble, don't hand-roll |
| Add or change a scoring model | `js/scoring/` + `js/data/` — see the pattern above |
| Change the technicals pipeline | `scripts/scrape-technicals.mjs` (`TECH_LIMIT=15` for a smoke run) — its universe is the NSE-500 export **plus the book**, deliberately; read *The universe is the index PLUS the book* in `docs/DATA-CONTRACTS.md` before narrowing it |
| Change what counts as a close, or the price-move check | `completedBars` / `dayMove` in `scripts/lib/yahoo.mjs` + `scripts/lib/muns-market-data.mjs` (`MUNS_VERIFY=0` skips the check) — read *A close is a claim about a SESSION* first; `node scripts/verify-bars.mjs` is the test |
| Finish verifying today's flagged moves, or change how often it is tried | `node scripts/verify-price-moves.mjs` (`MUNS_TOKEN=…` for the authenticated quota, `MUNS_VERIFY_BUDGET_MS` for patience) + the cron in `.github/workflows/price-move-verify.yml`; the answers live in `public/data/price-move-checks.json` |
| Price a company the technicals feed is missing | `TECH_FILL_GAPS=1 node scripts/scrape-technicals.mjs` — fetches only what is absent or errored and merges, so it costs one request per gap |
| Change the live-quote refresh | `handleLivePrices` in `worker/index.js` + the refresh bar in `js/tabs/breakouts.js` — read *The upstream is cache-backed* in `docs/DATA-CONTRACTS.md` first. `QUOTE_TTL_S` / `QUOTE_TIMEOUT_MS` / `QUOTE_POOL` / `QUOTE_BUDGET_MS` are **one setting, not four**; re-measure before changing any of them |
| Change the live earnings feed | `worker/mc.mjs` (client + normaliser) then `worker/index.js` (`/api/earnings`) |
| Change the earnings calendar | `fetchCalendarStrip()` / `fetchCalendarDay()` in `worker/mc.mjs`, `parseScreenerUpcomingPage()` in `scripts/lib/screener-concalls.mjs`, then `/api/earnings-calendar` — preserve event-type labels, shared Portfolio/Watchlist/Universe ticker filtering, complete pagination and both freshness contracts in `docs/DATA-CONTRACTS.md` |
| Refresh the calendar capture | `node scripts/scrape-calendar.mjs` (`CAL_BACK`/`CAL_AHEAD` to widen) |
| Change the chatter feed | `js/data/chatter-live.js` + `js/data/sentiment-shared.js` — the browser calls it DIRECTLY and must; read *There is no `/api/chatter`* in `docs/DATA-CONTRACTS.md` before adding a proxy. `changePct` there is mention volume, not price |
| Change News or Insider | `worker/muns.mjs` + `js/data/filings-shared.js`, then the routes in `worker/index.js` — read *Three feeds whose SHAPE is not ours to pin* first |
| Change Corporate Announcements | Keep the exchange-wide base in `worker/bse-ann.mjs` + `scripts/scrape-bse-announcements.mjs`. Additional user-requested company/date lookups use `worker/muns.mjs` + `js/data/announcements-extra.js`; they merge with the table and never replace the base capture or claim universe coverage. The tab is `js/tabs/corp-announcements.js` with two views; Corporate Actions is `js/tabs/corporate-actions.js` underneath it |
| Change a category, its rules or the master list | `ANNOUNCEMENT_CATEGORY_LIST` in `public/js/data/announcement-categories.js`, then bump `CATEGORY_VERSION` so the next index build re-tags — read `docs/ANNOUNCEMENT-RELEVANCE.md` first; tags are topics, never directions |
| Change how relevance orders an item within its day | `relevanceReading()` / `rankKey()` in `public/js/data/relevance.js` (bump `RELEVANCE_VERSION`), and `rankedKey()` / `RECENT_RELEVANCE_DAYS` in `public/js/data/surface-relevance.js` for News and All Alerts — never read a large list inside one sort |
| Change the Corporate Announcements index, its query or its routes | `public/js/data/announcement-index-shared.js` (format + query, imported by runner, Worker and browser), `announcement-index-build.js`, `scripts/build-announcement-index.mjs`, `worker/announcement-index-store.mjs` / `announcement-index.mjs`, `.github/workflows/announcement-index-refresh.yml`; the browser fallback is `announcement-query-local.js` |
| Change "N related filings" | `stitchEvents()` in `public/js/data/event-stitching.js` (bump `STITCH_VERSION`) |
| Change the Important / Not important feedback or the shared model | `public/js/data/relevance-feedback-shared.js` (votes, keys, model), `relevance-feedback.js` (browser + outbox), `ui/relevance-feedback-ui.js`, `worker/relevance-feedback-store.mjs` / `relevance-feedback.mjs` |
| Change the AI Read popup | `public/js/data/announcement-read-shared.js` (prompt, sections, limits), `worker/announcement-read-store.mjs` / `announcement-read.mjs`, `public/js/ui/announcement-read.js` — on request only, exchange documents only, never in the list |
| Change which filings count as routine, or add a filing type | `ANNOUNCEMENT_TYPES` + `RE` in `public/js/data/announcement-types.js` (the brief, alert notes and AI Alerts type filter; Corp Announcements now uses the category master list) — read *Routine filings are switched off by default* first. The order is the definition, a new type starts switched ON on every device, and `node scripts/verify-announcement-types.mjs` asserts the collisions |
| Change the NSE live announcements feed | `worker/nse-ann.mjs` (pure parser + name->symbol resolver, shared) + `handleNseAnnouncements` in `worker/index.js` (live route, edge-cached) + `js/data/nse-filings.js` (browser) + `js/tabs/nse-filings.js` (the scoped table). The browser CANNOT read NSE (CORS null), so it must proxy through the Worker; a full desktop user-agent is required or Akamai 430s it. Resolve by NAME — the filename prefix is only 31% reliable |
| Refresh the NSE snapshot fallback | `node scripts/scrape-nse-announcements.mjs` — reads NSE directly (no token), resolves, commits `public/data/nse-announcements.json`. The live route is the primary read; this is the floor beneath it |
| Change how an NSE XBRL filing is READ, or which URLs may be fetched for one | `public/js/data/nse-xbrl-shared.js` (the pure parser + the `src` allow-list, imported by the Worker too) + `handleNseFiling` in `worker/index.js` (`GET /api/nse-filing`) + `public/js/ui/xbrl-filing.js` (the panel and the one delegated click listener, installed from `app.js`). About one NSE announcement in eleven is a raw XBRL file with no readable twin — read *An XBRL filing is a document* in `docs/DATA-CONTRACTS.md` first. A fact is an element with a `contextRef`, a repeated section is a context, values travel verbatim, `row.url` keeps NSE's own address, and a modified click still gets the raw file. `node scripts/verify-nse-xbrl.mjs` and `scripts/verify-nse-xbrl-ui.mjs` are the tests |
| Change how many days of announcements are kept | `ANN_KEEP_DAYS` in `scripts/scrape-bse-announcements.mjs` — a bytes ceiling, ~900 filings a weekday |
| Change the tracked news keywords, or what a Topic filter offers | `public/js/data/news-keywords.js` — the whole vocabulary is one array; read *Thirty words that make a search feed usable* first. A keyword is a topic and must never become a direction, and `namesCompany` marks a row rather than dropping one |
| Speed up a per-row helper on a hot path | memoise it on the row object in a `WeakMap`, validated on the fields it reads — read *A per-row cache is keyed on the row object* first; `scripts/verify-hot-path-memo.mjs` is the test |
| Make a long rebuild or ranking stop blocking the page | write it as a generator and drive it with `runSteps` / `runStepsInSlices` from `js/core/slices.js` — read *One implementation, two drivers* first. The synchronous drive stays the reference, the sliced drive must `deepEqual` it, an abandoned drive resolves to `undefined`, and whatever the synchronous read will touch is warmed in slices first through the collector's `touch` |
| Change what makes a news story material to General Alerts / AI Alerts | `newsSignal()` in `js/data/daily-alerts.js` — it raises IMPORTANCE only, never direction, and the suite asserts that on a risk word |
| Change what makes a FILING material | `announcementSignal()` + `BSE_CRITICAL_IS_MATERIAL` in `js/data/daily-alerts.js` — read *A borrowed flag is not a materiality rule* first. One predicate, stated inputs; BSE's critical flag is reproduced and is not the gate |
| Change the volume/breakout alert, or its threshold | `VOLUME_X` and the participation branch of `fromTechnicals` in `js/data/daily-alerts.js` — volume is neutral because the tape does not say which side it was |
| Change which cross-feed patterns AI Alerts names | `CONFLUENCE` + `confluenceOf()` in `js/data/ai-alerts.js`, rendered by `confluenceMarkup()` in `js/tabs/ai-alerts.js` — read *Correlation is the product* first; a leg must key on the feed's own published threshold, not a new one |
| Change which companies News searches | `tickersFor()` in `js/tabs/filings-tab.js` — the scope decides, and the committed snapshot is what paints. The picker is gone: read *And the third feed did not get this treatment* first |
| Change the market-news feed | `worker/mc-news.mjs` + `worker/rss-news.mjs` (parsers) + the two scrapers + `js/tabs/market-news-view.js` — read *An upstream neither the browser nor the Worker can read* first. Do **not** add a Worker route; Moneycontrol, Mint and Economic Times all 403 it with the same 24-byte body |
| Add a news publisher | one entry in `FEEDS` in `worker/rss-news.mjs`, then a row in `js/ui/sources.js` and `docs/DATA-CONTRACTS.md`. **Check the newest item's date first** — Moneycontrol's own RSS answers 200 with well-formed XML whose newest item is from April 2024 |
| Refresh the market-news capture | `node scripts/scrape-mc-news.mjs` (`MCNEWS_FULL=1 MCNEWS_PAGES=25` for a deep fill, `MCNEWS_DATE_LIMIT=0` to skip the per-story timestamps) and `node scripts/scrape-rss-news.mjs` (`RSS_ONLY=mint,…` to narrow) |
| Change how much news history is kept, or repair the archive | `scripts/lib/news-store.mjs` — `MCNEWS_HEAD` is the FIRST-PAINT size only, never a limit on history; `MCNEWS_RESHARD=1 node scripts/scrape-mc-news.mjs` re-files everything on disk without asking any publisher for anything |
| Change what the news Fetch button does | `worker/github-actions.mjs` + `handleNewsDispatch` / `handleNewsRunStatus` in `worker/index.js` + `watchScrape()` in `js/data/market-news.js` — read *So "refresh" has to mean something else* first. It is POST-only and must stay that way |
| Set up the news Fetch button on a deployment | add a Secret named **`GH_DISPATCH_TOKEN`** in the **Cloudflare dashboard** (*Workers & Pages → this Worker → Settings → Variables and Secrets*) — a fine-grained GitHub token on this repo alone with **Actions: read and write**, nothing more. That is the route on this deployment, which publishes via Cloudflare's Git integration rather than `deploy.yml`. `npx wrangler secret put GH_DISPATCH_TOKEN` does the same from a terminal. `GH_REPO` / `GH_REF` are plain vars in `wrangler.jsonc` |
| Change what the news list orders by, or how far back it scrolls | `sortRows()` + `loadMore()` in `js/data/market-news.js` and the footer in `js/tabs/market-news-view.js` — read *The one hand-rolled list* first. `firstSeenAt` is never an ordering key |
| Change when the news scrape runs | **`triggers.crons` in `wrangler.jsonc` + `scheduled()` in `worker/index.js`** — that is what actually drives the cadence. The `schedule:` block in `.github/workflows/market-news-refresh.yml` is a fallback and is measurably not firing on this repo; read *And in the end GitHub's scheduler had to be taken off the critical path* first |
| Make a committed file reach the live site | **`.github/workflows/deploy.yml` is the only publisher** (since 15 October 2026 it has `CLOUDFLARE_API_TOKEN` and uploads directly, with the prepared `generated-views/` and `capture-status.json` no checkout carries). Cloudflare's Git build stayed connected and replaced each of those uploads seconds later, which left Mutual Funds on the 15 October release; `scripts/check-deploy-publisher.mjs` (the `build.command` in `wrangler.jsonc`) now refuses that build's production deploy. Disconnect it in the Cloudflare dashboard to stop the failing Git build check. `node scripts/verify-deploy-publisher.mjs` is the test |
| Change how those three tabs look | `js/tabs/filings-tab.js` is the shared renderer; the three modules beside it are columns and words |
| Refresh the news / insider snapshots | `node scripts/scrape-filings.mjs` — **universe scope is the default and the scheduled job now uses it**; `FILINGS_SCOPE=book` narrows to the holdings, `FILINGS_LIMIT=20` for a smoke run. It reads **our own Worker**, so it needs no token; `MUNS_TOKEN=…` switches it back to the upstream |
| Change which companies a filings snapshot covers | `FILINGS_SCOPE` in `.github/workflows/company-news-refresh.yml` and `.github/workflows/insider-trades-refresh.yml`. **The scope the tab offers and the scope the capture covers have to be the same scope**; `companies()` still walks the book first, so a truncated run has covered the holdings |
| Change automatic stale-capture recovery | `public/js/data/capture-watchdog.js` + `/api/capture-status` and the fixed workflow routes in `worker/index.js`; keep the browser's 15-minute check / 30-minute retry guard and the Worker's in-flight/cooldown guard together |
| Refresh the announcements snapshot | `node scripts/scrape-bse-announcements.mjs` — no token; `ANN_DAYS=7` to backfill, `ANN_MERGE=0` to replace |
| Change what the Refresh button drives | `js/core/refresh.js` (the registry) + `refreshNow()` in `js/core/watch.js` — read *Work the reader has to ask for* first; a per-company feed must never be registered with `live.js` |
| Change the super-investor feed | `worker/finology.mjs` + `public/js/data/finology-shared.js`, then `/api/super-investors` — read *An upstream that needs a credential* below first |
| Change how a filed-book change is classified | `classifyHolding()` / `isFiledQuarter()` / `filedPair()` / `isMove()` in `js/data/finology-shared.js` — the ONLY classifier; read *A quarter that has not closed is not a quarter* first. Never re-derive a move in a view, and never call a missing percentage an exit without the source's own zero value beside it |
| Change the Superstar Investors view | `js/investors/live.js` — the whole sub-view is that one file |
| Change the cross-book summary in Quarterly Changes | `quarterSummary()` in `js/data/super-investors.js` (the roll-up) + `quarterSummaryBlock()` in `js/investors/live.js` (the panels) — read *Rolling ninety books up into one screen* first; the four figures it refuses to invent are the point |
| Make the Superstar Investors view load faster | `js/data/super-investors.js` (the three passes, the quarter-aware revalidation skip, the coalesced repaint) + `investorRoute` in `worker/index.js` (the edge cache and the last-good fallback) — read *When the wait is latency, not bandwidth* first, and measure with `x-sattva-cache` rather than by eye |
| Refresh the super-investor snapshot | `node scripts/scrape-super-investors.mjs` (`SI_LIMIT=5` for a smoke run) — it reads **our own Worker**, not Finology, so it needs no token; commit `public/data/super-investors.json` |
| Change which date the Earnings Calendar opens on | `defaultCalendarDate()` in `js/tabs/earnings-hub.js` — it is today, in **IST**, and `?date=` and the reader's own click both win over it |
| Add or refresh an AMC portfolio | drop the workbook in `scripts/fixtures/`, add an entry to `FUNDS` in `scripts/import-amc-portfolio.mjs`, re-run it — read *Two disclosures that look identical* first |
| Handle an exchange RENAME (a company now trades under a new NSE symbol) | one reviewed entry in `RENAMED_SYMBOLS` in `public/js/data/announcement-identity.js`, checked against `filing-capture/nse-identities.json` — read *A renamed company keeps its history* in `docs/DATA-CONTRACTS.md` first. Captures are never rewritten; `node scripts/verify-renamed-symbols.mjs` is the test |
| Change how a company name resolves to a ticker | `scripts/lib/company-index.mjs` — `node scripts/lib/company-index.mjs "Some Name Ltd"` explains one match |
| Change the live con-call feed | `worker/stockscans.mjs` + `public/js/data/stockscans-shared.js`, then `/api/concalls` — read *Reproducing someone else's analysis* below first. `/api/concalls` is a UNION OF TWO UPSTREAMS: a half that could not be read travels as `null`, never `[]` — see *One route, two upstreams* below |
| Change the portfolio calendar behind All Alerts' Upcoming view | `scheduleFrom()` / `ingest()` in `js/data/concall-scans.js` (retention), `handleConcalls` in `worker/index.js` (the `null`), and the `screener-portfolio-upcoming` entry in `js/data/alert-sources.js` (the note). `node scripts/verify-portfolio-calendar.mjs` is the test |
| Change the Con-call tab | `js/concall/scans.js` — the whole tab is that one file |
| Change the Deep Dive column or panel | `js/concall/deep-dive.js` (panel) + `js/data/deep-dive.js` (transport) — read *Triggering someone else's pipeline* below first |
| Change what a Deep Dive report keeps on the device | the saved-report block in `js/data/deep-dive.js` + `KEYS.deepDiveReport` — a report costs a metered run, so read rule 5 there before shortening anything |
| Refresh the con-call snapshot | `node scripts/scrape-concalls.mjs` |
| Change how a growth figure is classified | `classifyChange()` in `worker/mc.mjs` — read the sign-change rules above first |
| Refresh the earnings snapshot / ticker map | `node scripts/scrape-earnings.mjs` (`REFRESH_ALL=1` to re-resolve share counts) |
| Add result-day base prices | `node scripts/scrape-result-returns.mjs` — incremental, one call per new result |
| Add or remove a company from the book | **In the family repository** — `techmuns/Sattva-Family`, `src/data/sattvaData.ts`; the sync brings it here. Then `node scripts/sync-family-book.mjs` (`FAMILY_REPO_TOKEN=…`, or `FAMILY_BOOK_PATH=` a local clone) and commit `scripts/fixtures/family-book.json` + `public/data/portfolio-companies.json`. A new ISIN gets its reader-facing name in `DISPLAY_NAMES` in `scripts/resolve-portfolio-companies.mjs`; a line no feed can place goes in `CONFIRMED` / `BSE_ONLY` / `NOT_LISTED_EQUITY` there, keyed by ISIN |
| Set up the automatic book sync on a deployment | add a Secret named **`FAMILY_REPO_TOKEN`** to this repository (*Settings → Secrets and variables → Actions*): a fine-grained token on `techmuns/Sattva-Family` alone with **Contents: read**. Optionally have that repository POST `repository_dispatch` (`family-book-updated`) here on push — the snippet is in `docs/DATA-CONTRACTS.md` |
| Change the device-local scope editor | `js/ui/scope-editor.js` (modal) + `js/core/scope-lists.js` (Portfolio/Universe overlay) + `js/core/watchlist.js` (Watchlist) + `/api/stock-search` in `worker/index.js` / `worker/muns.mjs` |
| Change what the Portfolio scope filters by | `js/data/coverage.js` — read *What "Portfolio" means* above first. It is the only portfolio data here: names and sectors, never a quantity or a value |
| Change the Family Book's Direct Equity view, its columns or its drill | `js/tabs/family-book-equity.js` (the view) + `directEquity()` / `directEquityTotals()` in `js/data/book.js` (the rollup) — read *ALL HOLDINGS \| DIRECT EQUITY* first. What is summed must be summable: a return is re-derived and labelled, a price is left per statement, an IRR is reproduced and never blended. `node scripts/verify-direct-equity.mjs` and `scripts/verify-direct-equity-ui.mjs` are the tests |
| Change a Portfolio or Watchlist column, or what a derived figure means | `js/tabs/portfolio.js` / `js/tabs/watchlist.js` (headings, cells, export) + `js/data/research-sheets.js` (rows, defaults, TSR, alpha, XIRR, weight) + `js/data/sheet-math.js` — read *Portfolio and Watchlist — the desk's two sheets* first. A missing input is named, never zero, and CMP / market cap stay read-only. `node scripts/verify-research-sheet.mjs` and `scripts/verify-research-sheet-ui.mjs` are the tests |
| Change what the desk may type into a sheet, or the shared sheet's route | `public/js/data/research-sheet-shared.js` (the one definition, imported by the Worker too) + `worker/research-sheet-store.mjs` + `worker/research-sheet.mjs` + `js/core/research-sheet.js`. Edits are INTENTS, never a whole sheet |
| Change the dividend / split / Nifty 500 history behind the sheets | `scripts/scrape-sheet-history.mjs` (`SHEET_HISTORY_LIMIT=5` for a smoke run) + `.github/workflows/sheet-history-refresh.yml`; the live index is `worker/benchmark-quote.mjs`. Never rename the file `portfolio-history.json` |
| Add a statement the client sent directly (newer than GlowVentures') | transcribe it into `scripts/fixtures/client-statements.json` (fund/folio figures only, no personal details), then `node scripts/apply-client-statements.mjs && node scripts/check-book.mjs && node scripts/verify-client-statements.mjs` and commit `book.json` + `managers.json` |
| Change what dated evidence the book carries — trades, capital-gain lots, dividends | `scripts/lib/glow-archive.mjs` (GlowVentures' own precedence and de-duplication rules, reproduced) + the `equityLedger` block in `scripts/build-book.mjs` + the guards in `scripts/check-book.mjs` — read *The dated evidence* in `docs/GLOW-TEMPLATE-SYNC.md` first. The rows go to `public/data/book-ledger.json`, never into `book.json`, and both files are committed by the same `series-refresh` run |
| Read a MEASUREMENT out of the technicals feed | `technicals.rowFor(ticker)`, never `byTicker(ticker)?.cmp` — the latter returns the scored object and its measurements are one level down, so `.cmp` there is `undefined` for every ticker in the feed and the caller silently renders "not in the capture" |
| Add or change a scope | `js/data/scope.js` — the whole vocabulary is there, and every `forScope()` asks it. Read *Three scopes, not two* first; never reintroduce `scope !== 'portfolio'` |
| Change what the Watchlist scope tracks | `js/core/watchlist.js` (the device mirror + sync) + `watchKey` on the table that stars it — read *The star marks a COMPANY* and *The watchlist is a list of COMPANIES, and ONE list for the whole desk* first |
| Change the SHARED watchlist itself — its shape, its conflict rules or its route | `public/js/data/watchlist-shared.js` (the one definition, imported by the Worker too) + `worker/watchlist-store.mjs` + `worker/watchlist.mjs`. Edits are INTENTS, never a whole list; an `add` must name its contributor; a `seed` may not apply over any row that already exists. `node scripts/verify-shared-watchlist.mjs` and `node scripts/verify-shared-watchlist-ui.mjs` are the tests |
| Change the team brief — what is in it, how it reads, when it sends | `worker/newsletter-brief.mjs` (the scan, the stories, the fold, the strict publication window and the broadsheet), `worker/newsletter-schedule.mjs` (the alarm and the send), `worker/newsletter-store.mjs` (subscribers, settings, deliveries and the sent-story ledger), `public/js/data/newsletter-shared.js` (editions, windows, addresses — imported by both sides) and `public/js/ui/newsletter.js` (the header control). Read *The team brief* first. `node scripts/verify-newsletter.mjs` and `node scripts/verify-newsletter-ui.mjs` are the tests |
| Set up the team brief on a deployment | `MUNS_TOKEN` on the Worker sends it; `DASHBOARD_ORIGIN` and `NEWSLETTER_PRODUCT_NAME` are vars in `wrangler.jsonc`; the `NEWSLETTER` binding and `NEWSLETTER_LIMITER` are there too. Subscribe from the header and the alarm arms itself |
| Change who is asked, or how the contributor dropdown behaves | `js/ui/watchlist-attribution.js` (the prompt) + `js/core/watchlist-people.js` (the roster and this device's own name) — read *An addition carries the name of whoever made it* first. Never preselect a name on a device nobody has identified themselves on |
| Change AI Alerts ranking or thresholds | `js/data/ai-alerts.js` — keep it deterministic, retain every contribution for verification without rendering the arithmetic, use the real `coverage.js` book, and test `rankReport()` directly |
| Change what an AI Alerts card SAYS, or how many rows it shows | `plainInsight()` / `leadEvent()` / `plainHeadline()` / `filingClaim()` / `sourceStatement()` / `CLAIM_MAX` / `topEvidence()` / `MAX_PER_SOURCE` in `js/data/ai-alerts.js` (pure and exported) + `EVIDENCE_ROWS` / `byNewestFirst` / `listHeadMarkup` in `js/tabs/ai-alerts.js` — read *Time to insight is the product's only job* first: the sentence is ONE claim, the strongest event's own, so no pattern name, feed tally or filler belongs in it; no new number, and every figure comes from a collector's field; only sentences we wrote may be reworded, and a filing's claim is CHOSEN between its subject, the exchange's description and the exchange's sub-category rather than paraphrased; a clip keeps the untouched wording on the sentence's `title`; a volume reading takes no tone; and the rows are read newest first because the header says so. There is no figure strip and no per-question paragraph: `cardMetrics` is deleted and every figure it held has a place named in that section |
| Add a theme, map a company to one, or change how an indirect story reads | `THEMES` in `js/data/theme-exposures.js` — read *Indirect theme exposure* and `docs/THEME-EXPOSURES.md` first. Every exposure cites the captured source that states it, and a read-across is a mechanism, never a verdict. `node scripts/verify-theme-exposures.mjs` is the test |
| Change which KPIs an alert names, or add a trigger | `TRIGGERS` in `js/data/kpi-impact.js` — read *KPIs in play* first; a rule may name only its group's own KPIs, and every new trap it closes gets a case in `node scripts/verify-kpi-impact.mjs` |
| Refresh company sector classification, or change the KPI ontology | `.github/workflows/sector-kpis-refresh.yml` does it daily and fails naming any listed holding left without a KPI group; by hand, `node scripts/classify-companies.mjs` (Screener; `CLASSIFY_SCOPE=tracked` for the wider universe) then `node scripts/build-sector-kpis.mjs` (`--check-book` to list holdings with no group; `SECTOR_KPIS_CSV=<sector_kpis export>` to reconcile a new ontology); the ontology itself is `scripts/fixtures/sector-kpi-ontology.yaml`, reproduced unchanged |
| Change which investor question a topic bears on, or how a card states it | `js/data/alert-drivers.js` (the one mapping) + `driverReadings()` / `driverChipsMarkup()` in `js/tabs/ai-alerts.js` — read *Earnings assumption, valuation or thesis* first. A reading is a chip on the row whose own record backs it, never a block of its own; it is a TOPIC reading, so the wording stays "could change" and the chip never borrows a direction colour; a second reading on one row prints `+1`; and the layer adds no score |
| Change what folds into one development, or how an item is labelled and led | `js/data/alert-developments.js` (the fold, LINE 1, the labels) — read *One development, one item* first; `node scripts/verify-alert-developments.mjs` is the test. The AI card reads it through `card.developments` / `leadDevelopment` / `topEvidence` in `js/data/ai-alerts.js`; All Alerts through `foldedStream` in `js/tabs/daily-alerts.js` |
| Change the optional AI summary — what the model sees, what it may say, the daily cap | `public/js/data/alert-notes-shared.js` (the contract, shared with the Worker) + `worker/alert-notes-store.mjs` / `worker/alert-notes.mjs` + `public/js/data/alert-notes.js` (the client) + `public/js/ui/alert-note.js` (the drawing) — read *Optional AI summary* first; `node scripts/verify-alert-notes.mjs` is the test |
| Change archiving on AI Alerts | `js/core/ai-mute.js` (the store) + the `archived` filter and the Archive / Restore buttons in `js/tabs/ai-alerts.js` — a record is keyed to the evidence it was given for, so a card returns on its own when stronger evidence arrives |
| Change what the precomputed alert pool carries, or how a period is reassembled from it | `public/js/data/alert-pool-shared.js` (the feeds, the captures each reads, the revision rule, the members) + `public/js/data/alert-pool-format.js` (the shard encoding and decoding, shared by the builder and the browser) — read *The collection is done once, on the runner* first; `node scripts/verify-alert-pool.mjs` is the test |
| Change when a pooled feed is taken from the pool, or why it is declined | `read()` / `verifyFeed()` / `deviceExtras()` in `public/js/data/alert-pool.js`, and the `pool` branch of `collect()` in `js/data/daily-alerts.js` — every check is per feed, per read, and a declined feed loads as before |
| Build or publish the pool | `scripts/build-alert-pool.mjs` (`ALERT_POOL_VERIFY=1` re-reads every member) + `.github/workflows/alert-pool-refresh.yml`; the Worker route is `worker/alert-pool.mjs` and `scripts/verify-alert-pool-worker.mjs` drives it in workerd |
| Change the General Alerts tab | `js/tabs/daily-alerts.js` (the view) + `js/data/daily-alerts.js` (the readings) — read *General Alerts* above first. It has **no feed of its own** and must never send a request per company |
| Change General Alerts direction or importance | the exported rules and per-feed collectors in `js/data/daily-alerts.js` — every row carries `signalReason` and `importanceReason`; keep thresholds visible in the source registry and export |
| Change a General Alerts threshold | the exported constants in `js/data/daily-alerts.js` — the source registry, export and tests read those constants rather than retyping them |
| Change which tabs General Alerts reads | `FEEDS` in `js/data/daily-alerts.js` — an entry plus a collector and matching provenance/docs; nothing is special-cased by feed id |
| Change how the Framework drill's Framework view reads — the criterion rows, the source chips, the confidence meter, the Governance gate card | `criterionRow` / `gateBlock` in `public/js/ui/framework-drill.js` + the `.fwd-*` block of `public/css/theme.css` (Glow-palette fallbacks). The sources' markup and con-call links are `ui/framework-cites.js`, shared with the scoring drill; `.fwd-cites` only restyles them as chips. The 5-Minute Idea one-pager is `ui/framework-idea-view.js` and its `.fwi-*` block |
| Change Ask Research's workspace or conversation lifecycle | `js/tabs/ask-research.js`; private portfolio history stays in memory. Questions and bounded evidence go to Claude through AWS Bedrock when a dedicated key is configured; environments without that key use Muns. Stream metadata keeps the provider disclosure current across deployments |
| Change what cancels an in-flight answer, or what survives leaving the tab | `abortGenerations` / `watchEvidenceInvalidation` / `destroy` in `js/tabs/ask-research.js` — read *An answer in flight outlives the tab* first; `destroy()` must not abort, and the invalidation watchers must stay at module level |
| Change where a `[Dashboard: …]` citation links, or make a tab honour `?company=` | `citeResolver()` in `js/tabs/ask-research.js` + `companySeededView()` in `js/ui/screener.js`; the tab's own render seeds its `initialView` from it |
| Change which dashboard evidence Ask Research reads | `js/research/estate.js` — every registered source must keep a catalog/status entry even when its read fails, `load` before `read`, and the packet must stay below the Worker bound **and still carry rows**; read *The budget is measured on what the model receives* first |
| Change what the model receives, or the evidence budget | `js/research/evidence-shared.js` (the provider shape — the Worker imports it too) + `RESEARCH_EVIDENCE_CHAR_BUDGET` / `ROW_RESERVE_SHARE` in `estate.js` — measure with `providerEvidenceChars`, never `JSON.stringify(packet).length` |
| Change how a question names a company | `queryPlan()` + `STOP_WORDS` / `WORD_TICKERS` in `js/research/estate.js` — pure, fixture-tested in `scripts/verify-research.mjs` |
| Change Ask Research's provider, prompt, web-search contract or limits | `worker/research.mjs` + `worker/research-claude.mjs` + `wrangler.jsonc` — the Bedrock adapter owns AWS authentication, model options and SSE completion; keys stay server-side and the route stays same-origin, bounded and rate-limited |
| Change which tab the dashboard opens on | the order of `WORKSPACES[0].tabs` in `js/ui/shell.js` — the array **is** the default; `DEFAULT_ROUTE` in `router.js` should agree |
| Hand the project over | `docs/HANDOFF.md` |
| Regenerate the mock earnings set | `node scripts/gen-mock-earnings.mjs` — seeded, so output is stable |
| Wire the real earnings feed | `docs/DATA-CONTRACTS.md` → "Wiring the real feed" (3 files) |
| Add or change a result scan | `js/tabs/earnings-scans.js` — the definition string and the predicate live in the same object |
| Add or refresh an AMC fund's portfolio | drop the workbook in `scripts/fixtures/`, add an entry to `FUNDS` in `scripts/import-amc-portfolio.mjs`, re-run it |
| Wire another fund's real holdings | one entry in `FUNDS` in `scripts/scrape-institution-holdings.mjs`, then re-run it |
| Build a full-screen analysis view | `openWorkspace` in `js/ui/screener.js` — don't grow the drill panel |
| Change when a pull request merges itself, or why one did not | `scripts/merge-when-green.mjs` (the rules: label, green Verify run for the exact head commit, no conflict, no overlapping code change on main since that run) + `.github/workflows/merge-when-green.yml`. It never checks out pull request code. Each run's summary names every labelled pull request and its reason; `node scripts/verify-merge-when-green.mjs` is the test |
| Run the pre-push checks | `node scripts/verify-ui.mjs` and `node scripts/verify-sdk.mjs` (serve `public/` on :8080 first); `node scripts/verify-research.mjs` and `node scripts/verify-bars.mjs` need no server |
| Change anything about the host handshake, the session token or the capture handlers | `js/core/sdk.js` + `js/core/host-context.js` + `js/core/host-capture.js`, then `node scripts/verify-sdk.mjs` — read *Running inside the Munshot host* first. Every way of getting the handshake wrong is SILENT |
| Change which requests carry the reader's token | `authHeaders()` / `isMunshotApi()` in `js/core/host-context.js` — it is an allow-list and the default is no header. A third-party origin must never be added to it |
| Change what the Worker does with a forwarded token | `withCallerToken()` in `worker/muns.mjs` + the one call in `worker/index.js` — a configured `MUNS_TOKEN` always wins, and these routes share a URL-keyed edge cache |
| Add a server route | the API block in `worker/index.js` — return through `withTag` + `revalidate` so it is conditional like the rest |
| Add/change a tab or sub-view | the module in `js/tabs/`, then `WORKSPACES` in `js/ui/shell.js` |
| Change avatar / tier / status-pill styling | `js/ui/visual.js` |
| Change the header, sub-view picker or tab bar | `js/ui/shell.js` |
| Add a row to the source registry | `js/ui/sources.js` (and `docs/DATA-CONTRACTS.md`) — both doors to it, the footer link and the lower-left beacon, pick it up with no further wiring |
| Change how a reader REACHES provenance | the footer in `layout()` + `wireStaticHeader()` in `js/ui/shell.js` (the registry), and `methodFooter()` + `wireMethod()` in `js/tabs/filings-tab.js` (a tab's own coverage) — read *An explanation with no door* first. The doors go BELOW the content; the header button and the active pill stay gone |
| Add an Ask Research source that fetches nothing | give its builder an explicit `load: null` in `js/research/estate.js` — a builder with neither a `load()` nor that declaration is raised as a registry error, because an omitted one used to throw and wear the upstream's clothes |
| Change what appears in the News feed from X | `js/data/twitter-news.js` (the conversion) + `feedRows()` / `postBody()` in `js/tabs/market-news-view.js` — read *X/Twitter is a SOURCE in the News feed* first; it must stay ONE list |
| Change the Telegram section, or what it says about times | `public/js/tabs/public-chatter.js` + `public/js/data/telegram-health.js`; read `docs/TELEGRAM-INGESTION.md`. Publication dates, successful source checks, readable reports and captured Telegram-only links stay distinct. |
| Change how Telegram posts are collected | `scripts/scrape-telegram.mjs` + `.github/workflows/telegram-refresh.yml`; read `docs/TELEGRAM-INGESTION.md`. Public recent/history phases use bounded requests and atomic checkpoints; source failure artifacts publish before the job fails. No account is needed for public mode. |
| Drive the Telegram refresh on a cadence GitHub actually delivers | `worker/telegram-scheduler.mjs` uses a durable ten-minute timer with the GitHub schedule as fallback. `/api/telegram/schedule` is read-only; `scripts/check-telegram-health.mjs` detects overdue checks, actual alarm gaps and stalled jobs. No scheduler can guarantee external-provider availability. |
| Point the Telegram feed at another channel | The CHATTER archive (`telegram-posts.json`, Public Chatter) stays fixed to `researchreportss`. For BROKER research only, the reviewed allow-list `ALLOWED_CHANNELS` in `scripts/collect-telegram.py` (A9: `researchreportss`, `equityresearchreportsbymwiz`, `equity_reports`) may be read via the API path, each into its OWN capture under `public/data/broker-channels/<channel>.json`, fed only to `build-broker-reports.mjs` (the A5.2 table) — never mixed into the chatter archive. Adding a channel is an edit to that reviewed constant, not an env var; the collector refuses any channel not on the list (`require_reviewed_channel`), and `verify-broker-channels.mjs` / `verify-broker-pdf.py` assert the merge, cross-channel dedupe and the refusal. |
| Change the X account list, or how a handle is read | `js/core/twitter-handles.js` + `js/ui/twitter-sources.js` — the 1–15 `[A-Za-z0-9_]` rule is also in `worker/index.js` and `scripts/scrape-twitter.py` and the three may not disagree |
| Change how X posts are collected | `scripts/scrape-twitter.py` + `.github/workflows/twitter-refresh.yml` — the exit codes are the interface (0 wrote, 2 nothing readable, 3 no credential, 1 a real fault) |
| Set up X collection on a deployment | add an **`X_ACCOUNTS`** repository secret (*Settings → Secrets and variables → Actions*), one `username:password:email:email_password` per line. The dashboard's Add Handle control additionally needs `GH_DISPATCH_TOKEN` on the Worker, and says `Adding…` rather than failing without it |
| Change the FPI Activity view, or what a debt figure means | `public/js/data/fpi-activity.js` (the matrix) + `paintFpi` in `public/js/tabs/macro-research.js` (the table) + `scripts/lib/nsdl-fpi.mjs` and `scripts/scrape-fpi-activity.mjs` (the capture) — read *One sub-view of Macro Research is not a series at all* first. Equity is NSDL's published net investment and debt is the change in their published outstanding investment; the two may never be described in the same words. `node scripts/verify-fpi-activity.mjs` is the test and needs no server |
| Change the team brief — what is in it, how it reads, when it sends | `worker/newsletter-brief.mjs` (the scan, the stories and the broadsheet), `worker/newsletter-schedule.mjs` (the alarm and the send), `worker/newsletter-store.mjs` (subscribers, settings, deliveries), `public/js/data/newsletter-shared.js` (editions, windows, addresses — imported by both sides) and `public/js/ui/newsletter.js` (the header control). Read *The team brief* first. `node scripts/verify-newsletter.mjs` and `node scripts/verify-newsletter-ui.mjs` are the tests |
| Set up the team brief on a deployment | `MUNS_TOKEN` on the Worker sends it; `DASHBOARD_ORIGIN` and `NEWSLETTER_PRODUCT_NAME` are vars in `wrangler.jsonc`; the `NEWSLETTER` binding and `NEWSLETTER_LIMITER` are there too. Subscribe from the header and the alarm arms itself |
| Change the lower-left source beacon | `js/ui/source-beacon.js` + the `.beacon-*` block in `public/index.html` — read *The source beacon* first; it may not reintroduce a header Sources button, and every count in it stays derived |
| Add a reusable chrome widget | `js/ui/components.js` |
| Change the header status pill or refresh button | `statusControl()` in `js/ui/components.js`, wired in `wireStaticHeader()` |
| Change what raises a live alert | `js/core/watch.js` (what counts as an event) + `js/ui/notifications.js` (how it looks) — read *The header, and the alert stack* first |
| Change routing or URL shape | `js/core/router.js` |
| Add persisted state | `js/core/state.js` |
| Add a polled/live data source | `js/core/live.js` + `live.register` in the owning tab |
| Stop a feed re-downloading itself | `js/core/store.js` (client) + `worker/http.mjs` (ETag/304) — read *Never re-download what the reader already has* first |
| Make tab switching faster | `scoreTable` streaming in `js/ui/screener.js`, the measurement-free scope toggle in `js/ui/components.js`, and committed `public/css/tailwind.css` — read *Performance on large tables* first and profile before changing them |
| Change what the shell waits for at boot | `CRITICAL_SOURCES` / `DEFERRED_SOURCES` in `js/app.js` — a deferred file needs a consumer that awaits it |
| Change what the Earnings Calendar shows for a date | `renderCalendar()` in `js/tabs/earnings-hub.js` plus `/api/earnings-calendar` — keep the Calendar scheduled, distinguish Result from Con-call, filter through `js/data/scope.js`, and keep Earnings Reported filed |
| Change what counts as a content change | `withTag` / `VOLATILE_KEYS` in `worker/http.mjs`, and `structureTagOf` in `worker/index.js` |
| Add a cached feed to the device store | give it a key in `KEYS` (`js/core/store.js`) and fetch it with `conditionalJson` — unless the upstream sends no ETag, as the Deep Dive reports do, in which case `readEntry` / `writeEntry` directly and say why in a comment |
| Add a new JSON file | drop it in `public/data/`, add to `DATA_SOURCES` in `js/app.js`, document it in `docs/DATA-CONTRACTS.md` |
| Add a server route | the marked `/api/*` block in `worker/index.js` |
| Understand a JSON shape / unit / source | `docs/DATA-CONTRACTS.md` |
| Understand the roadmap | `docs/SPEC.md` §8 |

---

## Holdings reliability (Glow, 9 September 2026)

`docs/HOLDINGS-RELIABILITY.md` records the current source coverage and the remaining primary-feed
and manager-statement requirements. Investor snapshots now have a dedicated six-hour
`investor-refresh.yml`; remove any duplicate investor capture from the general technicals job.
Every scheduled capture commits straight to `main`, exactly as it does on the Sattva template.
Missing secrets, failed captures and overdue ingestion must surface as failed runs, even when
last-good data and failure metadata can still be published.

**GENERATED DATA COMMITS STRAIGHT TO MAIN. THE PR GATE THAT STOOD IN FOR THAT FOR EIGHT DAYS IS
RETIRED, AND `verify-glow-isolation.mjs` KEEPS IT RETIRED.** From 9 to 17 September 2026 every
capture opened its own `codex/data-*` pull request, and `merge-data-pr.mjs` merged one only on
green Verify AND a review bound to that head commit. The review could not arrive: the Codex
connector does not review a PR raised by `github-actions[bot]`, and it answered a person's PR with
its quota notice. Measured on 17 September: **1,091 open capture PRs, about 120 new ones a day, and
`main` — which is what Cloudflare deploys — still on the 9 September technicals and insider trades**
while every run reported success. Nothing threw and no count was wrong; the data simply never
reached the site. Two hand sweeps recovered the stranded captures (#1094, and the PR that retired
the gate, which also widened `scripts/recover-capture-backlog.mjs` to every feed). Sattva never had
the gate: its writers commit to main with a fetch-and-rebase retry, and Glow's do again —
byte-identical wherever the workflow exists on both sides, so the template sync stays clean. Verify
still runs on every push to main and reports; it no longer stands between a capture and the site,
because one flaky browser assertion had been enough to stop every feed at once. **Check that
captured data reached `main` before believing a green capture run**, exactly as the market-news
rule says to check that a committed capture reaches the live site — and if `codex/data-*`
branches ever strand again, the recovery script unions each feed by its own identity, oldest branch
first, and is re-runnable.

**The gate's own bugs are in git history, not here.** Three rounds of fixes went into it before it
was retired — reading the Verify run that actually executed rather than the never-run
`pull_request` one, asking GitHub again while it still said a PR's mergeability was `UNKNOWN`,
running only for events that could change the answer, and finally waiting out a Verify in progress
because GitHub raises no `workflow_run` event for a run that `GITHUB_TOKEN` dispatched (measured:
97 dispatched Verify completions in six hours and not one gate run after any of them) — and every
one of them was a fix to a mechanism that could not work, because the review it waited for could
not arrive. If a reviewed-data gate is ever wanted again, it needs a reviewer that answers
bot-authored PRs before it needs any of that, and a scheduler that is not `GITHUB_TOKEN` either.

**A flaky Verify assertion on a data commit can still be a real bug.** The All Alerts "visible row
moved 110px / 194px during refresh" failures on a third of the capture branches were the windowed
list carrying the ESTIMATE over rows it had already painted and measuring them a frame later —
closed first on the update path (#1132), then on every paint once a scroller-write trace showed the
deferred measurement re-anchoring on the estimate after a scroll; see *Performance on large
tables*. `verify-windowed-list-ui.mjs` pins the reader's row deterministically through both. When
a browser step fails on a data-only push to main, read the assertion before retrying: it is either
a test reading live data (`verify-research-reasoning-ui.mjs` asserts a market-wrap co-mention
against the shipped capture), a runner-speed budget (the All Alerts "visible
stream completes quickly" clock was one until it counted plain timer steps under the same load instead), or a
product defect the data happened to reach. **Or a wait for the whole network to go quiet.** The Direct
Equity suite's `page.goto` waited for `networkidle`, which is decided by everything the page touches
at boot — Google Fonts, the SDK bundle on S3 and the chatter API on workers.dev, the app-wide
watchers, the capture watchdog, the service worker's first install — and it timed out at 30s on CI
and once locally on a commit that passed on the next run, with nothing in the view at fault. A
browser suite refuses every origin but its own server (`page.route`, as the XBRL suite already
did) and waits for the thing it is about to assert on, by name: the table, its rows, the first
priced cell.

`finology-shared.js` compares consecutive completed calendar quarters throughout the dashboard.
Preserve `quarterlyStatus`: reported, filing_due, not_disclosed, unknown. A legacy null cannot prove
an absence; never convert it into a purchase, exit, or negative General Alert. Off-cycle monthly
columns remain dated observations, not complete quarterly portfolios. Source `fetchedAt` and manager
`syncedAt` are different from disclosure/statement dates. Keep failed books with their original dates;
newer files must not make retained old source data look freshly confirmed.

`holding-evidence.json` carries individually checked primary records and legal-entity relationships.
Associated-fund holdings stay separate from personal and family-account positions. No complete
exchange reconciliation feed is connected; adding one record must never mark a whole book complete.
The common coverage audit evaluates every investor and every family manager. Run
`node scripts/verify-holdings-integrity.mjs` and the investor Changes checks after changing these paths.

## Verification checklist before pushing

```bash
python3 -m http.server 8080 -d public
```

Then run the suite — ~410 Playwright assertions, exits non-zero at the end if any failed
(Chromium is preinstalled — never run `playwright install`):

```bash
node scripts/verify-calendar.mjs
node scripts/verify-portfolio-calendar.mjs
node scripts/verify-research.mjs
node scripts/verify-shared-watchlist.mjs
node scripts/verify-shared-watchlist-ui.mjs
node scripts/verify-direct-equity.mjs
node scripts/verify-direct-equity-ui.mjs
node scripts/verify-research-sheet.mjs
node scripts/verify-research-sheet-ui.mjs
node --max-old-space-size=4096 scripts/verify-alert-pool.mjs
node scripts/verify-ui.mjs
node scripts/verify-sdk.mjs
```

`verify-direct-equity.mjs` needs no server: it primes `js/data/book.js` with the shipped book and
asserts the Direct Equity rollup against it — the value is the equity slice to the paisa, a
single-account company reproduces that statement's own return and average cost, and every refusal
(a partial cost, a blended IRR, a partial dividend set, a first buy read off the tape) still
refuses. `verify-direct-equity-ui.mjs` serves `public/` itself and drives both views.

`verify-shared-watchlist-ui.mjs` needs no Worker and no egress: it stands up the real
`SharedWatchlistStore` behind an in-process `/api/watchlist` and drives **two browser contexts** —
two devices, separate storage, one server — through the real star and prompt. That pairing is the
only arrangement in which *"everyone sees the same list"* is a claim about anything.

`verify-sdk.mjs` is separate because it needs a different fixture: the dashboard inside an
**iframe** with a host on the other end of the channel. It drives the **real** shipped SDK bundle —
fetched once and served to the page from memory, so it does not depend on the browser reaching S3 —
and asserts the handshake from the host's side:

- nothing is sent before `host:init`, then **exactly one** `dashboard:ready` on the host's own
  channel, naming this dashboard — which is what catches a manual `ready()` or `autoReady: false`
- session and market context reach the app through `getContext()`, and a later
  `host:context:update` repoints the view without a reload; a pushed **logout** clears the token
  rather than leaving a stale one, and the dashboard keeps rendering
- every Munshot API request carries `Authorization: Bearer …` and **no committed static file does**,
  driven through the real call sites rather than the helper alone; the allow-list is asserted at all
  six boundaries, including the two third-party origins this app calls from the browser and a
  hostname that merely *ends* like `muns.io`
- `dashboard.capture.snapshot` answers in the documented `{ context, selection, data }` shape,
  naming the scope and route; `dashboard.capture.visual` returns a real PNG **Blob**; an
  unregistered topic is refused **by name**, which is what proves the two real ones are registered;
  and a capture that cannot run answers with a structured error rather than timing out

It covers, beyond the checklist below:

- shell renders with **zero console errors**
- every Research Central tab renders its panel
- every tab that has a statStrip shows 4 cards with the gradient freshness hero as the 4th
  (the Earnings Hub and all three Breakouts sub-views have none by design; a Live pill carries the
  provenance instead, and the suite asserts the modal behind it still names the source, the
  capture time and every figure the cards printed)
- **the Breakouts Live pill is green only when the data earns it**: `freshnessOf` is asserted
  directly at 0h, 22h, 71h, 73h and a week, plus the no-capture-time case, because the shipped
  snapshot only ever has one age
- the sub-view picker switches content, its menu is not clipped by its own card, and the content
  column is full width with no left rail on any tab
- the Portfolio / Watchlist / Universe toggle changes what every tab reports, and the vocabulary
  is in that order — widest last
- **the dashboard opens on Ask Research, in Portfolio scope**; AI Alerts has no sub-view picker and
  its cards are unique by ticker, score-descending and above the surfaced threshold, while score arithmetic stays hidden
- **every AI Alerts card is a labelled sentence and then up to four dated rows, newest first** — no
  figure strip, no per-question paragraph, and the source count still reachable in the list's own
  header; slots go one per source in rounds with **no more than three rows from any one source**,
  counted on the family so NSE and BSE are the one source they are; each row opens its own record,
  and where a reading rides one it names the earnings assumption / valuation / thesis on the row
  that holds that record, worded as what the evidence COULD change rather than as a verdict, in the
  brand indigo rather than a direction colour
- **and that sentence is ONE CLAIM, the strongest event's own** — a statement rather than a label,
  a pattern name, a feed tally (*"Bad signs on 3 sources"*) or filler; the feed and the source's
  untouched wording are on the sentence's own `title`, so a claim chosen from an exchange's
  description or clipped on a word boundary can always be read in full. The identity — the sentence
  IS `whatHappened(card)`, the lead DEVELOPMENT's LINE 1 (`plainHeadline(leadEvent(card))` on a card
  built without developments) — and every branch that builds one are asserted on fixtures,
  because a sign-flip result, a pointer subject and a block deal with a rupee value are properties
  of the day rather than of the rule
- **one development is one item on both alert surfaces**: a filing's exchange copies and the
  reports of it fold under the filing, labelled *Corporate announcement* and opening it; nothing is
  dropped (search, filters and the export read every member); and the AI *So what?* line is marked
  AI, refused rather than repaired when it names a figure the source does not state, and absent with
  its reason in words — `verify-alert-developments.mjs` and `verify-alert-notes.mjs`
- **Portfolio Analytics is gone and cannot be reached**: an old `#/portfolio/...` link lands on
  Research Central with the URL corrected and the tab bar back, every deleted ledger module and
  payload 404s on the served site, and no Ask Research source carries a ledger figure or a route
  outside `#/research/`
- **an answer survives leaving Ask Research**: a same-document navigation away mid-answer really
  unmounts the tab, the answer still arrives and is saved, it announces itself in the alert stack,
  and it is in the conversation when the reader returns with the composer clear — and an unsent
  draft survives both a tab change and a reload
- **Ask Research keeps all fourteen evidence sources represented**, spends its budget on rows (every
  ready source with rows in scope lands at least one, nothing trimmed to make room), resolves a
  company named in lower case to its ticker and leads every carrying source with it, streams the
  dashboard answer,
  makes no unsupported web-search claim, and has no empty-Watchlist shell replacement
- **General Alerts reads exactly the nine feeds behind all eight research tabs** — asserted as an equality, not a floor,
  because a `>=` would not notice the page widening back to feeds it was narrowed away from
- **it reads all eight research tabs**, with company and market-wide News as separate feeds
- **its coverage panel accounts for every feed by name**, distinguishes *has not looked at today*
  from *nothing today* from *could not be read* from *reading…*
- **every General Alerts row carries valid direction and importance plus both reasons**;
  announcement and insider classifiers and `moveSeverity` are asserted directly at their
  boundaries; every event id is unique (compared, not counted); and mounting the tab sends
  **zero** per-company filings requests
- **General Alerts history is complete in the table model but paged in the DOM**: the suite asserts
  more than one retained date, stable unique ids, newest-first date/time order, an 80-row initial
  paint, the next chronological page on internal scroll, full-data counts under the Today filter,
  and an explicit date/time resolution on every painted row
- market-wide news is excluded from a narrowed scope **with the reason stated**, not filtered to
  nothing
- **an empty watchlist gets its own panel on every tab**, saying there are zero watchlist companies
  and opening the Watchlist editor directly from **Add companies to watchlist** — never an empty
  table under a filter the reader never set
- **the star marks a company, not the row it sits on**: on the Earnings Hub the row key is
  Moneycontrol's scID and the watch key is the ticker, starring one row of a company fills the star
  on its other rows, and a legacy composite row key is pruned rather than filed as a company
- the Watchlist scope narrows a feed to the starred companies, an EMPTY one narrows to nothing
  rather than to everything, and the pill prints its own denominator
- **adding to the watchlist asks who is adding it**, records that name against the company, keeps it
  for next time, and adds NOTHING when the prompt is dismissed; unstarring stays one click
- **two devices converge on one list**: a company starred on one appears on the other with the same
  name beside it, a removal reaches it, an outage leaves every row on screen while dropping the
  `live` claim, an edit made during that outage lands when the server returns, and a stale device
  cannot resurrect a company somebody removed
- the URL hash updates; browser back/forward work
- a reload restores the same route and scope
- the top-tab underline scales in on the active tab only
- top cards and table rows open the drill panel; ESC and the backdrop close it
  (the Earnings Hub has no drill by design — its rows are inert and the suite asserts that)
- scoreTable search, header sort, filter select and watchlist toggle all work, and the
  watchlist survives a reload
- **the watchlist star fills when it is clicked** — on the click itself, under the watchlist-only
  filter, and after a reload — and the glyph agrees with what is stored
- **a sub-view's controls do not move when you change sub-view**: measured on both Earnings Hub
  views, same `x`, aligned to the title, below it rather than beside it
- every con-call row's summary link is built on the **document** route, never the company route
  that needs a period we do not have — the shape every link 404'd with
- the con-call panel and drill say the analysis is a third party's and **never print the
  provider's brand**
- **the source registry contains no hand-typed figure**: the book count, the uncovered-lines count
  and the reported-companies count each match what the modules report, and no source describes
  itself with a zero
- the status pill is passive and opens no modal; the source registry still lists every documented source
- the header carries no search box and no Sources button, exactly one status pill reading
  "Live · updated <when>", and a refresh button that reports a result
- an alert renders in the lower-right corner, never announces the same event twice, caps its stack,
  sits behind all three overlays, and never turns a sign change into a growth rate or an
  unanalysed con-call into a score of nil
- layout holds at 1440px, 1024px and 390px with no sideways page scroll
- the Earnings Hub's ten columns fit inside 1440px with no scrollbar of their own, and its
  reported-figure columns recompute to the growth percentage shown beside them
- its column headings stay put while the body scrolls, and its rows are in the upstream's own
  order within the newest date — not merely date-sorted
- the Earnings Hub's YoY/QoQ toggle repoints the comparison columns and the URL, survives a
  reload, and leaves the current-period figure for a given company **identical** under both
- its two filter dropdowns partition the set exactly (STD + CON = all) and combine rather than
  replace each other
- **the book is whole**: every line from the statement is present, each carries a ticker or a stated
  reason it has none, no two lines collapse onto one symbol, the counts add up, every Portfolio-
  scoped row on Earnings Hub / Con-call / Breakouts resolves to a book ticker, and each of those
  pills prints the denominator
- **a landing costs no per-company request**: with a committed snapshot present, mounting a filings
  tab sends **zero** `/api/` requests, registers itself with the Refresh button instead, says how
  current the data is and how many companies have not been checked — and never claims nothing is new
- **all three filings tabs paint themselves from the snapshot and send nothing per company doing
  it** — News included, which used to open on a picker and is now the same deal as the other two;
  its scope pill compares companies with companies rather than articles with companies, and a
  company the scrape searched and found nothing for is **not** rendered as an untitled article
- **the three filings tabs ask the right questions and keep painting the answers**: every news
  request carries exactly one query string, a readable date range and a `q` that is a company's
  **name** with no part of the URL folded into it; all three walks send one request per company
  rather than counting a queue down without asking anything; a repaint still reaches the screen
  **after a scope toggle**, which is the re-render that used to kill the subscription silently; and
  **every rendered row is a row the feed actually holds** — compared, not counted, because the
  position-keyed rows that made News look duplicated always counted correctly
- the CSV round trip parses every row back, and a malformed file names each rejection with its line
- every `<th>` carries `scope="col"`; the three overlays trap focus and restore it on close
- **the two polled feeds do not re-download themselves**: the payload is kept on the device under
  a tag that describes it, a repeat fetch of either transfers headers and no body, the prices
  projection is a fraction of the full feed, the Live pill says where the paint came from, and no
  static-file loader is still using `cache: 'no-store'`
- **a Deep Dive report survives the upstream forgetting it**: with the slug answering `unknown`,
  their index naming nothing and this browser's dispatch record cleared, the row is still marked
  free to open, the report still renders off the device, no new run appears, nothing is
  dispatched, the panel never shows the run screen on the way, and the ribbon says both that the
  copy is this device's and that theirs is gone
- **the super-investor feed does not re-ask for what it has**: the list route reports
  `x-sattva-cache: hit` on a repeat request, a genuine second visit (a real `reload()`, not a hash
  navigation — that would leave the module's memory intact and prove nothing) makes **fewer
  requests than there are investors** while still painting every book, and says `origin: store`
  with a real `checkedAt` rather than claiming to be live; and the panel is rebuilt **fewer times
  than there are books**
- **a first visit does not fetch ninety-one books either**: the committed snapshot carries one per
  investor with a capture time on it and **no unread book written as an empty one**, a cold device
  paints the whole grid from it with no request per investor — on a static origin with no `/api/`
  at all — while `origin` remains `snapshot` over bytes nobody confirmed this session and the view
  adds no duplicate cache, scope or loading tags
- **the Earnings Calendar opens on today**, in IST rather than UTC, with today's chip scrolled into
  view; the selected date remains a schedule rather than changing meaning according to the clock
- **switching tabs does not block on building a table**: the initial markup carries a screenful and
  says how many rows are outstanding, every row still arrives, the row count reports the whole
  visible set rather than what has been painted, and no switch blocks the main thread past 400ms
- **the shell blocks on one bootstrap file**, the book — and a deferred feed still reaches the view
  that needs it rather than that view rendering an empty answer
- **the Earnings Calendar remains the all-exchange schedule on past, present and future dates**;
  Earnings Reported remains the separate filed-results view
- **the date strip holds still**: the selected chip is in view after a click, and the chip set does
  not reshuffle around it
- **a complete Calendar payload has one row per scheduled company across every pagination page**;
  a mixed-time count/list mismatch is never printed as a verified total

> A **SKIP** is the honest answer where the sandbox, not the page, is the reason a check cannot
> run — no egress to the ExcelJS/font CDNs, no Worker on a static origin. Tailwind is local, so
> layout checks still run. The final `zero console errors` check filters those environment failures
> and **prints how many it dropped**,
> so a run that hid a real error behind the filter still shows the count.
>
> The caching checks need a Worker. Against a plain `python3 -m http.server` there is no
> `/api/*`, so they report **SKIP** — which is itself worth seeing, because it exercises the
> snapshot fallback. Verify a caching change against `npx wrangler dev`:
> `node scripts/verify-ui.mjs http://127.0.0.1:8787`. A SKIP there is not a pass.
>
> The super-investor checks additionally need a reachable upstream, and pointing them at the real
> one would scrape somebody else's production on every push. Put a stand-in behind `MUNS_BASE` in
> `.dev.vars` — the two routes it must speak are in `docs/DATA-CONTRACTS.md` — and the block runs
> instead of skipping. That is how the edge cache, the stale fallback and the timeout budget were
> measured, and a stand-in that can be told to 503 or hang is what makes the failure paths testable
> at all.

> Sandbox note: the agent proxy may not reach Google Fonts or ExcelJS. The committed Tailwind
> stylesheet still gives screenshots the shipped layout and colours; the browser falls back to
> system fonts when Google Fonts is unavailable. Export checks report SKIP when ExcelJS cannot load.

## Automatic filing coverage (September 2026)

The company announcement and domestic-filings integrations now share the scheduled
`insider-trades-refresh.yml` capture. See `docs/DATA-CONTRACTS.md` → Automatic company capture
and permanent filing history for the authoritative contract. Do not replace BSE's date feed
with company lookups, discard captured history on an empty/failing response, advance a date
checkpoint after a partial parse, or equate a successful source check with complete coverage.
`company-capture.mjs` owns resumable state; `filing-archive.mjs` preserves BSE/insider events
before recent display windows apply. The frontend exposes coverage gaps and archived rows.
Production activation remains subject to the user's PR-specific deployment authorization.

### Private inline Screener summaries

Read `docs/CONCALL-SUMMARIES.md` before modifying this collector or reader. Paid summary text is
private Durable Object data, never public Git/Actions/browser-persistent cache data. Each call has
one inline action joined by exact source summary IDs. The live Family Office portfolio controls
every discovery, including future additions/exits. Preserve the durable rolling quota, failure
cooldowns, retained history, reader verification and source coverage gaps. Collection is opt-in;
merging this implementation does not enable the production gates or establish live compatibility.

### Investor relevance across Corporate Announcements, News and All Alerts (October 2026)

`docs/ANNOUNCEMENT-RELEVANCE.md` is the contract. Everything stays visible: newest day first, and
within a day the item an analyst would read first comes first (`relevance.js`: category from the one
editable master list in `announcement-categories.js`, company size, any stated amount against market
cap, the sector KPI ontology, direction and source reliability, plus the desk's shared feedback). No
High/Medium/Low label is printed and nothing is hidden or deleted by its rank; routine filings rank
lower. Corporate Announcements is served one ranked page at a time by the `announcement-index:v1`
object over the `announcement-index` Actions artifact (built from the committed captures by
`scripts/build-announcement-index.mjs`), keeps the exchange's subject exactly as filed, shows
Categories, Market cap and "N related filings" (`event-stitching.js`), filters by category and market
cap, and opens the on-request **AI Read** popup (`announcement-read:v1`, exchange documents only,
stored per document, daily budget) when a filing is clicked. Where the index cannot be read, the same
question is answered in the browser by the same code, in slices. News and All Alerts order only the
last seven IST days by relevance, read within a 120 ms budget per sort and the rest in slices
(`surface-relevance.js`): a large retained history must never be read inside one task. Important /
Not important (+ optional Why?) on all three surfaces trains ONE shared `relevance-feedback:v1`
preference; News keeps its click-to-article behaviour and puts the vote behind a separate ⋯. Do not
add per-example rules: a new case is a category rule or a reading weight. Verify with
`verify-relevance.mjs`, `verify-announcements-ui.mjs` and `verify-announcements-runtime.mjs`.

## Momentum Scanner in Glow

The scanner uses the shared pure momentum engine and grouped criteria panel. Thresholds are
URL-backed, both groups remain editable, Both signals combines them by AND, and Reset defaults
preserves scope and other filters. Use Glow’s own palette and export prefix. Missing history,
stale quotes or mismatched sessions/venues are exceptions, never passing stocks. The existing
scheduled daily collector adds warmed weekly/monthly Wilder states and precise MACD state; the
existing quote collector retains a ten-session volume window. No manual production refresh is
authorized by implementing this view. Verify momentum math, reliability, browser layout, original
Glow dropdown-to-tabs upgrades, retained filters and portfolio isolation before release.

### Browser JSON preparation and prepared portfolio transport (12 October 2026)

`core/json-reader.js` sends large JSON bytes to one browser-local `json-worker.js`; `json-codec.js`
shares repeated strings and transfers typed buffers. The page materializes the identical JSON in
8 ms slices. Reconstructible source-cache writes use the worker, serialize per key, and preserve
old IndexedDB entries and failure recovery. The worker has no network access code and expires
after its queue is idle. Keep its entry in the service-worker core and advance the release marker.

`alert-pool-projection.js` derives exact portfolio members alongside the complete AI members.
The reader verifies the complete identity/alias signature, original source revisions and all
span descriptors; new holdings and out-of-book research use the complete source immediately.
The ordinary collector still performs scope, discovery, dedupe and ranking. Preserve original
source/unresolved counts, and save a scoped opening window separately with its exact context;
never replace the universal cache with a portfolio projection. News snapshot adoption and
durable writes stay ordered while yielding, so a newer capture cannot lose or regress records.

Verify with `verify-json-preparation.mjs`, `verify-json-preparation-ui.mjs`,
`verify-alert-pool-projection.mjs`, the existing pool/cache suites and returning-reader
performance/startup checks. Complete source fixtures, IDs and fields are the parity oracle.


**Metric history on the Framework popup (26 November 2026, GLOW-OWNED).** Every figure in "The
numbers" is a button that opens its history: a chart (`ui/series-chart.js`, no library) with a range
selector offering only the ranges the series fills. `scripts/scrape-metric-history.mjs`
(`metric-history-refresh.yml`, daily, resumable) captures Screener's weekly price / P/E / P/B, its
annual tables and its Profit-for-EPS schedule into 256 hashed shards under `public/data/metric-history/`
(one file per company would crowd the deploy's file limit). `data/metric-history-shared.js` is the one
definition of every series: P/E, P/B, ROCE reproduced; market cap, 3-year growth, D/E (a bank's
deposits counted), cash conversion, derived ROE and dividend yield derived here and labelled so. A gap
is null, never 0 or interpolated; a metric with no honest history says so in words. Ask the chart API
with `&consolidated=` for a consolidated company — without it every multiple is standalone. See
*Metric history* in `docs/DATA-CONTRACTS.md`; `verify-metric-history.mjs` and
`verify-metric-history-ui.mjs` are the tests.

Private Markets Intelligence (21 October 2026): News subtabs are Public Market and
Private Market. The separate weekly bulletin sends Monday 09:00 IST through the
existing GitHub newsletter account mutex and active recipient list. Preserve the
regular daily briefs, private encryption/authentication, source gates, retained
claims/history and publication/source-time distinction. Read
`docs/PRIVATE-MARKETS-INTELLIGENCE.md` before changing its clock, matching or delivery.
Private Market follows the scope switch (GLOW-OWNED): Portfolio = rounds of the family's private
companies from the GlowVentures book, Watchlist = watched companies, Universe = everything; exact
company names only. See *Private Market scope* in `docs/GLOW-TEMPLATE-SYNC.md`.

**Themes (GLOW-OWNED, 7 December 2026, C1–C9).** News · Themes is the desk's own sector label (not GICS),
first theme Components for Defence (India), screened B2B2G at the client's request: target = suppliers to
the defence businesses that sell to government; direct-to-government is kept aside. `data/themes.js` holds
each theme's words, its buyer lists and its sourced theses; `scripts/build-theme-tracker.mjs`
(`theme-tracker.yml`) builds `data/themes/<id>.json` from committed captures only. A listed company's
reading comes only from the buyer its own filings name — never inferred; a private company's only from a
word in its own description, labelled a hint. Drivers/blockers are headline words. Sector map, Public,
Private, Updates (NEW since last visit, India only, my holdings) and Theses. Add a theme by adding one
entry to `THEMES`. `verify-themes.mjs` and `verify-themes-ui.mjs` are the tests.
**8 Dec 2026:** the desk creates its own themes on the screen (**+ New theme**: name + words; C4) — stored on
`custom-themes:v1` (`/api/custom-themes`, server-made id, same-origin), copied before each build by
`sync-custom-themes.mjs`, built by the same tracker with no buyer rule. **Programmes** view (C9: defence
programmes named in India filings/headlines) and **Stated order value** (first rupee amount, BSE+NSE copy
counted once, other currencies never converted). **Theses → Found in the news** (C1): headlines naming an
investor/analyst house with the theme's words, rebuilt after each capture.
**22 Dec 2026 (client call G1/G2/G4/G5):** a theme can be made from its NAME alone — the name and its stem
("manufactur*" = any ending; "*" only at the end of 4+ letters) and, where the name is a Private Market sector,
that sector's reviewed words (`SECTOR_TERMS`) plus every round filed under it (`sectors`). The 24 sectors are offered
in the dropdown as "Ready-made sectors", created on the shared store and built only when picked (so the hourly
build is not 24 files bigger; at most 60 themes). A desk theme's Report is GENERAL: no defence wording, segments are
the deals' own subsectors, the listed industry is name/industry matches. A year's bar (or its button) opens the deals
behind it (`roundsBehind`) with an Excel download. Remove (two clicks) takes a company out of any theme — the built-in
one too — for the whole desk (`exclusions` on `custom-themes:v1`, applied by the builder and at once in the browser);
Restore undoes it, deleting a theme clears them. `verify-themes.mjs` and `verify-themes-ui.mjs` cover it.

**Private Market: many publishers, one row per deal (GLOW-OWNED, 12 November 2026).** Universe tracks
funding and M&A of Indian private companies from Inc42's table plus Entrackr, ET, Mint, Business
Standard, BusinessLine, YourStory, HT, TOI, TechCrunch, Tech in Asia and Google News searches
(`scripts/collect-private-deals.mjs` → `public/data/private-deals.json`, `private-deals-refresh.yml` hourly; an open
tab on a capture over 75 minutes old starts it through `POST /api/private-deals/refresh`).
`public/js/data/private-deals-shared.js` reads a deal only from a headline that states it, folds reports
of one deal into one row, takes each field from the most credible source and keeps every disagreement
visible. Nothing captured is deleted. See *Many publishers* in `docs/PRIVATE-MARKETS-INTELLIGENCE.md`;
`verify-private-deals.mjs` is the test.

**Private Market company card (GLOW-OWNED, 12 November 2026).** Clicking a funding row opens the
company: a 2–3 line description reproduced (never reworded) from its own homepage, Wikipedia or
Wikidata with source links, its sector / subsector / business model as the deals report them, every
captured deal for that EXACT name (identical repeated mentions folded, every source link kept, not a
funding total) and the clicked record. `scripts/build-private-company-profiles.mjs` writes
`public/data/private-company-profiles.json` on a runner (`private-company-profiles.yml`); a guessed
website counts only when its own title IS the company's name. Not found / not looked up yet / could
not be read are three stated answers. `verify-private-company-profiles.mjs` and
`verify-private-market-news-ui.mjs` are the tests; see *Private company descriptions* in
`docs/DATA-CONTRACTS.md`.

**Public Market | Private Market (GLOW-OWNED, 9 December 2026; the founder: two main tabs, Private
Market not under News).** A switch above the section tabs shows one market at a time. A tab is Private
Market when its catalog meta says `market: 'private'` — Funding rounds (`private-market-news`), Funding by
sector (`private-funding-sectors`), Sector news (`private-sector-news`) and Themes; every other tab is
Public Market. The first three are one module (`private-market-news.js`, `renderSection`), so feeds,
scope and filters are shared; there are no Show/Hide toggles. Private Market's tabs always show (no
More picker, no Add tab, no drag order); the shell remembers the last tab in each market. A long
counting note sits behind "How this is counted", never on the chart. News keeps News and Public Chatter.

**The theme Report (GLOW-OWNED, 9 December 2026; the founder's Dealroom reference).** Themes opens on a
Report (`ui/theme-report.js` draws, `data/theme-report.js` computes, pure): snapshot cards, then PRIVATE
companies first — funding by year by stage (rounds, or US$ over dollar rounds only), biggest rounds per
currency, median valuation by stage (only valuations a headline states; none → dash), a city plot by
latitude/longitude with NO border drawn (a rough border would be a wrong map), top cities, segments (word
lists), investors, exits, the companies (click → the AI popup) — then India's market as published
(`data/defence-india-context.js`, each chart with its source) and the listed industry (totals and medians
over the companies the theme can place; a company that only mentions the theme is listed apart).
Never convert currencies, never guess a city, stage or valuation. "Updates" reads "What's new" and
Programmes "Defence programmes", each with one line saying what it is. `verify-theme-report.mjs` and
`verify-themes-ui.mjs` are the tests; the fields are in `docs/DATA-CONTRACTS.md` → *The theme Report's fields*.
**No bare dash (same day, the founder: "fill every dash").** A private company's city, what it makes, an
unlabelled round's stage and a valuation come from `scripts/fixtures/theme-private-facts.json` — the desk's
cited web research, every fact with its page and quoted words, used only where no headline says it (a
company-database valuation is marked an estimate; sources that disagree on a city read "Sources differ").
Listed companies the daily captures do not price are read from Screener's own page and chart
(`scrape-theme-market.mjs` → `themes/market-extra.json`, every 6 hours in `theme-tracker.yml`); only a
missing field is filled, labelled on hover. A figure that does not exist says why: Loss, New listing, Not
traded. `verify-theme-market.mjs` is the test.
**Report only, charts with hovers, cited exits (10 December 2026; the founder: "ig report is only useful … just
hide from the live dashboard").** Themes shows the Report alone: Private, Public, Defence programmes, What's new
and Theses are HIDDEN, not deleted — their code, data and builds stay, and a device with
`localStorage['glow:themes:all-views'] = '1'` shows the old toggles again. Every chart mark carries a
`data-tip` payload drawn by `ui/chart-tip.js` (one floating card on `<body>`, built with textContent, colour
keys limited to `var(--tr-…)` or a hex; hover and keyboard focus); stage colours are one validated gold ramp
(`--tr-s-*` on `.tr, .tr-tip`, light and dark); axes step in round numbers; each chart has a "Show the
numbers" table. Long lists (valuations counted, exits, mentions) show their first rows and a Show all.
**Exits** read `data/defence-india-exits.js`: listings of privately held defence & aerospace companies (NSE/BSE,
main board or SME) and acquisitions where control changed hands, from the desk's web research — every row
with its page and the page's words, the funds that sold named from the offer document or deal report (never
the founders), draft prospectuses listed apart; minority stakes, rounds, joint ventures and government
disinvestment listings are not exits. Add a row only with its url and quote.

**A sector theme as deep as Defence (GLOW-OWNED, 24 December 2026; the user: "same formatting, same detailed and
very deep dive").** Healthtech (India) is the second BUILT-IN theme and the pattern for the next ones. Three files
and no drawing code: a definition (`data/theme-healthtech.js` — words, noise, private and listed segments, the words the
report prints; `themes.js` turns it into a `general` theme that is not `custom`), its research
(`healthtech-india-context.js` with `charts`, and `healthtech-india-exits.js`, registered in `theme-research.js`), and its
private-company facts (`scripts/fixtures/theme-private-facts-<theme id>.json`: city, what, founded, a missing stage, a
stated valuation, segment, `aliasOf` for another spelling of one company, `leaveOut` with a reason). A listed company is in
by the exchange industry Screener prints and a reviewed segment, never by "healthcare" in its name (most of those are drug
makers); the rest are listed apart. The build's `custom` block carries `builtIn` and `leftOut`. A built-in sector is not
offered again as a ready-made one. Defence's own report is unchanged. `verify-theme-healthtech.mjs` is the test; see
`docs/DATA-CONTRACTS.md` → *A built-in sector theme*.

**No explanation text on the page; blank sectors filled from cited research (GLOW-OWNED, 10 December 2026; the
founder: "i dont want explanations like this writen anywhere", "fill the sector / subsector gaps").** A method
note is never printed: the Theme Report's `card()` moves each `<p class="tr-method">` behind an (i) beside the
heading (a chart-tip hover, keyboard too), and Private Market's counts, source times and scope notes sit in
`title`s, the "Sources & coverage" button and the chart's "How this is counted" (i). Data facts, empty states,
failures and a refresh in progress stay visible. Funding rounds' blank Sector / Subsector / Business model are
filled by `data/private-company-research.js` — only a blank, never a printed value: first from the same company's
other deals, then from `public/data/private-company-sectors.json` (the desk's web research: one of the
dashboard's sector names, the page and its own words, checked verbatim, a confidence). A research fill shows a
small gold dot with its source on hover; a row the research found is not a startup deal reads "Not a startup
deal", a company no page describes "Not found" — never a guessed sector. The export names each field's basis.
New deals are looked up by the hourly `private-company-sectors.yml` (`scripts/fill-private-company-sectors.mjs`):
the popup's own page reader, then Claude on Bedrock files the company under an existing sector and must
quote words found verbatim in a linked page, or nothing is written (`method: 'auto'`, at most 12 a run, 60 a
day, a company re-asked only after 7 days). A headline's backer prefix is not part of a company's name
(`stripAttribution`: "Sachin Bansal-backed Navi" is Navi). `verify-private-company-research.mjs` is the test.
**Inc42 fallback:** when the copied Inc42 capture's last source check is over 8 hours old (36 until 22 Dec 2026, which left the page "Source check overdue" most of the day; Sattva's job
stalled on 26 Nov 2026), `private-market-funding-copy.yml` walks Inc42 itself with the same polite collector.

**Private company popup (GLOW-OWNED, 9 December 2026; the founder: "no description found" must never
show).** Clicking a Private Market company opens a centred popup (`ui/private-company-popup.js`, `.pcp-*`
in `theme.css`), not the side panel: captured rounds, peers in its sector and sector news at once, then
Claude's reading (`/api/private-company-ai`, Bedrock key, server-side) — what it does, business model,
customers and 4–8 competitors, each claim numbered to the sources the Worker read (homepage, Wikipedia,
Google News, web search, our rounds). One saved answer for the desk, refreshed after 3 days or by the
big Refresh button (10-minute cooldown, 400 a day). AI text is labelled AI reading; a failure keeps the
last good answer. `verify-private-company-ai.mjs` and `verify-private-market-news-ui.mjs` are the tests;
`docs/DATA-CONTRACTS.md` → *The AI company reading* has the shapes.

**The family's private companies in AI Alerts (GLOW-OWNED, 28 October 2026).** The
`private-companies` alert source (`js/data/private-company-alerts.js`, in `ADDITIONAL_SOURCES`)
turns headlines and Inc42 rounds that name a family private company into ordinary alert events:
`entityId: private:<name>`, no ticker, `familyPrivate: true`, neutral, high importance (a headline only when it reports a business development — `privateHeadlineIsMaterial`; a lifestyle mention stays a low row with no AI card), and the
company's Unlisted / Private Investment categories. Headlines are matched once per news capture by
`scripts/build-private-company-news.mjs` into `public/data/private-company-news.json`
(`private-company-news.yml`, after each news capture and the book sync), so the browser never reads
the news archive; rounds are matched in the browser against the Private Market capture. A name
must appear as a proper noun in the HEADLINE, by reviewed name only. These cards show in Portfolio
and Universe (not Watchlist), keep their place when listed position sizes arrive, and the header's
Holding filter offers Unlisted / Private Investment while the book lists a private company held that
way (`coverage.privateCompanies()`); choosing one narrows these cards and Private Market to it. The card reads
*Private company* and carries no price box. `verify-private-companies.mjs` covers it.
Sector news under Portfolio (B3, 8 Dec 2026): every family private company is placed in a sector — its
own captured deal's sector, else the reviewed list in `data/family-private-sectors.js` (name or known
business only) — the panel names the companies under each sector and names those with no known sector.
