"""A9 — read the broker's own figures out of a research PDF, verbatim.

The capture (public/data/telegram-posts.json) holds a broker post's text and the PDF's filename, but
not the PDF's contents, so A5.2's broker table shows revenue growth / EPS only on the rare post that
states them in its text. This reads the PDF the post carries and pulls the SAME handful of figures —
revenue growth, EPS, target, rating — the broker printed, so those columns fill for every report.

Two honesty rules, the same as the browser side (public/js/data/broker-reports-shared.js):
  - a figure is read ONLY where the broker printed it, VERBATIM; nothing is derived or inferred, and a
    blank is None (the PDF did not state it, or is a scan with no extractable text) — never a zero;
  - a rating exists only where a rating WORD is printed, and a target only where a target is printed.

Only these few figures are kept — not the PDF's prose — so the capture stays small and republishes
the broker's numbers, not their analysis. `figures_from_text` is pure and fully testable on strings;
`pdf_to_text` is a thin pypdf wrapper (pypdf is a runner-only dependency, like telethon).
"""
import re

_RATING_WORDS = (r'STRONG BUY|BUY|ADD|ACCUMULATE|OUTPERFORM|OVERWEIGHT|HOLD|NEUTRAL|'
                 r'EQUAL[- ]WEIGHT|MARKET PERFORM|REDUCE|SELL|UNDERPERFORM|UNDERWEIGHT')

# Revenue growth, in the broker's own words — a stated figure or an explicit growth phrase.
_REV_GROWTH = [
    re.compile(r'\d+(?:\.\d+)?\s*%\s+(?:revenue|sales|topline)\s+(?:growth|cagr|guidance)', re.I),
    re.compile(r'(?:revenue|sales|topline)\s+(?:growth\s+)?(?:of\s+)?~?\s*\d+(?:\.\d+)?\s*%(?:\s+cagr)?', re.I),
    re.compile(r'(?:revenue|sales|topline)\s+growth\s+(?:accelerat|moderat|recover|slow)\w*', re.I),
]
# EPS — a revision ("cut EPS estimates"), a growth rate, or a figure.
_EPS = [
    re.compile(r'(?:cut|cuts|raise[sd]?|hike[sd]?|lower(?:s|ed)?|trim(?:s|med)?|revise[sd]?|'
               r'rais(?:e|ing)|upgrade[sd]?|downgrade[sd]?)\s+(?:(?:our|the|its|fy\d+)\s+)*eps'
               r'(?:\s+estimates?)?', re.I),
    re.compile(r'eps\s+(?:growth|cagr)\s+(?:of\s+)?~?\d+(?:\.\d+)?\s*%', re.I),
    re.compile(r'eps\s+(?:of\s+)?(?:₹|rs\.?\s*)?\d[\d,]*(?:\.\d+)?', re.I),
]
_RATING = re.compile(r'\b(' + _RATING_WORDS + r')\b')  # case-sensitive: a rating is printed in capitals
_TARGET = re.compile(r'\b(?:TP|target\s*price|target)\b\s*[:\-]?\s*(?:₹|rs\.?\s*|inr\s*)?([\d,]{2,}(?:\.\d+)?)', re.I)
_UPSIDE = re.compile(r'(-?\d+(?:\.\d+)?)\s*%\s*(upside|downside)', re.I)
_NUM = re.compile(r'[^\d.]')

# --- G6: the broker's own FORWARD EPS, as a multi-year series and a CAGR --------------------------
# The desk asked for "EPS CAGR FY26→FY28/29 … and the number of brokers" instead of one broker's single
# EPS point (client, 40:46). A single scalar cannot give a CAGR, and the real multi-year estimates live
# in the broker's PDF table — so this reads them from the PDF text, VERBATIM, with two safe sources, in
# order of trust:
#   1) a CAGR the broker PRINTED ("EPS CAGR of 22% over FY26-28E") — reproduced, never recomputed;
#   2) FY-labelled EPS VALUES that parse 1:1 into >=2 consecutive years with a positive base — the CAGR
#      is then DERIVED (end/base compounded) and marked as such.
# Anything ambiguous — a lone value, mismatched year/value counts, non-consecutive years, a value out of
# a sane EPS band — yields NO series, so a garbled pypdf table can never produce a wrong CAGR. This is the
# same honesty rule as the rest of the file: a figure only where the broker stated it, never invented.
_FY = r'FY\s?\d{2,4}'
# Bumped when the figures a PDF yields change, so the collector re-reads earlier reads once (G6).
FIGURES_VERSION = 5
# A single-company note runs to ~6–20 pages; a daily pack or sector reprint runs to 28–70.
COMPILATION_PAGES = 24


def _fy_year(token):
    """'FY26' / 'FY26E' / 'FY2026' / 'FY 27E' -> the 4-digit year int, else None."""
    m = re.search(r'(\d{2,4})', token or '')
    if not m:
        return None
    n = int(m.group(1))
    if n < 100:
        n += 2000
    return n if 2000 <= n <= 2099 else None


# A CAGR the broker printed, either order: "EPS CAGR of ~22% over FY26-28E" / "22% EPS CAGR over FY26-29".
_EPS_CAGR_A = re.compile(
    r'EPS\s+CAGR\s+of\s+~?\s*(\d+(?:\.\d+)?)\s*%\s+(?:over|during|across|through|for)\s+'
    r'(FY\s?\d{2,4})\s*[-–—to ]+\s*(?:FY\s?)?(\d{2,4})', re.I)
_EPS_CAGR_B = re.compile(
    r'(\d+(?:\.\d+)?)\s*%\s+EPS\s+CAGR\s+(?:over|during|across|through|for)\s+'
    r'(FY\s?\d{2,4})\s*[-–—to ]+\s*(?:FY\s?)?(\d{2,4})', re.I)
# "EPS … from Rs 17.6 in FY26 to Rs 25.9 in FY28" — two explicit endpoints.
_EPS_FROM_TO = re.compile(
    r'EPS\b[^.]{0,80}?(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s+in\s+(FY\s?\d{2,4})[^.]{0,40}?to\s+'
    r'(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s+in\s+(?:FY\s?)?(\d{2,4})', re.I)
# One FY label sitting directly beside one EPS value — collected into a year->value map.
_FY_VAL = re.compile(r'(FY\s?\d{2,4})E?\s*[:=]?\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)', re.I)


def _sane_eps(v):
    return isinstance(v, (int, float)) and 0 < v < 10000


def _cagr(base, end, years):
    """Compound annual growth rate as a percentage, or None when it cannot be struck honestly."""
    if not (_sane_eps(base) and _sane_eps(end)) or years < 1:
        return None
    return round(((end / base) ** (1.0 / years) - 1) * 100, 1)


# --- G6 (8 Dec 2026): the broker's KEY-FINANCIALS TABLE, read row by row ------------------------
# Measured on real reports (Motilal Oswal, PL Capital, ICICI Direct and the Business Standard broker
# reprints): the forward EPS is not a sentence but a table — a year row ("Y/E March FY26 FY27E FY28E",
# "(Year-end March) 2026 2027E 2028E") and, below it, an EPS row with exactly one value per year
# ("Cons. Adj. EPS (INR) 44.8 67.8 84.8"). pypdf keeps each row on one line, so the table is read line by
# line, page by page. The rules keep a garbled or foreign row from ever producing a figure:
#   - the year row is the NEAREST year-like line above the EPS row on the same page; if that line is not a
#     clean header (only year tokens, strictly consecutive, no quarter like Q1FY27, at least one forecast
#     year) the EPS row is skipped — we never reach further up into a different table;
#   - the EPS row's label names EPS and is not a growth/cash/dividend/book row, and it carries exactly as
#     many numbers as the header has years;
#   - the first such row in the report wins (the front-page summary, which is the broker's headline view).
_YEAR_TOKEN = re.compile(r"(?:FY\s?(\d{2}|20\d{2})|(?<![\d.,])(20\d{2})|Mar[\'’\-\s]?(\d{2}))(?:([AEP])(?![A-Za-z]))?(?![\d.,%])", re.I)
_QUARTER = re.compile(r'\b[1-4]Q\s?FY|\bQ[1-4]\s?FY|\bH[12]\s?FY|\b9M\s?FY', re.I)
_EPS_LABEL_BAD = re.compile(r'cash|\bgr\b|gr\.|growth|cagr|chg|change|%|yoy|qoq|\bdps\b|bvps|\bbv\b|ceps|payout|consensus|/', re.I)
_TABLE_NUM = re.compile(r'^\(?-?[\d,]*\.?\d+\)?$')


def _header_years(line):
    """A clean year row -> [(year, is_forecast)], else None."""
    if _QUARTER.search(line):
        return None
    years = []
    for m in _YEAR_TOKEN.finditer(line):
        raw = m.group(1) or m.group(2) or m.group(3)
        n = int(raw)
        years.append((n + 2000 if n < 100 else n, (m.group(4) or '').upper() in ('E', 'P')))
    if len(years) < 2:
        return None
    rest = _YEAR_TOKEN.sub(' ', line)
    if re.search(r'\d', rest):  # any other number on the line: not a pure year row ("5 year CAGR")
        return None
    ys = [y for y, _ in years]
    if any(b - a != 1 for a, b in zip(ys, ys[1:])) or not (2000 <= ys[0] <= 2099):
        return None
    return years


def _looks_like_header(line):
    return len(list(_YEAR_TOKEN.finditer(line))) >= 2


def _table_value(token):
    neg = token.startswith('(') and token.endswith(')')
    try:
        v = float(token.strip('()').replace(',', ''))
    except ValueError:
        return None
    return -v if neg else v


def _eps_row(line):
    """'Adj. EPS (INR) 17.2 21.9 24.9' -> (label, [values]) when the row is an EPS row, else None."""
    tokens = line.split()
    i = len(tokens)
    while i > 0 and _TABLE_NUM.match(tokens[i - 1]):
        i -= 1
    label, nums = ' '.join(tokens[:i]), tokens[i:]
    if not nums or not re.search(r'\bEPS\b', label) or len(label) > 40 or _EPS_LABEL_BAD.search(label):
        return None
    if re.search(r'\d', label):
        return None
    values = [_table_value(t) for t in nums]
    if any(v is None for v in values):
        return None
    return label, values


def eps_table_from_text(text):
    """The broker's forward EPS from its key-financials table. Returns {series, cagr, line} or None."""
    return next(_eps_tables(text), None)


def _eps_tables(text):
    """Every qualifying forward-EPS table in the text, in reading order (see eps_table_from_text).

    Pages are separated by form feeds; a header is only looked for on the EPS row's own page. The CAGR
    is DERIVED from the table (FY26 base where the table has it, else its first year, to the last year)
    and marked 'derived'; a non-positive base or end leaves the series but no CAGR.
    """
    for page in (text or '').split('\f'):
        lines = page.split('\n')
        for j, line in enumerate(lines):
            row = _eps_row(line)
            if not row:
                continue
            header = None
            for k in range(j - 1, max(-1, j - 30), -1):
                if _looks_like_header(lines[k]):
                    header = _header_years(lines[k])
                    break
            if not header or len(header) != len(row[1]):
                continue
            if not any(f for _, f in header) or header[-1][0] < 2027:
                continue  # a purely historical table is not a forecast
            series = {y: v for (y, _), v in zip(header, row[1])}
            if not all(abs(v) < 10000 for v in series.values()):
                continue
            years = sorted(series)
            base_year = 2026 if 2026 in series and 2026 < years[-1] else years[0]
            end_year = years[-1]
            pct = _cagr(series[base_year], series[end_year], end_year - base_year)
            snippet = re.sub(r'\s+', ' ', f'{lines[k].strip()} | {line.strip()}')[:160]
            yield {'series': {y: series[y] for y in years if y >= base_year},
                   'cagr': {'pct': pct, 'from': base_year, 'to': end_year, 'kind': 'derived'} if pct is not None else None,
                   'line': snippet}


def eps_series_from_text(text):
    """The broker's forward EPS, read verbatim. Returns {series, cagr, line} or None.

    `series` is a {year: value} map of FY-labelled EPS estimates the PDF printed; `cagr` is
    {pct, from, to, kind} where kind is 'stated' (the broker printed the CAGR) or 'derived' (compounded
    from `series`); `line` is the short verbatim snippet it was read from. None where nothing safe parses.
    """
    table = eps_table_from_text(text)
    if table and table['cagr']:
        return table
    text = re.sub(r'\s+', ' ', text or '')
    if not text:
        return table
    sentence = _eps_from_sentences(text)
    if table:
        # A table whose CAGR cannot be struck (a loss year at an end) keeps its series and provenance; a
        # sentence may ADD a printed CAGR beside it, never erase the series.
        if sentence and sentence['cagr'] and sentence['cagr'].get('kind') == 'stated':
            return {**table, 'cagr': sentence['cagr']}
        return table
    return sentence


def _eps_from_sentences(text):
    """The sentence forms (a printed CAGR, two endpoints, an EPS-anchored run). Whitespace already collapsed."""

    # 1) A CAGR the broker printed — reproduced verbatim (most trustworthy; no arithmetic of ours).
    for pat in (_EPS_CAGR_A, _EPS_CAGR_B):
        m = pat.search(text)
        if m:
            pct = float(m.group(1))
            y0, y1 = _fy_year(m.group(2)), _fy_year(m.group(3))
            if y0 and y1 and y1 > y0 and 0 < pct < 200:
                return {'series': {}, 'cagr': {'pct': round(pct, 1), 'from': y0, 'to': y1, 'kind': 'stated'},
                        'line': re.sub(r'\s+', ' ', m.group(0)).strip(' .,;:')[:160]}

    # 2) Two explicit endpoints: "EPS … from X in FYa to Y in FYb".
    m = _EPS_FROM_TO.search(text)
    if m:
        base, y0 = float(m.group(1)), _fy_year(m.group(2))
        end, y1 = float(m.group(3)), _fy_year(m.group(4))
        if y0 and y1 and y1 > y0 and _sane_eps(base) and _sane_eps(end):
            pct = _cagr(base, end, y1 - y0)
            if pct is not None:
                return {'series': {y0: base, y1: end},
                        'cagr': {'pct': pct, 'from': y0, 'to': y1, 'kind': 'derived'},
                        'line': re.sub(r'\s+', ' ', m.group(0)).strip(' .,;:')[:160]}

    # 3) An EPS-anchored run of FY→value pairs. Only the window right after an "EPS" anchor is read, so a
    #    sales or target row cannot be mistaken for it; the run must parse to >=2 consecutive years.
    for anchor in re.finditer(r'\bEPS\b(?:\s*\(?(?:rs|₹|inr)\b[^)]*\)?)?', text, re.I):
        window = text[anchor.end(): anchor.end() + 90]
        # stop the window at the next distinct metric word, so we never cross into another row
        cut = re.search(r'\b(sales|revenue|ebitda|pat|target|tp|book\s*value|bvps|roe|roce|p/?e)\b', window, re.I)
        if cut:
            window = window[:cut.start()]
        pairs = [(_fy_year(fy), float(v)) for fy, v in _FY_VAL.findall(window)]
        pairs = [(y, v) for y, v in pairs if y and _sane_eps(v)]
        series = {}
        for y, v in pairs:
            series.setdefault(y, v)
        years = sorted(series)
        # require >=2 years, all consecutive (FY26,27,28 — not FY26 then FY30), a real span
        if len(years) >= 2 and years[-1] - years[0] == len(years) - 1:
            pct = _cagr(series[years[0]], series[years[-1]], years[-1] - years[0])
            if pct is not None:
                snippet = text[anchor.start(): anchor.end() + 90]
                return {'series': series,
                        'cagr': {'pct': pct, 'from': years[0], 'to': years[-1], 'kind': 'derived'},
                        'line': re.sub(r'\s+', ' ', snippet).strip(' .,;:')[:160]}
    return None


def _first(text, patterns):
    """The first pattern that matches, returned verbatim (collapsed whitespace), else None."""
    for pat in patterns:
        m = pat.search(text)
        if m:
            return re.sub(r'\s+', ' ', m.group(0)).strip(' .,;:')
    return None


def _target_value(text):
    m = _TARGET.search(text)
    if not m:
        return None
    try:
        value = float(_NUM.sub('', m.group(1)))
    except ValueError:
        return None
    return value if value > 0 else None


def figures_from_text(text, read_table=True):
    """The broker's stated figures, read verbatim from the report's text. Every field may be None.

    Returns {revGrowth, eps, target, rating, upsidePct}. `target` is a number (where a target price is
    printed), the rest are the printed strings / a signed percentage. Nothing is derived from another.
    """
    text = text or ''
    rating_match = _RATING.search(text)
    upside = _UPSIDE.search(text)
    eps_fwd = eps_series_from_text(text) if read_table else eps_series_from_text(re.sub(r'[\f\n]', ' ', text))
    return {
        'revGrowth': _first(text, _REV_GROWTH),
        'eps': _first(text, _EPS),
        'target': _target_value(text),
        'rating': rating_match.group(1).upper() if rating_match else None,
        'upsidePct': (float(upside.group(1)) * (-1 if upside.group(2).lower() == 'downside' else 1)) if upside else None,
        # G6 — the forward EPS series + CAGR, where the broker printed one (verbatim / derived); else None.
        # JSON keys must be strings, so the series is emitted with string years.
        'epsSeries': {str(y): v for y, v in eps_fwd['series'].items()} if eps_fwd and eps_fwd['series'] else None,
        'epsCagr': (eps_fwd['cagr'] or None) if eps_fwd else None,
        'epsLine': eps_fwd['line'] if eps_fwd else None,
        'figuresVersion': FIGURES_VERSION,  # schema marker: lets the collector backfill forward EPS on an older read
    }


def _pdf_pages(pdf_bytes, max_pages):
    """(text of the first `max_pages` pages joined by form feeds, total page count), or ('', 0)."""
    try:
        from io import BytesIO
        from pypdf import PdfReader
        reader = PdfReader(BytesIO(pdf_bytes))
        parts = []
        for page in reader.pages[:max_pages]:
            try:
                parts.append(page.extract_text() or '')
            except Exception:
                parts.append('')
        return '\f'.join(parts), len(reader.pages)
    except Exception:
        return '', 0


def pdf_to_text(pdf_bytes, max_pages=6):
    """Extract the text of the first `max_pages` pages of a PDF, or '' when it cannot be read.

    Pages are separated by a form feed (so a table row is never paired with another page's header).
    A scanned PDF (image only) yields little or no text, which is honest: the figures then read None
    rather than being invented. Uses pypdf, a runner-only dependency.
    """
    return _pdf_pages(pdf_bytes, max_pages)[0]


def extract_broker_figures(pdf_bytes):
    """Read a broker PDF's own figures. Returns the figures dict, or an empty-valued one if unreadable.

    A long PDF (more than COMPILATION_PAGES pages) is a multi-company compilation — a daily pack or a
    sector reprint — so its first EPS table belongs to whichever company happens to lead it, not
    necessarily the one the post is about: its table is not read (the sentence patterns still are).

    Every page (up to SECTION_PAGES) is also read for per-company figures — a company's own page and the
    rows of a sector rating table (see company_figures) — so a morning note covering ten companies gives
    each of them its own target and rating, instead of none.
    """
    text, pages = _pdf_pages(pdf_bytes, SECTION_PAGES)
    head = '\f'.join(text.split('\f')[:6])
    figures = figures_from_text(head, read_table=pages <= COMPILATION_PAGES or single_company_initiation(head))
    per = company_figures(text)
    if per['sections']:
        figures['sections'] = per['sections']
    if per['rows']:
        figures['rows'] = per['rows']
    return figures


# --- Client call (10 Dec 2026): one figure set PER COMPANY inside a multi-company PDF -------------------
# A morning note ("Motilal Oswal's Morning India", "Antique Daily", a sector result review) covers several
# companies, and the post names all of them — so the PDF's single figure set cannot be filed under any one
# of them, and every one of those rows stayed blank. Two shapes carry one company's figures, and both are
# read only where the PDF ITSELF ties the figure to the company:
#   1) a company's OWN PAGE: a page whose opening text carries "CMP … TP …" — its heading (the text
#      before the CMP, which names the company) travels with the figures, and the build files them under a
#      report only when that heading names the report's company and no other report of the post;
#   2) a SECTOR RATING TABLE row: "<Company> <rating> <CMP> <TP> <upside %>" (or the rating last) — kept
#      only when the three numbers agree with each other (TP / CMP − 1 is the printed upside, within 1.5
#      points), which a misread column, a market-cap figure or a page number cannot satisfy by accident.
# Nothing is derived: the target, CMP and upside are the printed numbers; a page or row that fails a check
# is dropped, never repaired.
SECTION_PAGES = 60
_PRICE = r'(?:₹|rs\.?\s*|inr\s*)?([\d,]+(?:\.\d+)?)'
_CMP_TP = re.compile(r'\bCMP\b[^\d₹]{0,12}' + _PRICE + r'[\s\S]{0,120}?\b(?:TP|Target(?:\s+price)?)\b[^\d₹]{0,12}' + _PRICE, re.I)
_PAREN_PCT = re.compile(r'^\s*\(?\s*([+-]?\d+(?:\.\d+)?)\s*%\s*\)?')
# A page's rating beside its CMP/TP box, read only where it is plainly the rating: a word printed IN
# CAPITALS ("BUY"), after an explicit "Rating:" / "Reco:" field, straight after the printed upside
# ("(+4%) Neutral"), or standing alone on its line or between "|" ("| Buy |") — the last two only when the
# word starts with a capital. A lower-case verb in a sentence ("We hold EPS estimates") is not a rating,
# and a case-insensitive search alone invented one (Codex review, PR #1683).
_RATING_FIELD = re.compile(r'\b(?:rating|reco(?:mmendation)?)\b\s*[:\-]?\s*(' + _RATING_WORDS + r')\b', re.I)
_RATING_AFTER_UPSIDE = re.compile(r'^[ \t]*\(?\s*[+-]?\d+(?:\.\d+)?\s*%\s*\)?[ \t]*(' + _RATING_WORDS + r')\b', re.I)
_RATING_ALONE = re.compile(r'(?:^|\|)[ \t]*(' + _RATING_WORDS + r')[ \t]*(?=$|\|)', re.I | re.M)


def _page_rating(after):
    after = after or ''
    for pattern, capital in ((_RATING_FIELD, False), (_RATING, False), (_RATING_AFTER_UPSIDE, True), (_RATING_ALONE, True)):
        m = pattern.search(after)
        if m and (not capital or m.group(1)[:1].isupper()):
            return m.group(1).upper()
    return None
_ROW_NUM = r'([\d,]+(?:\.\d+)?)'
_ROW_RATING_FIRST = re.compile(
    r'^\s*([A-Z][A-Za-z0-9&.\'()\- ]{1,60}?)\s+(' + _RATING_WORDS + r')\s+' + _ROW_NUM + r'\s+' + _ROW_NUM +
    r'\s+\(?([+-]?\d+(?:\.\d+)?)\s*%?\)?(?:\s|$)', re.I)
_ROW_RATING_LAST = re.compile(
    r'^\s*([A-Z][A-Za-z0-9&.\'()\- ]{1,60}?)\s+' + _ROW_NUM + r'\s+' + _ROW_NUM +
    r'\s+\(?([+-]?\d+(?:\.\d+)?)\s*%?\)?\s+(' + _RATING_WORDS + r')(?:\s|$)', re.I)


def _num(token):
    try:
        v = float(_NUM.sub('', token or ''))
    except ValueError:
        return None
    return v if v > 0 else None


def _agrees(cmp_, target, upside):
    """The printed upside is TP / CMP − 1 (in %), within 1.5 points."""
    if not cmp_ or not target or upside is None:
        return False
    return abs((target / cmp_ - 1) * 100 - upside) <= 1.5


def _sane_pair(cmp_, target):
    return bool(cmp_ and target) and 0.3 <= target / cmp_ <= 3.0


def company_figures(text):
    """{'sections': [...], 'rows': [...]} — per-company figures read from a (multi-company) PDF's text."""
    pages = (text or '').split('\f')
    sections, rows, seen_rows = [], [], set()
    for page in pages:
        boxes = [m for m in _CMP_TP.finditer(page)]
        # A company's own page carries its CMP/TP box near the top. A page with SEVERAL boxes is several
        # companies' summaries (a morning note): each box keeps the heading just above it, and no growth or
        # EPS sentence is filed under any of them, because nothing on the page says which block a sentence
        # belongs to (Codex review, PR #1683 — a page boundary is not proof of company identity).
        if not boxes or boxes[0].start() > 1500:
            boxes = []
        several = len(boxes) > 1
        prev_end = 0
        for i, m in enumerate(boxes):
            cmp_, target = _num(m.group(1)), _num(m.group(2))
            after = page[m.end(): m.end() + 60]
            if several:
                # The next company's heading and rating can sit within the window: on a shared page a rating
                # counts only on the box's own line, and never past the next box (Codex review, PR #1683).
                stop = boxes[i + 1].start() - m.end() if i + 1 < len(boxes) else len(after)
                after = after[:stop].split('\n', 1)[0]
            pct = _PAREN_PCT.match(after)
            upside = float(pct.group(1)) if pct else None
            if upside is not None and not _agrees(cmp_, target, upside):
                upside = None
                target = None if not _sane_pair(cmp_, target) else target
            if target is not None and not _sane_pair(cmp_, target):
                target = None
            word = _page_rating(after)
            head = re.sub(r'\s+', ' ', page[prev_end:m.start()]).strip()
            head = head[-160:] if several else head[:160]
            prev_end = m.end()
            # Page-local: the words read beside the figures come from this page only. A following page
            # may be another company's (a results note with no CMP/TP box), and nothing on it proves it
            # continues this company — so its growth or EPS words are never filed under this heading.
            body = None if several else page
            if head and (target is not None or word):
                sec = {'head': head, 'target': target, 'upsidePct': upside, 'rating': word,
                       'revGrowth': _first(body, _REV_GROWTH) if body else None,
                       'eps': _first(body, _EPS) if body else None}
                sections.append({k: v for k, v in sec.items() if v is not None})
        for line in page.split('\n'):
            r = _ROW_RATING_FIRST.match(line)
            if r:
                name, word, c, t, u = r.group(1), r.group(2), _num(r.group(3)), _num(r.group(4)), float(r.group(5))
            else:
                r = _ROW_RATING_LAST.match(line)
                if not r:
                    continue
                name, c, t, u, word = r.group(1), _num(r.group(2)), _num(r.group(3)), float(r.group(4)), r.group(5)
            name = re.sub(r'\s+', ' ', name).strip(' .-')
            # Only an IDENTICAL repeat is folded. Two rows for one company that disagree are both kept, so
            # the build sees the disagreement and files neither (scripts/lib/broker-sections.mjs).
            reading = (name.lower(), c, t, u, word.upper())
            if len(name) < 3 or not _agrees(c, t, u) or reading in seen_rows:
                continue
            seen_rows.add(reading)
            rows.append({'name': name, 'rating': word.upper(), 'cmp': c, 'target': t, 'upsidePct': u})
    return {'sections': sections[:24], 'rows': rows[:60]}


# G6: an INITIATING-COVERAGE report is one company however long it runs (a 60-page initiation is common),
# so a long PDF is read for its table when its first page says it initiates coverage AND the pages read
# hold exactly ONE distinct forward-EPS table. A daily pack or sector reprint names several companies'
# tables (two different EPS rows) and stays unread; an initiation whose pages hold two different tables
# is refused too, rather than guessed.
_INITIATION = re.compile(r'initiat\w*\s+coverage', re.I)


def single_company_initiation(text):
    pages = (text or '').split('\f')
    if not pages or not _INITIATION.search(pages[0]):
        return False
    distinct = {tuple(sorted(t['series'].items())) for t in _eps_tables(text)}
    return len(distinct) == 1


# Only a post that is a broker research report AND carries a PDF is worth downloading. The filename or
# the post text names a broker call ("sees 16% UPSIDE in …", an initiation, a rating with a target).
_BROKER_HINT = re.compile(
    r'\bsees\b.{0,40}\b(?:upside|downside)\b|initiat\w+\s+coverage|\bTP\b|\btarget\s*price\b|'
    r'[:|]\s*(?:' + _RATING_WORDS + r')\b', re.I)

# The DEDICATED broker-research channels (A9) post EVERY report as a PDF, and the uncaptioned ones are
# commonly named just "<TICKER>-<date>.pdf" — a real broker report whose filename states no "TP"/"upside",
# so the hint above gated it out and its target/rating/EPS never reached the table. Those channels are a
# reviewed allow-list where every PDF is a report, so there every PDF attachment qualifies; the primary
# mixed channel (researchreportss) still needs a hint, because not every PDF there is a broker report.
_DEDICATED_BROKER_CHANNELS = ('equity_reports', 'equityresearchreportsbymwiz')


def _channel_of(post):
    match = re.search(r'https?://t\.me/([^/]+)/', (post or {}).get('url') or '')
    return match.group(1) if match else ''


def is_broker_document(post):
    """Whether this capture post is a broker report carrying a readable PDF — the gate for a download."""
    if (post or {}).get('mediaType') != 'document':
        return False
    attachments = post.get('attachments') or []
    name = (attachments[0].get('name') if attachments else '') or ''
    if not name.lower().endswith('.pdf'):
        return False
    if _channel_of(post) in _DEDICATED_BROKER_CHANNELS:
        return True  # a reviewed broker-research channel — every PDF is a report, whatever its filename
    return bool(_BROKER_HINT.search(f"{post.get('text') or ''} {name}"))


# A post that names SEVERAL broker calls (a morning note's list of ideas, a sector review's ratings
# table) — the PDFs whose per-company figures version 5 reads. Two or more lines that each read as a call.
_CALL_LINE = re.compile(r'\bwith\s+\d+(?:\.\d+)?\s*%\s+(?:upside|downside)\b', re.I)


def multi_company_post(post):
    lines = [ln for ln in str((post or {}).get('text') or '').split('\n') if ln.strip()]
    return sum(1 for ln in lines if _BROKER_HINT.search(ln) or _CALL_LINE.search(ln)) >= 2
