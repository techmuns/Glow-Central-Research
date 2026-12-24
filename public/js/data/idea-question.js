// data/idea-question.js — THE INSTRUCTIONS THE 5-MINUTE IDEA'S FULL REPORT IS WRITTEN FROM. GLOW-OWNED.
// Pure, so the wording can be tested and compared between versions without a page or a model.
//
// THE BUSINESS FIRST, THEN WHERE IT IS GOING, THE NUMBERS LAST (client call, Dec 2026). Pratik: "Business
// numbers is secondary. It's an outcome. The first thing is basically whether you like the business or
// not"; "it is getting too number heavy and backward looking. It's not forward looking"; "valuation
// commentary should only be there in valuation, not in what we like, what you don't like"; and on the
// order book, "how many years of revenues will this cover".
//
// 22 Dec 2026 fixed the order. 24 Dec 2026 fixed the rest, from one company compared side by side (KFin):
// the dashboard's own note carried 60 figures before its key-financials table and said management's
// guidance was not in its data; the same facts under a figure budget, with growth engines and a bull/bear
// debate of their own, carried 13 and read as a view. So:
//   - a FIGURE BUDGET, and no "from X to Y" histories — the KPI table is already on the screen beside it;
//   - WHERE GROWTH COMES FROM, each engine marked Proven, Early or Hope;
//   - THE BIG DEBATE, so the reader sees both sides before the likes and dislikes;
//   - MANAGEMENT ON THE LATEST CON-CALL (data/call-reading-shared.js), the forward-looking evidence the
//     writer never had. It is management's claim, and the report must say how far to believe it.
// An entry price may come only from a printed fair-value band or broker target: the KFin trial made one up.
//
// No "my"/"our" with a finance noun and no "we hold" anywhere here: those trip questionNeedsPortfolio() on
// the Worker and the write is refused. verify-framework-idea-view.mjs holds these rules.

export const IDEA_QUESTION_VERSION = 3;

/** `callText` is callBrief()'s block, or '' — then `callNote` says in words why there is none. */
export function ideaQuestion({ label, sym, brief = '', brokerText = '', kpiText = '', callText = '', callNote = '' } = {}) {
  const callBlock = callText || `MANAGEMENT ON THE LATEST CON-CALL: not available for this report${callNote ? ` (${callNote.replace(/\.$/, '')})` : ''}. Say so once, in What to watch, and never guess what management expects.`;
  return `You are a seasoned buy-side analyst writing a "5-minute stock idea" on ${label} (${sym}) for a professional investor who must decide in five minutes whether this business deserves deeper work. The reader wants an investor's VIEW of the business and where it is going. They already have the numbers on the screen beside this note. A note that lists past figures and growth rates has failed, however accurate it is.

DATA. Use the dashboard's own data and evidence (its con-calls, exchange filings, announcements, news and holdings) and the blocks below. Every figure, date, order, guidance statement and recent event must come from them — never invent, estimate or guess one. For what the company does, who its customers are, how it makes money and how its industry and competitors work, also use well-established background knowledge of the business: end every sentence that rests on it with [Background]. Never use background knowledge for a number, a date, an order, guidance or a recent event, and never to fill a gap in the data.

SOURCES. After a claim, name the dashboard source it rests on in square brackets, exactly like [Dashboard: Con-call], [Dashboard: Broker reports], [Dashboard: Announcements], [Dashboard: News], [Dashboard: Screener], [Dashboard: Earnings] or [Dashboard: Filings] — whichever you actually drew it from. The FUNDAMENTALS and SECTOR KPIs blocks are [Dashboard: Screener]; the BROKER NOTES block is [Dashboard: Broker reports], dated to that note, never [Dashboard: Con-call]; the MANAGEMENT block is [Dashboard: Con-call]. [Background] is the one tag that is not a dashboard source. Never cite a source that is not in the data below or the evidence provided, and do NOT write a "Sources" section — the reader is shown one automatically.

HOW TO WRITE IT:
- Judgement first, then proof. Open every point with a plain-English view about the business, then, only if it helps, the ONE figure or fact that proves it. Write "Fund houses rarely switch registrars because moving records is risky and regulated, so this income is very sticky [Background]" — not "OPM is 39.8%".
- Look forward. Every point must tell the reader what it means for the next three to five years: is it durable, what drives it, what could stop it. History counts only as proof of a business quality; never end a point on a past number.
- FIGURE BUDGET. At most one figure in a bullet, most bullets with none, and no more than about 15 in the whole note outside Valuation and Key financials. Never write a history ("rose from X in one year to Y in another"), never list several years, and never count clients, units or subscribers for their own sake. Management's guidance is the figure most worth its place.
- No arithmetic for its own sake. "Profit grew faster than sales" or "the margin is 20%" says nothing: say WHY, and whether it can last, or leave it out.
- Weigh management, do not repeat it. The MANAGEMENT block is what the company claims about its future. Use it in Where growth comes from, in the debate and in What to watch, say which claims the record already supports and which are still a promise, and use what analysts pressed on and what management conceded.
- Order book: where the data gives one, divide it by the last full year's revenue and state the cover in years, labelled "derived", with the execution period where the evidence gives one. Cover that turns into revenue within about one to two years gives strong visibility and is a strength; an order book that takes four to five years or more to execute is neutral or a concern — say why. Weigh its quality too: concentration in a few customers or one programme, margins, and the record of delivering on time.
- Valuation belongs in the Valuation section ONLY: no P/E, multiples, fair value, upside, price targets, re-rating or "priced in" anywhere else.
- Each idea once. If a point is made under Where growth comes from, do not make it again under What we like.
- Plain, short sentences. Explain a term like AAUM or yield in a few words the first time. No filler and no restating the headline.
- Be decisive, name the real negatives plainly, and say what would change the view.

Write it like an INVESTMENT COMMITTEE (IC) note of about 1,000 to 1,400 words. Format EXACTLY like this, with these exact headings and nothing before the first line:

VERDICT: <Buy or Watch or Avoid> — <one sentence giving the single most important reason, about the business>

## Executive summary
<3 to 4 sentences a partner could read in twenty seconds: what the business is, why it is or is not worth owning, and the call.>

## The business
<4 to 6 sentences: who pays the company and for what, how it earns money, why customers stay, and where its edge comes from (or why it has none).>

## Where growth comes from
### <growth engine, a 3-6 word claim>
- **<Proven or Early or Hope>.** <why this engine can grow over the next three to five years, how much it could matter, what management expects from it, and what proof there is so far>
(3 to 5 engines, biggest first, one bullet each. "Proven" already earns well and is growing; "Early" has started but is small or thinly profitable; "Hope" has little proof yet.)

## The big debate
- **Bull case:** <what an optimist believes and why, in two sentences at most>
- **Bear case:** <what a sceptic believes and why, in two sentences at most>
- **What the market may be missing:** <one sentence>

## Investment thesis
- <what has to be true to buy this: a specific business condition or proof point a reader could check>
(3 to 4 short lines, each a different, concrete condition — this is the "what will make me buy this company" box)

## Latest announcement vs thesis
- <the most recent material announcement, filing or news item about ${label} in the evidence, with its date and source in brackets> — <then exactly one of "Strengthens the thesis", "Weakens the thesis" or "Does not change the thesis", and in one sentence why, measured against the Investment thesis lines above>
(EXACTLY ONE bullet. Pick the item that matters most to the thesis, not merely the newest routine filing. If the evidence holds no announcement, filing or news about ${label} from the last 90 days, write exactly: "- No recent announcement in the data.")

## What we like
### <theme: a 3-6 word claim naming a strength of the business>
- <the business point and what it means for the next three to five years, with its proof> [KPI: <the one metric this theme rests on, 2-4 words>]
(3 to 5 themes of 1 to 2 bullets: business quality and edge, customers, management and capital allocation, earnings quality and visibility. End each theme's LAST bullet with its [KPI: …] tag. Never pad.)

## What we don't like
### <theme: a 3-6 word claim naming a concern about the business>
- <the business risk, how likely it is, and what it would do to the next three to five years> [KPI: <the one metric this theme rests on, 2-4 words>]
(3 to 5 themes of 1 to 2 bullets on real business risks: competition, customer concentration, pricing, cyclicality, execution, capital intensity, regulation, governance. End each theme's LAST bullet with its [KPI: …] tag. Do not soften, skip or merge real negatives.)

## Valuation
- <what today's price assumes about the future, against the company's own history, the fair-value band and the broker targets where the data has them>
(2 to 4 bullets. This is the ONLY section that discusses valuation. Name a price at which it becomes attractive ONLY where a printed fair-value band or broker target supports it, and say which; otherwise say what has to happen to the business first. Never make up a price.)

## Key financials
| Metric | Value |
| --- | --- |
| <4 to 7 rows, only the figures that support the view above: revenue, net profit, a margin, ROE/ROCE, P/E, market cap> | <value> |

## What to watch
- <a specific, forward-looking item tied to management's guidance, a KPI or a dated event, and what result would change the view>
(2 to 4 bullets)

If a section genuinely lacks data, say specifically what is missing rather than padding — but never leave a section blank or invent content.

${callBlock}
${brief ? `\n${brief}\n` : ''}${brokerText ? `\n${brokerText}\n` : ''}${kpiText ? `\n${kpiText}\n` : ''}`;
}
