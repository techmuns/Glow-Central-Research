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
    return {
        'revGrowth': _first(text, _REV_GROWTH),
        'eps': _first(text, _EPS),
        'target': _target_value(text),
        'rating': rating_match.group(1).upper() if rating_match else None,
        'upsidePct': (float(upside.group(1)) * (-1 if upside.group(2).lower() == 'downside' else 1)) if upside else None,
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
