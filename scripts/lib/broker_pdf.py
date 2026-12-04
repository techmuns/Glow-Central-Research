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


def eps_series_from_text(text):
    """The broker's forward EPS, read verbatim. Returns {series, cagr, line} or None.

    `series` is a {year: value} map of FY-labelled EPS estimates the PDF printed; `cagr` is
    {pct, from, to, kind} where kind is 'stated' (the broker printed the CAGR) or 'derived' (compounded
    from `series`); `line` is the short verbatim snippet it was read from. None where nothing safe parses.
    """
    text = re.sub(r'\s+', ' ', text or '')
    if not text:
        return None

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


def figures_from_text(text):
    """The broker's stated figures, read verbatim from the report's text. Every field may be None.

    Returns {revGrowth, eps, target, rating, upsidePct}. `target` is a number (where a target price is
    printed), the rest are the printed strings / a signed percentage. Nothing is derived from another.
    """
    text = text or ''
    rating_match = _RATING.search(text)
    upside = _UPSIDE.search(text)
    eps_fwd = eps_series_from_text(text)
    return {
        'revGrowth': _first(text, _REV_GROWTH),
        'eps': _first(text, _EPS),
        'target': _target_value(text),
        'rating': rating_match.group(1).upper() if rating_match else None,
        'upsidePct': (float(upside.group(1)) * (-1 if upside.group(2).lower() == 'downside' else 1)) if upside else None,
        # G6 — the forward EPS series + CAGR, where the broker printed one (verbatim / derived); else None.
        # JSON keys must be strings, so the series is emitted with string years.
        'epsSeries': {str(y): v for y, v in eps_fwd['series'].items()} if eps_fwd and eps_fwd['series'] else None,
        'epsCagr': eps_fwd['cagr'] if eps_fwd else None,
        'epsLine': eps_fwd['line'] if eps_fwd else None,
        'figuresVersion': 2,  # schema marker: lets the collector backfill forward EPS on an older read
    }


def pdf_to_text(pdf_bytes, max_pages=6):
    """Extract the text of the first `max_pages` pages of a PDF, or '' when it cannot be read.

    A scanned PDF (image only) yields little or no text, which is honest: the figures then read None
    rather than being invented. Uses pypdf, a runner-only dependency.
    """
    try:
        from io import BytesIO
        from pypdf import PdfReader
        reader = PdfReader(BytesIO(pdf_bytes))
        parts = []
        for page in reader.pages[:max_pages]:
            try:
                parts.append(page.extract_text() or '')
            except Exception:
                continue
        return '\n'.join(parts)
    except Exception:
        return ''


def extract_broker_figures(pdf_bytes):
    """Read a broker PDF's own figures. Returns the figures dict, or an empty-valued one if unreadable."""
    return figures_from_text(pdf_to_text(pdf_bytes))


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
