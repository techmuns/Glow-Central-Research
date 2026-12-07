# Glow deployment and Sattva template sync

## Current parity contract — 14 October 2026

The shared application is aligned to `techmuns/Sattva-Central-Research` revision
`3342259219924f97987e9c3a6b24ab4cc7c3c5de` (14 October 2026). This supersedes older
notes below about retaining different shared interfaces or additional Glow navigation.
`GLOW-TEMPLATE-BASELINE.json` records that exact revision. Future three-way source diffs
start there, preserving Glow integrations without copying Sattva's generated capture
ancestry into Glow's repository. The protected path list also prevents automatic patches
from replacing the two sheets, their storage, Glow's producers or any capture file.
Glow uses Sattva's Alerts, Announcements, Earnings, Screens, Mutual Funds, News and
Super Investors navigation, including their subviews, saved screens, shared ordering,
column layouts, readers, collection/recovery code and source-status behavior.
**Portfolio and Watchlist are the only additional top-level tabs.** Their implementations,
sheet storage, editable values, default holdings and calculations are preserved.

The header's Portfolio / Watchlist / Universe selector remains visible on both sheets.
It selects the research-feed scope; each sheet retains its own membership. The same holds
on Framework and the views it opens (`keepScopeControls` in `tabs/catalog.js`, 26 November 2026):
they keep their own lists, but hiding Scope and Holding there made the whole header jump. Bookmarks
keeps the template's scope-independent behavior. A warm-session browser regression
reproduces the former hidden selector, installs the next worker and verifies its return,
both sheet memberships, all three research scopes and light/dark responsive layout.

Glow ownership remains separate from template parity:

- All pre-existing captures, archives, portfolio assets and watchlist/sheet durable object
  identities remain Glow's. Source observations, check times, archive ranges and verified
  portfolio-check metadata are retained unchanged. BUILDPRO's reviewed
  subdivision alias remains an issuer relationship, without rewriting statement holdings.
- The same-origin Glow statement reader backs names, complete equity percentages and the
  shared My Managers interface. It validates the matching Glow book/manager revision and
  retains statement dates, unknown costs and explicit projection gaps. It never reads a
  Sattva family workbook or treats a statement recheck as current broker ownership.
- Existing price-level history stays on `price-levels:v1`. The newer lossless paging,
  tombstones and complete-check rules are adopted while Glow Ventures' existing ingress
  and origin allow-list remain in place. Watchlist and research-sheet object names also
  stay unchanged; no migration clears or replaces desk state.
- New public mutual-fund ownership snapshots and market-cap reference data are shared
  market evidence, not Sattva portfolio/watchlist membership. Glow's own holdings select
  its rows; missing source coverage remains visible. Existing Glow captures are not
  overwritten by these additions, and source dates are not advanced by importing them.
- Branding, Worker/repository identifiers, cache namespaces and rate-limit namespaces
  remain Glow's. No credentials are copied or collector manually activated by this sync.

The previous Family Book, Macro Research and Economy modules/assets remain in history
and retained storage; they are not extra navigation entries in the aligned product.
Future syncs must preserve the two sheets and these data adapters while adopting shared
changes. Conflicting adaptations require a reviewed PR, never an unresolved merge or a
replacement of Glow's book with an upstream capture.

Audited on 9 September 2026; template baseline advanced on 16 September 2026 to
`techmuns/Sattva-Central-Research` commit `cf7eb444` and on 18 September 2026 to `955324e5` (the last
code commit being `7c0947be`, PR #230) — see *Sync of 16 September 2026* and *Sync of 18 September
2026* below.
The original audit baseline was `542081ef` (merged PR #160, with PR #159 calendar/checkpoint fixes).

## What is shared

The shared dashboard includes light/dark appearance, Bookmarks, streaming Ask Research,
portfolio-aware AI Alerts and All Alerts, scope/watchlist tools, archived publisher news,
Screener con-calls and operating insights, private summary reader, IPO and filing collectors,
continuous capture recovery, source connection/health reporting and service-worker upgrades.
All merged upstream source is included in Git history; subsequent syncs compare against that
history rather than replaying years of changes.

## What belongs to Glow

**Current portfolio and Previously owned (5 November 2026).** The scope toggle reads Current
portfolio | Watchlist ▾ | Universe. The Watchlist segment opens a menu of two lists — Bookmarked
(the shared watchlist) and Previously owned — held in `core/watch-list-choice.js` and applied by
`data/scope.js` under the unchanged scope id `watchlist`, so Sattva's watchlist branches keep working
and narrow to whichever list is chosen. Previously owned is derived by
`scripts/lib/previously-owned.mjs` (called from `build-book.mjs`) into `portfolio-companies.json →
previouslyOwned`: companies on the GlowVentures tape or capital-gain lots that no current position
holds, each zero confirmed by every account that traded it, plus AIF funds the generated book
carries redeemed to nil. Names, routes and dates only. While Watchlist is active its segment names the chosen list
(Bookmarked / Previously owned) at a fixed 8.5rem, so the header never reflows; read the active scope
by `data-value`, never by the label — `verify-lazy-tabs-ui.mjs` was changed to do so. A template sync
must keep the label, the menu, `watchScopeCompanies()` in place of `watchlist.all()` on scope paths,
`ownLedgerMatcher` on the managers' ledgers and that test change; `verify-previously-owned*.mjs` are
the tests. See CLAUDE.md.

The header's **Holding** filter (28 October 2026) sits beside Scope on every tab, including tabs
built with Add tab. It began as an AI Alerts dropdown and is now chrome: `core/holding-filter.js`
keeps the one choice on this device, and `data/scope.js` applies it inside `scopeTickers`,
`scopeMatcher`, `filterByScope` and `scopeHoldings`, so every scoped feed, count, pill and export
narrows to the companies held that way, intersected with the selected scope. All changes nothing.
Paths that resolve membership without those helpers (the announcement index query, Corporate
Actions, Mutual Funds, investor name matching, the alert collector's entity/portfolio-only rules)
apply it explicitly. Like the scope, it follows the header rather than any saved tab definition;
legacy saved AI views' `aiHoldingCategory` is ignored. The Portfolio and Watchlist sheets keep
their own membership. It offers only categories some company carries — the book's lines and the
family's private companies (`coverage.privateCompanies()`, whose alerts and Private Market rounds it
also narrows) — and a remembered category no company carries reads as All (`effectiveHoldingCategory`).
A category leaving no company in scope (by company membership, so tickerless holdings count) gets one
shell panel with Show all holdings. Ask Research's one-row header shows the select as an icon.
`verify-holding-filter.mjs` is the offline test.
Categories use names-only `holdingCategories` from this same statement
book. `holding-categories.js` follows GlowVentures' account routing: PMS accounts are PMS;
Direct and Execution equity accounts are Direct Equity; unstated engagements are not guessed.
A company held through both routes matches both choices. The producer, `/api/family-portfolio`
and the position-size reply preserve these memberships; category changes invalidate the reader.
Fund units, bonds and pooled AIF positions are not added to the equity-company research list by
this filter, and a category only they carry is not offered rather than offered empty. Statement
dates remain unchanged.

- Worker: `glow-central-research`; repository: `techmuns/Glow-Central-Research`.
- Research dispatch and authenticated Actions artifacts use Glow's repository and immutable
  repository ID `1339395437`. Durable Objects are local to this Worker. All shared edge-cache keys include a Glow deployment prefix. Rate-limit namespaces
  `1801` and `1802` are distinct from Sattva's `1701` and `1702`.
- Glow palette, wordmark, Family Book, My Managers, Mutual Funds and macro research remain.
  Glow PR #18’s Changes view retains its manager/investor audiences, eight periods and separate
  trade and holdings-comparison evidence. Glow PRs #20, #21, #22, #23, #25, #26 and #27 also remain: compact technicals,
  Indian-calendar short activity windows and shareable Bulk/Block period selection,
  shared technical/volume/proximity/trend filters, official NSE/BSE reports and artifact delivery, investor/manager coverage audits, verified
  associated-entity evidence, and retirement of the mock Earnings Surprise view.
  Unknown source cells remain unconfirmed; explicit non-disclosure can establish a disclosure
  disappearance but never proves a sale. Official reports retain venue, category, side and price
  through the template archive layer. Repeated reads reuse the unchanged combined history.
  Its public Sattva bulk/block fallback is intentionally retained when Glow’s four-category
  capture fails; it copies market deals only, with its own source date and failure status.
  This explicit fallback is excluded from mechanical repository-name substitutions.
- The portfolio producer is **techmuns/GlowVentures**, not Sattva-Family. Daily `series-refresh`
  checks out that private repository with `GLOWVENTURES_READ_TOKEN`, builds the statement book,
  checks it, and builds manager summaries. `family-book-sync` delegates to this same producer.
- The 9 September refresh reads GlowVentures revision `e3561b5`; the source's statement period
  remains **29 August 2026**. It contains 170 research equity companies, 166 NSE tickers and four
  uncovered/tickerless lines. All 170 have ISINs. Missing ISINs are filled only by exact ticker
  matches against the retained NSE equity/SME directory; conflicting identities fail the build.

`/api/family-portfolio` projects names and identifiers from this deployment's own assets.
The same-origin `/glow-bridge.html` reader rechecks the matching company list and statement
book for each question/weight refresh. It never connects to Sattva's authenticated iframe.
A changed or unavailable source cannot silently become a replacement portfolio. The newer
shared transport, validation, cancellation and scope propagation work with this Glow adapter.

A successful read proves that the currently deployed snapshot was read; **it does not make the
underlying statement current or establish today's broker ownership**. Statement dates remain
visible. Weights use the complete deduplicated **research equity statement book**, including
uncovered holdings, rather than total family NAV. Any missing or ambiguous mark disables all
weights. Null costs/P&L stay unknown, duplicate reports count once, and the ring-fenced promoter
holding remains outside consolidated totals. Family Book retains the original detailed book
and supplies its own dated research evidence. This does not change the pre-existing publication
of Glow's book assets; no new authenticated/private-archive access is claimed.

The filing index uses Glow's book for portfolio priority: 167 capture identities are resolved,
with three unresolved holdings explicitly named. Existing archived documents, check times and
watermarks remain unchanged. Upstream saved registrations are excluded; only Glow's own registry
can enroll additional capture companies. Building a new book also reconciles this metadata.

The legacy `sync-family-book.mjs` / `resolve-portfolio-companies.mjs` workbook fixture utilities
are retained for upstream regression tests. Their CLI cannot overwrite Glow's portfolio.
Use `build-book.mjs` / `check-book.mjs` / `build-managers.mjs` for Glow production data.

### The dated evidence — `public/data/book-ledger.json`

`glowData.ts` is a set of RESTATEMENTS: one row per holding as the newest statement marks it. It
carries no trade, no dividend and no realised gain, because GlowVentures keeps a value (which
supersedes) apart from an event (which accumulates). Those events live one level down, in the
statement archive its extractor writes under `public/audit/` — one directory per document, each
`document.json` carrying that statement's parsed `transactions`, `capitalGains` and `income` rows,
which its own Transactions and Capital Gains pages read at runtime.

`scripts/lib/glow-archive.mjs` reads the same directories with **that repository's own two rules**,
reproduced rather than reinvented: authoritative precedence per account (a manager publishing both
a transaction statement and an investor report is read from one, never both) and a dated-row key
that carries each row's ORDINAL among identical rows on its own document (a repeat within one
document is data; a repeat across two is a duplicate). `build-book.mjs` writes the result beside
the book. Nothing is derived: `settledAmount` picks whichever amount the row carries in the
upstream's own order, and a row that printed none keeps `null`.

| | |
| --- | --- |
| shape | `{ _provenance, source, builtFrom, asOf, window, transactions[], lots[], income[] }` |
| built by | `scripts/build-book.mjs`, from `$GLOWVENTURES_DIR/public/audit/` |
| checked by | `scripts/check-book.mjs` — see below |
| read by | `js/data/book.js` (`loadLedger`, `transactionsFor`, `lotsFor`, `incomeFor`), and only by the Family Book's Direct Equity view |
| size | ~630 KB against the book's ~420 KB |

**It is a second FILE and must not become a second TRUTH.** It is separate only because it is
630 KB that one sub-view reads, and `book.json` is a bootstrap file every visitor fetches — the
same cost CLAUDE.md records for "a 347KB shareholdings file read by one sub-view". So `book.json`
carries `equityLedger`, the META alone (~3 KB): the window, the counts, the accounts with and
without a transaction statement, and the security keys the tape, lots and income rows reach. Every
coverage sentence on the page is said from that, without a byte of the rows being fetched.
`check-book.mjs` then refuses the pair whenever they could disagree — a stale copy (`asOf` or
`builtFrom` out of step), a count the meta overstates, a trade against an account the book does not
carry, a string where a figure belongs, a coverage list that is not the rows' own, or a day's sale
whose realised gain is attributed to more than one row. Both files are committed by the same
`series-refresh` run.

**THE WINDOW IS THE STATEMENTS' AND IS NOT A HOLDING PERIOD.** These statements cover one financial
year to date (2026-04-01 to 2026-08-13 on the shipped capture, across 12 of 51 accounts), so the
earliest BUY on the tape is not when a holding was started. `window` carries `declaredFrom`/`To`
(what the statements say they cover) apart from `observedFrom`/`To` (the dates actually present),
because one account's statement declares no period at all and a window taken from the rows alone
would read as a coverage claim nobody made. A company bought years ago and untouched since
correctly shows no trade; the Direct Equity view's *First buy* column therefore reads the
statements' own dated lot register (`heldSince`, the oldest unit still held — three positions in
this corpus) and is a dash everywhere else, never the first date on the tape.

**A realised gain belongs to a DAY'S sale, not to each printed row of it.** The capital gain
statement settles a day's sale against however many purchase lots it consumed and prints one figure
per lot; the transaction statement prints the same sale as one row, or occasionally two. Each
`(account, security, date)` is attributed once, to the first row, and the rest carry a
`realizedNote` saying where the figure went. `equityLedger.realised` reports the two totals side by
side and never merged: `inLots` is what the capital gain statements determined, `onTape` is how
much of it is attributable to a printed sale row, and the difference is the lots whose sale the
transaction statements do not print.

## Credentials and settings to add

### Glow setup on 10 September 2026

The operator has added `CLAUDE_KEY`, the Screener login secrets, and the Glow watchlist
variables: ID `10873837`, exact name `G Screen`. A live Ask Research request completed
successfully through Bedrock, and the authenticated Screener access check succeeded.
`SYNC_PUSH_TOKEN` was updated by the operator; its write permissions have not been
independently proven by this access check. Paid summaries and X remain deferred.

The manual **Screener access check** workflow checks access and plans membership changes
without changing the watchlist by default. For an explicitly authorized membership sync,
select `sync_watchlist: true` and repeat `10873837` in `watchlist_id`. The supplied ID must
match the configured deployment variable before the workflow can continue. It verifies the
watchlist name and both management/export views before importing or removing companies,
then reads them again to verify the result. A new empty watchlist has no export form;
the reader accepts this only when both views have no company rows and the expected
management controls are present. No watchlist is created or renamed.

The current statement supplies 168 candidates through its existing `listed` flag and two
other holdings excluded by that flag. The producer also marks unresolved ordinary equity
as `listed: true`, so eligibility is not independent proof of an exchange listing. Missing
imports are reported as a partial sync by count; an unsuccessful import does not establish
that a holding is unavailable at the provider.
Credentials and downloaded holdings stay in the runner; logs contain counts only.
This manual operation does not activate paid summaries, X, or a scheduled membership sync.

The [authorized initial sync](https://github.com/techmuns/Glow-Central-Research/actions/runs/34409208209)
imported and verified 167 companies against their exported ISINs, with no unrelated members.
One unresolved candidate was not matched by Screener's import or company search. All 170
dashboard holdings remain present and matched the live Glow portfolio by ISIN. This record
describes the 29 August statement snapshot, not present-day ownership or complete feed coverage.

### Original migration inventory (9 September 2026)

This inventory compares **secret names**, not encrypted values. Nothing was copied between
accounts, and no production secret or paid collector was activated during the code sync.

| Location | Name | Glow action |
| --- | --- | --- |
| Cloudflare Worker secret | `CLAUDE_KEY` | Add the Bedrock bearer key used for the configured Claude model if Glow should use the same research provider. Keep it server-side. `CLAUDE_API_KEY` is a legacy alias; do not add both. |
| GitHub Actions secrets | `SCREENER_USERNAME`, `SCREENER_PASSWORD` | Add the credentials for the intended Glow Screener account. Required for authenticated con-call/calendar, operating insights and paid summary collection. |
| GitHub Actions variables | `SCREENER_WATCHLIST_ID`, `SCREENER_WATCHLIST_NAME` | Configure an existing **Glow** watchlist by numeric URL ID and exact name. There is no Sattva watchlist fallback. |
| GitHub Actions variable and Worker setting | `SCREENER_SUMMARIES_ENABLED` | Set `true` in both only when enabling paid private summaries. The Worker accepts this as a secret or variable. |
| Cloudflare Worker secret | `SCREENER_SUMMARY_READER_EMAILS` | Set comma-separated allowed reader emails for private summaries. The reader's Munshot/Muns session is verified through the Muns profile API. |
| GitHub Actions secret | `X_COOKIES` or `X_ACCOUNTS` | Optional X capture authentication. The collector prefers `X_COOKIES` containing the intended account's own session. Otherwise, `X_ACCOUNTS` supplies one login as `username:password:email:email_password`; only the first configured account is used. These are credentials, not the monitored handles list. |
| GitHub Actions secret, already present | `SYNC_PUSH_TOKEN` | Correct its permissions: Glow **Contents, Workflows and Pull requests: read/write**. Current upstream-sync logs show PR creation denied. A PAT/App token is needed for pushed PRs to trigger verification workflows. |

Existing credentials to keep:

- Worker `MUNS_TOKEN`: existing Muns services and fallback research provider.
- Worker `GH_DISPATCH_TOKEN`: already installed; must target Glow with **Actions: read/write**.
  This audit did not dispatch a production run to test its value/scopes.
- Actions `GLOWVENTURES_READ_TOKEN`: read-only Contents access to **GlowVentures**, already used
  by the daily producer. It replaces Sattva's `FAMILY_HOLDINGS_TOKEN` / `FAMILY_REPO_TOKEN` needs.

Sattva's Actions `CLAUDE_API_KEY` is not consumed by a production workflow, so an Actions copy
is unnecessary. X capture can be opted out with the Actions variable `X_CAPTURE_ENABLED=false`.
Public Telegram
collection needs no secret; optional `TELEGRAM_CREDENTIALS` is absent from both audited repos.
The existing Cloudflare Git deployment integration does not require adding an Actions deploy key.

**Screener isolation matters:** Sattva uses watchlist `10850427`, named `S Screen`. Pointing a
Glow membership sync there would replace Sattva's selections. Use a separate Glow watchlist.
Paid summary accounting is per deployment while the provider's allowance is per account: two
enabled collectors sharing a paid login need a coordinated account budget. A dedicated Glow
account is the straightforward setup. Keep summaries disabled until that choice is resolved.
The watchlist reconciliation script remains an explicitly invoked operation, not an added
scheduled mutation.

Configure repository secrets/variables in
[Glow Actions settings](https://github.com/techmuns/Glow-Central-Research/settings/secrets/actions)
and Worker settings for `glow-central-research` in the Tech Cloudflare account. Never put
credentials in repository files, frontend assets, PR text or chat.

## Generated-data publication

Scheduled repository writers commit captured data straight to `main`, exactly as they do on the
template: a commit, then `git push origin HEAD:main` with a fetch-and-rebase retry so two writers
landing together lose nothing. Company-news publication reconciles captured records with the latest
main in disposable worktrees and pushes the result to main itself. Verify runs on every push to
main and reports; Cloudflare's Git integration deploys main.

Between 9 and 17 September 2026 the writers instead opened a `codex/data-*` pull request per
capture and a review controller merged only verified, reviewed ones. The Codex connector does not
review a PR raised by `github-actions[bot]`, so 1,091 capture PRs were open on 17 September and the
live site sat on 9 September prices. That gate is retired: `data-pr-review.yml`, `data-pr.mjs`,
`merge-data-pr.mjs` and `publish-data-pr.mjs` are gone, `verify-glow-isolation.mjs` asserts that
every workflow staging `public/data` pushes to main through the retry, and
`scripts/recover-capture-backlog.mjs` unions any stranded `codex/data-*` branches back in, feed by
feed, should that ever happen again. Every refresh workflow that exists on both sides is
byte-identical to Sattva's again, so the template sync no longer conflicts on them.

The sync workflow itself still opens a pull request for the template merge — code changes are
reviewed — but keeps one open at a time: a new sync closes the older `codex/sattva-sync-*` drafts
as superseded and leaves their branches in place.

## Sync of 16 September 2026

Template baseline advanced from `542081ef` to `cf7eb444` — the first sync since 9 September, and
79 upstream commits across 185 files. It is overwhelmingly performance and reliability work:
memoised alert assembly, a sharded repeat-visit alert cache, virtualised list geometry, bounded
Earnings ownership, a snapshot floor under the investor route, and the split of `failureFor` into
`failureFor` / `uncheckedFor`. Six decisions in it are Glow's and a later sync must not reverse
them by taking the template side again:

1. **`scripts/fixtures/family-book.json` stays Glow's retained copy.** It is Sattva's family book
   and is kept only so the template's resolver regression still runs. `worker/portfolio-resolver.mjs`
   is byte-identical on both sides, so the older input loses no coverage, while the template's newer
   book carries per-line tickers that change every `matchedBy` in Glow's own paired expectation
   fixture — which four research checks also read as their stand-in book.
2. **The investor card reports a gap, and the coverage audit reports both.** The template's
   `failureFor` split is adopted whole: the card shows a book or says none is published, and never
   an amber failure over holdings it is drawing. Glow's `js/investors/integrity.js` reads
   `failureFor(slug) || uncheckedFor(slug)`, because a retained book whose latest check failed is
   exactly what its "Refresh failed; last successful book retained" line exists to report.
3. **`verify-technical-filters-ui.mjs` and `verify-technical-filters-context.mjs` are two files.**
   The template's standalone check serves itself and CI invokes it; Glow's exported one runs inside
   `verify-glow-parity-ui.mjs`'s origin against the real book. Merging them drops the call.
4. **Deployment identity in `verify-*` scripts is hand-checked.** `adapt-glow-template.mjs` skips
   those files deliberately, so `verify-glow-parity.mjs` now scans `scripts/` for foreign repository
   names, Worker hosts and repository ids, with the four deliberate exceptions named in it.
5. **A settled loader makes a feed cacheable, not a successful one.** Glow's insider capture carries
   failed companies, so its loader legitimately rejects on every collection; gating the normalised
   feed cache on success alone left All Alerts re-sorting the whole retained pool on every scope
   change. See the note above `settledLoads` in `js/data/daily-alerts.js`.
6. **Ask Research is removed from customer navigation (28 September 2026).** This supersedes
   the former stand-down flag. AI Alerts is first/default, and old Ask Research URLs redirect there
   with scope and query parameters retained. Neither `enable_research=1` nor `__ENABLE_RESEARCH__`
   may register the tab. Preserve this removal during template sync. The research module and shared
   APIs remain for compatibility; retained component tests use a local-only shell fixture from
   `scripts/lib/research-ui-fixture.mjs`.
7. **The per-tab live-quote button is gone with the template's own change**, replaced by the Refresh
   registry over one collected `/api/breakouts` capture. Glow's filter check asserted that a price
   refresh named exactly the chip selection; there is no per-row request left to narrow, so it
   asserts the button's absence and that nothing asks for quotes per row. `readChipState` now folds
   an unrecognised chip id back to its group's default, because such an id reached the predicates
   and emptied the table while the chip bar highlighted nothing.
8. **Every download is named for this deployment.** `adaptGlowTemplate` rewrote only the
   single-quoted `filename:` form, so Breakouts, All Alerts, Super Investors, Public Chatter,
   Telegram and the notebook all exported `sattva-*.xlsx` from here. The rule now covers the
   templated forms, the notebook's `download =`, and the `^sattva-` strip that derives a bookmark
   section from an export name. The postMessage channel, the IndexedDB/BroadcastChannel names and
   the `sattva-*` CSS classes are deliberately untouched — protocol, durable storage and invisible.
9. **A modal taller than the window caps its own body.** `#modal-content` in `public/index.html`
   carries `max-height` and its own scroller, because the centred overlay put a long panel's close
   button above the scrollable area where no click could reach it.
10. **A peer question's anchor has to be a company THIS book holds.** The template's reasoning check
   now expects a "businesses similar to X" question to reach the source-backed comparison, and reads
   its own live book; Glow's copy injects the frozen `template-portfolio-companies.json` fixture, and
   the two lists differ by 43 companies. The comparison branch learns what the named business is from
   that company's own source rows, so an anchor the book does not hold has none, and the question is
   answered as a portfolio-wide reading instead — the honest answer, not a miss, and identical on both
   sides of this merge. The held anchor here is Tejas Networks; the template's Supreme Industries stays
   beside it as the unheld case, and `expectedKind` derives from whether the book holds the anchor
   rather than from the words "similar to".
11. **A card carrying `content-visibility: auto` is read with `textContent`, never `innerText`.** The
   template's embedded-frame optimisation lets an AI Alerts card off the fold skip its own layout, so
   `innerText` — which reads what is rendered — answers with an empty string over a card whose markup
   holds the text. What a check asserts is what the card says, which must not depend on where the page
   is scrolled.

Two upstream checks needed their budgets widened for this deployment's data volume rather than their
claims changed: the All Alerts arrival highlight expires at ~24s here against a 25s budget, and the
repeat-visit window is written off the collection's path, so `whenAlertWindowSaved()` is the signal
to wait on instead of a sleep.

## Sync of 18 September 2026

Template baseline advanced from `cf7eb444` to `955324e5` (Sattva PRs #220–#230 and the bounded-history
commits between them): the work that makes the dashboard fast by moving the alert collection off the
browser. Sattva's own numbers, on its captures: AI Alerts Universe cold open ~2,400 ms → 131 ms of
longest main-thread task (#227); All Alerts re-entry 4,278 ms → 588 ms (#226); and with the pool
(#228) All Alerts on Today reads one gzip shard instead of the news head, the archives and the
exchange captures, and AI Alerts ranks from the pool's 55,000 events instead of 200,000 without
classifying a row. What arrived, and how each piece lands here:

- **The precomputed alert pool (#228, #230).** `alert-pool-refresh.yml` builds the pool on the runner
  after every capture workflow and publishes ONE Actions artifact; `worker/alert-pool.mjs` serves its
  members by byte range from `env.GH_REPO` with `env.GH_DISPATCH_TOKEN` (Glow's own repository and
  the token already installed on the Worker — no new secret); `js/data/alert-pool.js` seeds the alert
  collectors from it only while every capture it reads carries the revision `/api/capture-status`
  reports now. All ten workflow names the trigger lists exist here under the same names. Nothing is
  committed: the artifact has three-day retention and a member URL carries its artifact id.
- **Sliced rankings, hot-path caches and bounded news working sets (#222, #226, #227)** merged
  cleanly except where Glow had changed the same lines, resolved as below.
- **The driver layer (#225) is DATA here, not a card section.** Sattva's `js/data/alert-drivers.js`
  answers the same question Glow's owner asked for on 17 September — *does this change the earnings
  assumption, the valuation or the thesis?* — and Glow answered it first, with `impactOf()`, the two
  bullets on every card and the three trigger chips (#1115, #1128). Both cannot be on one card. The
  card keeps Glow's `briefMarkup` (`data-ai-brief`, `data-ai-impact-line`, the `[data-ai-impact]`
  chips); `card.drivers` is still computed by `driversOf(card)` so the template's contract tests in
  `verify-ai-alerts.mjs` and the fixture block in `verify-ui.mjs` run unchanged, and the template's
  rendered-card assertions on `[data-ai-drivers]` are the one block dropped from
  `verify-ai-alerts-ui.mjs`, together with the `keywordIds: ['fraud']` its fixture put on every
  announcement to feed that section — under Glow's trigger chips that keyword made every card bear
  on the thesis and failed the count (its `verify-ui.mjs` counterpart skips by itself when no card
  carries the section). A later sync must not swap the card back to `driversMarkup`.
- **The newsletter stays Glow's, whole.** Sattva's team brief was ported from Glow's and then moved
  on its own (#224, and its 18 September "fold per filing, carry late captures forward" commit);
  Glow's went further the same morning — the week ahead, one update per announcement with AI notes,
  the portfolio's day above the global scan — and is the superset (1,757 lines against 1,017).
  `worker/newsletter-*.mjs`, `js/ui/newsletter.js`, `js/data/newsletter-shared.js`, both newsletter
  checks and `scripts/fixtures/newsletter/` are Glow's own files at `origin/main`; Sattva's four new
  fixtures and its versions of the shared ones were not adopted. The one template fix carried across
  is `saveLastRoute`, which lives in `core/state.js` and not on the router — the old call threw into
  its own catch and left `?newsletter=manage` in the saved route.
- **`sw.js`'s cache key** is Glow's markers followed by the template's new ones
  (`…-sattva-newsletter-v2-bounded-history-memory-v5-hot-path-caches-v1-sliced-rankings-v1-alert-pool-v1`),
  as the rule above already says: Glow's lead, the template's follow, nothing dropped.
- **`daily-alerts.js`** keeps decision 5 (`settledLoads`, not `loadedFeeds`, gates the normalised
  feed cache) inside the template's new cache entry, keeps `alertWindowWrite` /
  `whenAlertWindowSaved()` around the template's sliced assembly, and keeps Glow's `periodEnd` import
  beside the template's slices. **`filings.js`** keeps Glow's `bulkNewer` (the bulk/block fallback
  adopts a newer deal list even when the insider capture has not moved) beside the template's
  `queryRevision` projection change; the early return honours both. **`ai-alerts.js`**'s generator
  keeps Glow's `companyMetadata` option. **`filings-tab.js`** keeps `headConfig(ctx)` inside the
  template's preserve-reading-position branch.
- **`verify-breakouts.mjs`** carried the template's repository in two fixture `GH_REPO` values
  (#221); adapted by hand, as decision 4 requires, or `verify-glow-parity.mjs` fails on it.
- **`theme.css` and `wrangler.jsonc`** are Glow's on every conflicted line (the dark-mode primary
  button ink, `DASHBOARD_ORIGIN`, the `1804` limiter namespace); `index.html`'s two conflicts were
  comment-only and take the template's wording.
- **Captures:** every `public/data` path is Glow's own at `origin/main`, and the 83 shard, day and
  archive files Sattva's captures had added were dropped, not adopted — the sync workflow restores
  only paths that exist on both sides, so a review of its PR must still drop upstream-added data.

## Future upgrades

Public Chatter received a targeted backport on 21 September 2026 of Sattva PRs #248 and #255:
source-count-based Mixed/Neutral/Bullish/Bearish summaries, honest unknown readings, saved-alert
and notification corrections, exact-topic AI-card dialog links, and newest-first mention cards
that continue as the reader scrolls. Publication time determines ordering, including time-zone
offsets; undated items remain last. The window summary stays separate from the latest mention.
This does not advance the full template baseline or adopt Sattva captures. Glow's portfolio,
AI impact controls (retired on 23 September, see the card-parity section), deployment cache markers
and additional tabs remain its own.

The [20 September performance audit](PERFORMANCE-PARITY-2026-09-20.md) checks the shared speed work
through Sattva PR #230 and the later presentation changes. It adds content-hash reuse for unchanged
pool members, cancellation isolation, metadata-only cold exchange verification and the v2 pool's
market-wide discovery context. Preserve these on a later template merge. The v2 contract and its
contract-scoped edge keys must advance together; a v1 pool cannot establish complete AI context.

`Sync from Sattva` checks merged upstream changes every six hours and on manual invocation.
Changes only to Sattva capture data are skipped. It prepares a `codex/sattva-sync-*` **source-diff commit and pull request** from the recorded
template revision, preserving every existing Glow capture (including nested archives), applying
product/repository substitutions, rebuilding Tailwind and checking the Glow contract. Protected
sheet, producer, branding and data paths are excluded before a patch is applied. The exact source
revision is advanced on the review branch and only reaches main through the passing PR.
It does not push to main. Conflicts or failed checks produce a draft requiring resolution;
missing PR permission produces an actionable error with the branch preserved.

The full Verify workflow and review gates still govern each PR. This is automatic PR preparation,
not a claim that arbitrary future changes can merge without adaptation. Review shared code
changes, preserve the Glow adapter and extensions, address actionable bot feedback, and merge
when checks pass. Merge the PR through the normal review gates; the recorded baseline keeps the
upstream source revision known without importing its capture history. The existing deployment
pipeline may run on merge; other production actions require explicit authorization.

Upstream operational documents retained in this repository describe the template's history.
Their Sattva activation records, credential names and private workbook assumptions do not
supersede this Glow deployment contract or authorize production changes here.


## Targeted price-feed update: 21 September 2026

Ports the minute-primary quote modules from Sattva commit
`115c06b084ce5bb4935cd0cae14bb344c67be0e5`, including reviewed identity mappings,
separate provider feed/last-trade timestamps, and safe exchange handover. This
is a targeted update; it does not advance the whole template baseline above.

- Upstox is primary every minute in market collection hours; the existing GitHub
  capture remains the 15-minute fallback and supplies completed daily bases.
- “Muns API” is the customer price-service label. Raw provider records, original
  source times, missing coverage and detailed Sources provenance remain intact.
- The minute alarm, four-day compact archive and latest-price index belong to
  Glow's own Worker/objects. The browser reads current prices only, every 15 seconds
  while visible and on opening/return/reconnection.
- Glow's repo, OIDC ID, portfolio adapter, newsletter, existing rate-limit namespaces
  and extra tabs remain unchanged. No Sattva captures, holdings or secrets are copied.
- Glow's dated daily-grade fallback and `technicals.rowFor()` remain supported.
  Daily grades never acquire a current-session date from a minute quote.
- The service-worker cache advances so returning sessions load the new modules.

Read-only setup check on 21 September: GitHub has `UPSTOX_ACCESS_TOKEN` and
`UPSTOX_BACKUP_ENABLED=true`. The operator then added `UPSTOX_ACCESS_TOKEN` to
the Glow Worker; a second read-only name listing confirmed it is present. This
confirms configuration only; successful primary quotes still need deployment verification.
Manual credential changes or production-run dispatch are not authorized by this
code update. The existing merge-triggered publishing/bootstrap pipeline is used.
See [BREAKOUT-CAPTURE.md](BREAKOUT-CAPTURE.md) for setup and retention details.

## Newsletter delivery parity (23 September 2026)

Glow now adapts Sattva PRs #250 and #252's saved PDF and size-bounded delivery paths.
`worker/newsletter-email.mjs` extends packing to Glow's calendar, corporate actions,
statement-based portfolio performance, Indian indices and global markets. Each outgoing
HTML body is checked against 90,000 UTF-8 bytes; whole updates and their related evidence
stay together. Large tables split at row boundaries with complete-edition totals labelled.
An indivisible oversized update fails explicitly before any email is sent.

Every part has a Download PDF button for the same immutable, Glow-branded complete edition.
Its opaque bearer URL contains no subscriber address. Saved PDFs survive delivery-log pruning;
confirmed rejection of every part removes an unused PDF, while uncertain/interrupted sends
keep their links usable. Public previews run no paid AI and are rate-limited. Manual deliveries
share a durable five-attempt/hour budget; scheduled edition claims and send times are unchanged.
The existing Glow reported-item ledger is retained, with acknowledged part outcomes and only
confirmed identities written atomically. Shared fallback keys cannot suppress unsent updates.

**Threading updated 7 October 2026:** the Muns `/email/send/raw` API now returns
`data.messageId` and accepts `inReplyTo` plus `references` (an array of message IDs).
A two-message test to `ceekay@muns.io` verified both received headers and a shared Gmail thread.
Glow and Sattva now use one dated subject per edition: the first part starts a fresh thread for
each recipient, and all later parts reply to that root. Morning and evening editions have separate
roots. Part numbers stay in the body. Missing/invalid root IDs stop remaining parts instead of
sending extra standalone messages; unsent evidence stays eligible for later briefs.
Each body keeps its byte limit. Gmail may clip combined conversations (see
[Mailchimp’s guidance](https://mailchimp.com/help/gmail-is-clipping-my-email/)); the complete PDF
remains available in every part. Existing schedules, claims, credentials and subscribers are preserved.

Verification: `verify-newsletter.mjs` covers byte limits, evidence/row preservation, failures,
restarts, PDF routes, retention and budgets. `verify-newsletter-ui.mjs` exercises the preview
and PDF download through the actual route. No production resends or manual deployments are
part of this change. Future normal sends receive it after the existing deployment pipeline.

## AI Alerts card parity with Sattva, and KPIs in play (23 September 2026)

The owner asked for the two dashboards' AI Alerts cards to look the same. Glow's card now carries
Sattva's 19 September card changes — the one-claim sentence (`leadEvent`, `filingClaim`,
`sourceStatement`, `CLAIM_MAX`), evidence rows in rounds by source family (`MAX_PER_SOURCE`, four rows,
newest first under a list header), and the earnings / valuation / thesis reading as a chip on the row
that backs it — together with the event fields they read (`filingSubject`, `filingSubCategory`,
`filingDescription`, the insider `trade*` fields, `resultBasis`, the exported `metricText`). This
**supersedes** the 18 September note above that kept Glow's `briefMarkup`: the two bullets, the
four-figure strip and the Could change trigger chips (`impactOf`, `impactLine`, `IMPACT_AXES`,
`cardMetrics`) are deleted, so a later template merge of those files should now be close to clean.
What stays Glow's own in the same files: the statement-book size sort (`effectiveSort`, the disabled
Largest holdings option, *% of equity statement book*), the company-feed sector fallback
(`companyMetadata`), and the KPI layer below.

One fix travels both ways: `resultFigures` reads the event's own `metrics` before `sourceRecord`,
because the AI pool drops the record and a pooled card otherwise lost a filed result's figures.

Glow's AI Alerts cards name which of the company's own sector KPIs their evidence bears on, from the
desk's sector → KPI ontology, in one section under *What happened*. The same layer is offered to
Sattva in its own pull request; until that merges, preserve it here on a template merge.

- Files: `scripts/fixtures/sector-kpi-ontology.yaml`, `scripts/lib/yaml-lite.mjs`,
  `scripts/lib/screener-classification.mjs`, `scripts/classify-companies.mjs`,
  `scripts/build-sector-kpis.mjs`, `public/js/data/sector-kpis-shared.js`,
  `public/js/data/kpi-impact.js`, `public/data/company-classification.json`,
  `public/data/sector-kpis.json`, `scripts/verify-kpi-impact.mjs`, `scripts/verify-kpi-impact-ui.mjs`,
  `.github/workflows/sector-kpis-refresh.yml` (daily, commits to `main`, fails naming any listed
  holding left without a KPI group). The two data files are each deployment's own (its own book is
  classified).
- Hunks in shared files: `card.kpis` and the ontology load in `js/data/ai-alerts.js`; `kpiMarkup()`
  and the bookmark detail in `js/tabs/ai-alerts.js`; KPI names in `matchesSearch`; the earnings
  event's `metrics` and the con-call event's `tags` in `js/data/daily-alerts.js`; the source
  registry row; the two CI steps; the service-worker markers `glow-kpi-impact-v1` and `ai-card-parity-v1`.
- The same change fixes two false-alert readings in the shared `js/data/filing-signals.js` (SEBI
  takeover-regulation disclosures read as Acquisition; court and tax orders read as orders won).
- No credential or route was added. The one new schedule is the daily classification job above; it
  reads public Screener pages only for companies it has not classified, or classified 90+ days ago.

## Newsletter source-content phase (24 September 2026)

Glow owns the source-reading queue and document-backed writing path in
`worker/newsletter-content*.mjs`, the newsletter alarm integration, conservative filing grouping,
and source-read labels in HTML/text/PDF. Preserve these during template sync. The former rule
that AI receives only headlines is superseded by [Newsletter source reading](NEWSLETTER-SOURCE-CONTENT.md).
No upstream credentials, portfolio data or production activation records are adopted.

## Grounded OpenAI news notes (24 September 2026)

Glow owns the OpenAI news reader, independent review, cached notes and news spending ledger in
`worker/newsletter-news-*.mjs` and `worker/newsletter-openai.mjs`. Its `OPENAI_API_KEY` stays in
Glow’s Worker secrets. See [news AI](NEWSLETTER-NEWS-AI.md); do not copy credentials or assume
the news allowance also caps filing/PDF or Ask Research costs.

## One development per alert, and the "So what?" line (23 September 2026)

The customer's reading of Puravankara: one ₹2,600 crore Goregaon redevelopment win appeared as seven
or eight alerts (its BSE announcement, the NSE copies and publisher write-ups), the card led with a
write-up so a corporate announcement read as generic news, and neither surface said what the win
meant for the numbers. Glow's AI Alerts and All Alerts now fold each development into one item led by
the company's own filing (labelled **Corporate announcement**, linking to that filing), print a short
**What happened** line, and add an AI **So what?** line — the likely earnings or valuation implication.
This deliberately brings back a two-bullet card: the 23 September *card parity* note above retired
Glow's deterministic topic bullets; these two bullets are the customer's explicit request, and the
second is an AI reading with its own contract (see `docs/DATA-CONTRACTS.md`). Offer it to Sattva in
its own pull request; until then, preserve it on a template merge.

- New files: `public/js/data/alert-developments.js` (the fold), `public/js/data/alert-claims.js`
  (`filingClaim` / `sourceStatement` / `clip` / `isTypeOnly`, moved out of `ai-alerts.js` and
  re-exported from it unchanged), `public/js/data/alert-notes-shared.js`, `public/js/data/alert-notes.js`,
  `public/js/ui/alert-note.js`, `worker/alert-notes.mjs`, `worker/alert-notes-store.mjs`,
  `scripts/verify-alert-developments.mjs`, `scripts/verify-alert-notes.mjs`.
- Hunks in shared files: `card.developments`, `leadDevelopment`, `developmentOfEvent`,
  `developmentClaim`, `whatHappened`, the per-development `materialEvidence` and counts and the
  `first` option of `topEvidence` in `js/data/ai-alerts.js`; `whatHappenedMarkup`, `soWhatMarkup` and
  the folded count on evidence rows in `js/tabs/ai-alerts.js`; development leads in `alertSignals`
  (`js/ui/ai-alert-utils.js`); the folded stream, row kind line, member-aware filters, search, notes
  and export columns, and the fold-aware paint rules (`renderedView`, `settledView`,
  `showingProvisional`: hold a background update over a folded view, never hold the reader's own
  change, never hold a view's first rows) in `js/tabs/daily-alerts.js`; the filing fields
  (`filingHeadline`, `documentHash`) on announcement events and the memoised projection
  (`projectedEvent`) in `toFeedRow` in `js/data/daily-alerts.js`; the route in `worker/index.js`, the
  store on `worker/capture-registry-object.mjs`; the service-worker marker
  `glow-alert-developments-v1`; one CI step; and, in `scripts/verify-general-alerts-ui.mjs`, the wait
  for the All history read to finish (`settled()`, then no loading rows) before the embedded wheel
  step. Until it lands the table keeps Today's rows, and with Today nearly empty (late night IST) there
  was nothing to scroll.
- Settings: the `ALERT_NOTES` Durable Object alias and the `ALERT_NOTES_LIMITER` rate limit
  (namespace `1805`, Glow's 18xx range) in `wrangler.jsonc`. No new secret: the notes use the existing
  `CLAUDE_KEY` Bedrock credential; without it every card says the model key is not configured.
- Spend: one model request per development ever asked about (notes are stored by the text they were
  written from and shared by every reader), at most 1,200 new notes per Indian day.

## The family's price levels from Glow Ventures (23 September 2026)

The owner asked that a target price set in the Glow Ventures dashboard also reach this one, and that a
level reached there show in All Alerts and AI Alerts. This is Glow's own feature — its producer is
Glow Ventures — so it has no Sattva counterpart; **preserve it on a template merge.** How it works is
in `CLAUDE.md` → *The family's price levels*; the contract is in `docs/DATA-CONTRACTS.md` →
`/api/price-levels`.

- Files: `public/js/data/price-levels-shared.js`, `public/js/data/price-levels.js`,
  `worker/price-levels.mjs`, `worker/price-levels-store.mjs`, `worker/price-levels-schedule.mjs`,
  `scripts/verify-price-levels.mjs`.
- Hunks in shared files: the source row first in `ADDITIONAL_SOURCES` and its dependency entry in
  `js/data/alert-sources.js`; `FEED_WEIGHT`, `FEED_TAG` and the `materialPortfolioEvent` clause in
  `js/data/ai-alerts.js`; the route and its import in `worker/index.js`; the store, the schedule and
  the alarm dispatch in `worker/capture-registry-object.mjs`; the feed order and count in the two
  general-alerts suites; the CI step; the service-worker marker `glow-price-levels-v1`.
- `wrangler.jsonc` gains the binding `PRICE_LEVELS` (the existing `CaptureRegistry` class, so no
  migration) and the variable `PRICE_LEVEL_ORIGINS` — the production Glow Ventures address, the only
  site allowed to write. **No new credential**: the minute check reads the `UPSTOX_ACCESS_TOKEN` the
  Worker already holds (21 September note above). Rate limiting reuses the shared watchlist's limiter
  under its own key prefix.
- The one new schedule is the price-level object's own alarm: once a minute in market hours while a
  level is waiting, every fifteen minutes otherwise, none while the list is empty. It calls Upstox for
  the companies that have a waiting level and nothing else.
- Deployment is the existing merge pipeline. Until it runs, Glow Ventures' saves have nowhere to go
  and that dashboard says so on each alert.

### Mutual funds: saved reads and public company holdings (24 September 2026)

Glow retains its All Schemes default and Category Performance workbook. Company
Holdings adds the company ownership comparison requested for Glow alongside them.
Only that view applies Portfolio / Watchlist / Universe; its company identities
and portfolio weights come from Glow's own coverage and bridge.

`public/js/data/mutual-fund-holdings.js` reads the shared **public market** API at
`https://sattva-central-research.tech-441.workers.dev/api/mutual-funds` and its
`/company` detail route directly from the browser. This is an explicit public-data
exception to deployment-host rewriting, like the existing bulk/block fallback.
These responses contain AMC disclosures, precomputed adjacent-month comparisons,
source check states and retained public history. No Sattva portfolio, private
Scanner endpoint, session token or collection credential is read or copied.
The browser's existing authentication allow-list sends no credentials to this
host. Glow therefore needs no additional expiring token or duplicate collector
for this feature. Preserve the source host when adapting future template updates.

The independent shared collector owns source discovery, retries and publication;
Glow does not dispatch production runs. Availability of this shared service is a
dependency, not evidence of full coverage. A current month, successful source check
and complete capture are necessary for green Coverage status. Saved copies keep
original dates and failure/partial states; missing adjacent reports say comparison
unavailable, never imply a calculation still running or zero ownership. All
captured source months remain selectable. A source gap cannot be fixed by a browser
cache. The table discloses each AMC's latest month, status and check/attempt times.

Both daily returns and company holdings paint their durable saved response before
waiting for the network. Returns revalidate on opening, return/focus and while
visible at a 15-minute target (one minute after failure); comparisons revalidate
once per visible minute. Source ETags avoid parsing and normalising unchanged
returns. Failed or malformed reads retain the last good table; partial pagination
never replaces a complete saved scope. Existing returns, benchmarks, taxonomy,
filters and exports keep their published meaning. The holdings cache is namespaced
by source and company scope; source dates never advance merely from reading cache.

Verification: `scripts/verify-glow-mf-reliability-ui.mjs` exercises real browser
storage with gated offline fixtures, changed and malformed payloads, a growing
portfolio, paginated/looping responses, source identity rejection, saved drilldowns,
Coverage tables/themes, deduplicated requests and focus refresh/cleanup. The normal
Glow parity suite preserves both return views and source/portfolio isolation.


## Optional factual AI summaries (28 September 2026)

The latest Glow instruction supersedes the 23 September “So what?” line: use **Headline** and an
optional short **AI summary**, guided by substantive document type and available detail. News,
routine notices and headline-only records make no summary request. Preserve the shared browser/
Worker eligibility gate, factual prompt, omitted unnecessary summaries and all durable cost controls
on template sync. Factual summaries have their own `alert-summary:v1` key version; historical
investment implications remain stored and must not be relabelled as summaries. Source records,
related coverage, collection, retention, scope and refresh behavior remain unchanged.


## A renamed company keeps its history (30 October 2026)

`RENAMED_SYMBOLS` (HEG -> HEGAM, reviewed against NSE's directory) lives in the shared
`announcement-identity.js`. The current-symbol reads that use it live in other shared files:
alert assembly and the announcement event in `daily-alerts.js`, the AI Alerts grouping and
position index, the technicals loader and its export-field merge, the insider trade identity,
`coverage.has()`, the identity directory's `row()`, and the BSE and technicals scrapers. A template
sync must keep them. The hash-locked team brief (`worker/newsletter-brief.mjs`) reads it in both
repositories. Sattva exports the same helpers over an empty table, so a sync of that file must keep
Glow's HEG -> HEGAM entry. The mechanism is general and costs Sattva nothing until it holds a
renamed company.
See *A renamed company keeps its history* in DATA-CONTRACTS.md.

## AI card scrolling history (28 September 2026)

Glow's Newest first card section now uses `data/alert-timeline.js` and `ui/alert-timeline.js` with
bounded variable-height rows. Preserve lazy shared history reads, source-specific failure
retention and view/account revocation, anchored live updates, inline citations and optional
summaries during template sync. The existing 14-day ranking is unchanged. History is retained
source evidence, not an exhaustive historical AI-promotion ledger. See the timeline section in
`INTELLIGENCE-RELIABILITY.md` for the behavior and browser checks.

### Newsletter PDF design parity (7 October 2026)

The A4 layout primitive and PDF conservation checks are shared with Sattva. Keep Glow's gold
palette, brand, filename prefix and original-source links; Sattva retains its purple palette,
brand, filename prefix and readable XBRL links. Tables use each deployment's own brief, portfolio
and statement quantities only. This renderer change does not move credentials, subscriber lists,
schedules or saved PDFs between deployments.

## Momentum Scanner parity (9 October 2026)

Ported the scanner, session/volume reliability fixes, horizontal default-view tabs and grouped
criteria from Sattva PRs #322, #323, #336, #337, #339 and #340. Glow keeps its routing registry,
inline switches, portfolio adapter, credentials, gold palette and export names. Only additive
indicator and dated volume-state code is shared; committed captures and production collector
runs are not copied or manually triggered. The service-worker release advances and the browser
test warms the actual old Glow renderer/registry/shell before verifying automatic upgrade.

The existing BUILDPRO release blocker was traced to its 8 October 2026 subdivision. NSE/CML/76711
([5 October notice](https://nsearchives.nseindia.com/content/circulars/CML76711.pdf)) identifies
current equity ISIN INE24OJ01029; Glow’s dated book retains predecessor INE24OJ01011. An exact
filing-issuer alias joins them without rewriting statement units/marks or relaxing unknown-ISIN
rejection. Saved capture membership checks normalize that same alias. The existing research
comparison verification uses a larger offline retrieval budget while continuing to enforce the
unchanged 18,000-character shipped-packet budget and zero omitted verification candidates.

## Portfolio and Watchlist sheets (12 October 2026)

The desk asked for its portfolio and watchlist as two editable tables placed straight after AI
Alerts, with Corp Announcements and News moved up behind them. This is Glow's own feature (its rows
are Glow's statement book) and has no Sattva counterpart; **preserve it on a template merge.** How it
works is in `CLAUDE.md` → *Portfolio and Watchlist — the desk's two sheets*; the contracts are in
`docs/DATA-CONTRACTS.md` → *The desk's research sheet*, `/api/benchmark-quote` and
`public/data/sheet-history.json`.

- Files: `public/js/tabs/portfolio.js`, `public/js/tabs/watchlist.js`,
  `public/js/core/research-sheet.js`, `public/js/data/research-sheet-shared.js`,
  `public/js/data/research-sheets.js`, `public/js/data/sheet-market.js`,
  `public/js/data/sheet-math.js`, `public/js/ui/sheet-cells.js`, `public/js/ui/sheet-chrome.js`,
  `public/js/ui/sheet-editor.js`, `worker/research-sheet.mjs`, `worker/research-sheet-store.mjs`,
  `worker/benchmark-quote.mjs`, `scripts/scrape-sheet-history.mjs`,
  `public/data/sheet-history.json`, `.github/workflows/sheet-history-refresh.yml`,
  `scripts/verify-research-sheet.mjs`, `scripts/verify-research-sheet-ui.mjs`.
- Hunks in shared files: the tab ORDER in `public/js/ui/tab-registry.js` (AI Alerts, Portfolio,
  Watchlist, Corp Announcements, News, All Alerts, then the template's order with those two removed
  from their old places); the two routes and imports in `worker/index.js`; the `researchSheet`
  getter and its two methods in `worker/capture-registry-object.mjs`; the two registry rows and their
  imports in `public/js/ui/sources.js`; the `.sheet-*` block at the end of `public/css/glow.css`; the
  two CI steps in `.github/workflows/verify.yml`; the deep link in `scripts/verify-navigation.mjs`
  (Super Investors, IPOs' new left-hand neighbour, instead of News); the service-worker marker
  `glow-portfolio-watchlist-sheets-v1`.
- **No new binding, secret or migration.** The sheet is a fixed object (`research-sheet:v1`) of the
  existing `CAPTURE_REGISTRY` class; writes reuse `SHARED_WATCHLIST_LIMITER` under the key prefix
  `research-sheet:`; the live Nifty 500 reuses the `UPSTOX_ACCESS_TOKEN` the Worker already holds and
  falls back to NSE's own snapshot without it. The history workflow needs no credential.
- **Never name the history file `portfolio-history.json`.** That name is the deleted Portfolio
  Analytics equity curve: `verify-ui.mjs` asserts it 404s, `technicals-refresh.yml` still stages it
  if present, and `recover-capture-backlog.mjs` lists it as a technicals snapshot.
- Deployment is the existing merge pipeline; the tabs and their two routes ship together. On a
  static origin (the verification suite) the tabs run in `local` mode — edits are kept in that
  browser and sent to a shared sheet the first time one answers — and alpha measures to the last
  captured Nifty 500 close, labelled. The history file's first scheduled run after the merge also
  reads the deployed shared watchlist and hand-added rows, which this branch's committed copy could
  not (`sharedListsRead: false`).


## Private Market and weekly intelligence (21 October 2026)

Ports Sattva PR478 public funding table and the separate weekly bulletin. Glow
uses the shared public Sattva funding release to avoid duplicate source requests;
its own statement-based fund roster, existing recipient list, encrypted retained
newsletter state, credentials and static publication remain independent. See
`PRIVATE-MARKETS-INTELLIGENCE.md`. This targeted port does not replace other
Glow-owned features or copy private Sattva inputs.
The template preserve list keeps Glow's statement-based fund callback and excludes
Sattva's Inc42 collector workflow, including when that workflow is newly added
upstream. The public release transport retains its fixed publisher and refuses
Glow publication.

**Private Market scope (GLOW-OWNED, 28 October 2026).** The tab shows the global scope switch
(no `scopeIndependent` in its catalog entry). Universe lists every funding record; Portfolio
lists only rounds of the family's private companies (`privateCompanies` in
`portfolio-companies.json`, written by `build-book.mjs` from the GlowVentures book through
`public/js/data/private-companies.js`); Watchlist lists rounds of watched companies. Every join
is an exact normalised company name — a reviewed legal-name/brand pair counts, a substring or a
person/vehicle in the statement line never does. Portfolio opens on All captured history and its
heading states how many private companies have a captured round. A template sync must keep the
scope and this module; `verify-private-companies.mjs` and `verify-private-market-news-ui.mjs`
check it.

**Private Market funding period (GLOW-OWNED, 12 November 2026).** The Funding period dropdown offers
quick picks (Latest captured week, Last 1 / 3 / 6 / 12 months, All captured history) and sits beside
a From–To date picker. Both write ONE filter value (`range:<from>:<to>` for a typed range), so rows,
the count and the export follow it. The date read is the deal's own funding date (Inc42's Date
column, `dateISO`); only where the source printed none does the roundup's IST publication day stand
in. Month picks run back from today in IST, both ends inclusive; reversed ends swap; an older saved
roundup-year reading opens as that calendar year. `public/js/data/funding-period.js` holds the rules;
`scripts/verify-funding-period.mjs` and `verify-private-market-news-ui.mjs` check them.

**Private Market company card (GLOW-OWNED, 12 November 2026).** `details()` in
`public/js/tabs/private-market-news.js` opens a company card (description, sector and theme, every
captured deal, the clicked record). A template sync must keep that hunk, the two
`private-company-profiles*.js` modules, `scripts/build-private-company-profiles.mjs`,
`public/data/private-company-profiles.json` and `.github/workflows/private-company-profiles.yml`.

**Private companies in AI Alerts (GLOW-OWNED, 28 October 2026).** A Glow-only alert source,
`private-companies`, sits beside `price-levels` in `ADDITIONAL_SOURCES`. A template sync must keep
it, its hooks in `ai-alerts.js` (`FEED_WEIGHT`, `FEED_TAG`, the `familyPrivate` card fields and the
position-size retention), `matchesAlertScope`'s `familyPrivate` line, the `familyPrivate` branch of
`holdingCategoryMatcher`, `scripts/build-private-company-news.mjs` and
`.github/workflows/private-company-news.yml`.

## Indirect theme exposure on AI Alerts (28 October 2026)

Glow's own feature, with no Sattva counterpart: **preserve it on a template merge.** The contract is
in `docs/THEME-EXPOSURES.md`.

- New files: `public/js/data/theme-exposures.js`, `scripts/verify-theme-exposures.mjs`,
  `docs/THEME-EXPOSURES.md`.
- Hunks in shared files:
  - `js/data/daily-alerts.js`: the `mapThemeExposureEvents` call after the discovery mapping, the
    `sourceCount` taken from `discovered`, and the theme exclusion in `dedupePublisherAlertFeeds`.
  - `js/data/ai-alerts.js`: the `recent` filter, the `eventScore` weight, the ranking `dedupe`,
    `evidenceTag`, `plainInsight` and `cardBadge`. The ranking `dedupe` gains the theme key and
    the `themeSpecificity` tie-break.
  - `js/data/alert-pool-projection.js`: `bearsOnBook`, `themes` in the model, and the
    `portfolio-pool-v2` signature.
  - `js/data/alert-stories-shared.js`: the `storyRecord` refusal.
  - `js/data/alert-stories.js`: the `status()` exclusion.
  - `js/ui/ai-alert-utils.js`: `alertSignals`.
  - `js/data/ai-alert-types.js`: the `indirect` type.
  - `js/data/ai-alerts-compact.js`: `resultCoverage`, the `kindOf` branch, the `leadCandidates`
    order and the indirect branch of `rowFor`.
  - `js/tabs/ai-alerts.js`: `indirectMarkup`, the tag and `kindLabel`.
  - `js/tabs/daily-alerts.js`: the *Indirect* label.
  - The CI step and the service-worker marker `theme-exposures-v1`.
- No credential, route, schedule or model call. Deployment is the existing merge pipeline. The
  first pool build after the merge writes `portfolio-pool-v2` slices. Until then, readers use the
  complete AI pool.

## 5-Minute Idea prompt allowance (7 December 2026, GLOW-OWNED)

`worker/research.mjs` admits a question of up to 12,000 characters when the request carries
`deepDive: true` (the 5-Minute Idea's full report), and keeps 6,000 for every typed question. The
report prompt (IC-note template + fundamentals brief + up to twelve broker notes) measured
5,700–7,800 characters across seven large companies, so LT and HAL could not be generated at 6,000.
A template sync must keep `MAX_DEEP_DIVE_QUESTION_CHARS`; `verify-deep-dive-question.mjs` is the test.

## Saved frameworks and the 👍 idea mark (7 December 2026, GLOW-OWNED)

**Saved frameworks (J1)** are shared by the whole desk: `GET`/`POST /api/saved-frameworks`
(`worker/saved-frameworks.mjs`, `worker/saved-frameworks-store.mjs` on the fixed object
`saved-frameworks:v1` of the provisioned `CaptureRegistry` class, no migration). Edits are intents
(`save` / `rename` / `delete`, `public/js/data/saved-frameworks.js`), reads are private and ETagged,
writes same-origin and rate-limited on the shared watchlist's limiter, and a failed read is never an
empty list. `public/js/core/saved-frameworks.js` keeps a device copy and an outbox; which framework is
selected stays per device. Saves made on a device before sharing are sent once.

**The 👍 "idea found via the system" mark (H5)** is the `idea` field (`'up'`) on the shared Framework
record (`/api/framework`), so it carries the record's own who and when. `public/js/ui/idea-thumb.js`
draws it in the company popup (name asked inline — a second popup would replace the first) and the
Framework table offers a **👍 Ideas** filter. `verify-saved-frameworks.mjs`, `verify-framework.mjs`
and `verify-funnel-ui.mjs` are the tests.
