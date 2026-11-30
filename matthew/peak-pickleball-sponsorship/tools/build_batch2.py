"""Peak sponsor desk, Batch 2 (2026-11-30, Matthew: "build batch 2 and hold it for me to review").

New sponsor prospects across greater Colorado Springs, HELD for review: nothing here touches the live desk.
  1. Lookalikes of Peak's current and past sponsors, 15 miles around Chapel Hills Mall, from OpenStreetMap (ODbL), with the same
     categories and weights as tools/lookalikes.cjs (plus plumbers, HVAC and chiropractors, which match current sponsors).
  2. Larger local employers for bigger packages (employers.json: each row cites the pages it came from).
  3. Each company's own website read with the desk's own look-up (tools/batch2-scan.php -> app/api/scan.php): the main phone and a
     general business inbox only (info@, hello@ ...). An address that looks like a person's is left out. No Hunter, no paid tool,
     no people-search, no guessed emails.
  4. Dropped: anything already on the desk (live, removed, every list, the Expo leads) by name, website domain and phone; chains whose
     local branch is already a Peak sponsor; Peak's competitors (pickleball, tennis, racquet and padel clubs, gyms with courts).

  python3 tools/build_batch2.py candidates <desk-data.json> <osm.json> <employers.json> <out-candidates.json>
  python3 tools/build_batch2.py assemble   <desk-data.json> <candidates.json> <scans.jsonl> <batch-dir>
The desk data is the read-only 'data' answer (php desk.php as "Matthew Sharpe" data); it is never written to and never committed.
"""
import csv, hashlib, json, math, re, sys
from collections import Counter
from pathlib import Path

PEAK = (38.9475, -104.7956)   # Chapel Hills Mall, 1730 Briargate Blvd
LIST, LISTNAME, CHECKED = 'batch2', 'Batch 2 (Dec)', '2026-11-30'
OSM_CREDIT = '© OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright)'

# tag -> (weight, kind, category); the weights are tools/lookalikes.cjs's
W = {
    'healthcare=physiotherapist': (3, 'Physical therapy', 'PT / chiro / rehab'), 'healthcare=rehabilitation': (3, 'Rehab / therapy', 'PT / chiro / rehab'),
    'healthcare=alternative': (3, 'Chiropractic / alternative care', 'PT / chiro / rehab'), 'healthcare=chiropractor': (3, 'Chiropractic', 'PT / chiro / rehab'),
    'shop=massage': (3, 'Massage / recovery', 'PT / chiro / rehab'),
    'shop=sports': (3, 'Sporting goods', 'Sporting goods'), 'shop=bicycle': (2, 'Bike shop', 'Sporting goods'), 'shop=outdoor': (2, 'Outdoor store', 'Sporting goods'),
    'shop=car': (3, 'Car dealer', 'Car dealer'),
    'craft=roofer': (3, 'Roofing', 'Home services'), 'craft=electrician': (3, 'Electrician', 'Home services'), 'craft=plumber': (3, 'Plumbing', 'Home services'),
    'craft=hvac': (3, 'Heating and cooling', 'Home services'), 'craft=window_construction': (3, 'Windows', 'Home services'),
    'office=construction_company': (2, 'Construction', 'Home services'), 'shop=flooring': (3, 'Flooring', 'Home services'), 'shop=kitchen': (2, 'Kitchens', 'Home services'),
    'leisure=fitness_centre': (2, 'Fitness', 'Fitness'),
    'amenity=dentist': (2, 'Dentist', 'Dentist / eye care'), 'healthcare=optometrist': (2, 'Eye care', 'Dentist / eye care'), 'shop=optician': (2, 'Eye care', 'Dentist / eye care'),
    'shop=hearing_aids': (2, 'Hearing care', 'Dentist / eye care'),
    'amenity=doctors': (2, 'Doctor’s office', 'Doctor / clinic'), 'amenity=clinic': (2, 'Clinic', 'Doctor / clinic'), 'healthcare=clinic': (2, 'Clinic', 'Doctor / clinic'),
    'office=insurance': (2, 'Insurance', 'Insurance'), 'office=estate_agent': (2, 'Realtor', 'Realtor'),
    'office=financial_advisor': (2, 'Financial advisor', 'Financial'), 'office=financial': (2, 'Financial', 'Financial'), 'amenity=bank': (2, 'Bank / credit union', 'Bank / credit union'),
    'amenity=restaurant': (2, 'Restaurant', 'Restaurant / brewery'), 'craft=brewery': (2, 'Brewery', 'Restaurant / brewery'),
    'amenity=bar': (1, 'Bar', 'Restaurant / brewery'), 'amenity=pub': (1, 'Pub', 'Restaurant / brewery'), 'shop=furniture': (1, 'Furniture', 'Other'),
}
# how many of each category may go in (best first), so restaurants and doctors do not crowd out the sponsor-like trades
CAP = {'PT / chiro / rehab': 30, 'Dentist / eye care': 22, 'Doctor / clinic': 10, 'Realtor': 16, 'Insurance': 18, 'Financial': 14, 'Bank / credit union': 14,
       'Car dealer': 16, 'Home services': 26, 'Sporting goods': 12, 'Fitness': 14, 'Restaurant / brewery': 22, 'Other': 3}
EMP_CAT = {'Bank / credit union': 'Bank / credit union', 'Hospital / health system': 'Hospital / health system', 'Utility / telecom': 'Utility / telecom',
           'Insurance': 'Insurance', 'Financial': 'Financial', 'Car dealer': 'Car dealer', 'Sporting goods': 'Sporting goods', 'Grocery / retail chain': 'Retail chain',
           'Restaurant group': 'Restaurant / brewery', 'Home services': 'Home services', 'Aerospace / defence': 'Large employer', 'Technology': 'Large employer', 'Other employer': 'Large employer'}

# Peak's current and past sponsors (the desk's renew list), as brands: another branch of one of these is not a new prospect
SPONSOR_BRANDS = re.compile(r"phil long|whataburger|joey'?s|red rock pizz|stretch ?lab|prime ?iv|air o sport|cutting edge realt|choice floors|think smart|sourdough"
    r"|integrity bank|monarch merch|salus|red oak|denver iconics|together won|whistle ?pig|hotel polaris|medicare mentors|rally back|dr\.? electric|hi-?tech pdr"
    r"|sign shop|orthopedic centers|lazy dog|window world|mr\.? rooter|kilwins|famous dave|texas t-?bone|golden flame|hurtz|ziggi|petrali|rocky mountain plumbing"
    r"|roof corp|cornerstone roofing|america'?s best lighting|komodo|vital life|brush crazy|hoff (&|and) leigh|kktv|asian chamber", re.I)
# Peak's competitors: other pickleball / racquet / padel clubs and gyms with courts
COMPETITOR = re.compile(r"pickle|racquet|racket|tennis|padel|paddle|squash|life ?time|ymca|court club|chicken n pickle|athletic club|country club|^the broadmoor$", re.I)
# the person-free inboxes we take from a company's own site
ROLE_MAIL = re.compile(r"^(info|hello|hi|contact|contactus|office|admin|frontdesk|front\.desk|reception|team|sales|service|services|support|help|care|customercare|"
    r"customerservice|appointments?|appts?|schedul(e|ing)|booking|bookings|book|inquir(y|ies)|enquir(y|ies)|mail|general|marketing|events?|sponsor(ship|ships)?|"
    r"community|giving|partners?|partnerships|media|press|pr|clinic|dental|smile|smiles|eyes?|optical|vision|insurance|agency|realty|homes|leasing|store|shop|"
    r"orders?|catering|parties|party|manager|management|gm|owner|ops|operations|hr|careers|jobs|billing|accounts|ask|questions|welcome|studio|gym|fit|"
    r"coloradosprings|cos|springs|colorado|northcos|desk|patients?|newpatients?|therapy|pt|chiro|wellness)[0-9._-]*@", re.I)
# health services that are not a sponsor fit at a sports club, or sensitive to approach (checked by name)
NOT_FIT = re.compile(r"addiction|alcohol|detox|drug rehab|substance|methadone|suboxone|opioid|planned parenthood|abortion|pregnancy center|dialysis|hospice|behavioral|"
                     r"mental health|psychiatr|counsel|fertility|cannabis|dispensary|marijuana|vape|smoke shop|bail bond|pawn|title loan|payday|cash advance", re.I)
# the same, read in the company's own site title and description (a name does not always say it)
NOT_FIT_SITE = re.compile(r"addiction|detox|substance (ab)?use|drug rehab|alcohol rehab|methadone|suboxone|dispensary|cannabis", re.I)
FREE = re.compile(r"@(gmail|yahoo|outlook|hotmail|aol|icloud|me|msn|live|comcast|protonmail)\.(com|net)$", re.I)


def miles(a, b):
    r = math.pi / 180; dl = (b[0] - a[0]) * r; dn = (b[1] - a[1]) * r
    x = math.sin(dl / 2) ** 2 + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin(dn / 2) ** 2
    return 3958.8 * 2 * math.atan2(math.sqrt(x), math.sqrt(1 - x))


def norm(s):
    s = str(s or '').lower().replace('&', ' and ').replace('’', "'")
    s = re.sub(r"\(.*?\)", ' ', s)
    s = re.sub(r"\b(the|llc|inc|co|corp|company|pc|pllc|ltd|of colorado springs|colorado springs|cos|dds|md|dmd)\b", ' ', s)
    return re.sub(r"[^a-z0-9]+", '', s)


def host(u):
    u = str(u or '').strip().lower()
    u = re.sub(r"^https?://", '', u); u = re.sub(r"^www\.", '', u)
    return u.split('/')[0].split('?')[0].split('#')[0]


BIG_HOSTS = re.compile(r"(^|\.)(facebook|instagram|linkedin|google|yelp|squarespace|wix|godaddy|business\.site|square\.site|weebly|wordpress|linktr\.ee|"
                       r"sites\.google|maps\.app\.goo\.gl|goo\.gl)\b")


def digits10(p):
    d = re.sub(r"\D", '', str(p or ''))
    if len(d) == 11 and d[0] == '1': d = d[1:]
    return d if len(d) == 10 else ''


def fmt_phone(p):
    d = digits10(p)
    return f"({d[:3]}) {d[3:6]}-{d[6:]}" if d else ''


def _id(s): return hashlib.sha1(s.encode('utf-8')).hexdigest()[:10]


def desk_keys(desk):
    """Everything on the desk, both worlds, live and removed: names, website domains, phones."""
    names, hosts, phones, ids, where = set(), set(), set(), set(), {}
    def add_name(n, w):
        k = norm(n)
        if k: names.add(k); where.setdefault('n:' + k, w)
    def add_host(u, w):
        h = host(u)
        if h and not BIG_HOSTS.search(h): hosts.add(h); where.setdefault('h:' + h, w)
    def add_phone(p, w):
        d = digits10(p)
        if d: phones.add(d); where.setdefault('p:' + d, w)
    for world in ('sponsor', 'expo'):
        D = desk[world]
        for r in D['recs']:
            w = ('Expo leads' if world == 'expo' else 'Sponsor desk') + ': ' + r['name'] + (' (' + {'renew': 'Peak sponsor', 'local': 'Local businesses', 'new': 'New leads', 'added': 'Added'}.get(r.get('list'), r.get('list') or '') + ')' if world == 'sponsor' else '')
            ids.add(r['id']); add_name(r['name'], w)
            add_host(r.get('site'), w); add_host((r.get('scan') or {}).get('site'), w)
            add_phone(r.get('phone'), w)
            for p in (r.get('scan') or {}).get('phones') or []: add_phone(p.get('phone') if isinstance(p, dict) else p, w)
            for c in (r.get('contacts') or []) + (r.get('people') or []) + (r.get('added') or []):
                e = str(c.get('email') or '').lower()
                if '@' in e and not FREE.search(e): add_host(e.split('@')[1], w)
                add_phone(c.get('phone'), w)
        for r in D.get('removed') or []:
            ids.add(r['id']); add_name(r['name'], ('Expo leads' if world == 'expo' else 'Sponsor desk') + ' (removed): ' + r['name'])
    return names, hosts, phones, ids, where


# dealer groups and families of companies where one member is already on the desk (checked by hand)
SAME_GROUP = [(re.compile(r'penkhus', re.I), 'Sponsor desk: Bob Penkhus Mazda (same dealer group; Brandon called them 29 Oct)')]


def dup_of(name, site, phone, K):
    names, hosts, phones, _, where = K
    for rx, w in SAME_GROUP:
        if rx.search(name) or rx.search(host(site)): return 'group', w
    n = norm(name)
    if n and n in names: return 'name', where['n:' + n]
    if n and len(n) >= 8:   # a branch of a company on the desk ("UCHealth Urgent Care" / "UCHealth"); the other way round only for long names
        for m in names:
            if (len(m) >= 8 and n.startswith(m)) or (len(n) >= 10 and m.startswith(n)): return 'name', where['n:' + m]
    h = host(site)
    if h and not BIG_HOSTS.search(h):
        for x in (h, '.'.join(h.split('.')[-2:])):
            if x in hosts: return 'website', where['h:' + x]
    d = digits10(phone)
    if d and d in phones: return 'phone', where['p:' + d]
    return None


# employer sites the Census geocoder could not place: OpenStreetMap Nominatim (ODbL), looked up 2026-11-30
GEO_FIX = {"Children's Hospital Colorado, Colorado Springs": (38.9686025, -104.7544967), 'CommonSpirit Penrose-St. Francis (St. Francis Hospital - Interquest)': (38.9881817, -104.8094572),
           'Mountain View Electric Association (MVEA)': (38.9415814, -104.6185926), 'Amazon (Colorado Springs robotics fulfillment center)': (38.7734423, -104.7016908),
           'Natural Grocers (North Academy)': (38.9384668, -104.7994982)}


# on the employer list but single stores, well under 100 staff locally (the research notes say so): a chain store, not a big employer
SMALL_STORE = {'Christy Sports (Colorado Springs)', "Sportsman's Warehouse (N. Colorado Springs)", 'Natural Grocers (North Academy)'}


def candidates(desk_f, osm_f, emp_f, out_f):
    desk = json.load(open(desk_f)); osm = json.load(open(osm_f)); emp = json.load(open(emp_f))
    K = desk_keys(desk)
    drops, rows, seen = [], [], {}
    for e in osm['elements']:
        t = e.get('tags') or {}
        name = t.get('name')
        if not name: continue
        k = next((f"{key}={t[key]}" for key in ('healthcare', 'shop', 'amenity', 'craft', 'leisure', 'office') if t.get(key) and f"{key}={t[key]}" in W), None)
        lat = e.get('lat') or (e.get('center') or {}).get('lat'); lon = e.get('lon') or (e.get('center') or {}).get('lon')
        if lat is None: continue
        d = miles(PEAK, (lat, lon))
        if d > 15.5: continue
        if COMPETITOR.search(name) or t.get('sport') in ('pickleball', 'tennis', 'padel', 'squash', 'racquet'):
            if k or t.get('leisure') in ('sports_centre', 'fitness_centre'): drops.append({'name': name, 'why': 'competitor', 'detail': 'pickleball / racquet / court club or gym with courts', 'src': 'osm'})
            continue
        if not k: continue
        if NOT_FIT.search(name):
            drops.append({'name': name, 'why': 'not a fit', 'detail': 'sensitive or off-fit health or money service (by name)', 'src': 'osm'}); continue
        wt, kind, cat = W[k]
        if k == 'healthcare=alternative' and 'chiro' in (t.get('healthcare:speciality') or '') + name.lower(): kind = 'Chiropractic'
        if SPONSOR_BRANDS.search(name) or SPONSOR_BRANDS.search(t.get('brand') or ''):
            drops.append({'name': name, 'why': 'sponsor chain', 'detail': 'a branch of a current or past Peak sponsor', 'src': 'osm'}); continue
        site = t.get('website') or t.get('contact:website') or ''
        phone = t.get('phone') or t.get('contact:phone') or ''
        dup = dup_of(name, site, phone, K)
        if dup:
            drops.append({'name': name, 'why': 'on the desk', 'detail': f"same {dup[0]} as {dup[1]}", 'src': 'osm'}); continue
        key = norm(name)
        chain = bool(t.get('brand') or t.get('brand:wikidata'))
        addr = ' '.join(x for x in [t.get('addr:housenumber'), t.get('addr:street')] if x)
        if t.get('addr:unit'): addr += ' Unit ' + t['addr:unit']
        city = t.get('addr:city') or ''
        addr = (addr + (', ' + city if city else '') + (' ' + t['addr:postcode'] if t.get('addr:postcode') else '')).strip(', ')
        row = {'id': _id('batch2|' + name + '|' + str(round(lat, 3)) + ',' + str(round(lon, 3))), 'src': 'osm', 'name': name, 'kind': kind, 'cat': cat, 'w': wt,
               'miles': round(d, 1), 'chain': chain, 'brand': t.get('brand') or '', 'addr': addr, 'phone': phone, 'site': site,
               'osm': f"https://www.openstreetmap.org/{e['type']}/{e['id']}", 'lat': lat, 'lon': lon}
        if key in seen:   # one row per business name: the nearest branch
            other = seen[key]
            if row['miles'] < other['miles']: rows[rows.index(other)] = row; seen[key] = row
            drops.append({'name': name, 'why': 'duplicate in the source', 'detail': 'another branch of the same name kept (the nearest)', 'src': 'osm'})
            continue
        seen[key] = row; rows.append(row)
    for e in emp['employers']:
        name = e['name']
        if SPONSOR_BRANDS.search(name): drops.append({'name': name, 'why': 'sponsor chain', 'detail': 'a branch of a current or past Peak sponsor', 'src': 'employers'}); continue
        if COMPETITOR.search(name): drops.append({'name': name, 'why': 'competitor', 'detail': 'courts of its own', 'src': 'employers'}); continue
        dup = dup_of(re.sub(r"\(.*?\)", '', name), e.get('site'), e.get('phone'), K)
        if dup: drops.append({'name': name, 'why': 'on the desk', 'detail': f"same {dup[0]} as {dup[1]}", 'src': 'employers'}); continue
        osm_twin = next((r for r in rows if norm(r['name']) and (norm(r['name']) in norm(name) or norm(name).startswith(norm(r['name'])))), None)
        if osm_twin: rows.remove(osm_twin); drops.append({'name': osm_twin['name'], 'why': 'duplicate in the source', 'detail': 'also on the employers list (kept there)', 'src': 'osm'})
        rows.append({'id': _id('batch2-emp|' + name), 'src': 'employers', 'name': name, 'kind': e['category'], 'cat': EMP_CAT.get(e['category'], 'Large employer'), 'w': 3,
                     'miles': round(miles(PEAK, GEO_FIX[name]), 1) if name in GEO_FIX else None, 'chain': False, 'brand': '', 'addr': e.get('addr') or '', 'phone': e.get('phone') or '', 'site': e.get('site') or '',
                     'email': e.get('email') or '', 'staff': e.get('staff'), 'small': name in SMALL_STORE, 'giving': e.get('giving') or '', 'sources': e.get('sources') or [], 'note': e.get('note') or ''})
    json.dump({'built': CHECKED, 'rows': rows, 'drops': drops, 'deskIds': sorted(K[3]), 'empFactcheck': emp.get('factcheck') or [],
               'deskCounts': {w: {'live': len(desk[w]['recs']), 'removed': len(desk[w].get('removed') or [])} for w in ('sponsor', 'expo')}},
              open(out_f, 'w'), ensure_ascii=False, indent=1)
    print('candidates:', len(rows), Counter(r['cat'] for r in rows).most_common(), '| dropped:', Counter(d['why'] for d in drops))


def geo_addr(a):
    """an address the Census geocoder can read: no notes in brackets, no branch name before the street number"""
    a = re.sub(r"\(.*?\)", '', str(a or '')).split(';')[0]
    m = re.search(r"\d", a)
    return re.sub(r"\s+", ' ', a[m.start():]).strip(' ,') if m else ''


def toscan(cand_f, out_f):
    """Which candidates get their website read: every employer, and per category the best 2.5 x its cap by the provisional score."""
    C = json.load(open(cand_f)); by = {}
    for r in C['rows']:
        if r['src'] == 'employers': continue
        pre = r['w'] * 2 + (2 if r['miles'] < 3 else 1 if r['miles'] < 7 else 0) + (1 if r['site'] else 0) + (0 if r['chain'] else 1)
        by.setdefault(r['cat'], []).append((pre, -r['miles'], r))
    pick = [r for r in C['rows'] if r['src'] == 'employers']
    for cat, xs in by.items():
        xs.sort(key=lambda x: (-x[0], -x[1])); pick += [x[2] for x in xs[:int(CAP.get(cat, 10) * 2.5)]]
    with open(out_f, 'w') as f:
        for r in pick: f.write(json.dumps({'id': r['id'], 'site': ('https://' + r['site']) if r['site'] and not re.match(r'^https?://', r['site']) else r['site'], 'geo': geo_addr(r['addr']) if r['src'] == 'employers' else ''}) + '\n')
    print('to read:', len(pick), 'of', len(C['rows']), '; with a website:', sum(1 for r in pick if r['site']))


def pick_email(scan, host_):
    for e in (scan or {}).get('emails') or []:
        em = e['email'].lower()
        if ROLE_MAIL.match(em): return em, e['where']
    return '', ''


def assemble(desk_f, cand_f, scans_f, outdir):
    desk = json.load(open(desk_f)); C = json.load(open(cand_f)); K = desk_keys(desk)
    scans = {}
    for ln in open(scans_f):
        ln = ln.strip()
        if ln.startswith('{'):
            j = json.loads(ln); scans[j['id']] = j
    drops = list(C['drops']); out = []
    person_mail_left = 0
    for r in C['rows']:
        S = (scans.get(r['id']) or {}); sc = S.get('scan') or {}
        if r['miles'] is None and S.get('geo'): r['miles'] = S['geo']['miles']
        # the main phone: OpenStreetMap's (or the employer list's, from the company's own site); else the first on the company's own site
        phone, psrc = fmt_phone(r['phone']), ('OpenStreetMap' if r['src'] == 'osm' else 'company site (employer list)')
        site_phones = [p['phone'] for p in sc.get('phones') or []]
        if r['src'] == 'employers' and r['cat'] in ('Large employer',):   # national companies: a head-office line is not a local main phone
            site_phones = [p for p in site_phones if digits10(p).startswith('719')]
        if not phone and site_phones:
            wh = next((p['where'] for p in sc['phones'] if p['phone'] == site_phones[0]), 'home page')
            phone, psrc = site_phones[0], 'their own site (' + wh + ')'
        if r['phone'] and digits10(r['phone']) and site_phones and fmt_phone(r['phone']) in site_phones: psrc += ', also on their site'
        email, ewh = pick_email(sc, host(r['site']))
        if not email and r.get('email'): email, ewh = r['email'], 'company site (employer list)'
        if not email and (sc.get('emails') or []): person_mail_left += 1
        # a second dedupe now that we have the site's phone
        if r['src'] == 'osm' and NOT_FIT_SITE.search((sc.get('title') or '') + ' ' + (sc.get('desc') or '')):
            drops.append({'name': r['name'], 'why': 'not a fit', 'detail': 'addiction or cannabis service (their own site says so)', 'src': r['src']}); continue
        site_dead = r['src'] == 'osm' and bool(r['site']) and sc and not sc.get('ok') and sc.get('err') in ('the site was not found', 'the site did not answer', 'the site answered 404')
        dup = dup_of(r['name'], sc.get('site') or r['site'], phone, K)
        if dup: drops.append({'name': r['name'], 'why': 'on the desk', 'detail': f"same {dup[0]} as {dup[1]} (found after reading the site)", 'src': r['src']}); continue
        if not phone and not email and not r['site']:
            drops.append({'name': r['name'], 'why': 'no way to reach', 'detail': 'no phone, email or website in the sources', 'src': r['src']}); continue
        m = r['miles']
        band = '0-3 mi' if m is not None and m < 3 else '3-7 mi' if m is not None and m < 7 else '7-15 mi' if m is not None and m <= 15.5 else ('over 15 mi' if m is not None else 'not placed')
        # fit /10 (A 9-10, B 7-8, C 6 or less): category weight x2 (2-6), near Peak (+2 under 3 mi, +1 under 7), a website (+1), local not a chain (+1); employers 6 + size
        if r['src'] == 'employers':
            st = r.get('staff') or {}; n = (st or {}).get('n') or 0
            score = (4 if r.get('small') else 6) + (2 if n >= 400 else 1 if n >= 100 else 0) + (1 if m is not None and m < 7 else 0) + (1 if r['cat'] in ('Bank / credit union', 'Hospital / health system', 'Sporting goods', 'Car dealer') else 0)
            if r.get('small'): why = f"Regional chain store, not a large local employer · {r['cat'].lower()} lookalike"
            elif st: why = f"{n:,}+ staff ({st.get('scope') or 'local'}, {st.get('year')})" + ('; old figure' if (st.get('year') or 0) < 2022 else '') + f" · {r['cat'].lower()} · bigger package"
            else: why = f"Larger local employer ({r['kind'].lower()}); staff figure not published · bigger package"
        else:
            score = r['w'] * 2 + (2 if m < 3 else 1 if m < 7 else 0) + (1 if (r['site'] or sc.get('site')) else 0) + (0 if r['chain'] else 1)
            why = f"Lookalike of Peak sponsors' {r['cat']} category · {m} mi from Peak" + (' · chain: the local manager or franchisee decides' if r['chain'] else '')
        if site_dead:   # OpenStreetMap can be out of date: a website that is gone may mean the business is too
            score -= 2; why += ' · their website did not answer on ' + CHECKED + ': check it is still open'
        score = min(score, 10)
        fit = 'A' if score >= 9 else 'B' if score >= 7 else 'C'
        out.append({'r': r, 'sc': sc, 'phone': phone, 'psrc': psrc, 'email': email, 'ewh': ewh, 'score': score, 'fit': fit, 'band': band, 'why': why})
    # best first, per-category caps for the lookalikes
    out.sort(key=lambda x: (-x['score'], x['r']['miles'] if x['r']['miles'] is not None else 99))
    taken, cnt, kept = [], Counter(), {}
    def keys_of(x):
        h = host(x['sc'].get('site') or x['r']['site']); d = digits10(x['phone'])
        return ([('website', h)] if h and not BIG_HOSTS.search(h) and not re.search(r'facebook|instagram', h) else []) + ([('phone', d)] if d else [])
    for x in out:   # the employer row wins over a map point of the same organisation (a hospital over its clinic)
        if x['r']['src'] == 'employers':
            for k in keys_of(x): kept.setdefault(k, x['r']['name'])
    for x in out:
        # one company once: a second row with the same website or phone (a clinic of a hospital, two map points of one dealer) is dropped
        keys = keys_of(x)
        twin = next((kept[k] for k in keys if k in kept and kept[k] != x['r']['name']), None)
        if twin:
            drops.append({'name': x['r']['name'], 'why': 'duplicate in the source', 'detail': f"same website or phone as {twin} (kept)", 'src': x['r']['src']}); continue
        if x['r']['src'] == 'osm':
            if cnt[x['r']['cat']] >= CAP.get(x['r']['cat'], 10):
                drops.append({'name': x['r']['name'], 'why': 'below the cut', 'detail': f"{x['r']['cat']} already has its {CAP.get(x['r']['cat'], 10)} best; score {x['score']}", 'src': 'osm'}); continue
            cnt[x['r']['cat']] += 1
        taken.append(x)
        for k in keys: kept.setdefault(k, x['r']['name'])
    leads = []
    for i, x in enumerate(taken):
        r, sc = x['r'], x['sc']
        site = r['site'] or ''
        if site and not re.match(r'^https?://', site): site = 'https://' + site
        contacts = [{'name': 'general inbox', 'pos': 'general (published on their own site)', 'email': x['email'], 'conf': None, 'pick': True, 'phone': ''}] if x['email'] else []
        src = [r['osm'] + ' (' + OSM_CREDIT + ')'] if r['src'] == 'osm' else list(r.get('sources') or [])
        if sc.get('ok'): src.append(sc.get('site') or site)
        route = (('Call the main line; ask who handles marketing or community sponsorships' if x['phone'] else 'No local line published: start from their website (contact or community page) or a warm introduction') + (' (giving page: ' + r['giving'] + ')' if r.get('giving') else '')) if r['src'] == 'employers' \
            else ('Walk in or call' if (r['miles'] or 99) < 5 and not r['chain'] else 'Call; ask for the owner or local manager')
        L = {'id': r['id'], 'list': LIST, 'listName': LISTNAME, 'batch': 'batch-2-2026-12', 'name': r['name'], 'kind': r['kind'], 'cat': r['cat'], 'score': x['score'],
             'fit': x['fit'], 'rank': i + 1, 'miles': r['miles'], 'band': x['band'], 'chain': r['chain'], 'why': x['why'], 'route': route,
             'phone': x['phone'], 'phoneNote': 'from ' + x['psrc'] if x['phone'] else '', 'site': site, 'addr': r['addr'] or sc.get('addr') or '',
             'source': ' ; '.join(src), 'checked': CHECKED, 'contacts': contacts}
        if x['phone'] and x['psrc'].startswith('their own site'):
            pg = (sc.get('pages') or {}).get('contact') if 'contact page' in x['psrc'] else sc.get('site')
            if pg: L['callSrc'] = pg
        if r['src'] == 'employers' and r.get('staff'): L['staff'] = r['staff']
        if r.get('note'): L['note'] = r['note']
        leads.append(L)
    ids = [l['id'] for l in leads]
    assert len(set(ids)) == len(ids), 'duplicate ids in the batch'
    assert not set(ids) & set(C['deskIds']), 'an id clashes with the desk'
    outdir = Path(outdir); outdir.mkdir(parents=True, exist_ok=True)
    batch = {'built': CHECKED, 'list': LIST, 'listName': LISTNAME, 'status': 'HELD for Matthew’s review: not on the desk', 'credit': OSM_CREDIT, 'leads': leads}
    (outdir / 'batch-2.json').write_text(json.dumps(batch, ensure_ascii=False, indent=1), encoding='utf-8')
    with open(outdir / 'batch-2.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['rank', 'fit', 'score', 'name', 'category', 'kind', 'miles', 'distance band', 'address', 'phone', 'phone from', 'general email', 'email from', 'website', 'chain', 'why', 'how to reach', 'sources'])
        for L, x in zip(leads, taken):
            w.writerow([L['rank'], L['fit'], L['score'], L['name'], L['cat'], L['kind'], L['miles'] if L['miles'] is not None else '', L['band'], L['addr'], L['phone'], x['psrc'] if L['phone'] else '',
                        x['email'], x['ewh'], L['site'], 'yes' if L['chain'] else '', L['why'], L['route'], L['source']])
    (outdir / 'dropped.json').write_text(json.dumps(drops, ensure_ascii=False, indent=1), encoding='utf-8')
    stats = {'leads': len(leads), 'byCat': Counter(l['cat'] for l in leads).most_common(), 'byBand': Counter(l['band'] for l in leads).most_common(),
             'byFit': sorted(Counter(l['fit'] for l in leads).items()), 'withPhone': sum(1 for l in leads if l['phone']), 'withEmail': sum(1 for l in leads if l['contacts']),
             'withSite': sum(1 for l in leads if l['site']), 'sitesRead': sum(1 for x in taken if x['sc'].get('ok')), 'personMailLeftOut': person_mail_left,
             'dropped': Counter(d['why'] for d in drops).most_common(), 'droppedDesk': Counter(d['detail'].split(' as ')[0] for d in drops if d['why'] == 'on the desk').most_common(),
             'deskCounts': C['deskCounts'], 'candidates': len(C['rows'])}
    (outdir / 'stats.json').write_text(json.dumps(stats, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    if sys.argv[1] == 'candidates': candidates(*sys.argv[2:6])
    elif sys.argv[1] == 'toscan': toscan(*sys.argv[2:4])
    elif sys.argv[1] == 'assemble': assemble(*sys.argv[2:6])
