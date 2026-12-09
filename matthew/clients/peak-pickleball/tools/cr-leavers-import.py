#!/usr/bin/env python3
# Peak members who left (9 Dec 2026, Matthew: "Add those metrics to our peak numbers app"). Reads the newest CourtReserve membership report
# dropped in data/from-tyler-*/ (MembersReport_*.xlsx: Reports > Membership, "Membership Cancelled From / To") and keeps one anonymous row per
# paid-plan leaver in data/pulls/store/courtreserve-export/leavers.json.gz for numbers-export.mjs. Method: ../cancellation-reasons-2026-12-09.md.
#
# AGGREGATES ONLY: the report names members, emails and phones. None of that is read into the store: per row only m = month the cancellation
# was entered (YYYY-MM), p = the plan's name, d = days on that plan (start date to cancelled date), g = the reason group. No ids either.
#
# Who counts as a leaver (the doc's Step 1): Status Cancelled, a paid recurring plan (Monthly or Annually, amount above $0, not Drop In, free,
# employee, corporate or sponsor), and a reason that is NOT staff housekeeping (admin changed / pre-purchased by an admin / test / duplicate /
# complimentary / free / expired), NOT "canceled by admin" or "Auto Cancel" with nothing else, NOT a plan switch (member updated membership,
# upgrade, family plan), NOT blank. The reason is staff free text, grouped by keyword, so the groups are approximate.
#   python3 -I cr-leavers-import.py [--force]
import sys, os, re, glob, gzip, json
from datetime import datetime
import openpyxl

TOOLS = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(TOOLS, '..', 'data'))
OUT = os.path.join(DATA, 'pulls', 'store', 'courtreserve-export', 'leavers.json.gz')
HOUSE = re.compile(r'admin changed|pre-?purchased|\btest\b|duplicate|complimentary|\bfree\b|expire|comp\b', re.I)
ADMIN = re.compile(r'^(canceled|cancelled) by admin\.?$|^auto[ -]?cancel\.?$', re.I)
SWITCH = re.compile(r'(going|goin|changing|down|up|switch\w*) (to |down to )?(peak )?(unlimited|play|senior|starter|flex|platinum)|wants peak|updated membership|^upgrad|upgrade to|family plan|changed (his|her|their)? ?plan|switch|changed membership|combine', re.I)
NOTPAID = re.compile(r'drop in|free|employee|corporate|sponsor|medallion|staff|comp', re.I)
GROUPS = [  # first match wins; (key, pattern)
    ('charged', r'charged|billed after|never (cancel|set up|entered)|didn.?t cancel|should have been cancel|not cancel|refund'),
    ('billing', r'payment|declin|non-?pay|unpaid|insufficient|nsf|expired card|card (on file )?(failed|expired)|billing'),
    ('moved', r'\bmov(ing|ed|e)\b|relocat|out of (state|area)|left (the )?(area|state)'),
    ('price', r'\bcost|price|expens|afford|too much|\$'),
    ('travel', r'travel|out of town|vacation|snowbird|trip|\baway\b|for a month|summer|for the winter|winter|gone for|abroad|deploy'),
    ('injury', r'injur|surg|health|medical|\bknee|\bhip\b|shoulder|ankle|rehab|pregnan|cancer|\bsick|hurt|tore |minisc|hamstring|\bsprain|\bbroke'),
    ('busy', r'busy|\bwork\b|schedul|\btime\b|personal|family|school|job|too many'),
    ('notusing', r'not (using|playing|enough|going to play)|not as (often|interested)|as often|come in|lack of usage|play here|haven.?t been|hadn.?t been|only played|can.?t make it|cant make it|non[- ]?use|don.?t (use|play)|isn.?t using|rarely|barely|drop[- ]?in|downgrad|cheaper|flex|pay as you go|per visit'),
    ('elsewhere', r'springs|elsewhere|too far|far away|other (pickleball|club|place|gym)|outdoor|\bhoa\b|closer|another|different (club|facility)|dislike|rules|ownership|sign-?in|open play'),
    ('noreason', r'call|email|phone|text|request|walk|^na\.?$|^n/a|cancel|per |front desk|asked'),
]
GROUPS = [(k, re.compile(p, re.I)) for k, p in GROUPS]

def day(s):
    s = (s or '').strip()
    return datetime.strptime(s, '%m/%d/%Y') if s else None

def newest():
    fs = sorted(glob.glob(os.path.join(DATA, '**', 'MembersReport_*.xlsx'), recursive=True), key=os.path.getmtime)
    return fs[-1] if fs else None

def group(reason):
    for k, p in GROUPS:
        if p.search(reason): return k
    return 'other'

def main():
    src = newest()
    if not src: print('leavers: no MembersReport_*.xlsx in data/'); return 0
    if os.path.exists(OUT) and '--force' not in sys.argv and os.path.getmtime(OUT) > os.path.getmtime(src): print('leavers: store is current'); return 0
    ws = openpyxl.load_workbook(src, read_only=True).active
    it = ws.iter_rows(values_only=True); head = [str(h or '').strip() for h in next(it)]
    ix = {h: i for i, h in enumerate(head)}
    need = ['Membership Name', 'Start Date', 'Frequency', 'Amount', 'Status', 'Cancelled Date', 'Cancellation Reason']
    if any(n not in ix for n in need): print('leavers: columns not as expected'); return 1
    rows, seen, skipped = [], 0, {'notcancelled': 0, 'house': 0, 'admin': 0, 'switch': 0, 'blank': 0, 'notpaid': 0}
    last = ''
    for r in it:
        g = lambda k: r[ix[k]]
        if str(g('Status') or '').strip() != 'Cancelled': skipped['notcancelled'] += 1; continue
        seen += 1
        reason = str(g('Cancellation Reason') or '').strip()
        cd = day(str(g('Cancelled Date') or ''))
        if cd and cd.strftime('%Y-%m-%d') > last: last = cd.strftime('%Y-%m-%d')
        if not reason: skipped['blank'] += 1; continue
        if HOUSE.search(reason): skipped['house'] += 1; continue
        if ADMIN.match(reason): skipped['admin'] += 1; continue
        if SWITCH.search(reason): skipped['switch'] += 1; continue
        name = str(g('Membership Name') or '').strip()
        try: amt = float(str(g('Amount') or '0').replace(',', ''))
        except ValueError: amt = 0
        if str(g('Frequency') or '').strip() not in ('Monthly', 'Annually') or amt <= 0 or NOTPAID.search(name) or not cd: skipped['notpaid'] += 1; continue
        sd = day(str(g('Start Date') or ''))
        rows.append({'m': cd.strftime('%Y-%m'), 'p': name, 'd': max(0, (cd - sd).days) if sd else None, 'g': group(reason)})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    snap = {'exported': datetime.fromtimestamp(os.path.getmtime(src)).strftime('%Y-%m-%d'), 'file': os.path.basename(src), 'lastCancel': last, 'cancelledRows': seen, 'skipped': skipped, 'rows': rows}
    with gzip.open(OUT + '.tmp', 'wt', encoding='utf-8') as f: json.dump(snap, f)
    os.replace(OUT + '.tmp', OUT)
    print('leavers ok: %d cancelled rows -> %d paid-plan leavers; left out %s' % (seen, len(rows), skipped))
    return 0
sys.exit(main())
