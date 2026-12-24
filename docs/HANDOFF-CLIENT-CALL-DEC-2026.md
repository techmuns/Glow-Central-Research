# Handoff — client call: Framework, 5-Minute Idea, Private Market (Dec 2026)

**This is the living handoff for the latest client call.** Keep it updated as work lands: change the
status, add the PR number, and add a line to the *Update log* at the bottom. The full transcript is at
the end so every item can be traced back to what the client actually said.

- **Who was on the call:** Pratik (client — the Framework / 5-Minute Idea user), Gaurav (client side,
  family office — private investments), Vipul / "Vipple" (Munshot dev, demoed), the Munshot founder.
- **Date:** the call happened before 2 Dec 2026 (the other session started shipping its items on
  2 Dec). Exact date to be filled in.
- **Next review:** "next Thursday" — Pratik will judge the **quality of the output**. Founder's
  instruction to Vipul: *"only focus on the quality of the output now."*
- **Earlier call (20 Nov 2026):** `docs/WORKLOG-RESEARCH-OVERHAUL-2026-11-20.md` and
  `docs/CLIENT-REQUIREMENTS.md`. This file covers the newer call only.

Status words: **DONE** (merged to main and live) · **PARTLY** · **NOT DONE** · **WAITING ON CLIENT** ·
**BUILT, SWITCHED OFF** · **DECIDED NOT NOW** · **TO CONFIRM**.

How it was checked (7 Dec 2026): every merged PR since 19 Nov read on GitHub, the code on main read
for each item, the Private Market data on main inspected, and the live deploy confirmed through
Cloudflare's own build check on GitHub (latest main `ffb96c1c` built and deployed with no errors).
The live site itself could not be opened from that session (network rule), so no screenshots yet.

**Latest state (7 Dec 2026, ~13:15 UTC):** everything built so far is **merged to main and live** — #1622,
#1644, #1645, #1646, #1647 and #1648 (A5 sub-sectors, B2 funding chart, F2 web search on, B1 peers,
B5 sector news, C1–C9 Themes, the Inc42 copy job). Every merged done item was checked on the live site
(see *Browser cross-check*). The gaps that check found are fixed in code — see *Live-gap fixes* below.

**Two lists in this file, kept in step:**
1. **The checklist** below — the 64 tasks with today's status and the PR that did each one.
2. **The original 64-task list**, word for word as the user shared it (after the checklist). It is the
   source of truth for *what* was asked; the checklist is the source of truth for *where it stands*.
   Same numbers (A1–K1) in both.

---

## Checklist — the 64-task list (numbering from the other session's tasklist)

This uses the **same numbering (A1–K1)** as the tasklist the other session gave the user, so both
sessions talk about the same item by the same name. Status was checked on main on 7 Dec 2026.

Status: ✅ done · 🟨 partly · ❌ not done · ⏳ waiting on client · ❓ needs clarification · 🔁 ongoing

### A. Private Market — deal / fundraising tracker
| # | Task | Client's words | Status | Evidence |
|---|---|---|---|---|
| A1 | Link each transaction to its source document (per tranche) | "link it to the source document… multiple tranches" (0:31) | ⏳ | client is building the folder |
| A2 | Private portfolio: later valuation rounds, stake offered | "subsequent valuation rounds… populate" (1:09) | ⏳ | client data; GlowVentures |
| A3 | Business description in each deal's detail | "add a business description" (19:14) | ✅ | company card, 12 Nov (`private-company-profiles`) |
| A4 | Sector filter: pick several | "only one sector at a time" (19:33) | ✅ | #1646: **Several sectors…** button beside the Sectors filter — tick any number, the table, count and export follow |
| A5 | Sector → sub-sector (Tracxn-style) | "consumer… sub sector" (19:51) | ✅ | **Sectors & sub-sectors…** picker is a tree: each sector opens to the sub-sectors its deals were filed under; tick a whole sector or just some sub-sectors; a find box narrows the list. Sub-sector names cleaned (235 spellings → 166) |
| A6 | Clean up duplicate sector names | "we'll have to clean this up" (20:40) | ✅ | #1646: one name per sector (`data/private-sectors.js`) — Logistic / Logistics / Logistics Tech → **Logistics**, Enterprise Tech eight ways → one, AI five ways → one; different sectors never merged, the source's own spelling kept on the row |
| A7 | Tab name "Private investments" | "just say private investments" (16:35) | ✅ | **Done by the user (8 Dec):** the "Private investments" tab was created on the user's side — marked done at their request |
| A8 | Old view until hard refresh — new release must reach the client | "old cache may be there" (18:16) | ✅ | #1646: a small **"A new version of the dashboard is ready — Refresh"** notice appears when a release is waiting; one press switches to it. Nothing changes until the reader presses it; then any other open tab moves too (once its reader stops typing), so no tab mixes two versions |

### B. Private Market — intelligence
| # | Task | Client's words | Status | Evidence |
|---|---|---|---|---|
| B1 | Peers / "more like this" | "Netflix more like this… peers" (21:47) | ✅ | #1648: **More like this · peers** on the company card — every other company with deals in the same sector, closest first (same sub-sector, then same business model, then newest deal), the reason printed, each name opens its own card |
| B2 | Sector funding-trend bar chart (quarterly, by sector, 1–2 yrs) | "bar chart quarter wise" (22:15) | ✅ | **Show funding by sector** on Private Market: one stacked bar per calendar quarter, split into the top 8 sectors + Other; Amount ($) or Number of deals; 1 year or 2 years. Clicking a piece shows that sector's deals for that quarter in the table. Dollars add only USD rounds; acquisitions, talks, undated deals and headline deals with no sector are left out and counted in the note |
| B3 | Public news pipeline applied to private companies (company + sector) → dashboard / email | "anything related to the sector or the company" (1:59) | ✅ | company names ✅ (AI Alerts, 28 Oct). **Sectors ✅ (#1659, 8 Dec):** each of the 51 family private companies was web-searched; **42 are placed in a sector** (own funding round first, else a reviewed list with the page that says what the company does). The Private Market Portfolio view names the companies under each sector. The other **9 are named with the reason** — investment LLPs whose holding is not public, a fund stake, unnamed preference shares, a name shared by dozens of firms. A guessed sector is never written |
| B4 | Weekly private-markets email | "a weekly email for the private markets" (2:31) | ✅ | exists since 21 Oct, Monday 09:00 IST (`docs/PRIVATE-MARKETS-INTELLIGENCE.md`) |
| B5 | Sector-level news for private companies | "sector insight sector activity" (2:47) | ✅ | #1648: **Show sector news** panel on Private Market (sectors follow the scope: Portfolio = the family's private companies' sectors) and **In the sector** on the company card. One reviewed word list per sector, headline words only, share-price chatter left out; rebuilt after every news capture. Only 12 of the family's 51 private companies have a sector on a captured deal — the rest show no sector news. Not yet in the weekly private-markets email |

### C. Sector intelligence / targeting engine (flagship) — built as **News · Themes** (#1648)
| # | Task | Client's words | Status | Notes |
|---|---|---|---|---|
| C1 | Theme engine: VC + sell-side theses in one place; works both ways | "Sequoia machine 2.0… Goldman… one single place" (4:45) | ✅ | **Theses** tab: 10 real published sources (Blume, Goldman Sachs and Morgan Stanley via press, Inc42, Business Today, Zetwerk, Mergermarket, KPMG), each linked. **Now automatic (#1659):** *Found in the news* lists new headlines that name an investor or analyst house with the theme's words, rebuilt after every news capture. No Sequoia/Peak XV defence thesis exists publicly |
| C2 | 1st / 2nd-order beneficiaries, public or private, with a filter | "first order second order… public or private" (5:40) | ✅ | **Order** filter: 2nd order = supplies defence businesses (B2B2G), 1st order = sells to government / is a defence business; Public and Private tabs |
| C3 | Per-theme data pipeline — an update flags the company | "the tracker updates" (7:52) | ✅ | `theme-tracker.yml` rebuilds after every filings, news, funding or price capture. **Updates** tab: filings, headlines, rounds, NEW since your last visit, India only, "only my holdings". Not emailed yet |
| C4 | Custom theme labels (not GICS) | "call anything a sector" (11:13) | ✅ | **+ New theme** on the Themes screen (#1659): the desk types a name and its words; the theme is saved for everyone and built by the same tracker on the next run. Delete is there too. A theme is the desk's own label, never GICS |
| C5 | Sector map: drivers, blockers, winners/losers, top private & public | "major drivers… blockers… who is winning" (10:22) | ✅ | Sector map: drivers and blockers = India headlines with driver/blocker words; winners/losers = 6-month share price; top public B2B2G (by orders from defence businesses); top private (latest rounds); your holdings in the theme |
| C6 | First case study: India "Components for Defense" | "let's start with defense components" (10:09) | ✅ | Live on 7 Dec data: 58 listed (7 B2B2G incl. IPCL's HAL and Shree Refrigerations' GRSE orders), 68 private, ~440 updates |
| C7 | B2B2G only: enablers with an intermediary; exclude direct-to-government | "intermediary layer… keep aside" (11:46) | ✅ | Read from **who the company's own filings say the order is from**: HAL/BEL/Mazagon/BrahMos/L&T… = B2B2G; MoD/DRDO/Army/Navy = direct (kept aside). 4 listed proven B2B2G today (Innomet, Omnitech, Maestros, Millworks), 4 direct. Most companies' filings name no buyer → "not named yet". Private: only a hint from the company's own description |
| C8 | Two tabs: Public and Private | "one tab for public… one for private" (14:39) | ✅ | Public and Private tabs (plus Updates and Theses) |
| C9 | India version of the US hedge-fund format | "do something like this for India" (9:10) | ✅ | Procurements (orders with buyer), raises (private rounds), portfolio impact (family holdings flagged). **Added (#1659):** a **Programmes** view (Tejas, AMCA, artillery, helicopters… named in India filings and headlines) and **stated order value per company** (same order filed on BSE and NSE counted once; other currencies kept apart, never converted) |

(`theme-exposures.js` is a small reviewed GLP-1 map, not this engine.)

**10 Dec 2026 — the founder asked to show only the Report on Themes.** The Private, Public, Defence programmes,
What's new and Theses views (C1, C3, C8, C9) are **hidden, not deleted**: their code, data and daily builds
stay, and they come back on a device that sets `localStorage['glow:themes:all-views'] = '1'`. The Report itself
carries the private companies, the listed companies and their roles (C2, C5, C7).

### D. Framework / funnel — columns and filters
| # | Task | Status | Evidence |
|---|---|---|---|
| D1 | ROCE FY24 / 25 / 26 | ✅ | #1642 |
| D2 | ROE FY24 / 25 / 26 | ✅ | #1642 (derived, labelled) |
| D3 | Sales CAGR 3-yr + from FY19 | ✅ | #1642 |
| D4 | Profit CAGR 3-yr + from FY19 | ✅ | #1642 |
| D5 | D/E without lease liabilities | ✅ | #1642 |
| D6 | Free cash flow column | ✅ | #1642 |
| D7 | FCF − financing lease, % of EBITDA | ✅ | #1642 |
| D8 | EV/EBITDA | ✅ | #1642 (derived, labelled) |
| D9 | Column picker | ✅ | #1642 (28 columns as of 7 Dec) |
| D10 | Every filter also shows as a column | ✅ | #1646: DCF upside, DCF implied growth, NPM, interest cover, pledge and price now show as columns when their filter is on. **Gap (browser check 7 Dec):** Interest cover is blank for all 5,586 companies — no capture carried interest figures. **Fixed in code (#1650):** the universe walk now reads Screener's Interest and Profit-before-tax lines (blank for banks/NBFCs, where interest is a cost of goods); the figures fill as the walk re-reads every company. **Filled (7 Dec, 19:45 UTC):** six chained walks re-read all 5,558 companies; interest cover is now on 4,359 of 5,586 (the rest have no debt, are banks/NBFCs/insurers, or carry no interest line). Live browser check: Framework → Int cover column shows figures (e.g. 31.3×, 94.6×) on 39 of the first 42 rows |
| D11 | Move ROE to Quantitative | ✅ | ROE is a Quantitative criterion (`data/funnel.js`) |
| D12 | Sector classification = Screener | ✅ | #1642 |

### E. Valuation / DCF
| # | Task | Status | Evidence |
|---|---|---|---|
| E1 | Wire DCF to the existing DCF / reverse-DCF dashboard | ✅ | funnel still uses its own `data/dcf.js`. **Found (8 Dec):** the DCF dashboard is `ceekay-munshot/dcfdash` (public) — a weekly refresh of 2,170 Indian companies (fair value + upside per company, valueinvesting.io model, `public/data/index.json`). It has no reverse DCF, so Glow's own reverse DCF stays. Plan: copy its index weekly and show its fair value/upside beside ours. **Done (8 Dec, user said go ahead):** `scripts/sync-dcf-dash.mjs` copies its index daily (`dcf-dash-sync.yml`) into `public/data/dcf-dash.json` — 1,809 NSE companies with a positive fair value (361 the model values below zero are counted and left out). The Framework table offers "DCF dash fair value" and "DCF dash upside" columns, and the company popup shows both chips beside our own DCF with the build date and the price its upside was measured against (e.g. TCS: ₹1,288 fair, −49.4% vs ₹2,546 on 6 Dec 2026). Reproduced, never blended with ours; our reverse DCF stays |
| E2 | DCF upside as a % column | ✅ | #1646: **DCF upside** shows as a +/- % column whenever the DCF filter is used |
| E3 | Fix valuation formatting ("separated out") | ❓ | not clear which control — need a screenshot |

### F. Quality framework (5 criteria + governance gate)
| # | Task | Status | Evidence |
|---|---|---|---|
| F1 | Pick criteria + a minimum score each | ✅ | #1646: the Framework filter now lists the five criteria — tick the ones to look at, set "Any / At least 1 / Must be 2" on each; the minimum total is out of the ticked ones (two ticked → out of 4). Remembered on the device |
| F2 | Governance gate wired like the other dashboard | 🟨 | automatic gate on pledge + leverage ✅; web-search governance pass switched on 7 Dec and asks for the CG checklist's web red flags. **Root cause found live (8 Dec, #1661–#1663):** Muns first refused the request with 400 *"user_index is required in the request body for service token requests"*; #1663 now sends `user_index: 124` (the value the stock-search route already uses with this token). Muns then answers **500 Internal server error** on every call (HAL, TCS). The Framework answers still come back from the company's own documents. **Needs Muns:** the right `user_index` for chat-muns with this service token, or a fix on their side. Earlier note — **Live check 8 Dec:** a fresh AI answer came back with **no web results**. Fix (#1659): the search now gets 40s (was shorter) and every answer records *why* the web search gave nothing (timeout / network / empty / refused), so the cause is visible on the first live answer after deploy and can be fixed. Not done until a live answer carries web findings. The full 51-item CG score is not ported (see note below) |
| F3 | Remove placeholders — only real content after Generate | ✅ | #1646: the quick read is hidden on the 5-Minute Idea; only the generated report shows. It comes back only as a fallback when the report cannot be written |
| F4 | Framework numbers are a real AI run | 🟨 | AI answers on file for **380** companies (covers the 338-company client list). **#1659:** the daily AI job now does the family's own holdings first. Covering all ~5,564 companies needs the user's spend approval; until then the rest show a financial proxy until "Regenerate with AI" is clicked |

### G. 5-Minute Idea / Framework report
| # | Task | Status | Evidence |
|---|---|---|---|
| G1 | All sources per claim | ✅ | #1643 (web search source is off, see F2) |
| G2 | Clickable source / broker numbers | ✅ | #1643 |
| G3 | Sources at the bottom | ✅ | #1643 |
| G4 | Sector KPIs + 5-yr / 8-qtr trend | ✅ | financial trend ✅; operational KPIs not shown yet. **Found (8 Dec):** a Screener Insights collector already exists (`screener-insights-refresh.yml`, the table the user screenshotted — e.g. Devyani KFC ADS/SSSG/store count) and holds KPI rows for 550 companies (99 portfolio), but Screener has refused the stored login (403) 16 times in a row, so reads are from Sep–Dec. Plan: user adds fresh Screener Premium credentials, then show these KPI rows in the 5-Minute Idea **Built (8 Dec):** the 5-Minute Idea (normal and detailed, and its PDF) now shows Screener's Insights table as "Sector KPIs (Screener)" — quarterly and yearly, each figure linked to its source document — and the AI writer gets it as a SECTOR KPIs block. Read from the newer of the daily capture (550 companies) and a committed focus file (`public/data/screener-kpi-focus.json`, kept after the subscription ends). The stored login was refused with "Requires Premium" on 7 Dec; a new hand-run job (`screener-kpi-focus.yml`, secrets `SCREENER_PREMIUM_EMAIL` / `SCREENER_PREMIUM_PASSWORD`) re-reads only the named companies — the top 10 of the client list and of Screener best stocks (12 companies; 8 held, 4 to read: WABAG, SJS, KERNEX, KRN). **Done (8 Dec):** #1657 merged; the premium job read all 12 companies on 8 Dec (0 failures) and each shows its table live in the 5-Minute Idea (quarterly 3–9 and yearly 5–9 metrics, every figure linked). The other ~550 companies show the daily capture's older copy until Screener's daily login works again |
| G5 | Broker TP range | ✅ | street table |
| G6 | EPS CAGR FY26→28/29 + number of brokers | 🟨 | #1643 (G6 commits): broker count and the column are there. **Gap (browser check 7 Dec):** 0 of 1,123 captured broker reports carry a forward EPS CAGR, so the popup shows a single-year EPS only. **Fixed in code (8 Dec, user said go ahead):** web research found no free source licensed for automated reuse (Trendlyne's terms forbid storing its data; Yahoo/MarketScreener block scripts), so we read the brokers' own PDFs. The reader now reads the key-financials table (year row + EPS row) — checked on real Motilal Oswal, PL Capital and ICICI Direct PDFs (e.g. TCS ₹146→₹161, +5.0% FY26→28; L&T +17.3%); multi-company packs are skipped. The collector also catches up recent reports it never read (866 of 8,149 broker PDFs had been read). Figures fill as the broker channels run every 30 minutes | **More (#1659, 8 Dec):** single-company initiation reports up to any length are now read (were skipped over 24 pages), and Motilal Oswal PDFs posted with no caption now become reports from their file name (8 of 9 sample PDFs read, was 6). Live 8 Dec: only 1 report carried a forward EPS CAGR — the figures fill as the collector re-reads PDFs (24 a run). Done once the live popup shows CAGR for most covered companies
| G7 | Reconcile duplicate broker targets ("22% upside") | ✅ | #1643 |
| G8 | Merge KPI + financial numbers | ✅ | #1643 |
| G9 | Trend on click | ✅ | #1607 |
| G10 | "What would make us buy" box | ✅ | #1643 |
| G11 | IC-report style, executive summary | ✅ | #1643 |
| G12 | Glow Ventures–branded PDF | ✅ | #1643 |
| G13 | Generate button at top | ✅ | #1643 |
| G14 | "This looks kind of strange" section | ❓ | which section is not known |

### H. Announcements → report loop
| # | Task | Status | Evidence |
|---|---|---|---|
| H1 | Latest announcement plugged into a regenerated report | ✅ | announcements and news are in the evidence (#1632) |
| H2 | "Does this announcement change my thesis?" line | ✅ | #1646: the 5-Minute Idea report now has a **"Latest announcement — does it change the thesis?"** box right under "What would make us buy": the most important recent announcement/news with date and source, then Strengthens / Weakens / Does not change, and why (green / red edge). Runs when Generate is pressed — manual loop, as agreed (H3) |
| H3 | Manual loop first (decision) | ✅ | the loop works by hand; nothing auto-runs |
| H4 | Short analysis of the ~70 portfolio announcements in the email | ❓ | founder said stick to the manual loop first — confirm whether to build |
| H5 | Thumbs-up an idea found via the system | ✅ | #1646: **"👍 Idea found via the system"** button in each company popup on the Framework tab — shared with the team, with the name of who marked it and the date; a **👍 Ideas** filter on the Framework table lists them; one click removes it |

### I, J, K
| # | Task | Status | Evidence |
|---|---|---|---|
| I1 | Try Munshot chat vs Bedrock for quality | ❌ | report uses Claude on Bedrock; no comparison run |
| I2 | Focus on output quality; review Thursday | 🔁 | ongoing |
| J1 | Save / name multiple frameworks | ✅ | #1646: **Saved frameworks** bar on the Framework filters — Save (named), Save as new, Save changes, Rename, Delete, one-click switch. **Shared with the whole team** (server store `/api/saved-frameworks`); which one is selected stays per person |
| K1 | Private portfolio layout from last month's email | ❓ | GlowVentures dashboard; need the email |

### Totals (updated 8 Dec 2026, after #1659: B3, C1, C4, C9 done)
- ✅ **Done: 53** — A3, A4, A5, A6, A7, A8, B1, B2, B3, B4, B5, C1–C9, D1–D12, E1, E2, F1, F3, G1–G5, G7–G13, H1, H2, H3, H5, J1
- 🟨 **Partly: 3** — F2 (web search returns nothing live; reason now recorded), F4 (all companies needs spend approval), G6 (EPS CAGR fills as PDFs are re-read)
- ❌ **Not done: 1** — I1
- ⏳❓ **Waiting / unclear: 6** — A1, A2, E3, G14, H4, K1
- 🔁 **Ongoing: 1** — I2

### Browser cross-check (7 Dec 2026)
**#1648 merged and live (7 Dec 2026, 13:06 UTC).** Checked on the live site right after deploy (read-only):
- **B2** funding chart opens under *Show funding by sector*; clicking a piece narrows the table (40 of
  3,397) and sets Deal types to *Funding rounds, announced*.
- **A5** sub-sector tree: 21 sectors with sub-sectors; Show these stays on a 900px screen.
- **B5** sector news panel (AI 435, Cleantech 99, Fintech 97 …) and **B1** peers (8) plus 5 sector
  headlines on a company card.
- **C1–C9** Themes tab: 58 listed companies, sector map with India drivers, the family's holdings line
  (Paras Defence, HAL, Mishra Dhatu, Big Bang Boom), Updates.
- **F2** web search is switched on in the deployed config; a real Regenerate was not run (it costs a
  Muns call), so its output is unconfirmed.
- **Inc42 copy job** ran on main at 13:08 UTC: Inc42 table moved from 21 Oct to **26 Nov** (+101 deals,
  3,272 in all). Anything newer needs Sattva's own collection (stopped 26 Nov) restarted.
- No page errors.

At first the live URL could not be opened from this cloud session (its network blocked it), so every
done item was driven in a real browser (Chromium) against **main's code** (and PR #1648, then still open, for
A5, B1, B2, B5), plus the repo's own browser suites. The user then opened the session's network
(7 Dec, ~12:10 UTC). The live site was confirmed to serve exactly main: `sw.js`, `funnel.js`,
`private-market-news.js`, `framework-drill.js` and `funnel-fundamentals.json` are byte-identical.
A second pass was then run on the **live site** (read-only: no saves, no 👍, no Generate or Regenerate, no
paid runs). **Live result: every done item that is merged behaves on live as it did on main's code.**
A5, B1, B2, B5, C1–C9 and F2's web search were in PR #1648 at the time of this pass; it has since merged and is live (see above). Live-only findings:
- **Shared stores are empty on live**: no saved frameworks (J1), no 👍 marks (H5), no typed research-sheet
  values, and the shared watchlist holds one test company (JIOFIN, added by "Test"). The features work;
  nobody has used them yet.
- **No saved 5-Minute Idea has the new sections** (G10 Executive summary, G11 thesis, H2 latest
  announcement): all 10 saved reports date 26 Nov–3 Dec, before #1643/#1646. They appear once a report
  is regenerated.
- **Stale sources on live**: the Inc42 funding table (21 Oct, fixed by the new copy job below), broker
  reports (26 Nov, 11 days, behind G5–G7), Public chatter (4 Nov); company news "partial".
- **`/api/capture-status` answers 503** (`prepared-status-unavailable`), so the stale-capture watchdog has
  no status to read.
- **B4**: the weekly private-markets email for 7 Dec is `delivery-uncertain`, its source last checked 26 Nov.
- **Small UI faults**: the DATAPATTNS Framework panel says "No AI answers yet" above criteria that show AI
  answers; All Alerts' Earnings chip tooltip prints a raw number ("Source as of 1796645580542"); the
  criterion label "Catalyst/infelction" is misspelt; a Zepto lifestyle headline is marked Important on
  AI Alerts; DATAPATTNS's sources are all labelled "Con-call", including a broker headline.
- No console errors on any live page.

Results of the main-code pass:
- **Pass:** A3, A4, A5, A6, A8, B1, B2, B3 (company part), B5, D1, D2, D5–D9, D11, D12, E2, F1, F3, F4, G1–G5, G7–G13, H5 and J1 (UI; shared store needs the Worker).
- **Gaps found:** D10 interest cover blank for every company (no data); G6 no forward EPS CAGR in any
  broker report; D3/D4 FY19 figures thin (sales FY19 on 1,677 of 5,586, profit FY19 on 1,218);
  B5 sector news sometimes matches a company name as a sector word (labelled as a topic match, but noise);
  the Business models filter still lists eight spellings of B2B/B2C (A6 cleaned sectors only).
- **Fixed from the check:** the A5 Sectors & sub-sectors picker ran off a 900px screen — it now fits the
  window (PR #1648, round 3). The Inc42 funding table had not updated since 21 Oct: a new hourly copy job
  (#1648) copies Sattva's published capture (newest: 26 Nov). Sattva's own collection has not run since
  26 Nov; restarting it is needed for anything newer.
- **Not checkable here (needs the Worker or a model):** B4 email sending, F2's live web search, live
  5-Minute Idea generation (G10, G11, H1, H2 are checked with a test report; no saved report has the
  new sections yet because all saved reports pre-date #1643/#1646).

### Live-gap fixes (7 Dec 2026, after the browser cross-check) — PR #1650
What the live check found, and what was done:
- **D10 interest cover blank** → the universe walk now captures interest and profit before tax and works
  out interest cover (PBT + interest) ÷ interest on the latest full year. Banks and NBFCs stay blank on
  purpose. Data fills once the weekly walk (`funnel-universe-refresh.yml`) re-reads every company.
- **D3/D4 FY19 thin — real cause found and fixed.** Screener tags years it filled from the standalone
  statement "Mar 2026 (S)". The walk matched only "Mar 2026", so **1,989 of 5,557 companies** had no
  year at all, and every year-based figure (FY19 growth, ROCE trend, FCF, interest cover) was blank for
  them. The walk now reads those years and records which ones were standalone (`standaloneFy`).
  Checked on Data Patterns: interest cover 31.3x, sales growth from FY19 32.2%, profit 65.4%.
- **Telegram + broker reports stuck since 26 Nov — code bug, fixed.** One Telegram run was cancelled by
  GitHub while waiting in the queue (a newer broker-channels run replaced it), so it had zero jobs. The
  restore safety check treated "zero jobs" as missing proof and stopped every later run for 11 days.
  It now accepts a zero-job attempt only when GitHub's own record says it was cancelled. Replayed on
  the real run history: the restore now picks up the good 26 Nov copy (32,589 posts). Broker reports
  use the same restore, so they unblock too. Health stays "degraded" until the next normal run publishes
  fresh posts.
- **"Catalyst/infelction" typo** → fixed in the label at build time, so a rebuild from the desk's sheet
  cannot bring it back (the internal key is unchanged).
- **All Alerts Earnings chip showed "1796645580542"** → now reads "07 Dec 2026, 05:43 pm IST".
- **Framework panel said "No AI answers yet" above AI answers** → now says it is showing the scheduled
  AI read and its date.
- **Business models filter listed B2B/B2C eight ways** → each model is offered once (B2B, B2C, B2B2C,
  B2G, D2C); a deal shows under every model it names; the cell keeps the source's wording.
- **Zepto lifestyle headline marked Important** → a private-company headline is Important only when it
  reports a business development (regulator action, funding, IPO, closure, management change, a tracked
  topic). Lifestyle mentions stay in All Alerts as low and open no AI Alerts card.
- **Broker note cited as "Con-call" in the 5-Minute Idea** → the writer's instructions now say a broker's
  rating, target or headline is always "Broker reports". Saved reports keep their wording until
  regenerated.
- **`/api/capture-status` 503** → was momentary; 5 of 5 later checks returned 200. No change.
- **Not fixed here:** Public chatter dated 4 Nov (outside upstream API), company news "partial" (some
  searches fail upstream), B4 weekly email "delivery-uncertain" (its source last checked 26 Nov — needs
  Sattva's funding collection restarted), G6 forward EPS CAGR (not in broker data).
- **After merge (7 Dec, 15:22 UTC):** #1650 merged. Telegram collection started by hand (user's go-ahead,
  run 47853340848) and the company-data walk started (run 47853346607) so interest cover and the
  standalone years refill. A CI test (`verify-glow-portfolio-cache-ui.mjs`) once hung 26 minutes on a
  runner; the shared helper now puts a time limit on each wait so it fails fast instead.
- **Results (7 Dec, 15:25 UTC):** Telegram run **succeeded** — it restored the 26 Nov copy and collected
  new posts (32,589 → 32,715). Broker reports then rebuilt on their own: **469 reports in 30 days, newest
  from today** (was stuck at 26 Nov). The company-data walk re-reads every company (the data format
  changed), 38 minutes per run, so interest cover and the standalone years fill over several runs.
- **Interest cover filled (7 Dec, 19:45 UTC):** six walk runs, chained one after another, re-read all
  5,558 companies. Interest cover is now on 4,359 of 5,586 companies; the rest are debt-free, banks, NBFCs or
  insurers, or show no interest line, and stay blank rather than zero. Checked in a browser on the live
  Framework screen: the Int cover column shows figures. **D10 is done.**
- **NSE changed its document address (7 Dec, ~14:54 UTC)** — new filings link to `nsearchives.nseindia.in`
  instead of `.com`. Every allow-list refused it, so AI Read, the email's source reading and the readable
  XBRL view failed on each new NSE filing (CI caught it). Fixed in #1651: an `.in` address is mapped to the
  `.com` host (same file, checked byte for byte), so no new domain is trusted and one filing keeps one
  identity. The mapping is applied where NSE rows are parsed and merged (so today's stored `.in` rows turn
  into `.com` on the next hourly capture) and in AI Read. The newsletter files shared with Sattva are left
  untouched (their source lock still matches). **Sattva likely has the same NSE problem** — it reads the
  same feed — and needs its own fix in its repository.

### Suggested order for what is left
1. ~~Quick fixes: D10 / E2, F3, A6, A4, A8~~ — **done, #1646 merged 7 Dec**.
2. Framework features: ~~F1~~, ~~J1~~, ~~H2~~, ~~H5~~ — **done, #1646 merged 7 Dec**.
3. Before Thursday's quality review: **I1** (Munshot chat comparison); ~~switch on the web-search pass (**F2**)~~ — switched on 7 Dec, confirm it works live.
4. Private Market intelligence: ~~**A5**~~, ~~**B2**~~, ~~**B1**~~, ~~**B5**~~ — all done (#1648). Possible next: put sector news in the weekly private-markets email; give the 39 family private companies with no captured deal a sector.
5. The flagship: ~~**C1–C9**~~ built as News · Themes (#1648), Components for Defence first. Next for it: a "create a theme" screen (C4), automatic thesis collection (C1), a programmes view (C9), theme updates in the email.
6. Ask the client: **A7** (rename?), **E3** and **G14** (screenshots), **H4** (build or not), **K1** (the email), **E1** (where the DCF dashboard lives).

### F2 and the CG checklist (7 Dec 2026)

The user pointed at the **CGChecklist** dashboard (`ceekay-munshot/CGChecklist`) as "the other dashboard". What it is:
51 governance questions in 8 sections (Board, Audit, Stakeholders, Employee, Industry & Promoter, Stock
Exchange, Other Regulatory, Financials), each scored 0 / 0.25 / 0.5; overall % → Strong ≥80, Good ≥65,
Moderate ≥50, Weak below; no hard-fail rule. Answers come from Muns chat (with web search) plus a Claude
judge reading annual reports and filings. There is no "India panel" in it — "India" is just its default
country and Indian rules (SEBI LODR, ED/SFIO, Companies Act).

What Glow's gate does now: fails on pledge ≥ 50% or D/E ≥ 3 (automatic), and the AI answer can pass or
fail it on cited evidence — which now includes a web search for the CG checklist's web-sourced red flags.
**Decided 7 Dec:** do not port the 51 items; add a link instead. Plan (waiting for the muns.io address):
an **"Open full CG checklist ↗"** button in the Governance gate box of each company's Framework popup.
The button points to our own path `/go/cg-checklist?ticker=…`; the Worker keeps the real muns.io address
as a private setting and forwards the click, so the page never shows the address and never the
`workers.dev` deployment link. With no address set, the button is not shown.

**Not done:** porting the full 51-item scored checklist into the Framework drill. That is a bigger job
(about 53 Muns calls per company in CGChecklist) — ask the desk whether they want the full score here, or
a link to the CGChecklist dashboard from each company.

### Housekeeping found on 7 Dec 2026

- PR #1622 (metric-history follow-up) was finished and waiting; **merged 7 Dec**.
- PR #1646 (all the quick fixes and Framework features above) went through nine rounds of automatic
  code review; every finding was fixed with a test. **Merged 7 Dec**, production build passed.
- Still open: #1376 (old test fix, now conflicts with main — refresh or close), #1572 and #1555 (automatic data backups opened by the robot, some checks failing — look at why).
- Cloudflare's **preview** build fails on every pull request (#1641–#1644, #1572, #1555), so no PR gets a working preview link. Production builds on main pass.
- Section G (#1643) said "not to be merged until the desk approved" but was merged on 4 Dec — show it to the desk.

### Moving background jobs to Munshot Actions (19 Dec 2026)

Batch 1 is ready in the repository but is not switched on yet. It has 14 jobs (the list is in
`.munshot/README.md`). Each has a Munshot copy in `.munshot/workflows/`. Each copy runs the same scripts
on the same timer as its GitHub copy and can also be started by hand. Munshot reads timers in Indian
time and GitHub in UTC, so each fixed-hour timer is written in IST to fire at the same moments (GitHub
`0 4-15 * * 1-5` is Munshot `30 9-20 * * 1-5`); hourly timers keep their minute. The shared steps are in
`.munshot/job.mjs`. Only the save step gets the one key, `GCR_GITHUB_TOKEN`: a fine-grained key for this
repository only, with Contents and Actions read and write. Munshot's checkout is a worktree of one stored
copy shared by every run, so a save never fetches, commits or pushes there: it does that in a temporary
clone of `main`, one commit deep and without file contents, and deletes it afterwards. It refuses an
empty or unreadable file, a listed folder left empty, and a file that changed on `main` meanwhile. It
then starts on GitHub the jobs that follow that job there. Deploy starts from the push itself. Verify no
longer runs on a data-only push to `main`. **Every GitHub timer stays on until the owner says
otherwise.** Switch on rss-news-refresh, nse-announcements-refresh and private-company-news first.
rss-news-refresh and market-news-refresh write the same files, so their GitHub timers go off together,
only after both Munshot copies are proven. private-market-funding-copy stays on GitHub (it needs a GitHub
read key in its collecting step); its Munshot copy has no timer. The team brief keeps counting broker
reports over the last 30 days. `scripts/verify-munshot-jobs.mjs` checks all of this, and Verify runs it.

---

## Founder feedback (9 Dec 2026) — the 37-item checklist

From the founder's call (transcript 30:50–52:06) and the reference report *The State of Defence Tech
2026* (Dealroom). Item 36 ("gaps") is about a different dashboard and is dropped. Worked one part at a
time: finish, merge, check live, then the next.

| # | Item | Status |
| --- | --- | --- |
| A1–A10 | **Private company popup**: centred, colourful popup (not the side panel); never "No description found" — on open, Claude (server-side, Bedrock key) reads the company's homepage, Wikipedia, Google News, a web search and our captured rounds, and writes what it does, business model, customers, HQ, founded and 4–8 peers (Indian first) with source numbers; captured data shows at once; big Refresh button; one saved answer for the whole desk (3 days, then refreshed on open); sector news kept | **DONE** — #1668, live 9 Dec. Checked on the live site: Basil opens centred, Claude's reading (what it does, model, customers, 4 peers) with numbered sources, Refresh at the top. #1670 dropped a repeated chip ("D2C" twice). |
| B11–B15 | Two top tabs Public Market / Private Market; Private holds Funding rounds, Funding by sector, Sector news, Themes; sub-tabs instead of Show/Hide; clutter notes removed | **DONE** — #1669, live 9 Dec. Public Market / Private Market switch beside the brand; Private shows Funding rounds, Funding by sector, Sector news, Themes (plus any tab the desk saved from them); no Show/Hide toggles; the counting note sits behind "How this is counted". Checked live, no errors. |
| C16 | Funding-by-sector chart as its own tab | **DONE** — #1669 (own tab, "Funding by sector"). |
| D17–D34 | Defence (India) as a Dealroom-style report: private first, bigger text, Programmes/Updates explained, snapshot cards, sourced overview charts, funding by year by stage, biggest rounds, median valuation by stage, India map, top cities, segments, investors, exits, companies + peers + news, a listed industry view (P/E, P/B, mcap, day/month change), first/second-order suppliers; missing figures a dash, AI-read figures with source links | **DONE** — #1670, live 9 Dec; data rebuilt the same evening. Live Report: 72 private companies, 85 rounds (2023–2026), $558 Mn in 72 dollar rounds + ₹173 Cr in 2 rupee rounds (never converted), 155 investors; 25 listed companies, ₹16.67 lakh Cr, median P/E 83.1, P/B 10.71. "Updates" is "What's new", "Programmes" is "Defence programmes", each explained. Valuations: none stated in our captures → dashes. Cities: 1 of 72 from headlines; **the user presses "Find the missing cities with AI" once** to place the rest (Claude calls, within the 400-a-day limit). No India border on purpose. A figure the data file does not carry yet is a dash ("Arrives with the next theme build"), never ₹0. |
| E35 | Framework D1–D5 columns re-checked live (real figures, dashes, no mock) | **DONE** — checked live 9 Dec on the 40 companies the Framework screens: ROCE, ROCE 3Y, ROE, ROE 3Y, Sales 3Y, Profit 3Y and D/E filled for all 40 and equal to Screener's figures (Data Pattern ROCE 21.92%); no zeros standing in for missing data. Sales FY19 blank for 13, Profit FY19 blank/n/a for 17 (listed after FY19, or a loss year), D/E ex-lease blank for 24 — shown as dashes. |
| F37 | Fresh screenshots for the call | **DONE** — ten screenshots from the live site, 9 Dec evening (Private Market tabs, popup, Report sections, Framework columns); shared with the user in chat. |

**How the popup's AI answer works (A).** `POST /api/private-company-ai` (same-origin, rate-limited,
400 a day, 10-minute cooldown on Refresh, one claim so two clicks make one call) gathers the sources on
the Worker — Bedrock has no web search — and asks Claude for JSON; the answer is saved on the
`private-company-ai:v1` object and read free by everyone with `GET`. A failed lookup keeps the last
good answer. The AI text is labelled *AI reading*, cites its sources by number, and says "Claude's own
knowledge" where no source backed it.

## The original 64-task list (as the user shared it, word for word)

This is the tasklist the other session produced from the transcript and the user shared on
7 Dec 2026. It is copied here unchanged so both sessions follow the same list. Status for each task is
in the checklist above; nothing below is edited.

```text
64 tasks across 11 areas. Legend: ☐ to do · ◐ extend existing · ⚑ needs clarification · ✎ decision · ✓ confirm existing.

A. Private Market — Deal/Fundraising Tracker
#	Task	Client's words (time)	Flag
A1	Link each transaction to its source document (client's docs folder/link; reconcile per tranche)	"on transactions we need to link it to the source document… multiple tranches" (0:31)	☐ needs their folder
A2	Private portfolio template: subsequent valuation/funding rounds, stake offered	"subsequent valuation rounds when you offer stake… populate… get the template running" (1:09)	☐
A3	Add business description to each deal's detail	"add a business description over here in about itself" (19:14)	☐
A4	Sector filter multi-select (now single)	"multiple selection option… only one sector at a time" (19:33)	☐
A5	Sector filter category→subcategory (Tracxn-style)	"subcategories… consumer and within consumer sub sector… Tracxn's categorization" (19:51)	☐
A6	Clean up/dedupe sector list (Logistics ×, Enterprise tech ×)	"we'll have to clean this up… reconcile this" (20:40)	☐
A7	Confirm tracker name ("private investments")	"just say private investments" (16:35)	⚑
A8	Stale-cache bug — old view until hard refresh; bust SW cache on deploy	"I'm seeing framework portfolio test… old cache may be there" (18:16)	☐
B. Private Market — Intelligence
#	Task	Client's words (time)	Flag
B1	Peers / "more like this" — private peers in the same sector to reach out to	"Netflix more like this… peers… same sector which we may be able to talk to" (21:47)	☐
B2	Sector funding-trend bar chart (quarter-wise, split by sector, ~1–2 yrs)	"which sector received how much funding… bar chart quarter wise… split sector wise" (22:15)	☐
B3	Apply public news/announcement pipeline to private companies (company + sector) → dashboard/email	"anything related to the sector or the company… captured and displayed… or email" (1:59)	◐
B4	Weekly email for private markets (portfolio companies first)	"Do you want a weekly email for the private markets" (2:31)	◐ confirm vs existing
B5	Capture sector-level news for private (not just company keyword)	"sector insight sector activity… anything happening in the sector" (2:47)	☐
C. Sector Intelligence / Targeting engine (public + private) — flagship
#	Task	Client's words (time)	Flag
C1	Theme engine: aggregate what VCs + sellside (Goldman) say about a theme into one place; works bottom-up & top-down	"track every VC… Sequoia machine 2.0… Goldman… one single place"; "work both ways" (4:45, 7:23)	☐
C2	List 1st/2nd-order beneficiaries, public or private, with a filter	"beneficiaries… first order second order… public or private… a filter" (5:40)	☐
C3	Per-theme data pipeline — any update flags the company	"data pipelines… tracker updates… this company has been [mentioned]" (7:52)	☐
C4	Custom theme/sector labels (not GICS) for public & private	"call anything a sector… it's basically a theme" (11:13)	☐
C5	Sector-map page: drivers, blockers, winners/losers, top private & public	"major drivers… blockers… who is winning… top private top public" (10:22)	☐
C6	First India case study: "Components for Defense"; reuse model for others	"let's start with defense components… as a test or case study" (10:09)	☐
C7	B2B2G screen: include component/tech enablers w/ intermediary layer; EXCLUDE direct-to-govt (separate vertical)	"intermediary layer between the business and government… selling directly to government… keep aside" (11:46)	☐
C8	Two tabs: Public and Private in this view	"one tab for public and another tab for private" (14:39)	☐
C9	Replicate US-hedge-fund format for India (procurements, raises, program, portfolio impact)	"do something like this for India… how does it affect our portfolio" (9:10)	☐
D. Framework/Funnel — Quantitative columns & filters
#	Task	Client's words (time)	Flag
D1	ROCE 3 individual years FY24/25/26	"Yamini wanted 3 years… 24 25 26" (26:34)	☐
D2	ROE 3 individual years FY24/25/26	"same for ROE 24 25 26" (26:43)	☐
D3	Sales CAGR 3yr + 7yr (7yr base = FY19, not COVID yrs)	"sales K 7 year… take FI19 as benchmark… 20 to 22 was covid" (26:51)	☐
D4	Profit CAGR 3yr + 7yr (FY19 base)	"for sales and profit… add two more columns" (27:21)	☐
D5	D/E excl. lease liabilities (short+long-term borrowings only)	"exclude that lease liability… stick to short-term and long-term" (27:29)	☐
D6	Add Free Cash Flow column (keep cash-conv)	"add one more column which is free cash flow" (28:39)	☐
D7	FCF − financial liabilities as % of EBITDA/PATIDA	"free cash flow minus financial liabilities… patida is a better number" (28:52)	☐
D8	Add EV/EBITDA column (cross-check formula)	"add EVA over here… EVA custom… cross check it once" (30:00)	☐
D9	Column selector (exhaustive add/remove dropdown)	"exhaustive list of columns… a selector" (29:45)	☐
D10	Every filter also as a column (e.g. DCF upside)	"a column for every single filter" (56:35)	☐
D11	Move ROE: Valuation → Quantitative	"move roe to quantitative" (50:33)	☐
D12	Sector classification source = Screener	"as per screener… update to screener only" (25:33)	✓
E. Valuation / DCF
#	Task	Client's words (time)	Flag
E1	Wire DCF to existing DCF/Reverse-DCF dashboard (single source of truth)	"wire it to the dashboard we already created for DCF and reverse DCF" (56:56)	☐
E2	DCF upside as a % number column (missing)	"is this percent… that is a missing item" (57:46)	☐
E3	Fix valuation formatting (values "separated out")	"the formatting… separated out… needs to be fixed" (57:56)	☐
F. Quality Framework (5 criteria + Governance gate)
#	Task	Client's words (time)	Flag
F1	Per-criterion min-score selector (pick criteria + min score each)	"selector for business differentiation growth catalyst… mark individual numbers" (37:11)	☐
F2	Governance gate: wire India panel etc. (ref other dashboard)	"wiring up India panel… governance gate like we have other dashboard" (33:20)	◐
F3	Remove placeholders — only real content after Generate	"remove all the placeholders… why show the placeholder" (59:26)	☐
F4	Framework numbers are real AI-run (not high-level)	"not high level… run the framework in the AI… yes" (59:42)	✓
G. 5-Minute Idea / Framework Report
#	Task	Client's words (time)	Flag
G1	Show ALL sources per paragraph (con-call, broker, announcements, web)	"add all the sources… otherwise confusion where this is coming from" (32:52)	☐
G2	Clickable source numbers	"once a number is there, can you link… I'll make it clickable" (35:43)	☐
G3	Sources → bottom of report	"these sources need to be at the bottom" (55:14)	☐
G4	Sector KPIs (from KPI Excel) + 5yr / 8-qtr trend	"KPIs from the Excel… not just latest… five year trend or last eight quarters" (39:36)	☐
G5	Keep broker TP range	"broker TP range is useful" (40:35)	✓
G6	EPS CAGR (FY26→28/29) + number of brokers behind range	"EPS keer FI26 to 29… mention the number of brokers" (40:46)	☐
G7	Reconcile duplicate broker targets; verify "22% upside"	"appearing twice/three… different channels… needs to be reconciled" (36:01)	☐
G8	Merge KPI + financial numbers into one section	"merge the numbers KPI and the financial numbers together" (42:28)	☐
G9	Metric trend-on-click (works — just shipped)	"click on number… see the trend… very useful" (42:45)	✓
G10	Investment Thesis box ("what will make me buy", 3–4 lines)	"what will make you buy this company… three or four lines" (45:29)	☐
G11	Report reads like an IC report (Exec Summary + thesis)	"like an IC report… executive summary… what will make me buy" (60:06)	☐
G12	Download PDF, Glow-Ventures branded	"downloadable PDF… branding of Glow Ventures… Investment report, executive summary on AFCOM" (60:16)	☐
G13	Move Generate button to top; remove wasted space	"button needs to move on top… wasted real estate" (55:19)	☐
G14	Fix a specific odd-looking section	"Check on this. This looks kind of strange" (55:05)	⚑ which section
H. Announcements → Report loop
#	Task	Client's words (time)	Flag
H1	Plug latest announcement into regenerated report	"the announcement should capture that essence… you just have to plug it" (44:33)	☐
H2	"Does this announcement change my thesis?" one-liner	"will this announcement change the thesis which I already have" (45:52)	☐
H3	Build MANUAL loop first, not auto-for-all (too heavy)	"we see the announcement… go to the company… run… has our thesis changed… let's stick to that" (46:50)	✎ decision
H4	Short analysis on the email's ~70 portfolio announcements (not universe)	"70 odd announcements… run that analysis… shorter output… only portfolio" (48:36)	⚑ vs H3
H5	Thumbs-up an idea found via the system	"I found this using the system and we said thumbs up" (49:43)	◐ maybe existing feedback
I. Models / Process
#	Task	Client's words (time)	Flag
I1	Try "Moonshot chat" for output quality vs Bedrock	"Try output quality with moonshot chat… may be better than bedrock API" (54:37)	⚑ Moonshot vs Munshot
I2	Focus on OUTPUT QUALITY now; review Thursday	"only focus on the quality of the output now" (60:45)	✎ priority
J. Saved Frameworks
#	Task	Client's words (time)	Flag
J1	Save/name multiple frameworks (filter sets, sector-wise)	"save it as a framework one… create framework two… rename… my construction companies framework" (58:18)	☐
K. Email follow-up
#	Task	Client's words (time)	Flag
K1	Verify/implement private-portfolio layout from last month's email (+ reminder); client sees old format	"changes we requested last month… how the private portfolio should look… still the old format" (23:52)	⚑ need the email
```

---

## Update log
- **7 Dec 2026** — Handoff created. Every item checked against merged PRs and the code on main.
  #1622 merged. A personal cloud environment `glow-central-research` was created that allows the
  live dashboard, so a new session can screenshot it.
- **7 Dec 2026 (later)** — Checklist switched to the other session's 64-task numbering (A1–K1) and every
  item re-checked: 27 done, 5 partly, 24 not done, 7 waiting/unclear, 1 ongoing.
- **7 Dec 2026 (quick fixes)** — #1646: D10, E2 (DCF and other filter columns), F3 (placeholder hidden),
  A6 (sector names cleaned), A4 (several sectors at once), A8 ("new version ready — Refresh" notice).
  Now 33 done, 4 partly, 19 not done, 7 waiting/unclear, 1 ongoing. Next: F1, J1, H2, H5.
- **7 Dec 2026 (F1)** — #1646: per-criterion Framework filter (tick criteria, minimum score on each,
  total out of the ticked ones). Now 34 done, 18 not done. Note: the criterion label
  "Catalyst/infelction" is spelt that way in the desk's own framework file. Next: J1, H2, H5.
- **7 Dec 2026 (J1)** — #1646: saved frameworks (save/name/switch/rename/delete the Framework filters).
  Kept on this device; ask the client whether the desk wants them shared. Now 35 done, 17 not done.
  Next: H2, H5.
- **7 Dec 2026 (H2 + a bug)** — #1646: "Latest announcement — does it change the thesis?" box in the
  5-Minute Idea report. **Bug found while doing it:** the report prompt was 5,700–7,800 characters for
  big companies but the server only accepted 6,000, so "Generate" failed for companies with many
  broker notes (L&T and HAL measured). The report now gets a 12,000 allowance (typed questions stay
  at 6,000). Now 36 done, 16 not done. Next: H5 (thumbs-up).
- **7 Dec 2026 (H5 + J1 shared + review fixes)** — #1646: 👍 "Idea found via the system" (shared, named,
  dated, with a 👍 Ideas filter); saved frameworks now shared with the whole team. Two bugs found by
  the code reviewer and fixed: the new-version notice could miss an update another tab had started;
  a 60-character duplicate framework name froze the page. Now 37 done, 15 not done. Next: I1 (Munshot
  chat comparison) and F2 (web search on — needs spend approval), then A5, B2, B1, B5, then C1–C9.
- **7 Dec 2026 (CI blocker)** — #1646: one research check was failing on main too, not only on this
  PR. Belrise's newest Google News link was 1,244 characters long and pushed its IPO and insider-trade
  rows out of the research packet. Now an over-long link on another source's row is dropped (never
  cut short) before a source loses its only row. The row keeps its date and title. A fixed test
  covers it.
- **7 Dec 2026 (review fixes, J1 shared)** — #1646: three bugs the code reviewer found in shared
  saved frameworks are fixed. A save into a full list, or a rename of something a colleague deleted,
  now says it was not saved. Two quick edits can no longer undo each other. An open Framework tab
  picks up colleagues' saves within a minute, and at once when you come back to it.
- **7 Dec 2026 (second review round)** — #1646: five more fixes. A save that fails to reach the server
  now says so. A saved framework with no rules in a stage stays that way when loaded. Colleagues' 👍
  marks reach an open Framework tab within a minute. An old saved Private Market filter like "Health
  Tech" still works after the rename. A switched-off criterion's minimum no longer blocks companies.
- **7 Dec 2026 (third review round)** — #1646: two more. With two tabs open and no internet, a save
  made in one tab is no longer lost when the other tab saves. A colleague's change no longer wipes out
  a framework name you are still typing.
- **7 Dec 2026 (fourth review round)** — #1646: two tabs now take turns sending saved-framework edits,
  so an older save can't undo a newer rename. A full browser storage no longer drops a new save.
- **7 Dec 2026 (fifth review round)** — #1646: when one tab sends another tab's edit and the server
  refuses it, the tab that made the edit is now told. Several large saves made during an outage are
  sent in pieces small enough for the server, so the queue can't get stuck.
- **7 Dec 2026 (sixth review round, A8)** — #1646: after Refresh in one tab, other open tabs now switch
  to the new version too, so a tab never mixes old and new parts. A tab where someone is typing waits
  until they finish.
- **7 Dec 2026 (seventh review round, A8)** — #1646: a first visit is never reloaded by the
  new-version notice; only a tab that was already running an older version moves.
- **7 Dec 2026 (eighth review round, A8)** — #1646: a tab still writing a 5-Minute Idea or an Ask
  Research answer is not refreshed by a new release; it moves once the work has finished and been
  saved (`holdAppReload` in `core/app-updates.js`).
- **7 Dec 2026 (ninth review round, J1)** — #1646: a saved-framework save that finishes while you type
  the next name no longer wipes that name.
- **7 Dec 2026 (merged)** — **#1646 merged to main** (`fa6d2049`); Cloudflare production build passed.
  Totals unchanged: 37 done, 4 partly, 15 not done, 7 waiting/unclear, 1 ongoing. The original 64-task
  list was added to this file word for word, so both lists sit side by side. Next: answers on **I1**
  and **F2**, then **A5, B2, B1, B5**, then **C1–C9**.
- **7 Dec 2026 (A5 + F2)** — A5: the Private Market Sectors picker opens each sector to its sub-sectors
  (tick a whole sector or some sub-sectors; find box; sub-sector names cleaned, 235 → 166). F2: the
  web-search governance pass is switched on (spend approved by the user) and asks for the CG checklist's
  web red flags; the full 51-item CG score is not ported — see *F2 and the CG checklist*. Now 38 done,
  4 partly, 14 not done, 7 waiting/unclear, 1 ongoing. Next: B2, B1, B5, then C1–C9.
- **7 Dec 2026 (B2)** — Private Market: funding by sector, quarter by quarter (stacked bars, $ or deal
  count, 1 or 2 years, click to filter the table). Measured on the shipped data: about $2–4 Bn and ~250
  sector-filed rounds a quarter. Headline-read deals with no sector are left out — they include loans,
  IPO plans and foreign takeovers that would have swamped the chart. Now 39 done, 13 not done. CG
  checklist link planned (needs the muns.io address). Next: B1, B5.
- **7 Dec 2026 (#1648 review round 2)** — Two chart fixes from code review: (1) the chart's lines and
  labels now use the shared theme colours, so they read in dark mode too (they were invisible/black
  before); (2) clicking "Other sectors" now filters the table to exactly the sectors grouped there
  (before it kept the old sector or showed all). Tests added for both.
- **7 Dec 2026 (B1 + B5)** — Private Market company card now has **More like this · peers** (same-sector
  companies, closest first, reason printed, click to open) and **In the sector · latest news**. The tab
  has a **Show sector news** panel whose sectors follow the scope. Sector news is read from the news we
  already capture, with one reviewed word list per sector (~1,000 headlines in 30 days across 18 sectors;
  share-price chatter dropped). Limit: only 12 of the family's 51 private companies have a sector on a
  captured deal. Now 41 done, 11 not done. Next: C1–C9.
- **7 Dec 2026 (C1–C9)** — Built **News · Themes**, first theme *Components for Defence (India)*, B2B2G.
  Listed companies are read from who their own filings say the order is from (defence business = target,
  government = kept aside). Sector map, Public / Private / Updates / Theses tabs, family holdings flagged,
  rebuilt after every capture. 10 real published theses (VC + sell-side via press). Now 47 done, 7 partly,
  2 not done. The live URL could not be opened from this session (network), so checks were run on main's
  code, which GitHub shows Cloudflare built successfully.

---
- **7 Dec 2026 (round 3 + browser cross-check)** — #1648: sector news now refreshes on an open page;
  a chart click counts exactly what the chart counts; the sub-sector picker fits the window. Browser
  check of every done item against main: D10 and G6 moved to partly (data gaps), other gaps listed under
  *Browser cross-check*. Now 45 done, 9 partly, 2 not done, 7 waiting/unclear, 1 ongoing.
- **7 Dec 2026 (Themes review round 1)** — #1648: Codex found five issues in C1–C9, all fixed with tests.
  (1) An order from a defence-only buyer (HAL, GRSE, DRDO, the forces) now admits a company even with
  no theme words. This adds Investment & Precision Castings (HAL), Shree Refrigerations (GRSE) and L&T
  (GRSE corvettes); L&T or "Government of India" alone still does not count. (2) The tracker re-reads
  while the tab is open (5-minute tick, return to the page, Refresh). (3) NEW badges stay for the whole
  visit. (4) Public and Private keep their own search and filters. (5) Updates beyond 150 are reachable
  with Show more. A test for the four-tab News section was also updated. Live site now reachable from
  this session; live cross-check started.
- **7 Dec 2026 (live check + Inc42 copy job)** — Network opened by the user; the live site serves exactly
  main. Every merged done item was checked on live: all behave as on main's code; findings (empty shared
  stores, stale sources, capture-status 503, small UI faults) are listed under *Browser cross-check*.
  Found the Inc42 table stuck at 21 Oct: added `private-market-funding-copy.yml` (#1648) to copy Sattva's
  published capture hourly. Sattva's own collection stopped on 26 Nov (needs restarting in that repo).
- **7 Dec 2026 (13:06 UTC)** — **#1648 merged** (A5, B1, B2, B5, F2 on, C1–C9 Themes, review fixes, Inc42 copy
  job). Live site checked after deploy: all of them show and work. Copy job ran: Inc42 table 21 Oct → 26 Nov
  (+101 deals). Everything built for this list is now on main and live.

- **7 Dec 2026 (live-gap fixes, #1650)** — fixed in code what the live check found: D10 interest cover data,
  the "(S)" year bug that blanked FY19 and other year figures for 1,989 companies, the Telegram/broker
  restore deadlock (since 26 Nov), the typo, the raw timestamp, the Framework "No AI answers" message,
  Business models duplicates, private-company lifestyle headlines, broker-vs-con-call labels. Totals
  unchanged until the data refills (D10 stays partly until interest cover shows on live).
- **7 Dec 2026 (15:22 UTC)** — #1650 merged. Started by hand: Telegram collection (user approved) and the
  company-data walk. Test helper hardened so a stalled background worker cannot freeze CI for 30 minutes.
  Telegram run succeeded (32,715 posts); broker reports fresh again (469, newest today).
  NSE moved document links to `nseindia.in`; mapped back to `.com` so AI Read and the email keep reading them.
- **7 Dec 2026 (19:45 UTC)** — interest-cover fill finished (6 chained walk runs, all 5,558 companies
  re-read; 4,359 now carry interest cover). Checked on the live Framework screen. D10 moved to done.
  Now 46 done, 8 partly, 2 not done, 7 waiting/unclear, 1 ongoing.
- **8 Dec 2026** — A7 marked done: the user created the "Private investments" tab themselves.
  Now 47 done, 8 partly, 2 not done, 6 waiting/unclear, 1 ongoing.
- **8 Dec 2026 (user: go ahead with G6 and E1)** — E1 done: the DCF dashboard's fair value and upside
  shown beside ours in the Framework table and popup, synced daily. G6 fixed in code: broker PDFs' EPS
  tables are now read (fills as the broker channels run). Now 48 done, 8 partly, 1 not done,
  6 waiting/unclear, 1 ongoing.
- **8 Dec 2026 (07:08 UTC)** — #1654 merged (G6 table reader, E1 DCF dashboard). Follow-up from its
  review: an open Framework tab now re-checks its four data files (screen, DCF dashboard, framework
  scores, AI answers) on return and every 10 minutes, and re-reads only a file that changed, so a tab
  left open all day no longer shows yesterday's figures. Totals unchanged.
- **8 Dec 2026 (07:35 UTC)** — #1655 merged (Framework freshness, with four review fixes: fresh first
  baseline, a failed DCF read keeps the last figures, no redraw while typing, scroll kept). Follow-up:
  a company the DCF dashboard stops covering now loses its old figures on refresh.
- **8 Dec 2026 (G4)** — Screener's sector-KPI table added to the 5-Minute Idea (normal, detailed AI report
  and PDF). Shows today for the companies already captured; the premium re-read of the 12 top companies
  waits on the user adding `SCREENER_PREMIUM_EMAIL` / `SCREENER_PREMIUM_PASSWORD`. G4 stays partly done
  until those four companies are read and checked live.
- **8 Dec 2026 (G4 done)** — the premium job (`screener-kpi-focus.yml`) read all 12 named companies
  (DATAPATTNS, KFINTECH, AZAD, GRWRHITECH, ASTRAMICRO, QPOWER, WABAG, GRAVITA, SJS, KERNEX, TRAVELFOOD,
  KRN; 0 failures). Each was opened live: the 5-Minute Idea shows its quarterly and yearly KPI table,
  read 8 Dec 2026, with source links. Azad sits on the Client list (not the Screened list). Follow-up
  #1658: if a later premium check fails, the table says so and keeps its own read date. G4 ✅;
  totals now 49 done / 7 partly.
- **8 Dec 2026 (#1659, "get the partly done fully done")** — B3: all 51 family private companies
  web-searched, 42 placed in a sector with the source page, 9 named with why not. C1: *Found in the
  news* theses, automatic. C4: **+ New theme** screen. C9: Programmes view and stated order values.
  F2: 40s search and a recorded reason when it returns nothing (live answer had no web results).
  F4: the family's holdings go first in the daily AI job. G6: long initiation reports and caption-less
  Motilal Oswal PDFs now read. Eight review findings fixed. Now 53 done, 3 partly (F2, F4, G6),
  1 not done (I1), 6 waiting/unclear, 1 ongoing.
- **8 Dec 2026 (13:30 UTC, live check)** — #1660 merged (carries #1659, closed as superseded): sector news
  is one multi-select sector dropdown and a Date · Headline · Sector · Source table; Themes has no
  description line or rule boxes (rule behind "What's in it"), and the sector map is four tables. Checked
  on the live site: Themes shows 4 tables, Programmes 8, 20 theses found, 7 companies with order values,
  + New theme enabled; Private Market Portfolio shows "42 of 51 family companies have a known sector" with
  the sector-by-company table; no page errors. **F2 live:** a fresh HAL answer recorded
  `webSearch.reason = upstream` — Muns' chat endpoint answers the Worker with an error (not a timeout, not
  a refused token). #1661 records its status and message so the cause can be fixed. **G6 live:** 4 of 472
  broker reports now carry an EPS CAGR (was 1), filling as PDFs are re-read.
- **8 Dec 2026 (14:15 UTC, F2)** — #1661 and #1662 save why the web search failed; #1663 sends the
  `user_index` Muns asked for. Live: the 400 is gone, Muns now answers 500 "Internal server error" for
  every governance search (HAL, TCS). Answers still arrive from the company's documents (TCS: 5 answers).
  Blocked on Muns: the correct `user_index` for chat-muns with our service token, or their fix.

- **9 Dec 2026 (screenshot PDF)** — Made a PDF of all 64 tasks for the user: done first, then in progress,
  then blockers, each with the client's words, what we did, where to find it and a live screenshot.
  Two fixes found while doing it, both merged and live: #1665 (sector spellings still split on the
  Private Market picker — "Advance Hardware & Technology", plus Alcohol Beverage, Listing & Discovery
  Services, Robotics Process Automation, Social Ecommerce) and #1666 (the Themes "What's in it" popup
  and the sector-news drop-down used `w-80`/`w-64`, which the compiled stylesheet lacks, so both were
  one or two words wide). **Still to show:** no saved 5-Minute Idea on the live site has the new IC
  layout (summary, "What would make us buy", "does the announcement change the thesis") — all 11
  saved reports predate it. A run for Va Tech Wabag streamed all three boxes live but was not saved
  (the session's safety check stopped the browser before the save); one press of "Generate report"
  by the user saves it for everyone. **To check:** the weekly private-markets email of 7 Dec is
  marked "delivery-uncertain"; the DCF dashboard's upsides are large negatives for many companies
  (Data Pattern −95.7%) — reproduced as published.
- **9 Dec 2026 (founder feedback)** — The founder's call added a 37-item checklist (see *Founder feedback*).
  Part A started: the private company popup with an on-click Claude reading of the company and its peers.
- **9 Dec 2026 (founder feedback, evening)** — All parts merged and checked live: #1668 (popup), #1669
  (Public / Private Market tabs, Funding by sector as its own tab), #1670 (Defence report). The theme data
  was rebuilt by hand right after #1670 so the Report shows real figures at once. Framework columns
  (E35) checked live. Screenshots taken from the live site. **For the user:** press "Find the missing
  cities with AI" once on Themes → Report. **Seen, not changed (deploy setup left as is):**
  `/api/capture-status` answers 503 on every call on the live site — the file it reads is written only by
  `deploy.yml`, which does not deploy here (Cloudflare's Git integration does), so the stale-capture
  watchdog check does not run. One console error per page that calls it; nothing on screen depends on it.
- **10 Dec 2026 (the user: "fill the gaps wherever there is a dash")** — The user pressed the AI city button
  (71 of 72 companies read, 25 placed); the button then showed "(47)" and did nothing, because it counted
  companies already read. Fixed: it now counts only companies not looked up yet and disappears at zero.
  The dashes were then filled from sourced web research and a daily Screener read:
  private cities 25 → 70 of 72 placed (the other 2 read "Sources differ", with both sources on hover);
  0 → 14 stated valuations (each linked; company-database figures marked as estimates); 15 unlabelled
  round stages named with their source; every company now has a segment; 7 companies flagged (5 not
  defence work, 2 names that matched the wrong company's description). Listed: 37 → 0 companies with an
  unexplained gap — 40 read from Screener's own page and chart, and what cannot exist says why (Loss for
  no P/E, New listing for under six months of prices, Not traded).
  **Live check after the merge** found two more things, fixed in a follow-up: three listed companies
  with no NSE symbol (SME / BSE-only — Innomet Advanced Materials, a B2B2G supplier, Jyoti Global Plast
  and Optivalue Tek) were priced but left out of the listed table; they are now in it, named by their
  Screener code. And Jyoti's empty P/B had no reason; any field Screener's page prints nothing for now
  says so (No book value / Not printed). Investor lists in the Report now show whole names only — a list
  that was cut at a fixed width (Bharat Semi) or whose source ends in a comma (Kepler Aerospace) printed a
  stray comma; a long list now ends "+N more" with every name on hover.
- **10 Dec 2026 (the user: "switch Rangsons to ₹", "is the data real", "charts super good", "exits — are you
  100% sure", "remove the toggles")** — Themes shows the Report only (the other five views hidden, kept).
  Rangsons and every other rupee valuation print as ₹. The "valuations counted" list is a table (date,
  company, valuation, stage, basis, source) showing 5 rows and a Show all; long lists elsewhere do the same.
  Charts rebuilt: round axis steps, a validated gold colour ramp for stages (light and dark), a hover card
  on every bar, dot and row (value, share, rounds, companies; keyboard too), and a "Show the numbers" table
  under each chart. **Exits** was empty because the captures had none; web research now fills it with 50
  cited exits since 2018 — 23 listings (NSE/BSE main board and SME; funds named as sellers for ideaForge,
  Aequs, Tonbo, Azad, MTAR) and 27 acquisitions (e.g. Maini Precision to Raymond, Micropack to a Carlyle
  consortium, Zen Technologies' seven, Adani's Air Works / Indamer / PLR), each with its page and the page's
  words, plus 6 companies that filed to list. Left out with reasons: 50% stakes, a 26% primary investment,
  term sheets, a new shell company, a division sale and government disinvestment listings. **Data check:**
  no mock data anywhere in the theme pipeline; the theme file, news, funding and Screener reads all rebuilt
  this morning; fundamentals are weekly. The India market figures were re-checked against their sources (23
  of 28 exact, 3 partly, 2 with newer data — corrected: BE 2022-23, exports to Jan 2026, FY26 contracts).
- **10 Dec 2026, later (the user: "make the peers table the best", "remove this clutter, no explanations
  written anywhere", "fill the sector / subsector gaps with web research", "fix the filter bar", "make the
  Funding by sector chart super colourful with great hovers")** — Company popup: "Also raising in <sector>"
  is a full-width table (logo, name, sub-sector, model pill, latest round as a coloured stage tag, amount, lead,
  date; the whole row opens the company). Explanation sentences removed everywhere on Private Market and the
  Theme Report: each card's method note now sits behind a small (i) on hover; counts and source times are on
  hover or behind "Sources & coverage". Filter bar: one even grid, two rows, the date range on one line.
  Funding by sector: 8 fixed sector colours (validated for colour-blind readers, light and dark), rounded bars
  that rise in, a hover card per bar piece and per quarter, hovering a legend chip lights that sector, a
  "Show the numbers" table. **Sector gaps:** five research passes looked up all 302 companies whose deals had
  no sector, sub-sector or business model — 259 filled with the page and its words (all 267 quotes re-checked
  word for word), 40 found not to be startup deals (listed companies, property, government deals, misread
  headlines), 4 not found. Deals with no sector 215 → 0; no sub-sector 408 → 5; no model 330 → 2.
- **10 Dec 2026, evening (the user: "why am I still seeing –", "merge the duplicate names", "automate",
  "make sure everything is live and self-updating")** — The dashes in the user's screenshot were the old
  release still cached in their browser (the new one showed none). New companies are now looked up every
  hour automatically (Claude must quote the page it read, or nothing is written). "Sachin Bansal-backed
  Navi" and similar headline names fold into the company itself. The Inc42 funding table had stopped on
  26 Nov because the sister dashboard's capture stalled; Glow now reads Inc42 itself when that copy is
  over 36 hours old (33 deals from 28 Nov and 5 Dec came in at once). Every scheduled job was audited for
  freshness; findings and fixes are in the PR.
- **10 Dec 2026, background jobs (the user: "make sure everything on the dashboard is live and self
  updating")** — 56 scheduled jobs audited; ten were failing and nine are fixed in code:
  **Family Book / Portfolio / macro series** (stuck since 26 Nov: one company, Poojaa Precision, was
  spelt two ways under one ISIN, so the book build refused it — lines sharing an ISIN are now one line);
  **Framework metric history** (stuck since 6 Dec: market cap was rounded to whole crore, which broke the
  1% check for ₹35 Cr companies — now to 0.01 Cr); **Sattva template sync** (cancelled since 11 Oct: it
  downloaded the whole 72 GB history — now one commit); **IPO Filings** (stuck since 3 Dec: IPOPlatform
  changed its page layout — both layouts read); **NSE shareholding filings** (refused since 13 Nov: a bare
  browser name — now a full desktop one); **Broker reports** (failed half the runs by using the collector's
  safety read — now the read-only one, and each Telegram run asks for a rebuild); **Telegram saved copy**
  (merge waited on Cloudflare's preview build, which fails on every branch — preview build ignored there);
  **Screener announcement recovery** (stuck since 14 Nov: NSE links moved to nseindia.in — mapped back);
  a duplicate **investor disclosures** PR job retired (investor-refresh already publishes the same files).
  Left as they are, with reasons: **company news** (Google rate-limits part of each walk; news still
  updates every run), **MF Scanner supplement** (the source is a month behind and 16 holdings have no page,
  so its strict check can never pass; data still updates), **fundamentals / funnel** (weekly, on time).
  Needs the owner: **Cloudflare preview builds** fail on every branch (open the build log in Cloudflare, or
  turn off non-production branch builds); close the stale PR #1555 after this merges.
- **10 Dec 2026, follow-up (PR #1678)** — After the jobs fix, two more things surfaced. **NSE moved its
  site to nseindia.in** (a redirect from nseindia.com), so the shareholding capture refused the answer —
  it now follows that one redirect and nothing else (5,039 main-board and 860 SME companies read). The
  restored **Family Book sync** brought 7 new holdings (Paramount, Universal Cables, Vindhya Telelinks,
  Bhagyanagar, Reliance Power, Surana Telecom, Vadilal); Screener now prints only two sector levels on a
  company page, so the classifier reads the full four-level path from the industry page instead — all 7
  have sectors and KPIs. Three of them carried "- New Eq Rs. 2/" in their names, which hid their investor
  rows from Ask Research; the names are now clean. Two flaky Portfolio-sheet tests now wait for the table
  to finish filling.
  Follow-up: NSE's list itself now prints its filing links on .in, which the reader refused ("Unexpected
  filing host", no NSE shareholding read since 13 Nov). Those links are kept under their old .com name
  (which still answers), so each filing keeps its id and nothing is read twice.
  Then the super-investor read was red twice when run soon after another run: Cloudflare can answer
  from a saved copy older than the book the last run captured, and that was filed as a failure for
  all 90. The newer book we already hold is now kept and the run is not red for it.
- **16 Dec 2026 — Screener con-call job (PR #1684)** — Screener took the portfolio **Upcoming** panel off
  the S Screen dashboard on 14 Dec (only an "Upcoming IPOs" menu link is left), and our job stopped on it,
  so nothing from Screener was published for two days (con-call documents, market con-call invites). It now
  publishes the rest and warns; the portfolio calendar shows as unavailable (never as an empty week). Book
  con-calls still reach the Earnings Calendar through the market-wide invite list, and results through
  Moneycontrol's calendar. First run after the fix: 5,202 documents (10 new) and 3 invites.
- **16 Dec 2026 — red background jobs (PR #1682)** — Fixed what turned eight scheduled jobs red:
  **NSE company list** answers runners only with browser headers and moved to nseindia.in (list read again:
  2,661 main-board + 587 SME); **filings health** now holds the family book (187 companies) to the 48-hour
  rule and reports the 6,000-company universe walk as a warning, since a few hundred reads a run cannot
  re-read 6,000 companies in 48 hours (it was red on every run while every holding was current); **Nicco**
  (dormant since 2017) has no con-call box on Screener at all, which is now read as none, not a broken page;
  **MF Scanner** warns instead of failing when the gaps are the source's (an older month, no page);
  **BSE shareholding index** errors now say what BSE actually sent. Verify on main was red on live data:
  three new defence companies had no researched city (ASTRM Intelligence Labs — Bengaluru, ARKLE Energy —
  Hyderabad, both cited; "Peddapalli" is a place, not a company) and the theme test now gives a new
  company one week to be researched; the Portfolio sheet grew past 40 rows, so its test waits for the rest.
- **16 Dec 2026 — client call of 10 Dec: the build** — Built from the call checklist:
  **AI for every company, in bands** — the daily AI batch (now every day, 120 a run, under a 55-minute
  budget that saves every 20 answers) works through the whole 5,630-company universe in the order the
  client asked: ₹5,000–50,000 Cr first, then above ₹50,000 Cr, then ₹1,000–5,000 Cr, then the rest; the
  book, the client list and the screen's survivors stay first, and a third of each run re-reads companies
  with news. **The list shows the AI score** — answers generated from the popup (Cupid read 9 on the list
  while its AI read said 7) now reach the list at once and after a reload, and the nightly batch folds
  them into the file. **Every total says where it came from**: AI / Desk / Part AI / Quick, on the score.
  **Run AI (N)** on the list reads up to 20 of the companies on screen that only have the quick score, one
  at a time, after a confirm press, with Stop. **The popup**: Generate AI sits beside the company name;
  ⤢ opens it full screen (remembered); "Sector KPIs" is now **Company KPIs**; broker links say they open
  in Telegram (TG badge). A **DCF dashboard link** is built and hidden until the www.muns.io address is
  set in `window.GLOW_DCF_DASHBOARD_URL` (index.html). **Broker numbers ("What the Street says")** — the
  main research channel read each broker PDF but the step that packs the capture threw the figures away,
  so none reached the table and the same PDFs were downloaded again every run; they are kept now (recent
  60 days, known fields only). Multi-company PDFs (Motilal's Morning India, Antique Daily, sector reviews)
  now give each company its own target and rating — from its own page, or its row of a sector rating
  table whose CMP, target and upside agree — and a figure is filed only where the PDF names that company.
  This fills in over the next runs as the collector re-reads recent PDFs (50 a run). Re-run on the call's
  companies: Cupid 9 → 7, Aditya Infotech 8 → 8, SBI Cards 2 → 5, Jindal Stainless 2 → 5.
  After review: a broker page names a rating only where it is printed as one (not "we hold estimates");
  a heading naming a sister group company or a second, unrelated company is filed under neither; two
  readings that disagree on target or rating give the company neither; a page carrying several company
  boxes gives each its own heading and rating line and no growth/EPS sentence; a stored AI answer is
  re-checked against the same rules as a fresh one; "Part AI" needs a real AI reading; holdings stay first
  in the batch; Run AI keeps the table's scroll and never interrupts typing.
- **16 Dec 2026 — BSE retry (PR #1685) and TradingView (PR #1686)** — BSE's announcement reader now retries
  a page that times out or drops the connection (BSE was slow all morning; the scheduled run had failed
  twice and passed on main straight after the merge). TradingView's news run gets 11 minutes instead of 8
  (the 18-minute job limit covers it) and Surana Telecom's BSE symbol is read as `SURANAT_P`.
- **16 Dec 2026 — company news uses Upstox (PR #1687)** — "use Upstox more for company news". The
  Upstox News reader was switched off: it waited for `UPSTOX_ANALYTICS_TOKEN`, which is not set. It now
  falls back to the `UPSTOX_ACCESS_TOKEN` the breakout capture already holds. Test run on the branch:
  186 holdings read in 7 requests, 0 failures, 51 stories. A listed holding Upstox read in the last 4 hours
  now counts as checked, so Google refusing a search (it lets about 15–30 of 219 through a walk) is a
  named warning, not a red job; companies with no NSE symbol still need the Google search. Google's
  few searches go first to the companies nothing else has read. That secret is the one-year read-only
  Analytics Token set on 16 Sep 2026 (docs/BREAKOUT-CAPTURE.md): renew it before Sep 2027.
  After the merge: the 15:15 UTC run was green — 0 serious problems (135 that morning), Upstox read 180
  companies with 0 failures, Google let 85 of 219 searches through, and the 5 companies with no NSE
  symbol were searched first.
- **17 Dec 2026 — 5-Minute Idea had an output limit (PR #1688)** — "Couldn't write a new report just
  now (Claude reached its answer limit)". The full report went through Ask Research's short-answer
  route: 2,048 output tokens, 8,000 characters, 45 seconds and a "within 250 words" rule, all made for a
  one-paragraph answer. The user: "don't limit output; detailed is fine, just no filler; the client runs
  one company at a time". The report now has its own limits: 64,000 output tokens (the model's ceiling),
  Claude thinks before writing, 30 minutes in all, no word count, and a stricter "no filler" rule. The
  shared store keeps reports up to 1 MB (was 60 KB). Ask Research keeps its short limits.
  Same PR: the report names every measure in plain English (the 26 Nov Astra Microwave copy printed
  "returnSinceResultPct"), the popup says a report takes 2 to 4 minutes (it said half a minute), and the
  stream's last event carries Claude's own token counts so one run can be costed exactly. The user then
  asked for one real run on Astra Microwave, saved for the client.
- **17 Dec 2026 — 5-Minute Idea read the wrong evidence (PR #1689)** — the first real run (3 min 25 s,
  saved) said Astra Microwave had no revenue, profit, margin or P/E data and no recent announcement. Two
  causes: the evidence was retrieved on the whole report template, whose words ("fact", "total",
  "investor", broker names) matched six companies and turned it into a portfolio-wide comparison that
  took 62K of the 90K budget, with a window cut to a broker note's date; and the financials block reads a
  file of 181 companies. Now retrieval names only the company, and the financials fall back to the
  Framework screen's file (~5,600 companies). Re-run once on Astra Microwave and saved; PDF sent.
- **17 Dec 2026 — popup tidy-up (PR #1690)** — the user: two Regenerate buttons, sources must be
  last, only 1-2 broker reports and blank columns. The framework's Regenerate with AI moved from the top bar
  to the Framework tab's heading; the 5-Minute Idea's Save as PDF and Regenerate sit together at the right,
  one height; the sources list is moved to the very end of the tab (after Company KPIs) and of the PDF;
  broker reports keep 60 days, not 30 (Astra had one figure-less note in 30 days; the 23 Oct Systematix
  initiation and 17 Nov ICICI Direct note were older). 90 days would cross the 600 KB landing-file bound.
- **17 Dec 2026 — sector initiations read per company (PR #1691, merged at the user's request before the call)** —
  Systematix's 23 Oct note "Initiating Coverage on Defence Electronics" printed each company on its own line
  ("Astra Microwave Products Ltd, with 68% UPSIDE- …", "Data Patterns (India) Ltd, with 31% UPSIDE- …"); the
  parser took "Defence Electronics" as the company and lost both. Now each such line is that broker's
  initiation on that company, with its stated upside. No rating or target is invented: the post prints none.
  Live check 07:17 UTC after the broker rebuild: Astra's Street table reads 3 brokers (Motilal Oswal, ICICI
  Securities +16%, Systematix initiation +68%); Data Patterns carries the Systematix initiation at +31%.
- **19 Dec 2026 — the 5-Minute Idea PDF carries the broker table (PR #1693, merged and live)** — the user asked for the
  dashboard's own Save as PDF to include "What the Street says" (it held only the report, the KPI table and
  the sources) and to print without the beige block under the last line. The broker table is printed
  before the sources, every row on screen; the printed page is white.
- **19 Dec 2026 — failing background jobs, read from their own run logs (PR #1694)** — causes found and fixed:
  *Private MF Scanner* (40 of 40 red): new SIF funds' first month (Nov 2026) reads "held, 0 before, 10,000
  now"; the parser called that a bad number and rejected 24 pages, so coverage never reached its bar. That
  first month is now read as the first disclosure. The catch-all now prints the cause, no secrets.
  *Filings and four-category trades* (27 of 40): NICCO (dormant since 2017) has three Screener notices that
  link only to Screener's own page, counted as parse failures; a holding's one-off timeout on the Muns API
  is now asked again in the same run; the NSE company directory is asked up to 3 times. *Telegram archive*
  (no merge since 20 Nov): its Verify run failed on the broker file passing 600 KB once the window became
  60 days; the file is now split, the last 30 days in `broker-reports.json` (141 KB) and days 31–60 in
  `broker-reports-older.json`, which only the company popup and the server read. *Investor holdings*: NSE
  answered its shareholding index with a web page; asked again after 5 and 10 seconds. *Corporate actions*:
  same, plus NSE 403s. *NSE/BSE bulk/block*: NSE's CSV export asked again on a web page; three companies
  (OASIS, OLYMTFI, OMKAR) were cut short by the 12-minute limit between their NSE and BSE look-ups and saved
  as "temporary failures" — a half-finished check is now not recorded. *Screener Insights*: the
  "inventory" failure now prints its cause; on other days Screener answers "Requires Premium" after about
  50 companies a run, which is the account's limit, not a bug. Not code: the "overdue" alarms (Framework
  answers, announcements, insider trades, theme tracker, DCF) are GitHub starting 2-hourly jobs every ~6
  hours; news-publication-health fails when a news source is partly read, with 0 stories missing.
  Still open: the Mutual Funds page serves the 15 Oct copy although the refresh publishes every half hour.
  Found while checking the PR: Screener now links NSE notices on NSE's new `nseindia.in` address (VERTIS,
  ALPEXSOLAR) and marks standalone periods "Sep 2023 (S)" (JAYBEE); both are read now (16/16 pages). After
  review, All Alerts and the on-demand Framework answer read both broker files (the full 60 days); the
  team brief, whose code is locked to Sattva's, counts brokers over the last 30 days, the window it was
  written for. A same-run retry keeps its back-off if the run ends before the retry starts.
- **19 Dec 2026 — Mutual Funds "Worker exceeded resource limits" (error 1102)** — between 16:09 and 16:11
  IST `/api/mutual-funds` failed several times. Cause: the site is on Cloudflare's free Worker plan (about
  10 ms of computer time a request, 128 MB of memory), and every one of the 7 pages of the 1,527-company list
  unlocked, unzipped and read the whole file again: about 47 ms a page, and ~70–94 MB with 7 pages at once.
  Fix (separate from #1696): the file is unpacked once per Worker copy and shared by every page and by
  pages asked for at the same time; a page is also kept in Cloudflare's short-term cache for at most five
  minutes, and only while no freshness label on it could change; private (signed-in) data is never shared or
  kept. Measured: about 7.5 ms a page. Answers are unchanged. Test: `verify-mutual-funds-worker-budget.mjs`.
  Live after merging (#1698): 7 pages at once, 4 times over — 28 of 28 answered, all from Cloudflare's
  short-term copy, median 0.1 s (before: several 1102 errors).
- **19 Dec 2026 — Telegram archive still not merging** — the job itself works; it stops because the full
  test run on its pull request must pass. On 17–19 Dec two tests failed it: the broker alerts test (fixed by
  #1697, merged 11:00 UTC, after the last try) and the sheet's "drag to fill down" browser test, which fails
  now and then on a busy machine (twice in 37 recent runs, both on the Telegram pull request; reproduced here
  by running 2–3 copies at once). Causes in the test, not the sheet: most likely the press landed a few pixels off
  the 16-pixel handle when the page moved just before it, and two checks gave the save only 8 seconds. Now
  the test checks the drag really started (one re-aim, logged, and a clear error naming what was under the
  pointer), and waits for this device's queued edits to be sent before reading the shared store — the
  pattern the same file already uses for paste.
- **19 Dec 2026 — Mutual Funds deploy, cache key and sheet tests (merged)** — #1696 (live 12:24 UTC): the page
  now shows Nov 2026 holdings (Jul–Oct months, newest fund check 26 Nov) instead of the 15 Oct copy; a
  Cloudflare build without the prepared files is refused. #1701 (live 12:48 UTC, from a code review of #1698):
  an empty company list (`?isins=`) could be saved in the short-term cache under the same name as the first
  page; now it returns 0 rows and the first page still returns 250. #1700 and #1702: the sheet's drag-to-fill
  test re-aims once and waits for saves; the phone test waits for the handle to appear.
- **19 Dec 2026 — Verify running out of time** — the `contracts` test job has taken 20–30 minutes every day
  for a month against a 30-minute limit; on 19 Dec it ran out on main and twice on #1695 with every check
  passing. Its three slowest checks (the team brief, ~6 min; General Alerts, ~4 min; the alert pool,
  ~10 min) now run in their own job, `contracts-heavy`, beside it. Nothing is skipped or loosened.
- **19 Dec 2026 — Munshot jobs move to a tiny launcher branch** — Munshot downloads the whole history of
  the branch a job runs on, and main's is about 72–81 GB. So the 13 Munshot jobs now run from the new
  branch `munshot-launcher` (only `launcher.mjs`, a README and the 13 job files; no data, none of main's
  history). Each run makes a temporary copy of main one commit deep, without file contents, checking out
  only what that job needs (`.munshot/sparse.json` on main lists it), runs the same scripts, saves as
  before (key only in the save step, never over newer data), then deletes the copy. A read guard fails
  a step that touches a file it was not given. Trial runs, nothing saved: RSS news 17.8 s / 15.4 MB /
  587 MB largest process; NSE announcements 9.4 s / 8.3 MB / 120 MB; private company news 8.2 s /
  15.5 MB / 190 MB; the other 9 tried also ran clean. Timers stay in IST; every GitHub timer stays on.
  The folder `munshot-launcher/` on main is the branch's source, copied by
  `munshot-launcher-publish.yml`. Size plan: `docs/REPO-SIZE-PLAN.md` (GitHub reports ~81 GB; ~229 data
  commits a day rewrite ~1.26 GB of files; seven files/folders are ~1.1 GB of that).
- **19 Dec 2026 — Telegram archive merged again; Munshot batch 1 on main** — after #1697, #1700 and #1702,
  the Telegram archive job (run 50494807010) passed every check and merged its pull request (#1572) at
  14:14 UTC, its first success since 20 Nov. #1695 (the 13 Munshot job copies, the shared save script and
  the IST timers) merged at 14:25 UTC after one re-run of a browser test that fails now and then (the
  embedded Framework page stayed on "Loading" when one of its code files was cut off; it passed on main
  at the same time). Every GitHub timer is still on.
- **20 Dec 2026 — stuck "Loading" page, news health, overdue jobs, key instructions (all merged)** —
  #1705 (11:56 UTC): a code file cut off during download left the page on "Loading"; the page now notices
  and reloads once, and the NSE history is merged once instead of on every update (that long task was the
  real cause of the Telegram PR's failed browser test on 20 Dec). #1704, the Telegram archive, merged at
  12:46 UTC. #1706 (11:55): News publication health failed 10 of 22 runs because it checked the site
  while the deploy carrying the news was still running; it now waits for that deploy (up to 16 min),
  never loosens the check. #1709 (12:45): news reading says why an official document is unread, reads
  scanned PDFs, and respects sites that refuse programs. #1710 (12:53): Filings and four-category
  trades, Funnel universe and Fundamentals were overdue because GitHub dropped their timers; recovery
  now starts them and each asks for its own Deploy. #1707 (12:29): the Munshot key must be made while
  signed in as techmuns (a personal account, not an organisation). #1708 (12:43): the 15-minute
  Mutual Funds re-import of an unchanged AmfiBeas copy is stopped. Every other GitHub timer is still on.
  Open: about 19 company-news searches stay stale because a walk may run only 20 searches (owner rule);
  raising it needs the owner's yes.
- **20 Dec 2026 — our own Mutual Fund holdings collector (PR open, waiting for the owner's review)** —
  AmfiBeas stopped on 26 Nov 2026. `scripts/collect-mf-holdings.mjs` reads the open data
  (captn3m0/india-mutual-funds-info, MIT; its files only, only those that changed) and writes the same
  feed the page already reads. Daily 5th–25th and a full re-read on the 26th. Five checks before a house
  is published; a house that fails keeps its last good month with the reason on its Coverage row. Only
  months after AmfiBeas's last stored month are added, so nothing stored is replaced or counted twice
  (a first draft would have double-counted ~980 fund-months under other spellings; caught before the
  PR). Measured locally: 46 of 58 houses at Nov 2026, 2,134 funds, 68 s, 566 MB. Held at Oct by a check:
  Franklin (one unnamed sheet gone), Groww (an index fund adds to 0%), Motilal Oswal (one fund-of-funds
  missing, though it still runs), Unifi (a fund adds to 68%). Open data still at Oct: Jio BlackRock,
  Sundaram, Carnelian, Lakshya. Bandhan partial (23 of ~78; its site terms forbid copying, so not read
  directly). Not in the open data: Choice (stays at Oct), Marcellus, Nuvama. Jio BlackRock and Bandhan
  can come in through the `mf-holdings-drops` release. A run on the 1st refreshes company share counts
  only (nothing read from the open data): they expire after 7 days, and without it the "% of company"
  column would go blank for about 2 days each month between the 26th and the 5th. The code reviewer's
  six notes on this PR are fixed: a failed download is named on its row and the run fails so it is
  retried; a dropped file is merged with the open data by month; a month with unreadable rows is held
  back; a fund keeps its first name through a rename; two funds with near-identical names are kept
  apart (this kept 3 fund-months that were being dropped); the collector's check record is cached
  every run. Still 46 of 58 houses at Nov 2026. Three more notes (on the merge with main) are fixed
  too: every dropped month is now used, including one the open data already has (a full dropped
  November replaces a half-read one); three failed tries on the 26th no longer stop the monthly re-read
  for the rest of the month (each day gets its own three); and a file list that cannot be read now
  fails the run, so recovery tries again. Then two more: unreadable rows in a dropped file now hold its
  month back, and two funds with the same short name no longer swap names when a new month arrives.
  Checking that on the real files found an older bug: Bandhan's April 2032 gilt fund was being
  labelled "April 2028" or "June 2027" in some months (their sheet labels match once the date is cut),
  and Edelweiss's four Bharat Bond FOFs and ETFs shared one cut-off name from AmfiBeas. Each now keeps
  its own name. Only those 2 houses changed (13 fund-months); still 46 of 58 at Nov 2026, 1,880 funds.
- **20 Dec 2026 — review notes on the day's merged fixes, checked and fixed** — the code reviewer left
  notes on #1706, #1709 and #1710 after they merged. Each was checked against main; the real ones are fixed
  in #1712 (merged 13:58 UTC): (1) the Fundamentals restart sent an input its workflow did not declare, so GitHub
  would refuse it (HTTP 422) — the input is declared and a test now checks every restart target; (2) the
  news publication check could fail on a reading taken just before the site update finished — it now reads
  the site again after the update, and may wait up to 16 more minutes (not 8) while an update carrying the
  capture is still running; the pass rule is unchanged; (3) a company page refused once kept showing
  "refused" after it became readable — a good read now clears it; (4) a page a site's robots file forbids
  is remembered for a week instead of re-asking every 2 hours; (5) a robots file that broke off mid-read
  crashed the whole news walk — it is now "unknown, try next run".
- **21 Dec 2026 — the overdue jobs: GitHub's timer versus our code** — the Filings health check lists
  jobs whose last good run is older than their timer allows. Measured from 20 Dec 00:00 to 21 Dec 08:30
  IST (scheduled runs only): eight jobs succeed every time GitHub starts them, but GitHub starts them
  far less often than asked — hourly jobs (private-company-sectors, ipo-platform-refresh,
  private-market-funding-copy) ran about every 5 hours; announcements-refresh (every 2 h) about every
  6 h; the 6-hourly jobs (investor-refresh, framework-ideas-archive, sync-upstream) ran 3–5 hours late;
  mutual-funds-recovery (every 4 h) up to 9 hours apart. Nothing in our code is wrong there; those are
  the first jobs to move to Munshot once its timers work. Two jobs were broken in our code and are
  fixed in this PR: (1) the Private MF Scanner read only 180 company pages a run while the book has
  186, so each run leaned on the previous run's last six reads, which count as current for 45 minutes
  — fine while GitHub started it every 15 minutes, red once it started it every 1–6 hours. One run now
  reads the whole book (about 16 minutes at the store's 5-second spacing); the 45-minute rule is
  unchanged. (2) Screener insights failed at the watchlist export since 19 Dec: it waited 30 seconds
  for the download while the universe export, which works, waits 60. It now waits 60, and if Screener
  answers with a web page instead of a file, the run says so at once (status and type only). The
  watchdog's rules are unchanged.
  Also in this PR: Verify on main went red on 21 Dec ("every subject is a captured subject") because
  the BSE capture had carried one blank record (`{source: BSE}` only, filed under UNKNOWN) since at
  least 15 Dec; a quiet weekend left fewer than 500 filings, so the test reached it. A blank record is
  now never indexed and the BSE scraper drops it (counted as `blankRowsDropped`).
- **21 Dec 2026 — Munshot: where the jobs start (documents and comments only)** — Munshot downloads
  every branch of the repository a job starts on, and this one has 1,600+ (about 79 GB), so nothing may
  be started on Munshot from this repository, on any branch, `munshot-launcher` included. The jobs now
  start from the small private repository `techmuns/glow-central-munshot` (branch `main`), which holds
  an exact copy of `munshot-launcher/launcher.mjs` and a README. Corrected: `.munshot/README.md`,
  `munshot-launcher/README.md`, the 13 job files' header comments, the publish script and workflow
  comments, `.munshot/sparse.json`'s note and two test fixtures/messages; `verify-munshot-jobs.mjs` now
  also fails if a job header or README goes back to the old wording. The `munshot-launcher` branch and
  its publish workflow stay as the reviewed source. `launcher.mjs` is unchanged (no hand copy needed);
  its own header comment still says "branch" and is left for the next real launcher change. Status: all
  13 batch 1 jobs ran by hand on Munshot on 20 Dec and saved; their Munshot timers wait on a Munshot
  server fix; every GitHub timer stays on.
- **21 Dec 2026 — Munshot batch 2: six more job copies** — technicals-refresh, price-move-verify,
  private-company-sectors, framework-answers-refresh, metric-history-refresh and funnel-universe-refresh
  now have Munshot job files in `munshot-launcher/.munshot/workflows/`, made the same way as batch 1
  (same scripts, launcher, save rules and follow-ups; timers in IST at the GitHub moments). Keys use only
  the `GCR_` names, each mapped to its script's name in the one step that reads it (`--keys`); a
  missing key stops the step with its name and nothing is saved. Both AI jobs run on `CLAUDE_KEY` on
  GitHub today, so they use `GCR_CLAUDE_KEY`. The two browser jobs install the pinned Playwright 1.62.1
  beside the temporary copy (`start <job> --needs playwright`) and delete it with the copy; their walks
  are split into three shorter runs at quiet hours (metric history 01:05/02:05/03:05 IST daily at 15
  min each; funnel universe Sunday 03:35/04:35/05:35 IST at 12.7 min each), the same total work.
  technicals-refresh's second GitHub job, market-caps, stays on GitHub: its file is in Announcement
  index refresh's push filter, so a save with a person's token would start that job an extra time; the
  test checks that reason. Keep technicals-refresh's GitHub timer on until market caps has another home.
  While both timers run, framework answers (both at 09:53 IST) are bought twice a day and one copy is
  thrown away, so turn its GitHub timer off the day its Munshot timer goes on. Measured through the
  real launcher with no keys (no saves): download 3–19 MB per copy, peak memory 83–459 MB, Chromium
  with five pages 851 MB; times in `.munshot/README.md`. `launcher.mjs` is unchanged: nothing to copy
  to `techmuns/glow-central-munshot`. Every GitHub timer stays on.
- **21 Dec 2026 — Mutual Funds PR 2: fund houses' own Excel files, dropped by a person** — the user
  asked for direct readers for the remaining gaps, only from sites that allow it. Checked each site's
  robots.txt and terms (quoted in the PR): Carnelian's robots.txt blocks the file path; Choice, Franklin,
  Lakshya, Marcellus and Nuvama forbid robots or automated access; Sundaram and Unifi forbid copying.
  Motilal, Groww and Tata allow the path but allow copies only for "own needs" / "personal,
  non-commercial use" — the owner's call, so no direct reader is built for any house. Marcellus and
  Nuvama publish no monthly portfolio yet. What PR 2 does: a person can now drop a house's own `.xlsx`
  unchanged into the `mf-holdings-drops` release (before, only a hand-made CSV). Tested on three real
  November files (read once, not committed): Motilal 97/97 funds identical to the open data; Groww
  61/62, and the 62nd — the fund whose header sits a column off, which is why Groww is held at October
  — now reads 100%, so a Groww drop publishes November; Tata 63/68 identical and the other 5 add to the
  file's own 100%. Shown to the user before merging. Test: `verify-mf-amc-workbook.mjs`.
  Then, at the user's request, in the same PR: the drops moved to a PRIVATE place. A release on this
  public repository can be downloaded by anyone, so a dropped file would have been republished (no
  public drops release was ever made). The collector now reads drops only from the private repository
  `techmuns/glow-mf-drops` (release `mf-holdings-drops`) with its own read-only key `MF_DROPS_TOKEN`,
  refuses this repository or any public one, and sends the key only to api.github.com. The owner
  decided (21 Dec) not to set up the repository or key until a fund house gives permission: no
  house can be dropped today, so each run reads no drop and logs one line. Three more Codex notes
  fixed before merging: an empty fund sheet, an index name taken from the classification column, and
  an "As of" date heading each now hold the month back or read correctly instead of dropping a fund. The example name is now
  `example-house--2026-11--portfolio.xlsx` (Sundaram's terms forbid copying). Motilal and Groww: no
  drop for now, both held at October with the reason shown. No drop was made.

- **21 Dec 2026 — AGENTS.md records the Munshot move; CMP cell time fixed** — the user asked for two
  small changes in one PR. (1) AGENTS.md's *Background processing budget* used to say every scheduled
  job stays on GitHub's free runners; that was the owner's old rule, and code reviews kept flagging the
  Munshot copies against it. It now says the owner has asked for the jobs to move to Munshot Actions
  in batches, lists the 13 batch-1 and 6 batch-2 jobs already copied, notes that every GitHub timer
  stays on until the owner says otherwise, and points to `.munshot/README.md` (whose *Note* now points
  back). It also records the later step: when GitHub timers go off, technicals-refresh is split so
  GitHub keeps only its market-caps half. (2) On the Mutual Funds page a company priced from
  Screener's saved price (for example NSE, Yash Highvoltage) showed its CMP with a raw machine time
  under it — "checked 2026-12-17T05:48:22.329Z". It now reads "checked 17 Dec, 11:18 am IST", the
  same way the Upstox times read. Same fix for a retained quote's "attempted" time. Test:
  `verify-company-market.mjs` (no raw timestamp in either label); `verify-company-market-ui.mjs` passes.

- **21 Dec 2026 — Screener insights: the 60-second wait was not the fix** — the user asked whether the
  Part 0 fixes made the next timed runs pass. The Private MF Scanner's timed run passed (06:28 UTC, 165
  pages saved, the other 21 not at the source). Screener insights' timed run (09:05 UTC, with the #1713
  fix) still failed the same way: Screener answered the watchlist export, but no file ever arrived, and
  the job waited out the full 60 seconds. The universe export, which uses the same Screener export route,
  passed on 20 Dec. So the watchlist export stopped sending a file. A test proves that an export answered
  with a redirect reproduces the live error word for word on the old code. The script now names what
  Screener answered at once (status, file type, whether it was sent as a file, and where a redirect pointed,
  never the body), and reads a file Screener shows in the page instead of downloading. The next timed run
  will either pass or say exactly what Screener answered. Test: `verify-screener-insights-ui.mjs`.

- **21 Dec 2026 — Tata shows its 5 short funds as partial; two drop fixes from review** — the user said
  Tata was never held at October and should stay at November, with its 5 short funds shown as partial
  and the reason. Before: Tata's row read "1 fund in Nov 2026 needs checking" and the API still carried
  a September file failure from the retired AmfiBeas reader. In the open data, five Tata funds add to
  95.28% to 99.74% (Tata's own file adds each to 100%); they pass the 95–105% check, so on their own the
  house would read complete. A reviewed entry for Tata in `exceptions.json` (`shortFundsMakePartial`)
  now marks the house partial whenever a fund adds to less than 99.95%, and the Coverage row reads "5
  funds in Nov 2026 add up to less than 100% in the open data: Tata Multi Asset Allocation Fund 95.28%,
  … Shown as partial." November still publishes; the entry only ever marks a house partial, so Tata
  reads complete again when the open data adds up. Rows built by our collector no longer carry the old
  reader's file failures. Checked on Tata's real open-data file: November, partial, those 5 funds.
  Also two Codex notes on the merged #1715, both in the drop path (which cannot run today: no drops key,
  no drops): a fund the workbook's index lists under a code with no sheet is now refused (on Motilal's
  own November file this names the missing Asset Allocation Passive FoF - Conservative, and a mistyped
  code whose fund is read under its own title is not refused); and a dropped file refused in full now
  holds its month back on the Coverage row instead of the open data's month reading complete. Tests:
  `verify-mf-holdings.mjs`, `verify-mf-amc-workbook.mjs`.

- **21 Dec 2026 — Screener insights run by hand; Munshot's single timer lines noted** — with the
  user's yes, Screener insights was run once by hand on main with #1719 in it (today's 14:35 IST timed
  run started before #1719 merged). It failed at the same step, but now says why: Screener answered
  the watchlist export with HTTP 302 to its `/premium/` page instead of the file. Login still works
  (the concall collection passes on the same account), so the account behind `SCREENER_USERNAME`
  most likely lost Screener Premium around 19 December (the last good run was 18 December). The
  owner checks the account; nothing here works around it, and the last good capture stays published.
  `.munshot/README.md` now lists the one timer line Munshot uses for the two batch 1 jobs with
  several lines: fpi-activity-refresh `0 20,23 * * 1-5` (the same moments) and market-news-refresh
  `*/30 * * * *` (12 more night runs). The job files are unchanged.
- **22 Dec 2026 — client call (Pratik, Gaurav): the 5-Minute Idea judges the business first** — Pratik:
  "Business numbers is secondary. It's an outcome. The first thing is basically whether you like the
  business or not"; "number heavy and backward looking. It's not forward looking"; "valuation commentary
  should only be there in valuation"; and on the order book, "how many years of revenues will this cover".
  The writer's template had told it to "lead with the SPECIFIC figure" (with a P/E line as its model point)
  and the server forbade any background knowledge, so likes and dislikes read as ratios. Now: a new *The
  business* box under the summary; likes/dislikes lead with the business judgement and what it means for
  the next 3–5 years, numbers only as proof, no bare arithmetic ("profit grew faster than sales"); an order
  book is stated as years of revenue cover (derived) — about 1–2 years under What we like, 4–5+ years
  neutral or a concern; valuation lives only in a new *Valuation* box after the two columns. The report may
  say what the business does from background knowledge, tagged **[Background]** and listed as such in the
  sources, never for a figure, date, order or guidance (Ask Research unchanged). Report question bound
  12,000 → 20,000 characters (the KPI table alone can be 4,000). Saved reports keep their old shape until
  regenerated.
- **22 Dec 2026 — G24 management guidance, on screen only (the user's choice)** — client: "In AI summary,
  there is one specific section on management guidance … quantitative … qualitative … If there is no guidance
  just mention no guidance given … just copy that part from Screener summary". A *Management guidance* box at
  the end of the 5-Minute Idea popup copies that section word for word from Screener's AI summary of the
  company's newest call that the private collector has saved, with the call date and a link to Screener. It
  is paid text and this repository is public, so it is never put in the AI report, the shared idea store, the
  committed archive or the PDF, and it shows only to a signed-in reader the private summary route authorises.
  **Waiting on the owner:** Glow's summary collection is off. To switch it on: a Screener account with
  Premium in `SCREENER_USERNAME` / `SCREENER_PASSWORD` (that account most likely lost Premium around 19 Dec),
  `SCREENER_SUMMARIES_ENABLED=true` as both the Actions variable and a Worker setting, and the readers' emails
  in `SCREENER_SUMMARY_READER_EMAILS`. Until then the box stays hidden. The reader was built on constructed
  summaries; check it against the first real saved summary (`verify-management-guidance.mjs`).

- **24 Dec 2026, later — the 5-Minute Idea reads what an analyst reads (G23)** — the owner: "it still feels little
  generic, it needs to be more good and detailed"; "see presentations, broker reports, web search with and without
  keywords … MD&A … we don't wanna show back history calculations". One reading per company on a GitHub runner: annual
  report, presentations, promises on earlier calls against the latest, news, brokers' whole notes, the newest rating
  note and the main rival's own papers. New sections: Against its rivals, Management's promises (Yes / Partly /
  Doubtful), Where brokers differ, What could not be established. Every filing and article is linked. ChatGPT's note on
  KFin arrived and is compared in `docs/kfin-comparison/`. A company's first report takes about five minutes longer and
  costs roughly half a US dollar in model calls; after that it is saved for everyone.

- **24 Dec 2026 — guidance from the transcript itself, and a forward-looking 5-Minute Idea (G22, G23, G24, G28)**
  — client: "too number heavy and backward looking. It's not forward looking"; take one company and compare. The
  two Screener switches above would not have been enough: Screener refused the account again on 23 Dec, and its
  summaries are collected only for the family's holdings. So the *Management guidance* box now reads the
  company's own public transcript (about 1,470 companies have one): quantitative and qualitative, for which year,
  with the page and management's words, or "No guidance given". The 5-Minute Idea is written from the same
  reading, with a figure budget, growth engines marked Proven / Early / Hope and a bull/bear debate. Compared on
  KFin in `docs/kfin-comparison/`: 89 figures before, 13 now. ChatGPT's version came later the same day.
  Saved reports keep their old shape until regenerated. G15 and G26 stay as they are (the user's decision).

- **22 Dec 2026 — Themes: ready-made sectors, a theme from its name, deals behind a total, remove a company
  (G1, G2, G4, G5)** — client: "add all the standard sector classification… in the drop-down we can select any
  theme"; "can we just simply say manufacturing"; "if I want to look at that total 35 deals in 2026… some kind
  of simple summary table"; Vipul: "we can also give you an option to remove anything from this theme". The 24
  Private Market sectors sit in the Themes dropdown and are built when first picked; "+ New theme" needs only a
  name; a year's bar or button opens its deals (company, business, round, amount, investors, source) with an
  Excel download; Remove/Restore on every company row, shared by the whole desk. A desk theme's report no longer
  uses defence wording.

- **22 Dec 2026 — Private Market: hotels, companies per sector, more competitors, "Source check overdue"
  (G10, G12, G14, G8)** — G10 ("where's hotels covered… it is showing only three"): hotel deals are filed under
  Traveltech › Accommodation (12 deals), five of them spelt "Accomodation", which split the sub-sector; the
  spellings now fold into one, and the Sectors find box matches "hotels", "hospitality", "homestays" and each
  sector's reviewed words. G12 ("look at the name of the companies in that sector"): Sector news lists, under
  each chosen sector, every company with a captured deal there, newest first, each opening its card. G14 ("more
  than four… more on the private side"): the company AI now asks for 8–12 peers, Indian private startups first,
  keeps up to 12, and refreshes a reading made under the old prompt on its next open (within the daily limit).
  G8: the funding list was refreshed only every 36–48 hours because Sattva's copy has stalled and Glow's own
  Inc42 read waited 36 hours; it now starts after 8 hours, so the page's 12-hour "Source check overdue" should
  clear. The client's wider question (are deals fully covered, any paid source?) is still with Vipul and Chira.

- **22 Dec 2026 — GitHub timers off for 13 jobs that now run on Munshot** — Munshot ran a full day on
  its timers (21 Dec 12:33 IST to 22 Dec 13:30 IST: 206 runs, all saved). #1722 (merged) removed the
  GitHub timers of the two paid AI jobs, private-company-sectors and framework-answers-refresh, so
  their Claude calls are paid once; the owner switches on their Munshot timers the same day. The next
  pull request removes the `schedule:` block from eleven more: rss-news-refresh and
  market-news-refresh (together, as the README requires), nse-announcements-refresh,
  private-deals-refresh, private-company-profiles, sector-kpis-refresh, fpi-activity-refresh,
  sheet-history-refresh, framework-ideas-archive, dcf-dash-sync and metric-history-refresh. Every one
  keeps `workflow_dispatch`, so a person, News capture recovery or the dashboard can still start it
  on GitHub. theme-tracker and private-company-news keep their GitHub timers: the README says turning
  them off also removes their `workflow_run` and the Munshot follow-ups that start them, which changes
  four Munshot job files, and those stay unchanged. Also still on GitHub's timer: fundamentals-refresh
  and funnel-universe-refresh (first timed Munshot run 27 December), technicals-refresh and
  price-move-verify (after market caps has another home), private-market-funding-copy and every job not
  copied to Munshot. `scripts/verify-munshot-jobs.mjs` keeps each moved job's old GitHub moments and
  holds its Munshot timer to them, and now also checks the README's rules (rss and market news
  together, technicals and price moves together, no job off while something else starts it on GitHub).

## Full transcript (as shared by the user, unedited)

```
Now that I'm going through it, it's very different. [laughter] It's fine.
0:055 secondsYeah. Yeah. We'll sail through. Sail through. Yeah. But um uh before uh Pratik comes, um we have something for
0:1313 secondsyou. Uh Vipple, do you want to share your screen and show the private market fundraising tracker? I'm sure. Yeah.
0:2222 secondsSo, Gor, we've done all the changes.
0:2424 secondsWe've got the We also got the private market sheet, right?
0:3131 secondsUm what we require now is on transactions we need to link it to the source document so that nothing. So
0:3838 secondsbasically we are in parallel what we are doing is we are uh organizing document folder at a okay right so there are a lot of information
0:4646 secondswe just want to make sure we are uploading relevant information documents okay that we are doing internally that will take some time because it's very complex there multiple tranches so we need to
0:5555 secondsreconcile against each and every tranch okay so but yeah we are working on that so once we have that two one obviously do
1:021 minute, 2 secondsand second other thing that we mentioned as well for the uh private portfolio right now you just have the indust detail right
1:091 minute, 9 secondssubsequent evaluation valuation rounds when you offer stake all of that is also messed so you know that we are working to
1:181 minute, 18 secondspopulate all that information okay what you can get the template running dash running and over time we start feeding all the information as well
1:271 minute, 27 secondsperfect so we have the template running of sorts um and we have for some like zeppto and all we have all the data for example when the funding rounds took
1:361 minute, 36 secondsplace because we are collecting ing all the funding rounds on the startup what is happening all the news XY Z so the idea is once we collect our own internal
1:431 minute, 43 secondsdata we'll be able to crossorrelate market you'll be in a real time able to see the value of the portfolio
1:511 minute, 51 secondsI think one thing that I think we've discussed this in the past but just wanted to make sure we are capturing that
1:591 minute, 59 secondsso whatever you're doing for public right so for all these portfolios for private right so anything related to the sector or related to the company any
2:062 minutes, 6 secondspublic new announcement should be captured and either uh displayed somewhere on the dashboard or through email to us as well. So the kind of you
2:162 minutes, 16 secondsknow tracking we are building for public watch list or portfolio similar tracking for private as well. I think the back end logic will be same we just need to
2:252 minutes, 25 secondsapply the filter or that pipe to uh private companies as well.
2:292 minutes, 29 secondsYes absolutely. So what we'll start is uh we send this v uh daily email to the public markets. Do you want um a weekly
2:382 minutes, 38 secondsemail for the private markets because the information we can start with portfolio companies
2:472 minutes, 47 secondsif there is any news anything how do we capture sector sector is more important company is easy you
2:552 minutes, 55 secondsjust keyword the name of the company and you search your database based on those uh the company name what about sector
3:033 minutes, 3 secondssector insight sector activity sector uh yeah anything that's happening in the sector. So what what I've seen is
3:113 minutes, 11 secondsusually sector news article but reports like we have a lot of reports on the sector right I'm sure you are also
3:193 minutes, 19 secondsgetting a reports on the sector if there is some source of those reports uh that we like to where do you like to go for
3:273 minutes, 27 secondssector reports or sector understanding for example manually what would you do
3:353 minutes, 35 secondsbasically sector report is easy you talk to all these advisor consultant they do reports and you get access to the ports,
3:423 minutes, 42 secondsright? But something like uh you know it's a broader uh thing but let's say if you have something in
3:503 minutes, 50 secondselectronics and some sector is there's some announcement for sector which is a customer for something like this for a
3:583 minutes, 58 secondsbusiness those kind of news is what I'm talking about or irrespective any other because now what I'm trying to get to is
4:064 minutes, 6 secondssome kind of intelligence features as well right so right now we will focus on private investment from tracking perspective Okay. Now I want to add a
4:144 minutes, 14 secondslayer of targeting. What that means is you know what are the team within those teams? What kind of opportunities? What are players something like that?
4:254 minutes, 25 secondsSo the objective is I I'm just trying to understand the objective once the objective is to uh find more companies
4:324 minutes, 32 secondsin the downstream or upstream or help our existing companies vertical horizontal downstream upstream whatever.
4:384 minutes, 38 secondsOkay. find more companies which will benefit because of a sector. Yeah. Way we can evaluate invest.
4:454 minutes, 45 secondsSo there are two ways which I see. One we track every single VC who's out there who is talking about a sector or has invested in a sector. We go to their blogs.
4:544 minutes, 54 secondsYeah we do that.
4:554 minutes, 55 secondsHow do you like what kind of output is shared based on that tracking?
5:005 minutesI'll tell you for example let's say SEOA is talking about uh machines. Okay.
5:045 minutes, 4 secondsMachine 2.0 for example industrialization of India. Now they write all these blogs, articles here and
5:115 minutes, 11 secondsthere, right? So um we can build a system which goes and fetches out that particular theme and sector and puts it
5:195 minutes, 19 secondsout. Then we also have sellside for example Goldman Sachs is also talking about machines 2.0 For example, public market may take that
5:265 minutes, 26 secondstake Goldman Sachs, take SEOA, take five, 10 more VCs that we like who are bullish on a particular sector who have
5:345 minutes, 34 secondsa sector thesis get all of that data and show us in a one single place and okay so the sector comes and the
5:405 minutes, 40 secondsbeneficiaries of the sector let's say uh first order second order beneficiaries the first order beneficiaries will be who are directly in that sector and the
5:495 minutes, 49 secondssecond order beneficiaries will be as the sector grows For example, data centers is growing but maintenance repair overall companies will also do
5:585 minutes, 58 secondswell for example. So these are new startups which are coming in MRO right? So it shows the second order beneficiaries list out the name of
6:056 minutes, 5 secondspublic or private that is a filter with us very simply stated that's all this is it uh we go look out what
6:126 minutes, 12 secondsI think this is something that we need as well. So now I mean starting point can be general announcement but now what we are doing is your your source is funds what funds are talking about.
6:216 minutes, 21 secondsYeah, based on that which I think is fine. So I'll give example right now I really want to explore something on the
6:296 minutes, 29 secondscomponents for defense sector that there's so much happening on defense but in defense from private investment perspective difficult to pick the winner
6:366 minutes, 36 secondsright different team different product government angle lumpy businesses so there are concerns there's opportunity but one business that will do well
6:446 minutes, 44 secondsthere's anyone who is selling key components critical components to these businesses and there's a funibility right what that means is someone is
6:526 minutes, 52 secondssupplying component that those components will go to all kind of defense businesses not just specific to drone or any other uh business right so
7:017 minutes, 1 secondnow I actually want to explore that as a segment now how do we do that using your database
7:087 minutes, 8 secondsyeah so the way would be and we can that as a test or case study for this as well and once that is we can
7:157 minutes, 15 secondsuse the same template or uh search model for other thesis as well absolutely so for example if so there are multiple ways of doing this
7:237 minutes, 23 secondsone is what you mentioned that is a good starting point. Second is I have a view on something I want to uh do a primary research on that. Right. So it has to work both ways.
7:317 minutes, 31 secondsYeah. So one is a data collection engine which is the primary data key. Um one of course you can simply go chat GPT blah
7:407 minutes, 40 secondsblah blah you'll get some idea but that is not that is not going to the right sources to collect the exact data on which the thesis is. For example let's say five VCs or 10 investors have a thesis on components for defense sector.
7:527 minutes, 52 secondsRight? We also have that. Now that becomes a first target. What we do is we create such data pipelines so that anything which comes on components for
7:597 minutes, 59 secondsdefense sector data internally news articles updates which companies
8:098 minutes, 9 secondshave been talked about which will be the beneficiary first order second order clearly tracker and whenever there is an
8:168 minutes, 16 secondsupdate on any of the data sources for components for defense sectors the tracker updates and shows us this company has been
8:248 minutes, 24 secondsNow can we see a live example how will this be reflected on the yeah I we did this we did this for
8:318 minutes, 31 secondswe can come to this later before this if you want if you have some I mean I'm sure you have something for agenda today what you want to discuss display and I think has some questions as well
8:408 minutes, 40 secondsof course I I will just show you this uh once because we did it for you stop at 2 10 250 maximum
8:498 minutes, 49 secondsno worries at all I just want to show you we did for a US uh hedge fund this
8:588 minutes, 58 secondsso you'll be able to get the gist of it how it should should look and function.
9:079 minutes, 7 secondsCan you see my screen? Yeah.
9:109 minutes, 10 secondsOkay. So, um maybe I'll just increase the height a little bit. But for example, this week these are the sectors
9:179 minutes, 17 secondsthat we were mapping. Autonomous systems, counter drone, uh AI mission software, missile defense base. For example, this
9:269 minutes, 26 secondsis one of the sectors that we like is there what we see what are the procurements in the sector. Which company is procure getting bought order
9:359 minutes, 35 secondswhich are the public companies and how are they now enduring has raised a series G for example that was their last funding. Why is the price in dollars?
9:459 minutes, 45 secondsOh, this this we did for a US hedge fund. I'm just showing you an example.
9:499 minutes, 49 secondsIndia well not a big challenge. We we just have the framework. We just have to
9:569 minutes, 56 secondsreplicate it. And then the signals for example um which company raised how much money when what uh program
10:0510 minutes, 5 secondsand uh yeah how does it affect our portfolio?
10:0910 minutes, 9 secondsNo. So this is good start together. Can we do something like this for India? Let's start with defense components.
10:1410 minutes, 14 secondsYeah. Yeah. And I think it'll be good to good as well in this
10:2210 minutes, 22 secondsunless [snorts] you are looking at it separately or differently. Sector by sector this is the sector map. Basically what are the major drivers? What are the blockers? Who is winning in this sector?
10:3210 minutes, 32 secondsWho is losing? Which are the private companies in this sector? Which are the public companies in this sector? Top private, top public.
10:4010 minutes, 40 secondsSo basically we can dig deep onto each just as an example.
10:4610 minutes, 46 secondsThis is defense tech defense technology not pure defense OEM.
10:5110 minutes, 51 secondsYeah. Yeah. These are basically the sectors that the hedge fund wanted. They wanted all the sectors like autonomous drone systems, counter drone systems,
11:0011 minutesmissile defense, electronic warfare, sensing, drone manufacturing. So sector choose there are any subsector or sector that we can choose.
11:1011 minutes, 10 secondsSo basically for public and private we can lab sectors as well.
11:1311 minutes, 13 secondsYeah. Yeah. Yeah. It's basically a theme. There is no what we realize is if we don't go by the GICS right we can
11:2111 minutes, 21 secondschoose any we can call anything a sector for example. Correct.
11:2811 minutes, 28 secondsSo we can we can do it. Uh Gorav so which sector you said components for defense manufacturing India. Let's start with components for defense.
11:3711 minutes, 37 secondsDone.
11:3711 minutes, 37 secondsSo it can be tech. So I don't want suppliers to government right. So even if it's a tech because we so competence
11:4611 minutes, 46 secondsis straightforward easy to differentiate when I say defense tech I want technology which is going into defense equipment which is finally being sold to the government or ultimate users.
11:5811 minutes, 58 secondsAnyone who is saying defense tech selling it directly to the government is something that we want to keep aside or evaluate that as a separate vertical.
12:0612 minutes, 6 secondsMhm. Because what I'm trying to capture is businesses which are not directly feeding to or selling to government
12:1312 minutes, 13 secondsbut to other businesses who are selling to government. So acting as enabler or component supplier or technology provider to defense businesses.
12:2112 minutes, 21 secondsUnderstood. B2 B2G. Understood. B2 B2G. Correct.
12:2612 minutes, 26 secondsUnderstood. Uh so for example hacking will be straightforward but when you say defense technology you'll have to be careful in your screening because there'll be certain businesses they'll
12:3512 minutes, 35 secondscall them defense tech but selling directly to government. Makes sense. That will be a separate vertical. Give me one example.
12:4212 minutes, 42 secondsYeah example it will be difficult basically but what I can say is say for example if someone is doing drone or something some equipment which requires
12:4912 minutes, 49 secondssome kind of software if I'm selling that software to that particular business then I'm a defense tech business.
12:5512 minutes, 55 secondsYeah. Yeah. If I'm selling that component which has a software to government, I want this to be excluded
13:0313 minutes, 3 secondsfrom the filter. But this is selling directly to government. Understood?
13:0613 minutes, 6 secondsSo there has to be intermediary layer between the business and the government. Understood?
13:1213 minutes, 12 secondsSo what I'm trying to avoid is lumpy businesses which is dependent on government payment issues from government. So all of that can be
13:1913 minutes, 19 secondseliminated if you take go one step below below. Yeah. uh in the down state.
13:2613 minutes, 26 secondsMakes sense. Makes sense. So there is so for example uh Pratik, do you know about this company called Absis Aeroomcom? APSIS.
13:3513 minutes, 35 secondsSo basically it's a I'll show you it's a it's a precision manufacturing company
13:4313 minutes, 43 secondswhich sells uh which basically sells your uh engineered uh precision engineering uh products to the defense
13:5113 minutes, 51 secondssector. Now this is a very small cap aerospace and defense precision engineering. Would this be one as an
13:5913 minutes, 59 secondsexample if this was a private company this would be a good target right?
14:0314 minutes, 3 secondsSo any yeah so so for example a bearings company which supplies to maybe bat forge and
14:1214 minutes, 12 secondsthen bat forge supplies a vehicle to defense.
14:1514 minutes, 15 secondsSo bat forge is exposed to government but a company supplying component to barat forge
14:2214 minutes, 22 secondscan be of interest but even this one looks similar to what I'm saying as well yeah like manufacturer produces complex high precision metal components for
14:3014 minutes, 30 secondsaerospace defense and healthcare sector similar kind correct so a good hit good hit probably
14:3914 minutes, 39 secondsnow this is public but se private companies private So we'll have one tab for public and another tab for private.
14:4714 minutes, 47 secondsOne tab for private. T understood.
14:4914 minutes, 49 secondsUnderstood. I I've taken a position a pretty big position in this company. Uh the same company you mentioned when we met, right?
14:5714 minutes, 57 secondsYes. Yes. Uh the thesis was same. Uh no need for government uh reg issues. They
15:0515 minutes, 5 secondssell to defense guys and defense guys do the lobbing and figure out however the sale needs to happen.
15:1215 minutes, 12 secondsMakes sense. Precision engineering is a pretty big theme I'm seeing I'm hearing these days as well. [snorts] Do you know the founders here as well or
15:2015 minutes, 20 secondsI know I know the management founder Mik Bangalore. Okay. Can we meet them?
15:2715 minutes, 27 secondsSure. Uh I can ask my I can ask one of my other family office friends. He can introduce
15:3615 minutes, 36 secondsstock is very small. I mean they have what 20 crline currently that is the yeah that's that's our hope
15:4415 minutes, 44 secondsthat that becomes the guidance is for 100 plus yeah sorry not 2030 March was 13
15:5215 minutes, 52 secondsthis year first quarter was 20 so yeah [snorts] that's the hope is that that the guidance goes very nice
16:0316 minutes, 3 secondswhat we have been up to just give me one Uh uh why okay because we have to quickly go private market.
16:3516 minutes, 35 secondsYeah, if you can see my screen um this is updated private market just say private investments
16:4216 minutes, 42 secondstake this private done this is basically a updated tracker of all the private deals that are taking
16:5116 minutes, 51 secondsplace even in top okay sorry so this is your general news tracking uh okay this is your deal tracking uh this is not a deal this is a tracker
16:5916 minutes, 59 secondswhich what is happening in the marketplace exactly yeah your deals are uh suddenly back this is a port and I was looking the name and all this portfolio.
17:0817 minutes, 8 secondsBasically, last time you said no, some some deals were missing. So, we enriched the tracker to include more sources.
17:1817 minutes, 18 secondsSo, 66 sources like Simply Smart funding talks series C
17:3017 minutes, 30 seconds42 million PXV. So if you like simply smart if you have if you're developing some thesis we can actually reach out
17:3817 minutes, 38 secondsright concis we have we noting down everything in this tracker which is uh right here and then you can filter by sector go to
17:4717 minutes, 47 secondsall sectors uh first one first filter yeah yeah yeah I need to share my full screen
17:5317 minutes, 53 secondsfor this so you can see can you see my screen.
18:0518 minutes, 5 secondsYeah. Yeah. So, these are all the sectors.
18:1618 minutes, 16 secondsI can't I can't see this. I'm seeing framework portfolio test. Uh just refresh your uh dashboard once.
18:2318 minutes, 23 secondsSo, uh the old cacher may be there. So, this is agree text based on last week. We can go to all captured history.
18:3118 minutes, 31 secondsThey'll show you all the agree tech deals.
18:3918 minutes, 39 secondsRecently this one has happened. Far who are the investors? Who were the lead investors?
18:5118 minutes, 51 seconds[snorts]
18:5418 minutes, 54 secondsYes.
18:5618 minutes, 56 secondsYeah. If you click on the you can see more data. Understood.
19:0319 minutes, 3 secondsAgree tech CDC 2.8 million 29th May 2024.
19:1319 minutes, 13 secondsBusiness description as well.
19:1419 minutes, 14 secondsYeah, we can add a business description over here in about itself. Okay. Yeah.
19:2219 minutes, 22 secondslike Bman, Kishi.
19:2819 minutes, 28 secondsSo this is done. Uh you have a lot of sectors whichever you want.
19:3319 minutes, 33 secondsWould be good to have multiple selection uh option right? Right now you can select only one sector at a time.
19:3919 minutes, 39 secondsYeah. Yeah. Yeah. Sure. We can give multi select. No worries.
19:4319 minutes, 43 secondsIn fact here you can choose the round you can choose the business model
19:5119 minutes, 51 secondsand you can choose the deal type funding [snorts] round sector of classification does this standard classification or can we have a subcategories as well right but right
19:5919 minutes, 59 secondsnow it's a long list so maybe you have a consumer and within consumer you can have sub sector of consumer you can fg subseycle of f3g something like that but
20:0720 minutes, 7 secondsright now it's a long list okay we have given it yeah we can Yeah, we can have that. We have right
20:1520 minutes, 15 secondsnow following uh traction's uh uh categorization of primary they have listed everything in one filter or they have categories and subcategories.
20:2420 minutes, 24 secondsWe can give category subcategories.
20:2620 minutes, 26 secondsRight now we thought we'll just give macro filters.
20:2920 minutes, 29 secondsSo look at logistics. There are two there's one logistic one with s and then there's another uh tech travel tech.
20:3820 minutes, 38 secondsNo logistic tech is what I'm saying.
20:4020 minutes, 40 secondsLogistic tech. And then we have fourth logistics at the bottom after web three as well.
20:4420 minutes, 44 secondsOkay. Okay. Okay. No, we'll have to clean this up.
20:4820 minutes, 48 secondsYeah, I'll I'll clean it up and I'll give the enterprise tech is appearing multiple times is I don't think it's twice.
20:5620 minutes, 56 secondsYeah. Yeah, we'll have to just reconcile this. No worries. Thanks for pointing this out. We'll get this done. So, this is your uh fundraising tracker.
21:0521 minutes, 5 secondsHow do we now uh my question to you Goro was what what intelligence do we build on top of this?
21:1221 minutes, 12 secondsYeah. No one I'm think I was thinking actually same thing is one is it has like sectors and more like this you know so if I like some sector and there that
21:1921 minutes, 19 secondshas happened in that sector right so what are the other similar businesses that can become a target because but this is good to know but this is
21:2721 minutes, 27 secondssomething that we have missed you know most likely you know because they're already talking to someone for funding or they announced the funding wrong right it's a good to know kind of a uh
21:3621 minutes, 36 secondsinformation but we really cannot act on most of this information 99% of this is something which we cannot act Yeah, this has already happened.
21:4421 minutes, 44 secondsThis has already happened or about to happen.
21:4721 minutes, 47 secondsSo if I have to act on something like this, then what are the other themes of companies that I can give? Right. So it's like Netflix has a more like this kind of a feature.
21:5721 minutes, 57 secondsUnderstood. So peers peers if a company has been funded who are the other peers uh in private market
22:0522 minutes, 5 secondswho are operating in the same sector which we may be able to talk to.
22:1022 minutes, 10 secondsCorrect. That is one level that you know that of intelligence that we can add to this.
22:1522 minutes, 15 secondsSure. Sure. What else once we've got sector wise also? So last 3 months you
22:2222 minutes, 22 secondsknow which sector has received how much funding that's something that could be interesting.
22:2822 minutes, 28 secondsYeah. So that will help us see which sectors are increasing in terms of
22:3522 minutes, 35 secondstrend. Maybe maybe have a you know something like a um
22:4122 minutes, 41 secondsyou know bar chart you know quarter wise um how much funding has come in and m
22:4922 minutes, 49 secondsthen again further split into sector wise sure so maybe maybe two two years I don't know two years or one year you know whatever is feasible
22:5822 minutes, 58 secondsum that may be useful because ultimately we are following the same pattern right which is the sector
23:0523 minutes, 5 secondswhich is the sub sector where is the fund flow going in that fund flow which companies have been funded in and [snorts] who are the peers of those funded companies and who can we reach
23:1423 minutes, 14 secondsout to is that the whole cycle right yeah looks looks okay to me
23:2123 minutes, 21 secondsperfect we'll we'll get this we'll get this upgraded done um I will show you the other parts now
23:3023 minutes, 30 secondsuh can you quickly share your screen and show the framework once Yeah, it's my Yeah.
23:5223 minutes, 52 secondsthose changes which uh you know we requested last month. Yeah.
23:5623 minutes, 56 secondsOn how the uh private portfolio should look like. Um you remember I sent an email also sent a reminder a couple of days back.
24:0624 minutes, 6 secondsYes.
24:0624 minutes, 6 secondsSo that's that has been implemented or still in uh No, it must have been done. Uh let me just check and get back to you. I think it's done.
24:1724 minutes, 17 secondsSure. But I was seeing still the old format.
24:2224 minutes, 22 secondsSo that is why I was wondering whether I am seeing the old format or it's still the old format. So you're talking about Globe Ventures family office dashboard and the private market.
24:3124 minutes, 31 secondsI think we will store in a in a folder at our end and we may give a link to that folder.
24:3924 minutes, 39 secondsYeah, Goro was telling me about that. You guys are structuring that out. Okay. Okay. Yeah, no worries.
24:4524 minutes, 45 secondsYippul, can you please share? Uh it's just lagging.
24:5524 minutes, 55 secondsOkay. Um so so yeah so this is the this is for you. Yeah. Yeah.
25:0125 minutes, 1 secondYeah. So mostly 5,564 listed companies n and then what we can do is for example if I just click on market cap.
25:0925 minutes, 9 secondsYeah.
25:0925 minutes, 9 secondsSo it will give me a filter to select between market cap. So let's say if I turn it to 500 or thousand and it will show me all the companies here between
25:1725 minutes, 17 secondsthat particular gap. Right now there were more to the funnel like when I go to sector exclude. So let's say if there are some sectors that I
25:2525 minutes, 25 secondswant to personally exclude. I don't want to look at aerospace, aerospace and defense and agriculture. So I just need to click on it and basically drop this
25:3325 minutes, 33 secondsuh this sector classification is as per screener or something else as per screener as of now. But we can update to screener only.
25:4425 minutes, 44 secondsOkay. So whenever I choose any particular sector you can see the list shrinking and all the companies will basically drop right and then I go when
25:5425 minutes, 54 secondsI go to quantitative then we have more of a filters the screen filters that we have ROC sales growth profit growth
26:0026 minutesadity and I can add more criterias to it and this um these numbers again these
26:0826 minutes, 8 secondsare being pulled from uh screener. Yeah, these numbers are being pulled from screener. All those numbers like market cap, ROC, sales, uh cash convert, PB,
26:1726 minutes, 17 secondseverything is coming from this ROC number which is 21.92 data pattern. This is for uh FI26 or some 3ear average something like that.
26:2726 minutes, 27 secondsUh FI26 the most recent year. But uh if you if you want to add more volumes to it, we can definitely
26:3426 minutes, 34 secondsYeah, maybe do it for uh so Yamini wanted 3 years.
26:3926 minutes, 39 secondsOkay. individual. So 24 25 26 and
26:4226 minutes, 42 seconds[snorts]
26:4326 minutes, 43 secondsokay and same for ROE 24 25 26 and then sales K 3 year uh 3 year and then maybe
26:5126 minutes, 51 secondsyou can add another column sales K of 7 year not five year 7 year so from
26:5826 minutes, 58 secondstake FI 19 as a benchmark don't take FI 20 21 22 take FI 19 because 20 to 22 was
27:0527 minutes, 5 secondsa covid period so 21 was band 22 was a recovery year. So both 21 and 22 would
27:1327 minutes, 13 secondsnot be the right uh base. So 23 and 19 is what is useful. Okay.
27:2127 minutes, 21 secondsRight. So for sales and profit you can do that. Add you know two more um columns over here. Debt equity is uh
27:2927 minutes, 29 secondsdebt equity the only challenge is basically you have lease liabilities also. So
27:3627 minutes, 36 secondsuh I don't know how you you will do it but if within the debt just take two
27:4427 minutes, 44 secondstwo items long-term debt and short-term debt. So once you click on borrowings plus sign you get typically three layers
27:5227 minutes, 52 secondsshort-term borrowing long-term borrowing and least liability right so if you can exclude that least liability right and just stick to shortterm and
27:5927 minutes, 59 secondslong-term that should be that that would be more accurate actually yes it's doable that's part
28:0728 minutes, 7 secondsthen a cash conversion again cash conversion is I think you're taking
28:1328 minutes, 13 secondsuh OCF by aida maybe OCF by open cash flow right
28:2028 minutes, 20 secondsum so here you'll have to make um just one second.
28:3928 minutes, 39 secondsSo here um in cash conversion um you can show this is uh this is fine uh just add one more column which is free cash flow.
28:5128 minutes, 51 secondsMhm.
28:5228 minutes, 52 secondsOkay. And then remove uh financial liabilities from cash flow from financing. Okay.
29:0029 minutesSo that is basically lease uh payment expenses principle and interest. Now the
29:0829 minutes, 8 secondsproblem with screener is that lease payment interest gets clubbed into interest expenses of debt. So it at
29:1629 minutes, 16 secondstimes for certain companies it is not accurate but broadly I mean if you take financial liabilities and gives a sense
29:2329 minutes, 23 secondsof you know what the actual free cash flow is. So take add one more column free cash flow minus financial
29:3029 minutes, 30 secondsliabilities. Okay. As a as a percentage of uh you can take anything eida or uh
29:3729 minutes, 37 secondsyou know patida is a better number you can take every sure with basically we will give a exhaustive list
29:4529 minutes, 45 secondsof columns uh drop down which we can add in the table right like a selector this I hope this won't make the the
29:5329 minutes, 53 secondsplatform no no we are already processing all of that data it's just going to be there for you to see
30:0030 minutesokay then P is fine. Price to book is fine. Dividend G is fine. You can add EVA over here. Okay. EVA custom.
30:1230 minutes, 12 secondsI guess now it's all public, right? So yes, got Yeah, it's all public.
30:1930 minutes, 19 secondsAida is actually I don't think it's a screener
30:2630 minutes, 26 secondscalculation. It is someone else's someone else has entered the formulas and made it public. So I am not sure but
30:3530 minutes, 35 secondsjust cross check it once then that is also okay. But again the problem with that number will be it may
30:4230 minutes, 42 secondsinclude the lease liabilities over there but just have it in case you know for certain companies where the lease liability is very low.
30:5030 minutes, 50 secondsSo it may not matter you know for a steel company or a cement company that thing will not matter. So yeah so I
30:5630 minutes, 56 secondsthink this till now it is fine let's move to quality yeah so now this is the quality framework so you just sent us a excel on
31:0531 minutes, 5 secondsexcel on the mail so for example when I click on data pattern right yeah so I click on data pattern and so these are the questions what is the
31:1231 minutes, 12 secondsbusiness quality differentiation like for example I will show you a good output that I generated there are two types of outputs I will show you uh
31:2031 minutes, 20 secondschalet hotels when I go to chalet hotels then this is the output so for example If you want to track the business quality then this is the particular framework we are tracking. So what we
31:2931 minutes, 29 secondsare doing is we are reading just
31:5731 minutes, 57 seconds[snorts]
31:5931 minutes, 59 secondsOkay. And source are basically two conference call and fundamental.
32:0532 minutes, 5 secondsYeah. The earning on calls, broker reports also. We are also reading the broker reports that are coming from the telegram and then open web search.
32:1332 minutes, 13 secondsSo it will read all the sources and give you an answer from this. And what we have done is we have divided into two parts. Uh like you just have to click on regenerate with AI because we are not running all those companies.
32:2332 minutes, 23 seconds5,000 companies with AI to click on it.
32:2632 minutes, 26 secondsSo so it will just take 15 to 20 seconds and it will give you a detailed output.
32:3132 minutes, 31 secondsSo it will go to websites and broker reports and wherever it can find the relevant data and we'll fill this. So,
32:3932 minutes, 39 secondsso the um the above one about this growth runway [clears throat]
32:4632 minutes, 46 secondsabout this growth runway right okay so this [clears throat] this
32:5232 minutes, 52 secondsdifferentiation sources are basically earnings for and yes security so this this paragraph is prepared using these
33:0033 minutestwo as a source yes these two and also a website so maybe multiple websites combining three to four websites and page But I will add
33:0933 minutes, 9 secondsall the sources if you want. Maybe just uh Yeah, maybe add all the sources because otherwise confusion where this um thing is coming from.
33:1833 minutes, 18 secondsSure. Sure. Right.
33:2033 minutes, 20 secondsSo I'll go through Yeah, I'll go through some of the companies which I'm aware of. So pretty much uh make sure you just click on regenerate with AI once. Uh so it will
33:2933 minutes, 29 secondsgive you a detailed answer and then governance gate. So wiring up India panel and all those uh things to governance gate like we have other dashboard. So just taking the reference
33:3833 minutes, 38 secondsbut it will show like for example this is showing that the promoter page is 31.9% this particular company. So it gave it a as a hard fail and then what
33:4733 minutes, 47 secondsit will show you it will give you a score when I click on quality details.
33:5033 minutes, 50 secondsSo for all those 5,000 companies it will show you a score 222 and the top companies and all and then you can uh
33:5833 minutes, 58 secondsbasically filter out. So for example if you want to uh check a company who minimum total of eight then it will show
34:0534 minutes, 5 secondsall the companies above eight right wonderful you can filter out and there was one more thing in the framework
34:1234 minutes, 12 secondsthere was a list of 338 companies that you gave to us so the are those companies fcom holding extra microwave now uh what you can do
34:2034 minutes, 20 secondsis for example if you want to track just check for fcom holdings if you want to there are two options you can have a detailed framework and then you can have
34:2734 minutes, 27 secondsa 5m minute idea are detailed. So you just have to click on generate reports on both the side. So and this just one second. So on
34:3534 minutes, 35 secondsframework framework this this right now is not run this this has to be generated.
34:4334 minutes, 43 secondsYes, this has to be generated. This is basically a basic data that we have on the dashboard.
34:4834 minutes, 48 secondsBut if you want to generate AI insight from this particular thing quick screening and then if you want to generate a detailed output it'll take 15
34:5634 minutes, 56 seconds20 seconds. You click generate with AI and you'll get the output. Can you click on it once and show it? Yeah.
35:0135 minutes, 1 secondUh I will just show you one output that we have ran. So it will take uh 40 to 45 seconds just when I go to screen
35:1135 minutes, 11 secondsand uh
35:2235 minutes, 22 secondsidea. So this is the output currently uh we can see. So it is going to broker reports, con calls
35:2935 minutes, 29 secondsand different more sources web search as well. Then what we what else we have is uh street estimates. So these are the
35:3835 minutes, 38 secondsstreet estimates what is currently saying and potential
35:4335 minutes, 43 secondsand report. So once I number is there is there can you link?
35:5335 minutes, 53 secondsYeah I will just make it clickable. So when when you click just uh just click on securities.
36:0136 minutes, 1 secondOkay. So everybody has a 22% upside. Is this correct? Um we'll check let's check this once maybe.
36:1136 minutes, 11 secondsYeah. And then appearing twice 14 15. So maybe okay.
36:2336 minutes, 23 secondsSo is actually three 13 14 15. So I think different channels must have received different
36:3236 minutes, 32 secondsright yeah this needs to be reconciled with yeah sure sure and um yeah so we have what to watch the
36:4036 minutes, 40 secondskey numbers and then again uh what we like and what we don't like. So for this also we have wired up reports. It is
36:4836 minutes, 48 secondsgoing going into broker reporting it and also the on call the recent calls recent two to three calls and uh again the announcements.
37:0037 minutesOkay just one more thing um if you go back to that u uh this framework again close this one.
37:1137 minutes, 11 secondsYeah, here if we can if we can have this um option to maybe um you know select so if
37:1937 minutes, 19 secondsI want to say for example if I don't want to look at catalyst and earnings right but I want to pick companies which
37:2737 minutes, 27 secondsscore two on business differentiation and growth okay and I don't care about catalyst and
37:3437 minutes, 34 secondsthe earnings yeah yeah yeah can that can that be absolutely sole go to Qualitative framework filter.
37:4537 minutes, 45 secondsYeah. Uh over here scroll down over here just give uh a selector for the business differentiation growth catalyst and uh
37:5337 minutes, 53 secondswhere people can uh mark individual individual numbers. Got it? Yeah.
37:5837 minutes, 58 secondsFor example, I want minimum I want uh if all five are select all all are selected right now. If I just select business and
38:0538 minutes, 5 secondsdifferentiation then only two will show with the minimum score of out of four then. Okay.
38:1438 minutes, 14 secondsYeah.
38:1438 minutes, 14 secondsRight. And um Okay. Just open that report once again. Any company?
38:2038 minutes, 20 secondsUm yeah, this is a uh
38:3538 minutes, 35 secondsum yeah, five minute idea. Yeah. Yeah. Five minute idea. So yeah.
38:4438 minutes, 44 secondsOkay. Start from the start.
38:4738 minutes, 47 seconds[clears throat]
38:4838 minutes, 48 secondsOkay. So you have shown a you watch description afterwards.
39:1639 minutes, 16 secondsOkay. Go down.
39:1839 minutes, 18 secondsYep. And he finally
39:3639 minutes, 36 secondsyou'll have to tweak it. Um this you can maybe have consistent for
39:4339 minutes, 43 secondssectors, right? So um so for example hospitality may you can have several things like total number of keys.
39:5239 minutes, 52 secondsYeah.
39:5339 minutes, 53 secondsFor this hotel and then uh occupancy um
39:5939 minutes, 59 secondsand then um the margin. Yeah. So we need the KPIs
40:0640 minutes, 6 secondsfrom the list the Excel which you have if you can pull out those KPIs and populate it over here.
40:1440 minutes, 14 secondsYeah.
40:1540 minutes, 15 secondsAnd not just for one the latest number but maybe a five year sort of a trend or say last eight quarters per trend.
40:2240 minutes, 22 secondsYeah. M if if it is feasible I don't know how feasible that is but if it is feasible for you then would be much useful.
40:3240 minutes, 32 secondsYeah.
40:3540 minutes, 35 secondsNo we we try to do TP range uh broker TP range is useful.
40:4040 minutes, 40 secondsYeah this is good. Um then PL capital EPS estimate. So here again
40:4640 minutes, 46 secondsbroken TP range and then uh instead of showing a EPS estimate maybe you can
40:5440 minutes, 54 secondshave EPS keer from FI 26 to 29 3 K whatever I don't know how much data
41:0241 minutes, 2 secondswe have but you know maybe 2 year keer 26 to 28 or 26 to 29
41:0941 minutes, 9 secondswhatever is available and just mention just mention the number of brokers that have been
41:1741 minutes, 17 secondsyou know used at this range. Yeah.
41:2041 minutes, 20 secondsSo it could be maybe could be one broker could be five brokers could be 10 brokers we don't know. Sure.
41:2641 minutes, 26 secondsSo that would be useful. So in case it is a two broker then you know that you know we're just looking at two brokers each. Sure.
41:3241 minutes, 32 secondsBut if it's 10 10 brokers then it's I mean then the consensus becomes much more useful. Yeah. Right.
41:4041 minutes, 40 secondsWhat to watch face of available completion?
41:5041 minutes, 50 secondsUh this is useful what to watch and then sources. Sources uh is what exactly?
41:5641 minutes, 56 secondsUm sources basically where we are reading the data from but it is currently showing only the phone calls.
42:0142 minutes, 1 secondUh but we have had broker reports announcements as well. Yeah. Yeah. We'll have a detail.
42:0642 minutes, 6 secondsI think the entire entire source maybe you can show and move it. Uh to the last to the bottoms to the bottom. Yeah.
42:1342 minutes, 13 secondsOkay. And then what the tree says uh this is
42:2042 minutes, 20 secondslooking better now. Um go down. Yeah.
42:2842 minutes, 28 secondsthe numbers again you can merge the numbers KPI and you know the financial numbers together and then um
42:3742 minutes, 37 secondsyeah I think this is this is useful and then we'll see how any changes are required once you use it then we'll know you know how much
42:4542 minutes, 45 secondsuseful it is how many changes we would need yeah sure and this is we have the trend as well so when you click on number okay
42:5342 minutes, 53 secondsyou could see the trend yeah this is this is very useful Okay. Yeah.
43:0143 minutes, 1 second[snorts]
43:0243 minutes, 2 secondsYeah. So, uh this was it basically on your companies as well. 338 companies.
43:0743 minutes, 7 secondsWe got a list of 338 companies that you can see to the client list.
43:1043 minutes, 10 secondsWhat is this 338 companies Pratik? The so this is the framework which I
43:1743 minutes, 17 secondsprepared. I shortlisted these companies you know and then I wanted to compare the numbers which you are getting over
43:2643 minutes, 26 secondshere the the scoring with the scoring which I have.
43:3043 minutes, 30 secondsSo once I download this list export excel. Yeah.
43:3343 minutes, 33 secondsSo is this so will these numbers under change once I click on uh no these are the final numbers.
43:4143 minutes, 41 secondsYeah these are the final numbers.
43:4543 minutes, 45 secondsOkay, then I'll see you I'll compare both the the numbers and see um you know which one is more useful. The problem
43:5343 minutes, 53 secondswith the data which I have is basically um I will have to run it manually.
44:0044 minutesH right and this is automated. So this is where it is much more useful for me rather than I going on know some AI
44:0744 minutes, 7 secondsplatform and trying to run it manually for each company. Right? So here it is much more useful. Here it is much more automated also. Yeah.
44:1544 minutes, 15 secondsSo for example if you know if any corporate announcement comes up in any company and if the company here is
44:2444 minutes, 24 secondsscoring say five on 10 then I want to spend time on it but if the company here is scoring say eight on 10 then it may be worth looking at you
44:3344 minutes, 33 secondsknow what the announcement is and then we can run this summary. So the next step here would be once the announcement comes in right and
44:4144 minutes, 41 secondsI click on again click on this uh regenerate the report finite ID then ideally this the announcement
44:4944 minutes, 49 secondsshould capture that uh you know the the essence into that report.
44:5644 minutes, 56 secondsYeah is what the idea is.
44:5844 minutes, 58 secondsYeah because the the system is already getting all the announcements. You just have to tie it up.
45:0445 minutes, 4 secondsYou just have to plug it. Yeah. plug the the data which you have along with this this five minute report now the thing which I've been saying
45:1345 minutes, 13 secondsthe five minute report which you have right if the next day would be a thesis on it you know what is the investment
45:2145 minutes, 21 secondsthesis on this company so idea is if you put this question in you know the AI
45:2945 minutes, 29 secondsas a problem what will make you buy this company right that will give you the thesis H
45:3645 minutes, 36 secondsjust mention what will make you buy this company. Give me the answer in three or four lines.
45:4145 minutes, 41 secondsThat that forms a pass with thesis. Have that also in the in the in this five minute idea in our report.
45:4945 minutes, 49 secondsYeah. Once the announcement comes in. Yeah.
45:5245 minutes, 52 secondsRight. The question should be is will this announcement change the thesis which I already have. Yeah.
46:0046 minutesRight. This is how you can you know plug all these two or three things. Makes sense.
46:0446 minutes, 4 secondsOnce that is done once yeah once that is done then it becomes much more smoother seamless also. So as when the announcement come in we run a report on a company and then we get an idea.
46:1646 minutes, 16 secondsYep. We see an announcement in the email ID. We suddenly go back to the dashboard. We click on the company. We click generate report. We are able to see the whole analysis. Correct.
46:2646 minutes, 26 secondsYeah. But but not not in the email in your AI alerts. So the AI alerts which you see you see an announcement or a news right.
46:3646 minutes, 36 secondsMhm.
46:3646 minutes, 36 secondsUm ideally system should self you know generate that five minute
46:4346 minutes, 43 secondssorry club club that announcement into that five minute report and then give you a one line thesis whether it's moving the thesis or not.
46:5046 minutes, 50 secondsEvery day you will output should be in the email. That's correct. But every day Pratik you'll get thousands of announcements. Some worth
46:5846 minutes, 58 secondsmoving the thesis, some not worth moving the thesis which will have to be run by AI. Right. The now that is a very heavy
47:0647 minutes, 6 secondssystem. The right way would be we see the announcement in the alerts something catches our eye which we think based on
47:1347 minutes, 13 secondsour analysis we go to the company we run click the run and the announcement is taken in. Everything is taken in and so
47:2147 minutes, 21 secondswe have the complete view on has our thesis changed or not and that is coming as an email that is the manual part of it.
47:2847 minutes, 28 secondsDo we does that make sense?
47:3147 minutes, 31 secondsSee um if you if you look at this I had shown you this website TV profit I think um
47:3947 minutes, 39 secondsthis month or last of last month there how are they doing it? Do you think it
47:4547 minutes, 45 secondsis manual or it is once they you know uh shortlist the announcements is it is it
47:5347 minutes, 53 secondsdone manually or is it done through can it be done through here?
47:5647 minutes, 56 secondsUm so you saying which but they don't have a thesis right announcement it is just an announcement
48:0348 minutes, 3 secondsannouncement analysis we are already doing you what you get on the email is actually announcement analysis news and announcement analysis.
48:1248 minutes, 12 secondsNo again you know the problem is we are getting a lot of company so some of the companies have that analysis
48:1948 minutes, 19 secondsbut some of the company again it's a dump so if you remember I think two or three days back I sent certain companies yeah
48:2748 minutes, 27 secondsso so that is a problem yeah so either we run that analysis for every single email that we are sending
48:3648 minutes, 36 secondsso typically there are I think 70 odd announcements right in a in an email Yeah. Okay.
48:4148 minutes, 41 secondsIs it possible to run that analysis on that 70 announcements? Uh and give a out give a shorter output.
48:4948 minutes, 49 secondsUh but this is only portfolio. The problem is universe. Exactly. That's 5,000 companies.
48:5448 minutes, 54 secondsUh Pratik think about what you will be able to consume. AI can do it [laughter] right. But what is relevant for us? How
49:0249 minutes, 2 secondsare we actually finding the idea? We see the announcement framework. We see the announcement. We get excited. We
49:1149 minutes, 11 secondsunderstand that this announcement is going to change something fundamentally for this company. We come back and we run an analysis on the company and we
49:1849 minutes, 18 secondssee everything right. We see the numbers. We see the thesis. We see XY Z.
49:2349 minutes, 23 secondsLet's stick to that. Let us try to hrame ideas.
49:3549 minutes, 35 secondsOnce that loop is completed, then we can perfect the loop. Otherwise we'll just be stuck in perfecting and we may never be able to complete the loop of key boss
49:4349 minutes, 43 secondsI found this using the system and we said thumbs up
49:5049 minutes, 50 secondsthis valuation also last um tile after the qualitative framework this
49:5749 minutes, 57 secondsvaluation below go to the framework once Uh
50:0850 minutes, 8 secondsI think that is a better idea once we have an announcement and then we we have to manually then go and click on it.
50:1650 minutes, 16 secondsHuh? My thought is complete
50:2650 minutes, 26 secondsright multiple times better
50:3350 minutes, 33 secondsthen valuation okay you have a valuation you don't need ro actually you
50:4150 minutes, 41 secondscan move ro to quantitative no no these are this is like a drop-own Just out of whipple, you need to share your whole screen so you can show the drop down.
50:5150 minutes, 51 secondsI'm showing the whole screen. So click on the drop down of roe. Yeah. No one can see anything right now.
50:5950 minutes, 59 secondsYou're not sharing the screen. You're sharing the tab. Uh just a second.
51:2851 minutes, 28 secondsPratik, what is looking exciting in the market? Anything looking exciting?
51:3851 minutes, 38 secondsNo, it's a very it's a very tough market right now. Um so basically
51:4551 minutes, 45 secondslast one month I think this is my personal opinion I think people have been taken by surprise the kind of flows which have come in last uh month or so.
51:5751 minutes, 57 secondsM so earlier small midcaps were probably on the higher side and the expensive side now
52:0652 minutes, 6 secondslarge caps have also sort of run out. So it's it's a bottle of market. I think
52:1352 minutes, 13 secondsI think the easy money phase is gone now. Yeah.
52:1652 minutes, 16 secondsThat's why the market is is becoming more challenging.
52:1952 minutes, 19 secondsH are you tracking the US job reports, inflation report, rate hike, rate cut
52:2852 minutes, 28 secondsonly the headlines I mean analysis is is you know why the money has flown into India right?
52:3652 minutes, 36 secondsYeah. the just the AI enough. Yeah. Yeah.
52:4352 minutes, 43 secondsBut that is actually know that is so there are two parts to it right. One is you have to separate the fundamentals and the market noise.
52:5452 minutes, 54 secondsSo question is whether I am dependent upon AI not working over there or you know
53:0453 minutes, 4 secondsthe money is coming on on my own strengths. H whe
53:1653 minutes, 16 secondsthe money is coming in on my own strength. Yeah. Yes. I need to get my charger. Yeah. Yeah. Yeah. No worries.
53:2653 minutes, 26 secondsYeah. Vipul, you're seeing something.
53:3153 minutes, 31 secondsYeah. Can you can you share your screen once?
53:3453 minutes, 34 seconds[sighs]
53:3553 minutes, 35 secondsNetwork lag.
53:3753 minutes, 37 secondsUh you just have to uh show that particular filter.
53:4553 minutes, 45 secondsCan you see my screen? Is my screen visible?
53:5753 minutes, 57 secondsNot yet. Uh yeah, it is visible now. Yeah.
54:0354 minutes, 3 secondsHere you have to add all the filters whipple
54:1054 minutes, 10 secondsand here you have to add all the columns that we can add and delete. Okay.
54:1954 minutes, 19 secondsYeah.
54:2254 minutes, 22 secondsAnd uh you have to tie up the output with all the announcements that we are getting in alerts on a company. Okay.
54:3154 minutes, 31 secondsOkay. Sure. [clears throat] Sure.
54:3754 minutes, 37 secondsAre you using uh moonshot chat in this or bedrock API? No, not bedrock API.
54:4554 minutes, 45 secondsTry an output quality with moonshot chat as well. That may be better than better API.
54:5354 minutes, 53 secondsH we'll take this. Yeah. and get the output in the format that uh Pratik has discussed.
55:0555 minutes, 5 secondsRight. Check on this. This looks kind of strange. Yes. Okay.
55:1455 minutes, 14 secondsAnd these sources need to be at the bottom. Okay.
55:1955 minutes, 19 secondsand uh investment thesis uh box which answers uh as Pratik said right and the button
55:2755 minutes, 27 secondsneeds to move on top right the space is wasted wasted real estate okay
55:4055 minutes, 40 secondsso we can continue yeah Pratik you see this basically as you keep coming right like qualitative quantitative valuation
55:4855 minutes, 48 secondsYou can basically we have given similar filters any filter you can you can select understood
55:5455 minutes, 54 secondslet's say I want to do valuation uh DCF upside for example
56:0456 minutes, 4 secondsgreater than so I can greater than less than in between
56:1056 minutes, 10 seconds[clears throat]
56:1056 minutes, 10 secondswhatever let's say for example 25.
56:1956 minutes, 19 secondsSo 66 companies were dropped only 13 remain and these other 13
56:2656 minutes, 26 secondsthe like the list is dynamically where is where is this but where is this um ECF website is there a column over here?
56:3556 minutes, 35 secondsNo no there's no column it's filtering it uh like we can actually give a column for every single filter that we have over here. Okay.
56:4656 minutes, 46 secondsOkay. So that in this DCF DCF thing is linked to the one which you showed me earlier which is there in another page.
56:5356 minutes, 53 secondsYeah. Five minute idea.
56:5656 minutes, 56 secondsFive minute idea may uh no he's are you asking about the DCF dashboard that we have reverse DCF and DCF dashboard.
57:0457 minutes, 4 secondsYeah. Yeah. Is it linked to that? Yeah.
57:0757 minutes, 7 secondsUh join the sources. Okay. for DCF and DCF DCF upside.
57:1357 minutes, 13 secondsUh basically we have taken some sort of assumptions like when we click on five minute idea and click on generate report.
57:1957 minutes, 19 secondsSo from there it is coming but maybe we can wire it to the the dashboard we already have created for uh uh DCF and reverse DC. Yeah.
57:2757 minutes, 27 secondsThat would be useful.
57:2857 minutes, 28 secondsYeah. So that every single place there is a single source of truth and also you need to uh when I'm selecting filters you need to add those columns over here.
57:4057 minutes, 40 secondsOkay.
57:4057 minutes, 40 secondsOkay. So then I can know okay if I've selected DCF filter DCF upside 20 more
57:4657 minutes, 46 secondsthan 25% uh it clearly shows as a number right and is this percent is this what
57:5357 minutes, 53 secondsthat is a missing item okay and and uh the and the formatting
58:0158 minutes, 1 secondof this as well like these are separated out so this also needs to be fixed yeah Sure.
58:1158 minutes, 11 secondsCool. So ultimately the uh idea is um
58:1758 minutes, 17 seconds[clears throat]
58:1858 minutes, 18 secondsum Pratik that we see something with the announcement. We have this whole
58:2258 minutes, 22 seconds[clears throat]
58:2358 minutes, 23 secondsfiltering. We can save it as a framework one. We also want to give you that. Now this is saved as a framework one which
58:3058 minutes, 30 secondsis showing you let's say 13 companies, right? You can create a framework two.
58:3458 minutes, 34 secondsYou can create a framework three and so on. So you can filters. Yeah. filter
58:4058 minutes, 40 secondssave filter save filter what what is showing in what so then we
58:4858 minutes, 48 secondscan create sector wise sub sector wise because here you can like you can rename it like this is my
58:5558 minutes, 55 secondsconstruction companies framework and so on and so forth this is exactly how you know I was trying to create it
59:0259 minutes, 2 secondsso now the the only thing is basically I just want to check the quality in terms of the structure is there
59:0959 minutes, 9 secondsyou know what is being thrown up you know or what is being shown in the you know five minute idea or the the framework is
59:1859 minutes, 18 secondsso right now if you look at this after modeling so this is quality what we like RSC 33 so this is this is a place to be yeah this is a
59:2659 minutes, 26 secondsplaceholder actually I suggest let's just remove all the placeholders we don't need that when we come here we click on generate report at that time
59:3559 minutes, 35 secondsyou run the report why show the placeholder right it doesn't serve any purpose just one thing I just want to make sure
59:4259 minutes, 42 secondsthat whatever numbers which we are seeing right now in the framework for the companies that is not high level right that is you
59:5159 minutes, 51 secondshave run the framework at you know in the AI and then numbers have been shown yes
59:5959 minutes, 59 secondsright is key quality improve then we'll have the whole template we'll just have the whole template of our five minute report this is basically
1:00:061 hour, 6 secondslike an IC report, right? Executive summary. Executive summary.
1:00:111 hour, 11 secondsLike to discuss, you know, what will make me buy the stock? Take that responsibility.
1:00:161 hour, 16 secondsYeah. Yeah. And Ripple also give a downloading uh PDF as a feature with the branding of Glow Ventures uh uh
1:00:241 hour, 24 secondsinvestment report, executive summary on AFCOM Holdings for example. Make sense? Yes.
1:00:321 hour, 32 secondsPratik. Yeah. Yeah.
1:00:351 hour, 35 secondsDone. I think this is good enough. The next step is basically to uh assess the quality which you know I'll spend some time with the next quality of the output
1:00:421 hour, 42 secondsnext Thursday. Yeah, the next Thursday we can have our discussion.
1:00:451 hour, 45 secondsVul only focus on the quality of the output now. Okay. Sure.
1:00:501 hour, 50 secondsApart from all the changes I think that's good Pratik. [clears throat] Cool.
1:00:541 hour, 54 secondsYeah. Yeah. Yeah. Good. Thanks for listening.
1:00:561 hour, 56 secondsSolid pleasure. Pleasure Pratik. I'll see you Pratik for one or two calls.
1:01:001 hour, 1 minuteMaybe Vipple just joins in because uh I'm on family way. So, uh, he'll take you through all the updates. Yeah, no problem. No problem.
1:01:081 hour, 1 minute, 8 secondsOkay, perfect. Thank you. See you guys. Okay, thanks. Bye. Bye. Bye. Bye.
```
