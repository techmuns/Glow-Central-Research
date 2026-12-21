# Mutual Fund ownership

The private MF Scanner supplement reports company-page coverage separately from the primary
AMC feed. A freshly checked page counts as complete only when its actual disclosure period is
the target month and its inventory has neither pending fund reports nor unmapped AMC codes.
Older pages remain available with their original period; they never increase current coverage.
Operational diagnostics expose counts by source period and bounded validation reason, without
portfolio identities or source observations in public workflow logs. Failed validation retains
the last verified observations and records why the latest check could not replace them.

The Mutual Funds tab shows every active portfolio company, including companies with no matching
fund disclosure. Largest holdings uses only the authenticated, complete Family position weights,
in memory. Without those weights the screen explicitly falls back to Newest. Newest orders by
actual disclosure month and source check time; a check is not a new trade date. Watchlist and
Universe use the existing exact-identity scope rules. The detail popup uses Trendlyne's grouped
month columns: stock position value in crores, percentage of scheme NAV, shares, absolute change
and percentage change for the current month; shares and percentage change for earlier months. A month selector reads any retained period; each
response contains three displayed months and the previous observation needed for percentage math.
No charts or extra summary cards are added to the main table.

## Calculation and source contract

`worker/mutual-funds-model.mjs` and `scripts/lib/mutual-funds-build.mjs` own the arithmetic. The
browser receives small summaries and fetches a company's precomputed detail only on opening it.
Company identity is an exact ISIN join, with the existing exchange security master supplying
symbols; the active Family book overrides display names. Scheme identity uses AMC plus the
normalized disclosed scheme name, never sheet order. Renamed schemes are separate until a reviewed
crosswalk establishes continuity. Explicit derivative contracts and short positions are excluded from share ownership, even when
they carry the underlying equity ISIN. Instruments whose cash/derivative section is unresolved
remain withheld. Duplicate scheme/ISIN observations and inconsistent historical
month labels are recorded as validation findings rather than guessed.

Company Holdings activity defaults to equity and hybrid schemes, with **arbitrage and fixed
income excluded**, without a toggle. `mutual-funds-activity.js` applies the same eligibility
policy to public and private projections. A source category or explicit scheme-name category
establishes eligibility; owning an equity ISIN or carrying a generic Growth name does not.
Arbitrage overrides broad Equity/Hybrid labels. Unverified categories and other mandates are
excluded and counted separately. Hybrid schemes remain eligible even where their descriptions
mention debt; their hedged/unhedged split is unavailable, so this is not measured unhedged exposure.

Net change is additions minus reductions **only for eligible schemes reporting both adjacent calendar
months**. A missing scheme report or missing quantity is unknown, not zero. A stock absent from a
captured scheme can be represented as zero only where the scheme's parsed NAV weights reconcile
within 95–105%; otherwise its absence is unverified. This is a parsing safeguard, not independent
certification that the AMC's report is exhaustive. Corporate actions can change share counts without
cash trading. New positions show “New”, not a percentage calculated by dividing by zero.

The bold Insight summary starts with net buying/selling shares and the two largest net buying
and selling fund houses. Opposing moves across a house's eligible schemes are netted first.
Fund counts, pending comparisons and exclusions sit beneath it; the drill-down shows eligible
schemes and retains the largest individual scheme moves. Net Volume and Excel use this same net.
Excluded raw observations remain in retained history and the API. MF shares held and ownership
continue to include all captured schemes, as their tooltip states. `activityBasis` versions the
projection; legacy summary activity is withheld until normal publication re-projects retained
observations, even with unchanged source revisions. Detail reads can re-project their bounded
saved monthly facts. Neither operation advances source check times or certifies coverage.

“MF shares held” sums quantities reported for the displayed month and is explicitly subject to
coverage. The MF ownership column equals those shares ÷ company shares outstanding × 100.
NSE issued shares are preferred, then Moneycontrol's directly supplied `SHRS` field. Both
require an exact live ISIN match, a positive safe integer and a source quote no older than seven
days. A refusal stops further reads to that source for the run. The Moneycontrol map discovers
codes (including BSE-only identities); its stored counts and file timestamp are never used as a
fresh denominator. A code already proven by an accepted count is reused, and a company the map
never saw (new listing, SME, demerger, no NSE symbol) is found by Moneycontrol's own search on
the exact ISIN — one unambiguous code or none. When one exchange's quote answers without a usable
count, the other exchange is asked. Discovery never bypasses the live ISIN match; an unreachable
price host is not searched around. AmfiBeas's market-cap/price estimates are the last resort, labelled `≈`.
A newer estimate cannot displace a fresh directly supplied count. Missing/invalid quantities,
share counts or source dates, counts older than seven days and ratios over 100% withhold the
percentage. Saved browser rows also expire during outages.

The tooltip and company detail expose the formula, count, provider, actual successful check,
source quote date and a failed latest attempt separately. Providers do not supply the count's
own effective date; the quote timestamp is not represented as one. Historical MF months use the
latest available denominator, not a reconstructed historical capital structure. The numerator
remains subject to disclosed scheme coverage; this is not a claim of total industry ownership.

The existing automatic collector checks share counts daily, prioritizing the live portfolio
(including new holdings) and continuing across every captured Universe company. Each pass is
bounded to 200 companies/four minutes. Persisted per-company attempt checkpoints resume the
oldest unchecked company on later runs; failures preserve the last good value and its date.
A portfolio company still without a fresh direct count is retried every six hours rather than
daily, so a refused hour is not repeated at the same time each day; every run logs how many
portfolio lines lack one (counts only). Unavailable identities remain explicit. No manual refresh
or new browser collection is needed.
Fund AUM % is the AMC-disclosed position weight. The screenshot-compatible AUM (Cr) column means
**the stock position's market value**, not the fund's total assets; its tooltip states this.

## Collection, delivery and retention

**20 December 2026: our own holdings collector replaces AmfiBeas.** techmuns/AmfiBeas, the
source this page imported, stopped publishing on 26 November 2026 and nobody here can restart it.
`scripts/collect-mf-holdings.mjs` now builds the same feed files the importer already reads
(`coverage.json`, `index.json`, one checksummed `<slug>.json` per fund house), so the page and the
retained store are unchanged. See *Our own holdings collector* below. Before that, a 15-minute
timer re-imported AmfiBeas's unchanged snapshot about 96 times a day; that timer is gone.

The history below describes the AmfiBeas years and is kept as a record.
Before that: the normal merge pipeline started the independent `mutual-funds:v1` durable timer,
which requested the fixed workflow with a 15-minute target and a GitHub schedule as fallback.
An in-progress job is never duplicated; source download duration, GitHub queueing and unavailable
endpoints can extend this interval. The existing read-only health workflow checks source coverage
and the durable timer. `/api/mutual-funds/health` returns 503 for stale, partial, unavailable or
unfinished capture. Browser reads never start a collector.

AmfiBeas owns source collection. Its shared collector runs throughout the month
with a 15-minute target, retains completed files and source continuation checkpoints,
and publishes raw snapshots before rebuilding its own dashboard. GitHub queueing,
source response times and the downstream import interval can add delivery delay.
There is no claim of zero publication lag or complete Trendlyne parity.

The Sattva runner reads the latest AmfiBeas repository data from one coherent commit.
It requires the versioned `public/amc-holdings/coverage.json` manifest and verifies
the source inventory, exact file sizes and SHA-256 checksums before import. It does
not install AmfiBeas dependencies, execute its code or download AMC workbooks.
Missing or mismatched files fail the import and retain the already published book.
Unavailable sources remain in coverage while verified files from other AMCs import.
Source check times pass through unchanged; a new Git commit is not a fresh source check.

The shared manifest includes AMFI directory discovery, newly listed fund houses,
last complete checks, partial attempts and historical continuation state. Current
source validation runs upstream, and Sattva retains its own equity/quantity checks
before projecting company ownership. Shares-outstanding estimates still come from
AmfiBeas, with Sattva's bounded NSE/Moneycontrol reads providing direct counts first.

Publication uses ordered, idempotent fragments and retains every captured monthly
observation and correction. An interrupted upload remains incomplete until all
companies are acknowledged; successful company checkpoints survive other failures.
The durable timer and visible-tab revalidation remain automatic. No source parsing
or new processing is added to the browser.

All captured months and distinct corrections are retained in shared storage, including companies
that leave the portfolio. Initial history varies by AMC; months absent from the upstream snapshot
cannot be claimed recovered. Storage is finite and no exhaustive industry archive is promised.
The committed portfolio seed is a dated fallback for static/local operation and initial rollout;
its source observations also join durable capture, so a failed first download cannot discard
already captured disclosures. Newer verified observations and confirmed removals take precedence;
the seed is not the collection clock. All current companies, including future holdings, are matched
against the complete captured stock universe on each collection.

The visible tab revalidates on opening, every minute while visible, on return after inactivity,
and on reconnection. Public summaries restore from the device cache before network revalidation;
the table updates as soon as primary summaries arrive, without waiting for the private supplement.
A changed primary row invalidates its older supplemental overlay. Source timestamps do not
advance on a cache read. “No disclosure” means no matched report in captured sources, not zero
ownership; “Comparison unavailable” identifies missing adjacent-month quantities. Neither is a
running calculation. Comparisons are already computed and saved during collection.
It retains rows and filters during failures, restoring persisted last-good summaries and detail
even after a reload. The shared table kit windows
summary rows; detail pages show 50 schemes at a time while searching all schemes. Actual source
check timestamps stay separate from the displayed month. Private portfolio weights never enter
public snapshots, API payloads or browser persistence.

## Our own holdings collector (20 December 2026)

**Source.** Open data: [captn3m0/india-mutual-funds-info](https://github.com/captn3m0/india-mutual-funds-info)
(MIT licence, Copyright Abhay Rana), release `holdings`: one `<amc>.csv.zst` per fund house, read by
that project from each house's own monthly portfolio file and refreshed daily, with no key. We read
its published data files only; none of its code runs here. Its per-house manifest names each month's
original file at the fund house, and every scheme row links to it. Only files whose release digest
changed are downloaded (about 150 MB the first time, kept in the Actions cache, never committed).

**Four safety rules (Codex review on #1711).** A changed file that cannot be downloaded leaves its
cached copy on the page, named on the house's row ("could not be downloaded"), with its old check
time, and the run fails so recovery tries again. A month with a row the reader cannot parse is never
published as complete (held at the last good month); a row whose month cannot be read makes the house
partial. A dropped file and the open data are merged by month, the drop winning only for its own
months; every dropped month is merged and checked, including one the open data also carries (a
complete dropped November replaces a half-read open-data November) and an older one (it fills
history). A drop replaces its whole month, never fund by fund, so one fund under two spellings is
never counted twice: drop the house's whole month. A release list that cannot be read publishes the
cached files and fails the run, so recovery asks again. A dropped file's unreadable rows hold its
month back, like the open data's. Two funds that share a cleaned name: the one that appeared first
keeps it and the later one takes another, so new months never swap their names. A sheet code or an
AmfiBeas name that two funds share in one month identifies neither (Bandhan's gilt index funds both
cut to "BANDHAN CRISIL IBX"; AmfiBeas filed all four Bharat Bond FOFs as "BHARAT BOND FOF –"), so
each such fund is followed on its own name and holdings. A fund the AmfiBeas crosswalk never saw keeps the first name it carried here, so a later
rename never opens a second fund over the same months.

**When it runs.** `mutual-funds-refresh.yml`, once a day from the 5th to the 25th (09:13 IST) for
the fund houses not yet at the month, and once on the 26th (09:47 IST) as a full re-read for files a
house replaced. On the 1st (09:13 IST) one run refreshes company share counts only: nothing is read
from the open data and the feed is rebuilt from the files already held, because share counts expire
after seven days and the 26th to the 5th is nine or ten. GitHub drops some scheduled runs; `recover-mutual-funds.mjs` starts a missed one (at
most three attempts a day, two hours apart; a failed day does not use up the next day's three, so
an outage on the 26th leaves the monthly re-read to the 27th). The page's "check overdue" clock follows the same
timetable: 26 hours inside the window, and the 25th's check stands until the 5th
(`mutual-funds-freshness.js`). It is a plain Node script that runs in under 4 GB
(measured 20 Dec 2026: 72 s, 664 MB peak under a 1.5 GB limit; the workflow sets 2 GB), so it can move to Munshot later unchanged.

**Checks before a fund house is published.** Each month is compared with the calendar month before:
1. the file is dated the month's last day or last business day;
2. each fund's weights add to 95–105%;
3. every ISIN has a valid check digit;
4. the number of funds has not dropped — a missing fund must have matured (its name carries the
   date), be close-ended or interval, have its holdings now in another fund (a merger or rename),
   publish only at quarter ends, or be a fixed maturity plan;
5. a share count that jumps 1.9× or more while the holding's value stays within 10% is explained by
   a split or bonus on record (`public/data/corporate-actions.json`, matched by issuer).

If the newest month fails, the house is **held at its last good month**: the coverage row shows that
month and the reason ("Nov 2026 file held back: …"). A failed earlier month is skipped and named.
The reviewed exceptions are in `scripts/fixtures/mf-holdings/exceptions.json`, each with why: repo,
TREPS, swaps, gold and overseas units carry placeholder codes; arbitrage, equity-savings and
segregated portfolios need not add to 100%; four fund houses print one known odd code.

**A second fund count.** A house read only in part must never look complete, so each house's fund
count is compared with the most funds AmfiBeas read in its last three months
(`scripts/fixtures/mf-holdings/legacy-amfibeas.json`). Below 85% of it, the house is marked partial
("Only 23 of about 78 funds read"). Some large index funds publish only every three months; that is
not an error.

**Funds that add to less than 100% (Tata, reviewed 21 Dec 2026).** Tata's own monthly file adds each
fund to 100%, but in the open data five of its November 2026 funds add to 95.28% to 99.74% (in three,
short futures hedges sit inside the fund at negative weight). These pass the 95–105% check, so on their
own the house would read complete. The reviewed entry `shortFundsMakePartial` for `tata` in
`exceptions.json` marks the house **partial** whenever a fund adds to less than 99.95%, and the
Coverage row names each fund with its total ("5 funds in Nov 2026 add up to less than 100% in the open
data: Tata Multi Asset Allocation Fund 95.28%, … Shown as partial."). The month still publishes, and
arbitrage, equity-savings and segregated funds stay excused. The entry only ever marks a house partial:
when the open data adds up again, Tata reads complete with no change here. A row built by this
collector no longer carries the retired AmfiBeas reader's file failures (Tata showed a September 2026
file failure under its November row).

**Nothing stored is replaced.** Each fund keeps the name the retained store files it under (the
crosswalk of AmfiBeas's names). A fund-month the store already holds is not sent again; the store
keeps every month it holds and adds the new ones. A fund house only AmfiBeas carried (Choice,
Marcellus, Nuvama) keeps its last stored month, named "not in the open data".

**A file a person drops.** For a fund house whose site forbids programs or is not in the open data,
a person attaches the house's own monthly portfolio workbook **exactly as the house publishes it**
(`.xlsx`) to the release **`mf-holdings-drops`** on the **private** repository
**`techmuns/glow-mf-drops`**, named `<slug>--<YYYY-MM>--<name>.xlsx` (for example
`example-house--2026-11--portfolio.xlsx`; the slug is the one on the house's Coverage row). A CSV in
the open data's 15 columns (`amc, period, as_on, scheme, sheet, section, subsection, name, isin,
industry_rating, quantity, market_value_lakh, pct_nav, ytm, source`) still works, named `.csv`. The
next run reads it, applies the same five checks, and uses it for the months it carries, in place of
the open data's copy of those months. Drop the house's whole month, not part of it. Locally, the
same file goes in `data-drops/mutual-funds/<slug>/<YYYY-MM>/` (ignored by git). Never commit a
dropped file.

**Why the drops are private (21 Dec 2026).** A release on this public repository can be downloaded
by anyone, so a file dropped there would be republished. The collector therefore reads drops only
from a private repository, with its own read-only key, the repository secret **`MF_DROPS_TOKEN`**
(a fine-grained token, resource owner `techmuns`, repository `techmuns/glow-mf-drops` only,
permission *Contents: Read-only*). It refuses this repository and any repository that is not
private, sends the key only to `api.github.com`, and downloads each file through the API. With no
key set, no drop is read and the run says so in its log; nothing else changes. The dropped files
stay only in the private release and the run's temporary folder.

**Not set up, on purpose (owner, 21 Dec 2026).** No fund house can be dropped today: the gap houses'
sites forbid copying, and Motilal Oswal, Groww and Tata are not used. So neither the private
repository nor `MF_DROPS_TOKEN` exists; each run reads no drop and writes one log line saying so.
Set both up only if a fund house gives permission, as follows.

How a person drops a file, once set up:

1. Once: create the private repository `techmuns/glow-mf-drops` (a README is enough), then
   *Releases → Draft a new release*, tag `mf-holdings-drops`, *Publish release*. Create the key
   above and save it in this repository as the Actions secret `MF_DROPS_TOKEN`.
2. Each time: open that release, *Edit*, attach the house's file named as above, *Update release*.
3. The next run (daily from the 5th to the 25th, in full on the 26th) reads it, or start
   *Mutual funds refresh* by hand. The house's Coverage row then shows the month and
   `open-data + dropped-file`, or the reason the month is held back.

**No drops for now (owner, 21 Dec 2026).** Motilal Oswal and Groww are not dropped: both stay at
October 2026, held back by a check, with the reason on their Coverage row (Motilal: one
fund-of-funds missing since October; Groww: an index fund adds to 0%). Tata stays at November 2026.

`scripts/lib/mf-amc-workbook.mjs` reads the workbook (21 Dec 2026): one sheet per scheme, found by a
header row naming ISIN, instrument name, market value and % to net assets; the scheme name from the
sheet's title lines or, failing those, the index sheet's own labelled name column (never its longest
cell, which is often the classification); the date from its "Portfolio as on" or "As of" line. Holdings
are reproduced as printed; cash and receivable lines are kept for the weight check; totals and the
notes under the grand total are not holdings. Three readings are stated, not guessed: a % column
stored as a fraction is read as one only when the fund's weights add to about 1; an interest-rate
swap's notional and a short futures leg listed among the holdings keep their quantity and value but
carry no share of net assets (the file's own portfolio total leaves them out); and a header printed
one column away from its rows is read where the ISINs pass the check digit, and the run's log names
the sheet. A value whose unit (lakh or crore) the header does not state, a scheme sheet with no
name, a stated date that is not a real one ("31 November"), a sheet the file's own index lists but
whose holdings header is not recognised, a scheme sheet with a header but no holdings under it, a
scheme sheet with no portfolio date, a fund the index lists under a code the workbook has no sheet
for (unless a sheet read under its own title is that fund, as with Motilal's "Y054" for the sheet
YO54), and a holding with an ISIN whose value and weight both cannot be read are each refused and hold
that month back. A file refused in full (it cannot be opened, or no sheet in it is read) holds its
month back too: the Coverage row reads "Nov 2026 file held back: the dropped file for this month was
refused …" and names the month under `refusedDropMonths`, rather than the open data's month reading
complete. A date line is never taken as a fund's name. An old-format `.xls` is named in the log: save
it as `.xlsx` and drop it again.

Checked on 21 Dec 2026 against three houses' own November files (read once by hand, not committed):
Motilal Oswal 97 of 97 funds identical to the open data; Groww 61 of 62 identical, and the 62nd (the
Nifty Smallcap 250 Index Fund, whose header sits one column off) now adds to 100% where the open data
reads 0%, so a Groww drop publishes November; Tata 63 of 68 identical, and the other 5 add to exactly
the file's own 100% where the open data falls short. Motilal stays held at October with a drop too: its
own November file lacks the Asset Allocation Passive FoF - Conservative.

**Which fund house sites may be read by a program (21 Dec 2026).** None of the gap houses' sites
clearly allows it, so no direct reader is built. Carnelian's robots.txt disallows the file path;
Choice, Franklin Templeton, Lakshya, Marcellus and Nuvama forbid robots or automated access in their
terms; Sundaram and Unifi forbid copying. Motilal Oswal, Groww and Tata allow the path and have no
anti-robot clause, but allow copies only for "own needs" or "non-commercial and/or personal use", so
reading them is the owner's decision. Marcellus and Nuvama publish no monthly portfolio at all yet.
Lakshya and Franklin publish `.xls`, which must be saved as `.xlsx` before dropping.

**Shares outstanding.** AmfiBeas's last share-count estimates are kept, with their date, in
`scripts/fixtures/mf-holdings/shares-outstanding-2026-10-15.json`; direct NSE/BSE counts still come
first and the estimate is labelled `≈`.

**Bandhan.** The open data reads only Bandhan's debt file (23 of 77 funds). Bandhan publishes one file
per fund, but its website terms forbid "aggregating, copying or duplicating in any manner any of the
content", so it is not read directly. It stays marked partial until the owner decides (a dropped file
works today).

`node scripts/verify-mf-holdings.mjs` and `node scripts/verify-mf-amc-workbook.mjs` are the offline tests.

## Initial evidence and limits (20 September 2026)

The first direct source pass returned current August reports for 35 of 50 indexed AMCs.
Repairing published-file discovery for Abakkus and Old Bridge raised this to 37 of 50, with 33
passing all instrument/quantity checks. Their public pages had changed structure; the files were
already published. Eight primary adapters were unavailable and five returned an older month. Some retained AmfiBeas
historical buckets also contain date/identity parsing findings. Those limitations are exposed;
a current file timestamp cannot certify full industry coverage. NSE's denominator route refused
this local environment, so the seed has labelled estimates where a recent one exists, otherwise
a blank percentage. Closing these source gaps requires working AMC endpoints or an authorized
licensed feed. Neither a timer nor a successful deployment establishes zero publication lag.

Local verification covers arithmetic and source gaps, exact identities, month rollover, retained
history and corrections, interrupted/restarted SQLite collection, durable retry, OIDC boundaries,
large real-book RPC, conditional HTTP responses, portfolio weight sorting, grouped popup columns,
search beyond mounted rows, keyboard close, light/dark/mobile layouts and existing-session cache
upgrade. Ask Research receives all selected portfolio summary rows before other topic samples,
within its separately validated expanded evidence bound; source coverage remains explicit.

## Shared source implementation (AmfiBeas, until 26 November 2026)

The source readers and their catalogue, workbook, timeout and recovery tests now
live in [AmfiBeas](https://github.com/techmuns/AmfiBeas/tree/main/scripts/ingest/amc-factsheets/shared).
See its [shared feed contract](https://github.com/techmuns/AmfiBeas/blob/main/docs/SHARED-HOLDINGS.md).
Sattva's tests cover checksum/inventory failures, unsupported feed versions,
source-clock preservation, interrupted upstream capture, partial source coverage,
retained history, ownership arithmetic and delivery to all portfolio companies.
The earlier source findings above remain historical evidence, not current coverage.

The repair's validation gates retain genuine public fixtures and meaningful
assertions. Feedback checks choose a real same-day pair with a small score gap:
a negative vote must lower the score, move the filing below that peer, and retain
every filing. An arbitrary top filing can lose score without crossing a much
lower-scored peer. The browser explicitly selects retained news when Today has
no articles; it does not change the dashboard's Today default.

The broad dashboard checklist reads virtual table model counts and excludes
spacer rows. It reconciles more than 100 displayed figure pairs across multiple
scroll windows. AI Alerts checks source settlement and requires partial status
when feeds failed; a standalone server's missing Worker routes cannot establish
complete source coverage. These are validation changes, not production changes.
