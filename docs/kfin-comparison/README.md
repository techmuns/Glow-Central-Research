# KFin Technologies: one company, written five ways

The client asked for one company to be compared side by side before the 5-Minute Idea's instructions are
settled ("too number heavy and backward looking. It's not forward looking"). Dated 24 December 2026.

| File | Who wrote it | Figures per 100 words* | Company filings, news and broker notes cited |
| --- | --- | --- | --- |
| `1-dashboard-before.md` | The dashboard's instructions of 22 Dec, run on the dashboard's own data | 5.1 | none |
| `2-claude-first-prompt.md` | Claude, from a first forward-looking prompt | not counted | none |
| `3-dashboard-now.md` | The forward-looking instructions with management's guidance read from the con-call | 0.8 | none |
| `4-chatgpt.md` | ChatGPT, from a prompt that asked it to search and open documents itself | 1.9 | 9 |
| `5-dashboard-after-reading-everything.md` | The dashboard's instructions after the change below | 2.1 | 10 |

\* Counted by one script in the sentences before Valuation, leaving out tables, dates, quarter labels and source tags.

## What ChatGPT's note taught us

It dug deeper than file 3: it opened the rival's own documents and a full broker report. It noticed that a "26%
upside" was measured on an old share price, that the acquired business can be judged by itself because the
presentation prints results with and without it, and that a full-year margin target says what the second half must
deliver. It was weaker on judgement, on where management can and cannot be believed, and it leaned on long tables.

## What changed (file 5)

The dashboard now reads, once per company, the annual report's management discussion, the presentations, what was
promised on earlier calls, news with and without keywords, brokers' notes published whole, the newest credit-rating
note and the main rival's own presentation and call (`scripts/research-company.mjs`). The instructions
(`public/js/data/idea-question.js`) ask it to join those sources up, test the view rather than defend it, judge an
acquisition by itself, read a target's small print, and leave out growth history the reader can see on a screener.

These are test runs of the wording, not the live writer: a signed-in user generates the live report. One rule, that
amounts are written in crore, was added after file 5 was written.
