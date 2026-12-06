#!/usr/bin/env python3
# Peak cancelled bookings (5 Dec 2026, Matthew: "add the court reserve data we just pulled into the numbers that are on the peak app
# numbers"). Reads the newest CourtReserve Cancellations Report export dropped in data/ (CancellationsReport_*.xlsx, exported by hand from
# CourtReserve's Reports) and keeps a dated snapshot in the store for numbers-export.mjs: data/pulls/store/courtreserve-export/
# cancellations.json.gz.
#
# Why an export and not the nightly API pull (checked 5 Dec 2026 against api.courtreserve.com/swagger/docs/organization, GET only): the API's
# reservationreport/listcancelled has the cancel time and type of court bookings but no reason; eventcalendar/eventlist marks an event
# IsCanceled with no cancel time and no reason; eventregistrationreport/listcancelled carries the reason only for events that had someone
# registered. Most low-turnout cancels had nobody registered, so the API can't count them. The export has all of it.
#
# AGGREGATES ONLY: the export names members (Canceled By, Players / Registrants, Created By, Instructors). Nothing of those is kept or
# printed: per row only the cancel time, the start time, member booking or Peak session, low turnout yes/no and people registered yes/no.
# Times are Colorado local as CourtReserve writes them (m/d/yyyy h:mm AM).
#
# Definitions (reports/cancellations-breakdown-2026-12-05.md):
#   member booking = Type in MEMBER below; everything else = one of Peak's own sessions
#   low turnout    = Canceled Reason matches /low|no particip|not producing|participation/i
#
#   python3 -I cr-cancels-import.py            import the newest export if it isn't in the store already (prints counts only)
#   python3 -I cr-cancels-import.py --force    import it again
import sys, os, re, glob, gzip, json
from datetime import datetime

TOOLS = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(TOOLS, '..', 'data'))
OUT = os.path.join(DATA, 'pulls', 'store', 'courtreserve-export', 'cancellations.json.gz')
MEMBER = {'4 Players', '2 Players', 'Full Court Solo Play Only', 'Private Lesson', 'Member Hold', 'Private (NO NOT USE)'}
LOW = re.compile(r'low|no particip|not producing|participation', re.I)
COLS = {'on': 'Canceled On', 'reason': 'Canceled Reason', 'type': 'Type', 'start': 'Start Date / Time', 'people': 'Players / Registrants'}


def when(v):
    """'2/23/2026 11:33 AM' (or a datetime cell) -> '2026-02-23T11:33'; '' if unreadable"""
    if isinstance(v, datetime): return v.strftime('%Y-%m-%dT%H:%M')
    s = str(v or '').strip()
    for f in ('%m/%d/%Y %I:%M %p', '%m/%d/%Y %I:%M:%S %p', '%m/%d/%Y %H:%M', '%m/%d/%Y'):
        try: return datetime.strptime(s, f).strftime('%Y-%m-%dT%H:%M')
        except ValueError: pass
    return ''


def exported(path):
    """CancellationsReport_2026-12-04_11-02-PM.xlsx -> ('2026-12-04', '2026-12-04T23:02'); sorts by the file name's own time"""
    m = re.search(r'(\d{4}-\d\d-\d\d)_(\d{1,2})-(\d\d)-(AM|PM)', os.path.basename(path))
    if not m: return ('', '')
    h = int(m.group(2)) % 12 + (12 if m.group(4) == 'PM' else 0)
    return (m.group(1), f'{m.group(1)}T{h:02d}:{m.group(3)}')


def main():
    force = '--force' in sys.argv
    files = [f for f in glob.glob(os.path.join(DATA, 'CancellationsReport_*.xlsx')) if exported(f)[0]]
    if not files: print('cr-cancels-import: no CancellationsReport_*.xlsx in data/, nothing to do'); return 0
    newest = max(files, key=lambda f: exported(f)[1])
    day, at = exported(newest)
    if os.path.exists(OUT) and not force:
        try:
            with gzip.open(OUT, 'rt', encoding='utf8') as fh: have = json.load(fh)
            if have.get('file') == os.path.basename(newest): print(f'cr-cancels-import: {os.path.basename(newest)} already in the store ({len(have["rows"])} rows), nothing to do'); return 0
        except Exception: pass
    import openpyxl
    wb = openpyxl.load_workbook(newest, read_only=True, data_only=True)
    it = wb.worksheets[0].iter_rows(values_only=True)
    head = [str(h or '').strip() for h in next(it)]
    miss = [c for c in COLS.values() if c not in head]
    if miss: print('cr-cancels-import: refused, the export has no column ' + ', '.join(miss), file=sys.stderr); return 1
    ix = {k: head.index(c) for k, c in COLS.items()}
    rows, skipped = [], 0
    for r in it:
        if r is None or all(x is None for x in r): continue
        on, start = when(r[ix['on']]), when(r[ix['start']])
        if not on or not start: skipped += 1; continue
        t = str(r[ix['type']] or '').strip()
        rows.append({'c': on, 's': start, 'm': 1 if t in MEMBER else 0, 'low': 1 if LOW.search(str(r[ix['reason']] or '')) else 0,
                     'reg': 1 if str(r[ix['people']] or '').strip() else 0})
    rows.sort(key=lambda x: x['c'])
    snap = {'source': 'CourtReserve Cancellations Report (export)', 'file': os.path.basename(newest), 'exported': at, 'asOf': day,
            'from': rows[0]['c'][:10] if rows else '', 'rows': rows}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with gzip.open(OUT + '.tmp', 'wt', encoding='utf8') as fh: json.dump(snap, fh, separators=(',', ':'))
    os.replace(OUT + '.tmp', OUT)
    print(f'cr-cancels-import: {os.path.basename(newest)}: {len(rows)} rows kept ({sum(x["m"] for x in rows)} member bookings, '
          f'{sum(1 - x["m"] for x in rows)} Peak sessions), {skipped} unreadable; cancels {snap["from"]} to {rows[-1]["c"][:10] if rows else "-"}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
