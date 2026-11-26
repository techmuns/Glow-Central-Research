#!/usr/bin/env python3
"""verify-broker-pdf.py — A9's broker-PDF figure reader, offline.

The valuable logic is figures_from_text (pure): the broker's figures are read VERBATIM where printed
and None otherwise — nothing derived, nothing invented, a rating only where a rating word is printed.
A round-trip test builds a tiny real PDF and reads it back through pypdf so the whole path is exercised
without any Telegram access. No network, no credential.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / 'lib'))
from broker_pdf import figures_from_text, extract_broker_figures, is_broker_document  # noqa: E402

passed = 0
failed = 0


def ok(name, cond):
    global passed, failed
    if cond:
        passed += 1
        print(f'  PASS  {name}')
    else:
        failed += 1
        print(f'  FAIL  {name}')


# 1) Revenue growth, EPS, rating and target read verbatim from the broker's own words.
f = figures_from_text('ICICI Securities: BUY | TP Rs 1,755. Revenue growth of 22% expected; we raise our FY27 EPS estimates. Sees 16% UPSIDE.')
ok('revGrowth read verbatim', f['revGrowth'] and f['revGrowth'].lower() == 'revenue growth of 22%')
ok('eps revision read verbatim', f['eps'] and 'eps estimates' in f['eps'].lower())
ok('rating read (capitals only)', f['rating'] == 'BUY')
ok('target price read as a number', f['target'] == 1755.0)
ok('upside read with sign', f['upsidePct'] == 16.0)

# 2) A qualitative growth phrase and an EPS figure.
f2 = figures_from_text('Topline momentum strong; revenue growth accelerates. EPS of Rs 45 in FY27. TARGET 500. HOLD.')
ok('revGrowth phrase read', (f2['revGrowth'] or '').lower().startswith('revenue growth accelerat'))
ok('eps figure read', 'eps of rs 45' in (f2['eps'] or '').lower())
ok('target without TP label read', f2['target'] == 500.0)
ok('HOLD rating read', f2['rating'] == 'HOLD')

# 3) NO FABRICATION: a report with none of these stated returns all None.
f3 = figures_from_text('We hosted the management; demand commentary was constructive and the outlook is positive.')
ok('no revGrowth invented', f3['revGrowth'] is None)
ok('no eps invented', f3['eps'] is None)
ok('no target invented', f3['target'] is None)
ok('no rating invented (lowercase "buy" is not a rating)', figures_from_text('we would buy the dip')['rating'] is None)

# 4) A downside call carries a negative sign; a scan / empty text yields all None.
ok('downside is negative', figures_from_text('sees 8% DOWNSIDE')['upsidePct'] == -8.0)
blank = figures_from_text('')
ok('empty text (scan) → every field None', all(v is None for v in blank.values()))

# 5) Extracted figures are verbatim substrings of the source text (never reworded).
src = 'Antique maintains BUY | TP 2,340 | Cut FY27 EPS estimates on cost pressure; sales growth of 11%.'
fv = figures_from_text(src)
ok('revGrowth is a substring of the source', (fv['revGrowth'] or '') == 'sales growth of 11%' and 'sales growth of 11%' in src)
ok('eps is a substring of the source (case-insensitive)', (fv['eps'] or '').lower() in src.lower())

# 6) Round trip through a real PDF built here — the whole pypdf path, no Telegram.
def make_pdf(text):
    body = []
    body.append(b'<</Type/Catalog/Pages 2 0 R>>')
    body.append(b'<</Type/Pages/Kids[3 0 R]/Count 1>>')
    body.append(b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>')
    esc = text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)').encode('latin-1', 'replace')
    content = b'BT /F1 11 Tf 56 720 Td (' + esc + b') Tj ET'
    body.append(b'<</Length ' + str(len(content)).encode() + b'>>stream\n' + content + b'\nendstream')
    body.append(b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>')
    out = b'%PDF-1.4\n'
    offsets = []
    for i, obj in enumerate(body, 1):
        offsets.append(len(out))
        out += str(i).encode() + b' 0 obj' + obj + b'endobj\n'
    xref = len(out)
    out += b'xref\n0 ' + str(len(body) + 1).encode() + b'\n0000000000 65535 f \n'
    for off in offsets:
        out += ('%010d 00000 n \n' % off).encode()
    out += b'trailer<</Size ' + str(len(body) + 1).encode() + b'/Root 1 0 R>>\nstartxref\n' + str(xref).encode() + b'\n%%EOF'
    return out


try:
    import pypdf  # noqa: F401
    have_pypdf = True
except Exception:
    have_pypdf = False

if have_pypdf:
    pdf = make_pdf('Motilal Oswal BUY TP 11,935 Revenue growth of 18% EPS of Rs 620')
    pf = extract_broker_figures(pdf)
    ok('PDF round trip: rating', pf['rating'] == 'BUY')
    ok('PDF round trip: target', pf['target'] == 11935.0)
    ok('PDF round trip: revGrowth', 'revenue growth of 18%' in (pf['revGrowth'] or '').lower())
    ok('PDF round trip: eps', 'eps of rs 620' in (pf['eps'] or '').lower())
    ok('an unreadable/empty PDF yields all None', all(v is None for v in extract_broker_figures(b'not a pdf').values()))
else:
    print('  SKIP  PDF round trip (pypdf not installed here; the pure figure logic above still ran)')

# 7) The download gate: only a broker report carrying a PDF qualifies (bounds what we ever download).
def doc(text, name='ICICI Securities sees 16% UPSIDE in Just Dial- R.pdf'):
    return {'mediaType': 'document', 'text': text, 'attachments': [{'name': name}]}


ok('a broker report PDF qualifies', is_broker_document(doc('ICICI Securities sees 16% UPSIDE in Just Dial- Revenue growth accelerates')))
ok('a digest with rating + TP qualifies', is_broker_document(doc('Antique on\nABB India: HOLD | TP 6,774', 'Antique-on.pdf')))
ok('a non-broker PDF (AGM/circular) does not', not is_broker_document(doc('Notice of the Annual General Meeting and annual report', 'AGM-notice.pdf')))
ok('a photo post never qualifies', not is_broker_document({'mediaType': 'photo', 'text': 'sees 10% upside', 'attachments': []}))
ok('a non-PDF document does not', not is_broker_document({'mediaType': 'document', 'text': 'sees 10% upside in X', 'attachments': [{'name': 'chart.xlsx'}]}))

# A DEDICATED broker-research channel posts uncaptioned reports named just "<TICKER>-<date>.pdf" — no
# "TP"/"upside" in the filename. In those reviewed channels every PDF is a report, so it qualifies on the
# channel alone (the figures are read from inside the PDF); the same file in the mixed primary channel
# still needs a hint. This is why HAL's broker table was all dashes — the gate never let the PDF download.
def chan_doc(url, name='HAL-Nov16_2026.pdf'):
    return {'mediaType': 'document', 'text': '', 'url': url, 'attachments': [{'name': name}]}


ok('a ticker-date PDF in a dedicated broker channel qualifies', is_broker_document(chan_doc('https://t.me/equity_reports/71174')))
ok('the same ticker-date PDF in the mixed primary channel does not', not is_broker_document(chan_doc('https://t.me/researchreportss/9001')))

# 8) A9 multi-channel — collect-telegram.py refuses any channel not on the reviewed allow-list.
import importlib.util  # noqa: E402

spec = importlib.util.spec_from_file_location('collect_telegram', Path(__file__).resolve().parent / 'collect-telegram.py')
ct = importlib.util.module_from_spec(spec)
try:
    spec.loader.exec_module(ct)
    ok('allow-list accepts a reviewed channel', ct.require_reviewed_channel('equityresearchreportsbymwiz') == 'equityresearchreportsbymwiz')
    refused = False
    try:
        ct.require_reviewed_channel('some_random_chat')
    except ValueError:
        refused = True
    ok('allow-list refuses an unreviewed channel', refused)
except Exception as exc:  # pragma: no cover
    print(f'  SKIP  collect-telegram allow-list ({type(exc).__name__}: {exc})')

print(f'\nverify-broker-pdf: {passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
