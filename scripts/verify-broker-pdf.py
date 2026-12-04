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
# Every DATA field is None on empty text; figuresVersion is a schema marker, not read-off data.
def data_vals(d):
    return [v for k, v in d.items() if k != 'figuresVersion']


blank = figures_from_text('')
ok('empty text (scan) → every field None', all(v is None for v in data_vals(blank)))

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
    ok('an unreadable/empty PDF yields all None', all(v is None for v in data_vals(extract_broker_figures(b'not a pdf'))))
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

# 9) G6 — the broker's FORWARD EPS: a series + CAGR, read verbatim, with no fabrication on garbled text.
from broker_pdf import eps_series_from_text  # noqa: E402

# A CAGR the broker PRINTED is reproduced, not recomputed, with its own year span.
s = eps_series_from_text('We see a strong runway. EPS CAGR of 24% over FY26-28E drives the re-rating.')
ok('stated EPS CAGR read verbatim', s and s['cagr']['pct'] == 24.0 and s['cagr']['kind'] == 'stated')
ok('stated CAGR carries its FY span', s and s['cagr']['from'] == 2026 and s['cagr']['to'] == 2028)
s2 = eps_series_from_text('A ~22.5% EPS CAGR over FY26-FY29 underpins our Buy.')
ok('stated CAGR, other word order + FY-FY span', s2 and s2['cagr']['pct'] == 22.5 and s2['cagr']['to'] == 2029)

# Two explicit endpoints -> CAGR DERIVED and marked derived.
s3 = eps_series_from_text('EPS rises from Rs 17.6 in FY26 to Rs 25.9 in FY28 on margin gains.')
ok('from/to endpoints parsed', s3 and s3['series'].get(2026) == 17.6 and s3['series'].get(2028) == 25.9)
ok('derived CAGR from endpoints (~21.3%)', s3 and s3['cagr']['kind'] == 'derived' and abs(s3['cagr']['pct'] - 21.3) < 0.2)

# An EPS-anchored run of FY->value pairs -> consecutive years, derived CAGR.
s4 = eps_series_from_text('Estimates | EPS (Rs): FY26E 17.6 FY27E 21.2 FY28E 25.9 | We reiterate BUY.')
ok('FY->value run parsed to 3 years', s4 and sorted(s4['series']) == [2026, 2027, 2028])
ok('run CAGR derived from base to end', s4 and s4['cagr']['from'] == 2026 and s4['cagr']['to'] == 2028 and s4['cagr']['kind'] == 'derived')
ok('run CAGR value ~21.3%', s4 and abs(s4['cagr']['pct'] - 21.3) < 0.3)

# NO FABRICATION — the dangerous cases must yield nothing rather than a wrong CAGR.
ok('a lone EPS point gives no series/CAGR', eps_series_from_text('FY27E EPS of Rs 21.2. BUY.') is None)
ok('non-consecutive FY labels are refused (FY26 then FY30)',
   eps_series_from_text('EPS FY26E 17.6 FY30E 40.0') is None)
ok('a SALES row right after a lone EPS is not read as an EPS series',
   eps_series_from_text('EPS of Rs 17.6. Sales FY26 1200 FY27 1500 FY28 1800.') is None)
sales_near = eps_series_from_text('TP Rs 500. Revenue FY26E 1200 FY27E 1500 FY28E 1800. BUY.')
ok('a revenue-only table (no EPS anchor) gives no EPS series', sales_near is None)
ok('empty / scanned text gives None', eps_series_from_text('') is None and eps_series_from_text('Constructive view, no numbers.') is None)
# The window stops at the next metric word, so a target right after EPS cannot pollute the run.
ok('window stops at the next metric (target after EPS)',
   (lambda r: r is None or 2500 not in [int(v) for v in r['series'].values()])(
       eps_series_from_text('EPS FY26E 17.6 FY27E 21.2 target Rs 2500 over FY28')))

# figures_from_text surfaces the new fields with string year keys (JSON-safe) and a schema marker.
ff = figures_from_text('BUY | TP 1,055. EPS CAGR of 24% over FY26-28E.')
ok('figures_from_text carries epsCagr', ff.get('epsCagr') and ff['epsCagr']['pct'] == 24.0)
ok('figures_from_text carries figuresVersion marker', ff.get('figuresVersion') == 2)
ok('a report with no forward EPS carries epsCagr None', figures_from_text('BUY | TP 500. Good quarter.').get('epsCagr') is None)

print(f'\nverify-broker-pdf: {passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
