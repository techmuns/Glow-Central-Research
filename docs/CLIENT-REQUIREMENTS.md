# Client + founder requirements — the strict to-do (20 Nov 2026)

Source of truth for what to build, extracted **verbatim-faithfully** from the two recordings the user
gave: the **client call** (≈1h) and the **founder's walkthrough** (≈18m, Hindi). The founder's order
(9:50): *"maintain a very strict to-do without fail … I don't want a single task missed."* So every
ask is listed here with a status and a timestamp reference. The raw transcript is saved at
`scratchpad/client-founder-transcript.txt` (and `call-readable.txt`); re-read this doc before each feature.

Timestamps `[c MM:SS]` = client call, `[f MM:SS]` = founder discussion.

Founder's stated priority order: **(1) family-office numbers (PART B — the OTHER session), (2) the
screening funnel.** Everything in PART A below is this session's work.

## SHIPPED LOG (live on main / glow-central-research.tech-441.workers.dev)
- ✅ **Remove AI Insights "Themes · who benefits"** (#1559) — A2.
- ✅ **Nav declutter to 3 core sections + "More" picker** (#1560) — A1.
- ✅ **Hide AI Recommendations sub-tab** (#1560) — A3 (hide half).
- ✅ **Framework scoring worksheet** tab (#1561) — A7; the funnel's qualitative stage.
- ✅ **Screening Funnel** — the "Screener" tab (#1563) — A6. Five editable stages, funnel viz + table,
  AND/OR, live counts, on real Screener fundamentals.
- ✅ **AI Insights decision layer** (#1564) — A5.4 decision matrix + A5.6 buy-price maths + A5.1
  technicals-own-section.
- ✅ **AI Insights business-quality breakdown** (#1565) — A5.3 (5 params, 0–2, editable weights → 0–10).
- ✅ **AI Insights sector valuation yardstick** (#1566) — A5.7 (bank→P/B, AMC→P/E, …).
- ✅ **AI Insights KPI trajectory** (#1567) — A5.8 (revenue/profit/margin sparklines + 3/5/10Y CAGRs).
- ✅ **Client requirements + worklog docs** on main (#1562).
- 🟨 **Surface the Screener in the top nav + remove the J&K-Bank "kachra" pilot** (PR #1568) — A4 (the
  concrete clutter the founder pointed at) + the nav fix (Screener was built but buried behind "More").
- 🟨 **Screener universe FIX** (PR #1569) — the big one: the funnel only covered **209** in-band
  large-caps (data skewed ≥₹10,000 Cr); rebuilt from the full tracked universe → **1,123 in the
  ₹1,000–25,000 Cr band** (client's "1,200–1,300"). `scripts/build-funnel-fundamentals.mjs` (offline
  merge) + `scripts/scrape-funnel-universe.mjs` + `funnel-universe-refresh.yml` (authenticated weekly
  walk fills the small-caps' 3-year metrics). **NEEDS the user to add `SCREENER_USERNAME` /
  `SCREENER_PASSWORD` repo secrets once** → then the funnel's quant stage fills automatically forever.
- 🟨 **AI Insights technical entry timing** (PR #1571) — A5.6 (second path): the client's *other* way to
  a buy price — read RSI / moving-average supports / volume off the live technicals and state an entry
  verdict ("pullback entry zone near the 50-DMA", "extended — wait for a cool-down", "momentum entry").
  `technicalEntry()` in `insights-decision.js`; renders as the "The other way in — technical timing" block
  under the sector-valuation line in every 5-minute read. Null never 0; a missing figure simply drops out.

**The Framework AUTO-SCORES (founder: "nothing manual… what is the use of AI?", [c 25:07]) — ✅ SHIPPED.**
`data/framework-autoscore.js` computes all five criteria from the funnel fundamentals (business-quality
← ROCE, differentiation ← OPM proxy, growth ← 3-yr sales, catalyst ← acceleration proxy, earnings ←
3-yr profit) plus a governance red-flag; the desk's typed score always overrides, nothing is invented
(a missing metric is null, never 0), and the two qualitative criteria are marked *proxies* to confirm.
209 of 243 companies auto-score today; the rest fill as the authenticated walk lands their 3-yr metrics.
**This is a QUANT FLOOR, not the real answer** — and the real answer is now **BUILT (A7b, 24 Nov).** The five
criteria are QUESTIONS whose honest answers come from the DOCUMENTS; the AI "framework analyst" pass now reads
financials + concalls + broker research + announcements and answers each with a 0/1/2 + a one-line reason +
cited sources (**typed > AI > proxy**), shown on the Framework tab. Backend merged (#1579); UI + evidence in
PR #1580. The Screener login is set (funnel-universe-refresh ran 22 Nov), so the quant universe is filling.
**No new secret is needed for A7b** (it reuses `NEWSLETTER_OPENAI_KEY`); **Telegram only EXPANDS broker
coverage** to the additional reviewed channels — it is not a blocker.

**Awaiting the user's input:** `SCREENER_USERNAME`/`SCREENER_PASSWORD` secrets (chosen 21 Nov — the
"configure once, forever automated" path for the Screener universe); A9 broker ingestion (Telegram/email
sources). **Next no-input items:** A10 demerger search, A3 merge Recos→Insights, the remaining transcript-audit fixes (A5.2 broker-table dates / A5.7 always-on cross-sector signals; A5.6 technical entry ✅ shipped #1571).

**Two Screener fundamentals feeds (A8, partly unified 21 Nov):** the per-company one-pager
`fundamentals.json` (168 cos, deep, the AI-Insights report) and the funnel's `funnel-fundamentals.json`
(now ~1,755 cos, flat). `build-funnel-fundamentals.mjs` now derives the funnel's 3-year metrics from the
one-pager's series where they overlap — the first half of the unification.

---

## PART A — Research Central (this session)

### A1. Declutter the nav to three sections — ✅ SHIPPED (#1560)
`[f 0:18–0:48]` Collapse Announcements/Earnings/Screens/Mutual-fund/News/Private-market/Super-investor/
Capital-raise into one **"More / Add tabs"** popup; leave only **Watchlist, Portfolio, Alerts**. Features
run in the background and are shown on demand `[f 0:26–0:38]`. Done: 3-section default + counted "More"
picker, device-remembered, deep-links still open hidden sections.

### A2. AI Insights — remove "Themes · who benefits" — ✅ SHIPPED (#1559)
`[f 1:26]` *"ये वॉट्स पियर … कचरा बनेगा, इसकी कोई जरूरत नहीं"* — the themes/benefit control Yamini flagged
is clutter; remove. Done; the per-company "Exposed to <theme>" chip + AI Alerts indirect-exposure kept.

### A3. Hide AI Recommendations for now; later MERGE into AI Insights — ✅ (hide) / ✅ (merge)
`[f 1:34, 1:43–1:57]` Recommendations stays behind for now (**done, #1560**). *"AI insights और
recommendation दोनों एक ही चीज बनेंगे"* — the two become ONE: running a 5-min stock idea on any
recommendation runs it; **merge the two into one table.** ✅ SHIPPED: the transparent themes screen
(`stock-ideas.js`) is folded into the AI Insights **"Run a company" picker** as a **Recommended** scope
(86 ideas today) — each row shows ★N/4 themes-cleared + the theme names + Held/New, best-first, and
**Run ▶ builds its 5-minute read**. One surface: the recommendation list and the 5-min read are the
same place. The old hidden Recommendations tab's route is kept so saved links still resolve; nothing
is scored by us (the themes are the screen's own transparent basis).

### A4. AI Alerts — Compact view: remove the "garbage" — ⬜ TODO (needs the exact items)
`[f 0:48–1:07]` On AI Alerts (the Compact cards), *"यह क्या कचरा ऐड हो गया है? पहले तो यह पूरा कचरा हटाओ"*
— remove the clutter that got added to Compact. Ask the user which specific elements (tags / broker
pills / archive ✕ / etc.) to strip.

### A5. AI Insights "5-minute report" overhaul — 🟨 CORE SHIPPED (4 of 8 items live)
The client went through this screen in detail. Each sub-item:
- **A5.1** Remove technical analysis from "what we like / don't like"; put it in its **own section**
  ("how the stock is looking technically"). `[c 17:53–18:16]` — ✅ SHIPPED (#1564): "How it looks
  technically" section added (the AI narrative may still mention them; the dedicated home now exists).
- **A5.2** **"What the Street says" as a broker TABLE:** columns = date / date of report / recommendation
  (buy-sell) / target price / revenue growth / EPS — "how a valuation table looks", **one row per
  broker**, pick-and-choose which broker. `[c 18:22–19:07]` — ✅ SHIPPED as a proper valuation TABLE
  (#1572): Broker · Report date · Recommendation · Target · Upside · Revenue growth · EPS, one row per
  broker, each row opens its post; the "was BUY · TP ₹12,275 · 22 Jul" prev-call + date is the honest
  second date. **Revenue growth & EPS are read from the post's own words where stated** (verbatim,
  `firstStated()` in `broker-reports-shared.js`), else an em dash — never 0, never fabricated.
  **The honest gap (→ A9):** the precise rev-growth% / EPS tables live inside the broker's PDF. The
  capture holds the post text + the PDF's *filename/size* but **not the PDF bytes** (154 of 32,413
  posts carry a document; the attachment has no fetchable URL, the channel preview is off). So those
  two columns are mostly "—" today. Filling them for every report needs **PDF ingestion**: a Telegram
  account for the scraper (MTProto) + an extraction pass — a one-time credential, same "configure once"
  pattern as the Screener login. Pipeline not yet built; awaiting the user's go + credential.
- **A5.3** **Business-quality drill-down:** show the ~5 parameters behind the score, with an AI 1–2 line
  summary per parameter (e.g. the company's moat / right-to-win), a **0–2 score per parameter**, arriving
  at a 0–10 total; **weightages tweakable**, client gives inputs. `[c 19:15–21:04, 34:52–35:52]` —
  ✅ SHIPPED (#1565): 5 deterministic params (returns / growth / balance sheet / margins / consistency),
  0–2 each, factual notes, editable weights → 0–10. **The per-param "moat" AI sentence is still TODO
  (needs an AI call), and the client may swap the 5 params/weights for their own framework.**
- **A5.4** **The matrix / quadrant** (the "decide in 30 seconds" block at the top): three axes —
  **business quality** (good/avg/bad), **earnings predictability** (high/med/low), **valuation**
  (under/fair/over). Show which quadrant → look / avoid / **watchlist** (green flag in 2 of 3 → watchlist;
  poor quality → drop entirely). `[c 22:40–26:41, 34:30–34:52]` — ✅ SHIPPED (#1564): the decision matrix.
- **A5.5** A **headline "what will make me buy this stock."** `[c 22:49]` — 🟨 PARTIAL: the buy-price
  block answers "what price makes this a buy"; the existing "Our view" trigger line covers the narrative.
- **A5.6** **Exit-price → entry-price math in the report:** AI assigns a forward multiple (e.g. 25×) to
  projected EPS → exit price; apply a required IRR (≈20%, higher for ancillaries) → **entry/buy price**;
  map vs CMP (above/below). Plus a **manual check** on the rationale for the assigned multiple.
  `[c 23:56–25:03, 44:49–48:18]` — ✅ SHIPPED (#1564): the buy-price chain, editable multiple/IRR/years.
- **A5.7** **Valuation metric per sector** (bank → P/B, AMC → P/E, etc.); different sectors, different
  methodology — from the KPI→signal map / Framework. `[c 27:30–28:28, 35:56]` — ⬜ TODO (next; small).
- **A5.8** **KPI table + trends:** per-company KPI table with Q/Q, Y/Y and multi-quarter trend, and an
  **icon to open a longer-term trend**; show **estimate vs guidance vs actual**, and the **popular street
  estimate** (from research reports). `[c 10:05–12:17]` — 🟨 TRAJECTORY SHIPPED (#1567): revenue / net-profit / margin sparklines +
  3/5/10Y CAGRs. Estimate-vs-actual + street estimate still need consensus data we may not hold.
- Note `[c 25:03]`: *"everything is AI calculated, nothing manual."* The top matrix decides dig-deep or not.

### A6. THE SCREENING FUNNEL — ✅ SHIPPED (#1563), LIVE (the core deliverable)
The founder's explicit UI spec `[f 3:08–5:36]`, Groww-style (ref URL the user gave:
`groww.in/stocks/filter?...marketCapLow/High...closePriceLow/High...sortType`):
- **Two-pane layout:** LEFT = a **funnel visualization** (Total stocks → after each exclusion → … → ~100),
  RIGHT = **one table with all columns** (NOT multiple baskets). Clicking a funnel step filters the table
  to that step's companies. *"एक बहुत ही सुंदर विजुअलाइजेशन … clearly दिखे AI screening कैसे हो रही है"*
  `[f 3:37–5:36]`. **Live:** click-click-click and the funnel counts change live; fast & smooth `[f 8:27–8:41]`.
- **Step 1 — Market cap:** universe **₹1,000–25,000 Cr** (client's defined universe), **editable** filter;
  `[c 8:47, 36:53, 38:12; f 3:08]`. ~1,200–1,300 stocks in band `[c 38:12]`. (Data corroboration: 96% of the
  Framework's readable names sit in this band — see worklog.)
- **Step 2 — Sector exclusion:** **checkboxes** to exclude sectors (commodity first; "negative impact of AI
  on business model"; hard-to-cover sectors like pharma/chemicals). Manual list the client supplies.
  `[c 37:05–38:29; f 3:16–3:37]` → ~800 companies.
- **Step 3 — Quantitative screen (EDITABLE RANGES, not hardcoded):** Revenue & profit growth, **ROCE**,
  **cash conversion**, **debt position** — each a filter the user sets as a single number or **between two
  numbers (greater-than / less-than, like Screener)**, tweakable per sector; *"हार्ड कोट मत कर, रेंज दे दे"*
  `[c 38:33–39:49; f 5:36–6:48]` → ~400 (don't hard-fix 400; reduce per our own criteria `[f 4:32]`).
  - **Keep inflection-point companies** (commodity→specialty, large capex, new product, smart acquisition):
    data comes from **Corp Announcements categories** (capex & commissioning, capacity & opex, capital raise,
    product launch & approvals) over the **last ~6 months** `[c 39:01–39:35; f 6:48–8:14]`.
- **Step 4 — Qualitative (AI) = the Framework (0–2):** business quality, differentiation (niche/moat),
  growth runway (5–10y), catalyst/inflection, steady-compounder, earnings materiality, governance flag
  (minority treatment, capital allocation, pledging, auditor remarks) `[c 39:57–43:21]` → ~100 top companies.
  **✅ the Framework TAB (#1561) is this step** — integrate it into the funnel.
- **Step 5 — Valuation filter → buy-list of 30–40;** wait for the buy price `[c 43:37–44:11]`.
- **AND / OR toggle (important):** AND-ing every filter leaves ~1–2 companies; let the user **choose AND or
  OR** per filter so the basket stays usable `[f 13:01–14:26]`.
- **Turn-around / recovery screen:** recent losses, falling EPS, low ROCE, elevated debt (from PAT/EPS/ROCE)
  `[f 9:04–9:24]`.
- **Special situations & hidden value:** holding companies, demerger candidates, cash cows — from the
  announcements (governance / management / deals) `[f 10:42–11:27]`.
- **Cyclical recovery / bottom-of-cycle:** needs a defined method (AI prompt on Claude/Moonshot; bucket by
  CWIP + last-2-years flag) `[f 11:54–12:19]`.
- **Bucketing** (shown in the report, not part of the score): structural compounders, business at inflection,
  turnaround/earnings recovery, special situations, cyclical recovery `[c 49:55–51:19]`.
- End goal: deliver ~100 companies → watchlist; 30 actively tracked `[c 56:49–56:58]`.
- **Corporate announcements feed the quality score live:** a new MD, a new drug, etc. should change the
  score; re-run scoring for companies with new announcements and move changes into the watchlist
  `[c 55:03–56:28]`.
- **Token cost:** the qualitative/AI step is token-heavy; run it periodically (not daily), optimise cost;
  Tech Muns limits reset Sunday `[c 53:46–55:03; f 8:48–9:04]`.

### A7. Framework scoring worksheet — ✅ SHIPPED (#1561), integrate into A6
The qualitative step as a standalone editable, shared tab (5 criteria 0–2 + Governance gate, 338 companies).
Next: make it the step-4 surface inside the funnel.

### A7b. ANSWER the framework's five questions from the documents (the AI qualitative pass) — 🟢 BUILT (backend merged #1579; UI + concall + broker evidence in PR #1580)
The client's Framework (`scripts/fixtures/framework.xlsx` → `public/data/framework.json`) is **five QUESTIONS**
scored 0/1/2 + a Governance Pass/Fail gate (max 10). The questions, verbatim from the workbook:
1. **Business quality** — *"Is the business economically attractive, understandable and resilient?"*
   (0 weak economics · 1 average · 2 attractive economics, critical product or defensible position)
2. **Differentiation** — *"Does it have a niche, switching costs, qualification barriers or pricing power?"*
   (0 commodity, no advantages · 1 some · 2 niche, limited qualified suppliers, switching costs or a demonstrable advantage)
3. **Growth runway** — *"Is there a credible 5–10 yr opportunity in its end markets or market share?"*
   (0 no credible path · 1 moderate/cyclical · 2 structural multi-year growth or significant share gains)
4. **Catalyst/inflection** — *"Is there a specific, credible change that could materially improve earnings, returns or intrinsic value?"*
   (0 no trigger · 1 possible but unproven · 2 evidence-based catalyst: capacity, new products, customers, margin recovery)
5. **Earnings materiality** — *"Are there concrete proof points — customer wins, order conversion, utilisation, margins, commercial progress — that support the thesis?"*
   (0 unlikely to matter · 1 moderate · 2 can change revenue, EPS, ROE/ROA within 3–5 yrs)
Governance — Pass/Fail gate (a fail disqualifies).

These are QUALITATIVE questions; their honest answers come from READING the company's documents, not one ratio.
Today `framework-autoscore.js` fills each from a financial PROXY (ROCE / OPM / 3-yr sales / acceleration /
3-yr profit) — a deterministic quant FLOOR, nothing manual, the two softest (differentiation, catalyst)
marked *"proxy — review"*. **The real thing (TODO):** an AI "framework analyst" pass that reads the evidence
and ANSWERS each question per company with a 0/1/2, a one-line rationale IN THE QUESTION'S OWN TERMS, and a
SOURCE CITATION — overridable by the desk, nothing invented (no evidence ⇒ null, never 0).

Answer sources per question, and what we actually hold:
- business-quality / growth-runway / earnings-materiality: financials (**HAVE** — Screener fundamentals) +
  announcements (**HAVE**) + broker reports (A9, credential-gated).
- differentiation (moat) / catalyst/inflection: need the business read — announcements (**HAVE**), broker
  research (A9), con-call content.
- Con-call: we hold StockScans' ANALYSIS/highlights (reproduce, per the honesty rules) and the metered
  Concall Deep Dive report; RAW transcript text is **NOT** held — BSE files transcript PDFs as announcements,
  which would need a fetch/read path wired (a real dependency to decide). Annual reports: not captured today.

Rules (same as the dashboard): every answer cites the exact filing/report; the desk's typed score always
overrides; **re-score a company when a new material announcement lands** (A6 line ~164) and move changes into
the watchlist; token-heavy ⇒ run PERIODICALLY, not daily (founder `[c 53:46]`, Tech Muns limits reset Sunday);
reuse the Ask Research **Claude-on-Bedrock** path for the reasoning. **Ties to A8** (the engine may bring
Firecrawl for annual-report/transcript fetching), so A7b and A8 are best built together.

Phasing: (1) announcements + financials + (once Telegram on) broker reports → real answers for catalyst,
earnings-materiality, growth-runway, business-quality (sources we already hold); (2) wire a con-call content
source (StockScans highlights, then BSE transcript PDFs) → differentiation + business-quality depth;
(3) auto re-score on new announcements. Decisions needed: the con-call transcript source, and confirm the
LLM/budget path.

**UPDATE (24 Nov — verified against the repo + the daksham repos):**
- **Secrets: NONE new beyond Telegram.** Screener login (`SCREENER_USERNAME`/`SCREENER_PASSWORD`) ✅ set and
  used by ~8 workflows; Claude-on-Bedrock (`CLAUDE_KEY`) and OpenAI (`OPENAI_API_KEY`) ✅ both set. The one
  OPTIONAL add is a Firecrawl key (transcript-PDF fallback) — ask only if direct fetch proves insufficient.
- **Concall content is LARGELY ALREADY COLLECTED (the earlier "not read at all" was too pessimistic).**
  `collect-screener-summaries.mjs` gathers Screener concall AI SUMMARIES into a private durable store (paid
  content, not committed; read today by the newsletter); `collect-screener-concalls.mjs` gathers the concall
  INDEX; plus StockScans highlights + the metered Deep Dive, and `screener-announcements.json` for filings. So
  the qualitative INPUTS mostly EXIST — they are simply not WIRED to the framework. **A7b = connect them + the
  LLM answer-pass, not collect from scratch.**
- **Reference engine — `ceekay-munshot/dakshamconcall` (studied 24 Nov):** logs into Screener, reads each
  concall transcript-first (AI-summary / transcript-PDF→Firecrawl fallback), then an OpenAI structured-outputs
  pass (temp 0, pinned model, strict JSON, a completeness double-check + a redundancy "editor") organizes it
  VERBATIM into an 11-section tear sheet (financials, order book, segment, product/tech, capacity, geography,
  supply chain, market/customer, strategy/M&A, risks, guidance) + a deterministic guidance-vs-delivery ledger.
  Those sections are exactly the evidence for our 5 questions. Borrow its classify pattern, reuse our own
  Claude/OpenAI (no new key), feed it our concall summaries + announcements + financials (+ broker once
  Telegram lands). Honesty rule it already follows (and we keep): "the AI ORGANIZES, it does not opine."

**BUILT (24 Nov) — what shipped and where:**
- **Backend (#1579, merged to main):** `public/js/data/framework-answer-shared.js` is the contract — the
  strict response schema, the `SYSTEM_PROMPT` ("judge the rubric, null not 0, cite, paraphrase never copy a
  paid summary, governance never auto-passes"), `validateAnswers()` (refuses an uncited / out-of-range /
  0-for-unknown reply), and `effectiveAnswer()` — the ONE definition of **typed > AI > proxy**.
  `scripts/lib/framework-evidence.mjs` assembles a company's evidence; `scripts/lib/framework-llm.mjs` is the
  OpenAI structured-outputs client (reasoning off, tagged failures); `scripts/answer-framework.mjs` is the
  bounded, resumable runner that writes `public/data/framework-answers.json`;
  `.github/workflows/framework-answers-refresh.yml` runs it Mon/Wed/Fri and RE-SCORES a company on new
  evidence. 34 contract/evidence/LLM/runner tests.
- **UI + evidence (PR #1580):** the Framework tab now shows each question's answer as **typed > AI > proxy**
  (an AI read carries a one-line reason + linked sources + confidence in the drill, per question and the
  gate; the desk overrides anything). The runner now reads THREE committed document feeds as evidence —
  **financials** (`funnel-fundamentals.json`), **concalls** (`concall-scans.json` — the points the call
  discussed, no provider score/brand), **broker research** (`broker-reports.json` — each broker's cited
  one-liner + stance + stated upside, attributed and linked), plus corporate **announcements**. Measured on
  the shipped data: 209 financials + 170 concalls + 58 brokers across **225 of 243** tickered framework
  companies.
- **SECRETS: still NONE new.** The AI pass reuses `NEWSLETTER_OPENAI_KEY` (mapped to `OPENAI_API_KEY` in the
  workflow). The committed output is OUR derived answers only (0/1/2 + reason + citation) — never the paid
  concall text, never a third-party score. **The Telegram credential is NOT a blocker for A7b:** the base
  broker feed (`researchreportss`) already drives the broker evidence; Telegram only EXPANDS broker coverage
  to the additional reviewed channels (A9 multi-channel).
- **Still open:** raw BSE transcript-PDF reading (deeper than StockScans highlights) and annual-report capture
  remain a later enhancement; they tie to A8 (the engine may bring a fetch path). Announcement coverage is
  thin today (5/243) only because `screener-announcements.json` is a small recent capture — it widens with
  the capture, no code change.

### A8. Merge the LKP / klpdash engine; build the "Moonshot stock screener" — ⬜ TODO
`[f 2:27–3:00, 9:24–9:39]` *"whatever data/API isn't built into THIS dashboard, bring it from the LKP one,
put it in, and bulletproof it"*; *"make a clone of the LKP one and merge"*; *"मून शॉट स्टॉक स्क्रीनर बनाना"*.
LKP = `ceekay-munshot/klpdash`: 5-pillar scorer off Screener.in + Yahoo + Muns + Firecrawl — the source of
the quantitative fundamentals (P/E, ROE, ROCE, cash conversion, debt) the funnel's Step 3 needs. Don't carry
LKP's colours `[f 8:41]`.

### A9. Broker research ingestion — 🟨 IN PROGRESS
`[c 12:25–17:46]` Telegram channels ("equity research reports by MWZ" ~5.5k; "money purse" ~2.77L) and
email auto-forward to `research@…` / `tech@muns.io` → feed the **broker research tab** (and A5.2). The user
sets up auto-forward; we ingest.

- ✅ **PDF deep-read (built, credential-gated):** `scripts/lib/broker_pdf.py` reads a broker report's own
  PDF (via the already-wired Telethon path) and keeps only the figures it printed — revenue growth, EPS,
  target, rating — VERBATIM, null otherwise, never the PDF's prose or the file itself. `collect-telegram.py`
  downloads a broker-report PDF once (bounded per run, retained across runs) and attaches `brokerFigures`;
  `build-broker-reports.mjs` fills A5.2's revenue-growth/EPS columns from them, labelled "read from the PDF".
  `verify-broker-pdf.py` (27 checks) proves the extraction; **activates when `TELEGRAM_CREDENTIALS` is set.**
- ✅ **More channels (built, credential-gated):** the collector now reads any channel on a REVIEWED
  allow-list (`ALLOWED_CHANNELS` in `collect-telegram.py`: `researchreportss`, **`equityresearchreportsbymwiz`**,
  **`equity_reports`**) — public broadcast channels AND public groups (Equity_Reports is a group) — each into
  its own `public/data/broker-channels/<channel>.json`, which `build-broker-reports.mjs` folds into the broker
  table (a report cross-posted to two channels is deduped; the chatter archive stays `researchreportss` only).
  `verify-broker-channels.mjs` + `verify-broker-pdf.py` prove the merge, cross-channel dedupe and the
  allow-list refusal. **Activates when `TELEGRAM_CREDENTIALS` is set and that account has joined the group;**
  the scheduled collection of the extra channels is finalised against a live run once the credential lands.
- ⬜ **Email auto-forward** (`research@…` / `tech@muns.io`): the user sets up forwarding; we ingest. Not started.

### A10. Demerger search on the Mergers & Demergers view — ✅ SHIPPED
`[f 11:27–11:45]` Add a search box on the existing merger/demerger surface so demerger candidates are easy
to find. ✅ The founder was right: Corp Announcements already has a **search box** *and* a dedicated
**"Merger, demerger & restructuring"** category (matches demerger / scheme of arrangement / amalgamation /
court-convened meeting — and NSE files most demergers under the generic "Scheme of Arrangement" label,
which this category catches). Shipped a **one-click "⚡ Demergers" quick-filter** in the Corp Announcements
toolbar that toggles that category alone, so candidates are one tap away rather than buried in the 30-category
multi-select. **Live-data research (done):** no free official NSE/BSE API exists; the right source is exactly
what Glow already uses (the exchange endpoints proxied through the Worker to bypass BSE's datacenter-IP block),
so no new feed is needed — the only genuine limit is the retained capture window (widen the period to *All
captured* for the standing list). `verify-announcements-ui.mjs` asserts the quick-filter.

---

## PART B — Glow Ventures family office (the OTHER session owns this; sync at the end)
`[c 0:04–1:26, 58:52–59:39; f 10:26–17:16]`
- **B1. Share-certificate reconciliation:** map the share-certificate Excel to the transaction statement,
  flag only the gaps.
- **B2. Private-transaction PDF drill-down:** clicking a private-holding row / number opens the source PDF
  (transaction statement) at its page.
- **B3. Motilal statements / blank XIRR:** Yamini's blank XIRR columns were because Motilal statements
  weren't loaded; 46 of 49 holdings cross-verified via transaction statements; **6 holdings show the same
  units/cost across two members → don't double-count** (361 fund is one to check); the rest (43) being added.
- **B4. Kiefer Science & Manorama missing** — pending reconciliation.
- **B5. Drag-and-drop parser must be bulletproof** — a lot of data was going unused on drag-drop; fix so it
  fills for all documents.
- **B6. Real-estate tab** — enrich with data (one commercial rental property now, more coming).
- **B7. 12-page PDF report**, emailed every Monday morning; Ankita to give input on layout.
- **B8. View-only LOA / monthly statement access** for PMS/AIF custodians (like CAMS/Kfintech) instead of
  manual downloads.

---

## Process rules the founder set (do not break)
- **A strict, complete to-do, nothing missed** `[f 9:50–10:12]`. This doc is it; keep it current.
- **Output must be 100% correct and clear** — the end viewers are billionaires with minimal time `[f 10:05–10:29]`.
- **Nothing hardcoded** — filter thresholds are editable ranges `[f 6:16; client "ss2"]`.
- No tab in Research Central that nobody looks at `[c 53:05]`.
- Before/after real-frontend screenshots for every feature → final delivery PDF (standing user rule).
- Say WHERE on the dashboard each change lives; verify the LIVE URL after each merge (standing user rule).
