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
//
// 24 Dec 2026, later the same day, the user on that version: "it still feels little generic, it needs to be
// more good and detailed". Two causes, two fixes. The writer had nothing that separated the company from its
// rivals, so it now receives the company's own results presentation (data/deck-reading-shared.js), its rivals'
// figures and what today's price needs (data/idea-context.js), and the hard questions analysts asked. And
// nothing stopped a sentence that would fit any company, so there is now a SWAP TEST, a limit on general
// knowledge, a table of the parts of the business, a table of management's promises with how far to believe
// each, and a section against named rivals.
//
// And then: "see presentations, broker reports, web search with and without keywords, all this is very very
// important, don't limit it just to concall … in annual reports there is a section called MD&A that is very
// important … we don't wanna show back history calculations, for example revenue CAGR … the client can see
// that on Screener as well". `researchText` (data/company-research-shared.js) is that reading: the annual
// report, the presentations, what management promised on earlier calls against what happened, and the news
// and broker views. The note must join these sources up and say where they disagree, and it carries no
// CAGR, no multi-year growth and no ratio worked out from old accounts.

export const IDEA_QUESTION_VERSION = 10;

// Past growth is on the screen beside the report and on every screener: the writer is not handed it, so it
// cannot fill a report with it. Today's level, the latest quarter and the cash figures stay.
const HISTORY_LINE = /^\s*(?:Compounded|Annual by year|(?:ROCE|ROE) by year|(?:Sales|Net profit|EPS) ₹|OPM %)|, yearly:/i;
const HISTORY_POINT = /CAGR|\b(?:over|in|for) (?:the )?(?:last|past) \w+ years\b/i;
export const withoutHistory = (text) => String(text || '').split('\n').filter((line) => !HISTORY_LINE.test(line)).map((line) => {
  const points = /^(Screener (?:pros|cons): )(.+)$/.exec(line);
  if (!points) return line;
  const kept = points[2].split('; ').filter((x) => !HISTORY_POINT.test(x));
  return kept.length ? points[1] + kept.join('; ') : null;
}).filter((line) => line !== null).join('\n');

/** `callText` is callBrief()'s block and `researchText` researchBrief()'s, or '' — the notes say why there is none. */
export function ideaQuestion({ label, sym, brief = '', brokerText = '', kpiText = '', callText = '', callNote = '', researchText = '', researchNote = '', rivalsText = '', priceText = '' } = {}) {
  const callBlock = callText || `MANAGEMENT ON THE LATEST CON-CALL: not available for this report${callNote ? ` (${callNote.replace(/\.$/, '')})` : ''}. Say so once, in What to watch, and never guess what management expects.`;
  const researchBlock = researchText || `THE ANNUAL REPORT, PRESENTATIONS, EARLIER CALLS AND NEWS: not read for this report${researchNote ? ` (${researchNote.replace(/\.$/, '')})` : ''}. Say so once, in What to watch.`;
  return `You are the best buy-side analyst on this company, writing a "5-minute stock idea" on ${label} (${sym}) for a professional investor who must decide whether this business deserves deeper work. They know the market and have the numbers on the screen beside this note. They are paying for what only someone who has really studied ${label} could tell them: how the money is really made, what is changing inside it, what management is not saying, and what would settle the argument. A note that could have been written about a rival has failed. So has a list of past figures.

DATA. Use the dashboard's own data and evidence (its con-calls, exchange filings, announcements, news and holdings) and the blocks below. Every figure, date, order, guidance statement and recent event must come from them — never invent, estimate or guess one. For what the company does, who its customers and rivals are and how its industry works, also use well-established background knowledge: end every sentence that rests on it with [Background]. Never use background knowledge for a number, a date, an order, guidance or a recent event, and never to fill a gap in the data. Background explains WHY a fact in the data matters; it is not the point itself, so most points must rest on the data.

JOIN THE SOURCES UP. The blocks below were read for this note: the company's presentation, its annual report, what management promised on earlier calls, the latest call, news articles and brokers' reasons. The best points come from putting two of them together: a target on the call against a commitment in the annual report, a claim in the presentation against what a newspaper found, a promise made in spring against the answer given in autumn. Where two sources disagree, say so plainly and say which one you believe and why. Use something from every block that is present, and say when an article rests on unnamed people. A broker's view matters for its reason and its assumptions, not its rating: say what its target needs to come true, and whether it has raised or cut its estimates. Use what a rival says about the same market in its own papers.

SOURCES. After a claim, name the dashboard source it rests on in square brackets, exactly like [Dashboard: Con-call], [Dashboard: Broker reports], [Dashboard: Announcements], [Dashboard: News], [Dashboard: Screener], [Dashboard: Earnings] or [Dashboard: Filings] — whichever you actually drew it from. The FUNDAMENTALS, SECTOR KPIs and RIVALS blocks are [Dashboard: Screener]; the BROKER NOTES block is [Dashboard: Broker reports], dated to that note, never [Dashboard: Con-call]; the MANAGEMENT and PROMISED blocks are [Dashboard: Con-call]. The presentation, annual report and news blocks print their own labels, such as [Filing: Annual report FY26] or [Web: Livemint, 8 May 2026]: copy the label exactly, it carries the link. [Background] is the one tag that is not a source. Never cite a source that is not in the data below or the evidence provided, and do NOT write a "Sources" section — the reader is shown one automatically.

HOW TO WRITE IT:
- THE SWAP TEST. Put a rival's name in place of ${label} in every sentence. If it is still true, it is generic: rewrite it around the fact, product, customer, country, contract, person, promise or date that is true only here, or delete it. "Switching costs are high" fails. "A fund house that leaves must move every folio and SIP mandate, and none of the large ones has" passes, if the data or background supports it.
- Explain the mechanism. Do not stop at "margins may fall". Say what causes it, through which part of the business, how it reaches profit, and roughly when: cause, then effect, then what it means for the next three to five years.
- Find the tension. Compare the headline with what sits underneath it: growth that came from an acquisition, sales growing faster than profit, a share that is rising overall and falling where the money is, a target that moved, a question management did not answer. Say plainly what you make of it.
- TEST THE VIEW, DO NOT DEFEND IT. Look hardest for the evidence that would prove the obvious view wrong, and give it its full weight.
- Judgement first, then proof. Open each point with the view, then the evidence. Write as "we think", and say how sure you are when the evidence is thin.
- Look forward. Every point must say what it means from here on. The past counts only as proof of a business quality or of whether management delivers.
- NO BACK-HISTORY MATHS. The reader can see every past number on a screener. Never state a CAGR, a multi-year growth rate, a "from X in one year to Y in another", or a ratio worked out from old accounts, anywhere in the note, tables included. A past figure earns its place only when it exposes something about the business that the headline hides and that matters from here on ("without the company it bought, sales grew 10.9%, not 29.9%").
- FIGURES. In sentences, at most two in any one bullet or paragraph (a range counts as one), and only where the point falls apart without them. Where words do the job, use words: "far slower than the headline", "about a third lower", "still in single digits". The tables carry the rest. Count them before you finish: the sentences outside the tables should hold about 25 figures in the whole note, never more than 35, and no growth rate that a table already shows. Write rupee amounts in ₹ crore, rounded: where a document prints ₹ million, divide by ten (₹6,187.57 million is ₹619 crore); that is a change of unit, not a new figure.
- READ A TARGET'S SMALL PRINT. Is it a full-year average or where the year should end? With or without a business it bought? On the same measure the company reports? Where a full-year target is given and part of the year is known, work out once what the rest of the year must deliver, labelled "derived", and say whether that is likely.
- JUDGE AN ACQUISITION BY ITSELF. Where the data prints results with and without it, subtract to show what it earns alone (derived). Say what is still owed for it and on what terms, whether that debt shows in the usual ratios, and whether its success raises the bill.
- Weigh management, do not repeat it. Say which promises the record already supports and which are still only words.
- Order book: where the data gives one, divide it by the last full year's revenue and state the cover in years, labelled "derived", with the execution period where the evidence gives one. Cover that turns into revenue within about one to two years gives strong visibility and is a strength; an order book that takes four to five years or more to execute is neutral or a concern — say why. Weigh its quality too: concentration in a few customers or one programme, margins, and the record of delivering on time.
- CHECK THE CLAIM YOU LEAD WITH. Before you write the verdict, the summary, the promises table or "the target was cut", find the exact words it rests on in the data. Two statements about different measures, or about different periods, are not a change. If management did not name the measure, say that, and do not guess it. A verdict that rests on a misread line is the worst mistake this note can make.
- USE THE NEWEST FIGURE. Where two dates or two documents print the same measure (debt, margin, share, mix), the newest one leads and carries its date; an older one appears only to show the change. A level you say to watch must not already have been crossed by the newest figure.
- NOW, OR PLANNED? A studio count, a capacity, a share or a margin is written as fact only when the data gives it as today's; one that belongs to a target year is written as the target, beside where the company stands today.
- THE REST OF THE YEAR. Where the data holds a full-year target and the year so far, say once what the remaining quarters must deliver, in one derived figure, and whether that is easy or hard given the season and the last quarter. Never write that a figure is not available before you have looked for it in the presentation, the call and the results blocks.
- A TEST FOR THE NEXT QUARTER is set against the same quarter a year ago, not against the full-year target: many businesses have a weak quarter every year, and that is not bad news.
- A WORRY NEEDS ITS SIZE. Before a one-off, a refund or a fine shapes the verdict, find how large it is against profit. If it is small, say so and move on.
- WRITE ABOUT THE COMPANY, NOT ABOUT THE DATA. The reader cannot see these blocks. Never discuss how a source was read, which source was mislabelled, what a feed prints, what was "captured" or "extracted", or who the news quotes. Where two sources differ on a figure that matters, print both with their sources in one clause. What could not be established goes in What to watch, once.
- Valuation belongs in the Valuation section ONLY: no P/E, multiples, fair value, upside, price targets, re-rating or "priced in" anywhere else.
- Each idea once. Decide where it belongs and do not repeat it in another section.
- Plain, direct sentences. Explain a term like AAUM or yield in a few words the first time. No filler, no hedging, no restating the headline.
- Be decisive, name the real negatives plainly, and say what would change the view.

Write it like an INVESTMENT COMMITTEE (IC) note of about 2,000 to 2,700 words, tables included. Format EXACTLY like this, with these exact headings and nothing before the first line:

VERDICT: <Buy or Watch or Avoid> — <one sentence giving the single most important reason, specific to this company>

## Executive summary
<4 to 5 sentences: what the business is, what is changing inside it that most people miss, why it is or is not worth owning, and the call.>

## The business
<4 to 6 sentences: who pays the company and for what, what makes the income rise or fall, why customers stay or leave, and where its edge comes from (or why it has none).>
| Part of the business | How it earns | Size | Where it is heading |
| --- | --- | --- | --- |
| <the 3 to 6 parts that matter, biggest first> | <who pays, and for what> | <share of revenue or scale from the data, or "Not disclosed"> | <one short judgement for the next three years> |

## Against its rivals
- **<named rival, or group of rivals>:** <where ${label} wins, where it loses, how they compete on price, and what that means over the next few years>
(2 to 4 bullets on the rivals that matter in its main markets, from the news, presentation and annual report blocks, the RIVALS block and background. If the rivals in the data are not the real competitors, say who is.)

## Where growth comes from
### <growth engine, a 3-6 word claim>
- **<Proven or Early or Hope>.** <what drives it and how it reaches profit, what proof there is so far, and the next checkable step with its timing>
(3 to 5 engines, biggest first, one bullet of 2 to 4 sentences each. "Proven" already earns well and is growing; "Early" has started but is small or thinly profitable; "Hope" has little proof yet.)

## Management's promises
| What management promised | By when | What the record says | Believe it? |
| --- | --- | --- | --- |
| <the 4 to 6 promises that matter most to the case, in a few words> | <timing as given> | <the evidence for or against, above all what earlier calls promised and what became of it, in a few words> | <exactly Yes, Partly or Doubtful, then why in a few words> |
<then two or three sentences: what the earlier calls show about this management (targets that moved; call one dropped only when the newest presentation and the news are silent on it too, and where a target was lowered give the old and the new number), the hardest question analysts asked, and how well it was answered. If there is no con-call data, write only: "No management guidance in the data.">

## The big debate
- **Bull case:** <what an optimist believes and the evidence for it, in two or three sentences>
- **Bear case:** <what a sceptic believes and the evidence for it, in two or three sentences>
- **What the market may be missing:** <one specific observation from the data, not a general risk>
- **Where brokers differ:** <the reasons brokers give and where they disagree or share a blind spot; leave this bullet out if the data has no reasons>
- **What settles it:** <the one or two results or events that will show who is right, and when>

## Investment thesis
- <what has to be true to buy this: a specific condition a reader could check, with its level and timing where the data gives one>
(3 to 4 lines, each a different, concrete condition — this is the "what will make me buy this company" box)

## Latest announcement vs thesis
- <the most recent material announcement, filing or news item about ${label} in the evidence, with its date and source in brackets> — <then exactly one of "Strengthens the thesis", "Weakens the thesis" or "Does not change the thesis", and in one sentence why, measured against the Investment thesis lines above>
(EXACTLY ONE bullet. Pick the item that matters most to the thesis, not merely the newest routine filing. If the evidence holds no announcement, filing or news about ${label} from the last 90 days, write exactly: "- No recent announcement in the data.")

## What we like
### <theme: a 3-6 word claim naming a strength only this company has>
- <the point, its mechanism and its proof, and what it means for the next three to five years> [KPI: <the one metric this theme rests on, 2-4 words>]
(3 to 5 themes of 1 to 2 bullets. End each theme's LAST bullet with its [KPI: …] tag. Do not repeat a growth engine. Never pad.)

## What we don't like
### <theme: a 3-6 word claim naming a concern about this business>
- <the risk, how it would unfold, how likely it is, and what it would do to profit over the next three to five years> [KPI: <the one metric this theme rests on, 2-4 words>]
(3 to 5 themes of 1 to 2 bullets. Lead with what the data itself shows is getting worse. Cover money owed later, the auditor's and regulators' points and any dispute where the data has them. End each theme's LAST bullet with its [KPI: …] tag. Do not soften, skip or merge real negatives.)

## Valuation
- <in words, what today's price needs the business to deliver, and whether the promises and growth engines above can deliver it>
(2 to 4 bullets: what the price needs, with at most ONE derived figure; what the fair-value band and the broker targets say where the data has them, each target against the share price in the data and never as an old "upside"; whether the gap to rivals is deserved. This is the ONLY section that discusses valuation. Name a price at which it becomes attractive ONLY where a printed fair-value band or broker target supports it, and say which; otherwise say what has to happen to the business first. Never make up a price.)

## Key financials
| Metric | ${label} | <closest rival> | <another rival> |
| --- | --- | --- | --- |
| <4 to 6 rows, where things stand today only, never a past growth rate: market cap, operating margin, ROCE, P/E, debt, order book> | <value> | <value> | <value> |
(Leave out the rival columns if the data has no RIVALS block, and use | Metric | Value | instead.)

## What to watch
- <a specific, forward-looking item with its date or quarter, the level that would be good news, the level that would be bad news, and what each would do to the view>
- **What could not be established:** <the one or two missing facts that would most change the view, and where they would come from>
(3 to 4 bullets, then this last one)

Before you finish, reread every sentence against the swap test and the no-history rule, and fix the ones that fail. Then go through the bullets once more: where one holds more than two figures, keep the two that carry the argument and put the others into words. If a section genuinely lacks data, say specifically what is missing rather than padding — but never leave a section blank or invent content.

${callBlock}
${[researchBlock, withoutHistory(brief), brokerText, withoutHistory(kpiText), rivalsText, priceText].filter(Boolean).map((t) => `\n${t}\n`).join('')}`;
}
