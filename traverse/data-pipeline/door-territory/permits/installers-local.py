# Solar installer names from the records-request files (2026-11-30, solarexit), for fetch-installers.mjs thornton / parker.
# Prints one JSON line per solar permit: [permit number, contractor field as written]. Nothing is written to disk here: the company
# filter (installer-name.mjs) runs in fetch-installers.mjs before anything is saved, so a person's name never lands in a file.
#   Thornton  Building Permit Report (raw/thornton/*.xlsx): "Contractor Name" on the solar rows convert-thornton.py keeps. The owner
#             columns are never read.
#   Parker    the monthly "All Permits Issued" reports that came as Excel (raw/parker/full/<year>/<month>/*.xlsx, July-September 2026):
#             "APPLICANT NAME" on the solar rows. The PDF months (2023 to mid 2026) are not read: that needs pdfplumber, which this
#             machine does not have, and the applicant column there is read from word positions.
#   python3 -I installers-local.py thornton|parker
import json, os, re, sys, glob, openpyxl

HERE = os.path.join(os.environ['TRAVERSE_MAIN'], 'traverse', 'data-pipeline', 'door-territory', 'permits') if os.environ.get('TRAVERSE_MAIN') else os.path.dirname(os.path.abspath(__file__))
which = sys.argv[1] if len(sys.argv) > 1 else ''

if which == 'thornton':
    src = sorted(glob.glob(os.path.join(HERE, 'raw', 'thornton', '*.xlsx')))[-1]
    rows = openpyxl.load_workbook(src, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
    for r in rows:
        if r and sum(1 for x in r if x not in (None, '')) >= 3:
            hdr = [str(x).strip() if x is not None else '' for x in r]; break
    col = lambda part: next(i for i, h in enumerate(hdr) if part.lower() in h.lower())
    i_type, i_work, i_num, i_co = col('Type Of Construction'), col('Work Type'), col('permitnumber'), col('Contractor Name')
    for r in rows:
        t = str(r[i_type] or '').strip(); w = str(r[i_work] or '').strip().lower()
        if not (t == 'Electrical PV Solar' or w.startswith('solar photovoltaic')): continue   # the same test as convert-thornton.py
        if r[i_num] is None: continue
        print(json.dumps([str(r[i_num]), str(r[i_co] or '')]))
elif which == 'parker':
    for f in sorted(glob.glob(os.path.join(HERE, 'raw', 'parker', 'full', '*', '*', '*.xlsx'))):
        if not re.search(r'all\s+per?n?mits', os.path.basename(f), re.I): continue
        it = openpyxl.load_workbook(f, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
        hdr = None
        for r in it:
            if r and 'PERMIT NUMBER' in [str(x).strip().upper() for x in r if x]: hdr = [str(x or '').strip().upper() for x in r]; break
        if not hdr or 'APPLICANT NAME' not in hdr: continue
        c = {h: i for i, h in enumerate(hdr)}
        for r in it:
            sub = re.sub(r'\s+', '', str(r[c['PERMIT SUBTYPE']] or '').upper())
            if 'SOLAR' not in sub or not r[c['PERMIT NUMBER']]: continue
            print(json.dumps([re.sub(r'\s+', '', str(r[c['PERMIT NUMBER']])), str(r[c['APPLICANT NAME']] or '')]))
else:
    sys.exit('usage: installers-local.py thornton|parker')
