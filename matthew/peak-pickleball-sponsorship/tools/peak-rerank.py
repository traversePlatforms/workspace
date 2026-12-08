#!/usr/bin/env python3
"""Peak Sponsor Desk: rate the leads from what has happened so far, and re-rank To contact (8 Dec 2026, Matthew: "reference everyone
we've contacted that has responded, reference the ones that haven't responded. Weigh responses to calls more than responses to emails.
And let's rerank what we currently have.").

Re-runnable as results come in:
    python3 tools/peak-rerank.py                 # pull a copy of the desk data, print the review numbers and the new order (changes nothing)
    python3 tools/peak-rerank.py --apply         # also write the new order to the server: hot-rank.json (+ rerank.json, the detail)

What it reads (a copy, pulled over sg.sh; the live files are never opened for writing except with --apply):
    peak-desk-data/desk.sqlite        company, tour, proposal (sponsor + expo worlds)
    peak-mail-data/events.log         the Outbox: replies with org = card id
    hot-leads-ranked-2026-12-07.json  (repo) the 7 Dec 0-100 scores for the Local advertisers

What --apply writes (peak-desk-data/):
    hot-rank.json                     id => rank for EVERY company in sponsor To contact (unowned, stage new, not Peak's own renewals).
                                      The Outbox Hot leads list reads it (mail/public/lib.php: ads cards, best first).
    hot-rank.json.before-rerank-<day> the file as it was, once (never overwritten)
    rerank.json                       {at, weights, rows: [{id, rank, score, old, parts}]}: the detail behind each rank
It never changes an owner, a stage, a card, a list, a schedule or a queue, and never sends anything.

The scoring (points, 0-100ish; every part is printed per company in rerank.json):
    outcome value of a contacted company: signed 10 > proposal 6 > tour 4 > call answered/called back 2 > email reply 1 > nothing 0
        (auto-replies, out-of-office, bounces and replies to tour confirmations are not replies)
    score = base (the list's own research score, put on one 0-100 scale)
          + sector nudge   (outcome value of contacted companies in the same sector vs all, shrunk toward the average; at most +-8)
          + distance nudge (same, by distance band; at most +-5)
          + reach nudge    (a phone number: +6, since a call answer is worth twice an email reply and calls get answered far more;
                            email only: 0; neither: -6)
          + contacted-no-response (the same company, matched by phone, website or name, was already tried with no answer: -15;
                            it stays on the list)
    Shrinkage: a group's average counts as if it had SHRINK (8) extra average companies, so a group of 3 barely moves anything.
"""
import argparse, collections, datetime, json, math, os, re, sqlite3, subprocess, sys, tarfile, tempfile, io

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SG = ['bash', os.path.expanduser('~/jarvis/bin/sg.sh'), 'trav']
SITE = '~/www/traverseplatforms.com'
VALUE = {'signed': 10, 'proposal': 6, 'tour': 4, 'call': 2, 'email': 1, 'none': 0}
SHRINK = 8
POINTS_PER_VALUE = 10   # a group whose shrunk average is 1 value point above the rest gets +10 (then capped)
CAP_SECTOR, CAP_DIST, PHONE_PTS, NO_REACH_PTS, TRIED_PTS = 8, 5, 6, -6, -15
TEST = re.compile(r'\btest\b|^matt house$', re.I)

# ---------------------------------------------------------------- sectors: the desk's many "kind" words folded into a few groups
SECTORS = [
    ('Health and wellness', r'dent|chiro|physical therap|rehab|massage|clinic|doctor|medical|eye care|optom|dermat|hormone|pelvic|health|'
                            r'podiat|med spa|imaging|radiolog|hospital|ob/gyn|wellness|nutrition|supplement|smoothie|pharm|vet'),
    ('Fitness and sport', r'fitness|gym|yoga|pilates|sport|bike|outdoor|climb|dance|martial|boxing|golf|athlet|training|raceway|hockey'),
    ('Food and drink', r'restaurant|brew|coffee|cafe|café|cater|bar\b|pizza|burger|grill|distill|winery|cidery|food|bakery|beverage'),
    ('Beauty and personal care', r'salon|hair|barber|spa\b|nail|beauty|lash|esthetic'),
    ('Home and building', r'roof|construct|build|plumb|hvac|heating|electric|floor|window|kitchen|landscap|home|carpet|contractor|pest|'
                          r'excavat|glass|garden|fire protection|furniture|developer|surveying|architect|engineering'),
    ('Auto', r'car dealer|auto|motor|subaru|toyota|ford|mazda|powersport|rv dealer|towing|tint|trailer|golf cart'),
    ('Money, law, insurance, property', r'bank|credit union|insurance|financ|law|legal|attorney|title|realt|real estate|state farm|'
                                        r'appraisal|mortgage|invest'),
    ('Retail', r'retail|store|shop|jewel|gift|puzzle|game|bridal|candle|grocery|pet'),
]
STRONG_NAME = r'plumb|heating|roofing|motors|brewing|brewery|dental|dentist|chiropract|law\b|insurance|realty|physical therapy'
def sector(kind, name=''):
    k = (kind or '').lower(); n = (name or '').lower()
    if re.search(STRONG_NAME, n): k = n          # a name that says the trade outright beats a kind typed loosely (Olsen Plumbing was "medical")
    for s, rx in SECTORS:
        if re.search(rx, k): return s
    for s, rx in SECTORS:
        if re.search(rx, n): return s
    return 'Other or unknown'

def dist_band(m):
    if m is None: return 'distance unknown'
    return 'under 3 mi' if m < 3 else '3 to 6 mi' if m < 6 else '6 to 10 mi' if m < 10 else '10 mi or more'

# ---------------------------------------------------------------- the copy
def pull(dst):
    cmd = ("cd %s && sqlite3 peak-desk-data/desk.sqlite \".backup /tmp/rr-desk-$$.sqlite\" && "
           "tar czf - -C /tmp rr-desk-$$.sqlite -C %s peak-desk-data/hot-rank.json peak-mail-data/events.log; rm -f /tmp/rr-desk-$$.sqlite") % (SITE, SITE)
    raw = subprocess.run(SG + [cmd], check=True, capture_output=True).stdout
    with tarfile.open(fileobj=io.BytesIO(raw)) as t:
        for m in t.getmembers():
            name = 'desk.sqlite' if m.name.endswith('.sqlite') else os.path.basename(m.name)
            m.name = name; t.extract(m, dst)

def clean_site(s):
    s = (s or '').lower(); s = re.sub(r'^https?://(www\.)?', '', s); return s.split('/')[0]
def digits(p): d = re.sub(r'\D', '', p or ''); return d[-10:] if len(d) >= 10 else ''
def norm_name(n): n = re.sub(r'\(.*?\)', '', (n or '').lower()); return re.sub(r'[^a-z0-9]+', ' ', re.sub(r'\b(llc|inc|co|the|pc|p c)\b', ' ', n)).strip()

def phones_of(r):
    L = [r.get('phone')] + [c.get('phone') for c in (r.get('contacts') or []) + (r.get('added') or [])]
    return {digits(p) for p in L if digits(p)}
def has_email(r): return any(c.get('email') for c in (r.get('contacts') or []) + (r.get('added') or []))

# ---------------------------------------------------------------- outcomes
def outcomes(db, events):
    tours, props = collections.defaultdict(list), collections.defaultdict(int)
    for w, i, off, rec in db.execute('SELECT world, id, off, rec FROM tour'):
        if not off: tours[(w, i)].append(json.loads(rec))
    for w, i in db.execute('SELECT world, id FROM proposal'): props[(w, i)] += 1
    mrep = collections.defaultdict(int)
    for e in events:
        if e.get('t') == 'reply' and e.get('org') and not re.search(r'Confirmed: your visit|Peak tour with', e.get('subject') or '', re.I):
            mrep[(e.get('w') or 'sponsor', e['org'])] += 1
    out = []
    for w, rec, owner, stage in db.execute('SELECT world, rec, owner, stage FROM company'):
        r = json.loads(rec); T = r.get('touches') or []
        if TEST.search(r.get('name') or ''): continue
        call_try = [t for t in T if t.get('m') in ('call', 'voicemail')]
        call_ok = [t for t in T if (t.get('m') == 'call' and t.get('out') == 'talked') or (t.get('m') in ('other', 'inperson') and t.get('out') == 'contacted')]
        # outreach emails only: tour confirmations, missed-you notes, agreements and replies to their email are not a first contact
        em_sent = [t for t in T if t.get('m') == 'email' and t.get('out') == 'sent'
                   and not re.search(r'tour confirmation|Your tour of|Sorry we missed|agreement|welcome|answering their email|nudge', t.get('note') or '', re.I)]
        em_ok = [t for t in T if t.get('m') == 'email' and t.get('out') == 'replied' and t.get('by') != 'Their calendar'
                 and not re.search(r'Confirmed: your visit|Peak tour with|welcome email', t.get('note') or '', re.I)]
        tr = tours.get((w, r['id']), []); np_ = props.get((w, r['id']), 0)
        if not (call_try or call_ok or em_sent or em_ok or tr or np_ or mrep.get((w, r['id']))): continue
        res = ('signed' if r.get('signed') else 'proposal' if np_ else 'tour' if tr else 'call' if call_ok
               else 'email' if (em_ok or mrep.get((w, r['id']))) else 'none')
        out.append({'w': w, 'id': r['id'], 'name': r.get('name', ''), 'list': r.get('list', ''), 'stage': stage, 'res': res,
                    'kind': r.get('kind') or r.get('cat') or '', 'sector': sector(r.get('kind') or r.get('cat'), r.get('name')),
                    'miles': r.get('miles'), 'band': dist_band(r.get('miles')), 'score': r.get('score'), 'pri': r.get('pri'),
                    'phone': bool(phones_of(r)), 'email': has_email(r), 'seen': len(r.get('seen') or []),
                    'called': bool(call_try or call_ok), 'call_ok': bool(call_ok), 'emailed': bool(em_sent), 'email_ok': bool(em_ok or mrep.get((w, r['id']))),
                    'auto_only': bool(em_sent) and all(t.get('auto') for t in em_sent) and not call_try,
                    'tours': [t.get('out') or 'booked' for t in tr], 'props': np_, 'notnow': stage == 'notnow' or bool(r.get('notnow')),
                    'bounced': any(t.get('out') == 'bounced' for t in T), 'ooo': any(t.get('out') == 'auto' for t in T),
                    'phones': sorted(phones_of(r)), 'site': clean_site(r.get('site') or r.get('web')), 'nn': norm_name(r.get('name'))})
    return out

def group_nudges(rows, key, cap):
    """the average outcome value of a group against all, shrunk, scaled so the group furthest out gets about the cap"""
    allv = [VALUE[r['res']] for r in rows]; mu = sum(allv) / len(allv) if allv else 0
    G = collections.defaultdict(list)
    for r in rows: G[r[key]].append(VALUE[r['res']])
    raw = {g: (sum(v) + SHRINK * mu) / (len(v) + SHRINK) - mu for g, v in G.items()}
    return ({g: round(max(-cap, min(cap, POINTS_PER_VALUE * x)), 1) for g, x in raw.items()},
            {g: (len(v), sum(1 for x in v if x > 0), sum(1 for x in v if x >= VALUE['tour'])) for g, v in G.items()}, mu)

# ---------------------------------------------------------------- the base: each list's own research score on one 0-100 scale
def base_of(r, old7):
    L, s = r.get('list'), r.get('score')
    if L == 'ads':
        if r['id'] in old7: return float(old7[r['id']]), '7 Dec score %d' % old7[r['id']]
        types = {x.get('type') for x in r.get('seen') or []}
        hot = 'sponsor' in types or len(types) >= 2
        return (55.0 if hot else 45.0), 'not scored 7 Dec; %s' % ('Hot' if hot else 'Warm')
    if L == 'batch2' and s is not None: return 35 + (s - 4) * 7.5, 'Batch 2 score %s/10' % s        # 4..10 -> 35..80
    if L == 'local' and s is not None: return 55 + (s - 7) * 10, 'Local fit %s' % s                  # 7..9 -> 55..75 (the list with the most tours)
    if L == 'new' and s is not None: return 25 + s * 5, 'Big-sponsor list score %s/9' % s             # 2..4 -> 35..45 (they need email and a long process)
    return 40.0, 'no list score'

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--apply', action='store_true'); ap.add_argument('--data', help='use this folder instead of pulling')
    ap.add_argument('--out', default=os.path.join(ROOT, 'reviews')); a = ap.parse_args()
    day = datetime.date.today().strftime('%Y%m%d')
    tmp = a.data or tempfile.mkdtemp(prefix='peak-rerank-')
    if not a.data: pull(tmp)
    if not os.path.getsize(os.path.join(tmp, 'desk.sqlite')): sys.exit('no desk copy')
    db = sqlite3.connect('file:%s?mode=ro' % os.path.join(tmp, 'desk.sqlite'), uri=True)
    events = [json.loads(l) for l in open(os.path.join(tmp, 'events.log')) if l.strip()]
    old_hot = json.load(open(os.path.join(tmp, 'hot-rank.json')))
    old7 = {x['id']: x['score'] for x in json.load(open(os.path.join(ROOT, 'hot-leads-ranked-2026-12-07.json')))}

    O = outcomes(db, events); S = [o for o in O if o['w'] == 'sponsor']; X = [o for o in O if o['w'] == 'expo']
    rep = {'counts': {w: collections.Counter(o['res'] for o in L) for w, L in (('sponsor', S), ('expo', X))}}
    cold = [o for o in S if o['list'] != 'added']   # the researched lists: cards added on the desk came in already talking
    called = [o for o in cold if o['called']]; emailed = [o for o in cold if o['emailed'] and not o['called']]
    rep['channels'] = {'called': len(called), 'call_answered': sum(o['call_ok'] for o in called),
                       'called_to_tour_or_more': sum(o['res'] in ('tour', 'proposal', 'signed') for o in called),
                       'tour_with_no_logged_first_contact': sum(1 for o in cold if not o['called'] and not o['emailed'] and o['res'] in ('tour', 'proposal', 'signed')),
                       'email_only': len(emailed), 'email_only_replied': sum(o['email_ok'] for o in emailed),
                       'email_only_to_tour_or_more': sum(o['res'] in ('tour', 'proposal', 'signed') for o in emailed),
                       'emailed_any': sum(o['emailed'] for o in cold), 'emailed_any_replied': sum(o['email_ok'] for o in cold if o['emailed']),
                       'added_on_desk': len(S) - len(cold),
                       'bounced': sum(o['bounced'] for o in S), 'ooo': sum(o['ooo'] for o in S), 'notnow': sum(o['notnow'] for o in S)}
    # the traits are learnt from the researched lists only (cards added on the desk came in already talking: walk-ins, referrals), and
    # only from companies someone phoned or that answered: an email-only company that stayed quiet says more about email than about it
    learn = [o for o in S if o['list'] != 'added' and (o['called'] or o['res'] != 'none')]
    sec_n, sec_cnt, mu = group_nudges(learn, 'sector', CAP_SECTOR)
    dist_n, dist_cnt, _ = group_nudges([o for o in learn if o['miles'] is not None], 'band', CAP_DIST)
    rep['mean_value'] = round(mu, 2); rep['learn_n'] = len(learn)
    rep['sector'] = {g: {'n': sec_cnt[g][0], 'responded': sec_cnt[g][1], 'tour_or_more': sec_cnt[g][2], 'nudge': sec_n[g]} for g in sec_n}
    rep['distance'] = {g: {'n': dist_cnt[g][0], 'responded': dist_cnt[g][1], 'tour_or_more': dist_cnt[g][2], 'nudge': dist_n[g]} for g in dist_n}
    rep['by_list'] = {L: collections.Counter(o['res'] for o in S if o['list'] == L) for L in sorted({o['list'] for o in S})}
    rep['by_phone'] = {k: collections.Counter(o['res'] for o in learn if o['phone'] == v) for k, v in (('has phone', True), ('no phone', False))}
    rep['by_seen'] = {k: collections.Counter(o['res'] for o in S if o['list'] == 'ads' and (o['seen'] >= 2) == v) for k, v in (('seen 2+', True), ('seen once', False))}
    rep['responders'] = [{k: o[k] for k in ('name', 'list', 'kind', 'sector', 'miles', 'res', 'call_ok', 'email_ok', 'tours', 'props', 'notnow')} for o in O if o['res'] != 'none']
    # the tried-and-silent, to match To contact cards against (same phone, website or name)
    silent = [o for o in S if o['res'] == 'none']
    sp = {p for o in silent for p in o['phones']}; ss = {o['site'] for o in silent if o['site']}; sn = {o['nn'] for o in silent if o['nn']}
    answered = [o for o in S if o['res'] != 'none']
    ap_ = {p for o in answered for p in o['phones']}; as_ = {o['site'] for o in answered if o['site']}; an = {o['nn'] for o in answered if o['nn']}

    # ---- To contact (sponsor): unowned, stage new, not Peak's own renewals, not removed
    tc = []
    for rec, owner, stage, off in db.execute("SELECT rec, owner, stage, off FROM company WHERE world = 'sponsor'"):
        r = json.loads(rec)
        if owner or stage != 'new' or r.get('list') == 'renew' or off or r.get('off'): continue
        b, bwhy = base_of(r, old7); sec = sector(r.get('kind') or r.get('cat'), r.get('name')); band = dist_band(r.get('miles'))
        ph, em = bool(phones_of(r)), has_email(r); site, nn = clean_site(r.get('site') or r.get('web')), norm_name(r.get('name'))
        own_tries = [t for t in r.get('touches') or [] if t.get('m') in ('call', 'voicemail', 'email') and t.get('out') in ('sent', 'noanswer', 'left')]
        tried = bool(own_tries) or bool(phones_of(r) & sp) or (site and site in ss) or (nn and nn in sn)
        tried = tried and not (bool(phones_of(r) & ap_) or (site and site in as_) or (nn and nn in an))
        parts = {'base': round(b, 1), 'sector': sec_n.get(sec, 0.0), 'distance': dist_n.get(band, 0.0) if r.get('miles') is not None else 0.0,
                 'reach': PHONE_PTS if ph else (0 if em else NO_REACH_PTS), 'tried': TRIED_PTS if tried else 0}
        tc.append({'id': r['id'], 'name': r.get('name', ''), 'list': r.get('list'), 'kind': r.get('kind') or r.get('cat') or '', 'sector': sec,
                   'miles': r.get('miles'), 'phone': ph, 'email': em, 'why_base': bwhy, 'parts': parts, 'score': round(sum(parts.values()), 1),
                   'old_hot': old_hot.get(r['id']), 'callTier': r.get('callTier'), 'r': r})
    # the old desk order (index.html best(): call route group, then the list score, then the name) to show old -> new
    def grp(x):
        r = x['r']; ct = r.get('callTier')
        if ct in (1, 2, 3): return {1: 6, 2: 5, 3: 4}[ct]
        return (0 if ct else 3 if x['phone'] and x['email'] else 2 if x['phone'] else 0) + (1 if x['email'] else 0)
    for i, x in enumerate(sorted(tc, key=lambda x: (-grp(x), -(x['r'].get('score') or 0), x['name']))): x['old_desk'] = i + 1
    tc.sort(key=lambda x: (-x['score'], x['old_desk']))
    for i, x in enumerate(tc): x['rank'] = i + 1

    # ---- expo: its own list (priority 1-3), checked, not re-ranked unless outcomes say so
    xp = []
    for rec, owner, stage in db.execute("SELECT rec, owner, stage FROM company WHERE world = 'expo'"):
        r = json.loads(rec)
        if not owner and stage == 'new': xp.append({'name': r.get('name'), 'pri': r.get('pri'), 'cat': r.get('cat')})
    rep['expo_to_contact'] = len(xp); rep['expo_pri'] = collections.Counter(x['pri'] for x in xp)
    rep['expo_contacted_by_pri'] = {p: collections.Counter(o['res'] for o in X if o['pri'] == p) for p in sorted({o['pri'] for o in X if o['pri'] is not None})}
    rep['tried_in_to_contact'] = sum(1 for x in tc if x['parts']['tried'])

    rows = [{k: x[k] for k in ('rank', 'id', 'name', 'list', 'kind', 'sector', 'miles', 'phone', 'email', 'score', 'parts', 'why_base', 'old_desk', 'old_hot')} for x in tc]
    os.makedirs(a.out, exist_ok=True)
    json.dump({'at': datetime.datetime.now().isoformat(timespec='seconds'), 'report': rep, 'rows': rows}, open(os.path.join(a.out, 'rerank-%s.json' % day), 'w'), indent=1, default=str)
    print(json.dumps(rep, indent=1, default=str)[:6000])
    print('\nTo contact (sponsor): %d companies' % len(tc))
    for x in tc[:25]:
        print('%3d  old desk %3s  old hot %4s  %5.1f  %-40s %-8s %-30s %s' % (x['rank'], x['old_desk'], x['old_hot'] or '-', x['score'], x['name'][:40], x['list'], x['sector'][:30], x['parts']))
    if a.apply:
        apply(tc, rows, rep, day)

def apply(tc, rows, rep, day):
    new = {x['id']: x['rank'] for x in tc}
    detail = {'at': datetime.datetime.now().isoformat(timespec='seconds'), 'by': 'tools/peak-rerank.py',
              'weights': {'value': VALUE, 'shrink': SHRINK, 'points_per_value': POINTS_PER_VALUE, 'cap_sector': CAP_SECTOR, 'cap_distance': CAP_DIST, 'phone': PHONE_PTS,
                          'no_phone_no_email': NO_REACH_PTS, 'tried_no_response': TRIED_PTS},
              'rows': [{k: r[k] for k in ('id', 'rank', 'score', 'parts', 'old_desk', 'old_hot')} for r in rows]}
    payload = json.dumps({'hot': new, 'detail': detail}, separators=(',', ':'))
    php = r'''$d = getenv('HOME') . '/www/traverseplatforms.com/peak-desk-data'; $in = json_decode(stream_get_contents(STDIN), true);
if (!is_array($in) || empty($in['hot'])) { fwrite(STDERR, "no ranks\n"); exit(1); }
$bk = $d . '/hot-rank.json.before-rerank-' . $argv[1];
if (!file_exists($bk) && !copy($d . '/hot-rank.json', $bk)) { fwrite(STDERR, "backup failed\n"); exit(1); }
foreach (['hot-rank.json' => $in['hot'], 'rerank.json' => $in['detail']] as $f => $v) {
  $t = $d . '/' . $f . '.tmp'; file_put_contents($t, json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)); rename($t, $d . '/' . $f);
}
echo "written: ", count($in['hot']), " ranks; backup ", basename($bk), "\n";'''
    r = subprocess.run(SG + ["php -r %s -- %s" % (shquote(php), day)], input=payload.encode(), capture_output=True)
    sys.stdout.write(r.stdout.decode()); sys.stderr.write(r.stderr.decode())
    if r.returncode: sys.exit('apply failed')

def shquote(s): return "'" + s.replace("'", "'\\''") + "'"

if __name__ == '__main__':
    main()
