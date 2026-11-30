"""The review page for Batch 2 (2026-11-30): batch-2-review.html beside the batch, printed to PDF with shared/tools/traverse-pdf.mjs.
  python3 tools/batch2-report.py <batch-dir> <candidates.json>
Reads batch-2.json, dropped.json, stats.json and the employer research's fact-check rows (carried in candidates.json)."""
import html, json, sys
from collections import Counter, defaultdict
from pathlib import Path

D = Path(sys.argv[1]); C = json.load(open(sys.argv[2]))
B = json.load(open(D / 'batch-2.json')); drops = json.load(open(D / 'dropped.json')); st = json.load(open(D / 'stats.json'))
L = B['leads']; e = lambda s: html.escape(str(s if s is not None else ''))


def table(head, rows, cls=''):
    h = ''.join(f'<th>{e(x)}</th>' for x in head)
    b = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'


fits = Counter(l['fit'] for l in L)
cat_fit = defaultdict(Counter)
for l in L: cat_fit[l['cat']][l['fit']] += 1
cat_rows = [[e(c), str(sum(v.values())), str(v['A']), str(v['B']), str(v['C'])] for c, v in sorted(cat_fit.items(), key=lambda x: -sum(x[1].values()))]
cat_rows.append(['<b>Total</b>', f'<b>{len(L)}</b>', f'<b>{fits["A"]}</b>', f'<b>{fits["B"]}</b>', f'<b>{fits["C"]}</b>'])
band_order = ['0-3 mi', '3-7 mi', '7-15 mi', 'over 15 mi', 'not placed']
bands = Counter(l['band'] for l in L)
band_rows = [[b, str(bands[b]), str(sum(1 for l in L if l['band'] == b and l['fit'] == 'A')), str(sum(1 for l in L if l['band'] == b and l['fit'] == 'B')), str(sum(1 for l in L if l['band'] == b and l['fit'] == 'C'))] for b in band_order if bands[b]]
reach = [['A phone', str(st['withPhone'])], ['A general email from their own site', str(st['withEmail'])], ['A website', str(st['withSite'])],
         ['Website read by the desk look-up', str(st['sitesRead'])], ['A person’s address seen on the site and left out', str(st['personMailLeftOut'])]]

top = [[str(l['rank']), f"<b>{e(l['name'])}</b><br><span class='sm'>{e(l['addr'])}</span>", e(l['cat']), e(l['miles'] if l['miles'] is not None else '?'),
        f"{l['fit']} · {l['score']}", e(l['why']), e(l['phone']) + ('<br><span class="sm">' + e(l['contacts'][0]['email']) + '</span>' if l['contacts'] else '')] for l in L[:50]]

dc = Counter(d['why'] for d in drops)
WHY = {'on the desk': 'Already on the desk (any list, live or removed, or the Expo leads): same name, website, phone or dealer group',
       'duplicate in the source': 'The same business twice in the sources (branches, map points of one company, a clinic of a hospital on the list)',
       'sponsor chain': 'A branch of a current or past Peak sponsor', 'competitor': 'Peak’s competitors: pickleball, tennis, racquet clubs, YMCA, Life Time',
       'not a fit': 'Not a sponsor fit or sensitive to approach (addiction, dialysis, psychiatry, fertility, smoke shop, pawn)',
       'no way to reach': 'No phone, email or website in the public sources (map points only)', 'below the cut': 'Below the cut: their category already had its best (caps keep restaurants and doctors from crowding out the sponsor-like trades)'}
drop_rows = [[e(WHY.get(k, k)), str(v)] for k, v in dc.most_common()]
names = lambda why: ', '.join(sorted({e(d['name']) for d in drops if d['why'] == why}))
desk_by = Counter(d['detail'].split(' as ')[0].replace('same ', '') for d in drops if d['why'] == 'on the desk')
desk_lists = Counter(d['detail'].split('(')[-1].rstrip(')').replace(' found after reading the site', '') for d in drops if d['why'] == 'on the desk' and '(' in d['detail'])
emp_drop = [d for d in drops if d['src'] == 'employers']

fc = [['OpenStreetMap businesses within 15 miles of Chapel Hills Mall (Overpass API, read 30 Nov 2026)', 'Verified (source snapshot kept)', 'sources/osm-15mi-2026-11-30.json; query in sources/overpass-query.txt. Distances are straight-line miles from the mall (38.9475, -104.7956).'],
      ['Phones and general emails', 'Verified at source', f"Phones are OpenStreetMap’s or the first on the company’s own site; emails only when published on the company’s own site and a role inbox (info@, hello@, office@ ...). {st['personMailLeftOut']} sites showed only a person’s address: left out. No email was guessed; no Hunter, Apollo or people-search."],
      ['Website reads', 'Verified', f"{st['sitesRead']} sites read with the desk’s own look-up (app/api/scan.php: robots.txt obeyed, public sites only). Sites that refused (403), timed out or asked robots not to read them keep the OpenStreetMap phone only."],
      ['Dedupe against the desk', 'Verified', f"Checked against the desk’s read-only data of 30 Nov: {st['deskCounts']['sponsor']['live']} sponsor cards + {st['deskCounts']['sponsor']['removed']} removed, {st['deskCounts']['expo']['live']} Expo leads; by name, website domain (also the domains of the cards’ contact emails) and every phone on a card. A final name and id check against the same data found no clash."],
      ['OCC Brewing was first dropped as “a branch of OCC” (Orthopedic Centers of Colorado)', 'Corrected', 'It is a brewery in Old Colorado City. The rule now matches Orthopedic Centers by full name only.'],
      ['Broadmoor Valley Dental Care was first dropped as a competitor (“Broadmoor”)', 'Corrected', 'Only The Broadmoor resort itself counts (it has its own courts).'],
      ['“Cheyenne” (a restaurant) was first matched to Cheyenne Mountain Resort on the desk', 'Corrected', 'Short names no longer match a longer desk name.'],
      ['VASA Fitness was first dropped as a competitor', 'Corrected', 'VASA is a gym, not a racquet club; left to the normal fitness ranking.'],
      ['Bob Penkhus Volvo (OpenStreetMap: “Volvo”) and the Bob Penkhus group', 'Dropped', 'Same dealer group as Bob Penkhus Mazda, already on the desk (Brandon called them 29 Oct).'],
      ['National head-office phones for Northrop Grumman (703) and Lockheed Martin (800)', 'Corrected', 'Read from their career pages; not a local main line, so left blank. The card says to start from the website or an introduction.'],
      ['Children’s Hospital, St. Francis–Interquest and Peak Vista had their clinics on the map too', 'Corrected', 'One card per organisation: the hospital row kept, its clinics dropped as duplicates.'],
      ['Christy Sports, Sportsman’s Warehouse, Natural Grocers', 'Corrected', 'The research notes say single stores well under 100 staff: scored as chain stores, not big employers.'],
      ['OpenStreetMap listings can be out of date', 'Unresolved', 'A listing whose website did not answer is marked “check it is still open” and scored 2 lower (5 in the batch). Bally Total Fitness (rank ' + str(next((l['rank'] for l in L if 'Bally' in l['name']), '?')) + ') is on the map but the chain’s US clubs are widely reported closed; check before calling.'],
      ['Employer staff figures', 'Dated', 'Several are old (2013-2019) or statewide, and each says so on the card. Those with conflicting sources are left blank (Focus on the Family, Air Academy CU).'],
      ['Some employer addresses', 'Unresolved', 'Lockheed, Philips, Boeing (no street number), Security Service FCU, Compassion and some stores: from third-party listings or search excerpts, each flagged in the card’s note. Four employers have no mileage (not placed).']]
efc = [[e(x.get('claim', '')), e(x.get('status', '')), e(x.get('note', '')) + ('<br><span class="sm">' + e(x.get('source', ''))[:160] + '</span>' if x.get('source') else '')] for x in C.get('empFactcheck', [])]

css = """<style>
body{font-size:10.5pt} table{font-size:9pt;width:100%} td,th{vertical-align:top} .sm{font-size:8pt;color:#555}
.top td:nth-child(1){width:22px}.top td:nth-child(4){width:30px}.top td:nth-child(5){width:38px}.top td:nth-child(7){width:105px}
.two{display:flex;gap:18px}.two>div{flex:1} h2{break-after:avoid} tr{break-inside:avoid} .names{font-size:8.5pt;line-height:1.35}
</style>"""
H = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Peak sponsor Batch 2 (for review)</title>{css}</head><body>
<header class="tv-top"><div><div class="tv-brand"><tv-mark></tv-mark><span class="tv-wm">Traverse</span></div>
<div class="tv-kicker">Peak Pickleball · sponsor desk</div><h1>Batch 2 (Dec): {len(L)} new sponsor prospects</h1></div>
<div class="tv-meta"><b>For Matthew’s review</b>Built 30 Nov 2026 · held, not on the desk</div></header><div class="tv-bar"></div>
<div class="tv-callout"><div class="tv-label">Bottom line</div>
{len(L)} companies in greater Colorado Springs that are not on the desk today: {sum(1 for l in L if 'openstreetmap' in l['source'])} lookalikes of Peak’s current and past sponsors
and {sum(1 for l in L if 'openstreetmap' not in l['source'])} larger employers for bigger packages. Fit A {fits['A']}, B {fits['B']}, C {fits['C']}.
{st['withPhone']} have a phone, {st['withEmail']} a general inbox from their own site. Nothing has been loaded, emailed, queued or assigned.
Once you approve, they go on the desk as their own list, “Batch 2 (Dec)”, all at To contact and owned by nobody.</div>

<h2>What is in it</h2>
<div class="two"><div>{table(['Category', 'Companies', 'A', 'B', 'C'], cat_rows)}</div>
<div>{table(['From Peak', 'Companies', 'A', 'B', 'C'], band_rows)}<br>{table(['How to reach', 'Companies'], reach)}
<p class="sm">Fit is out of 10: the category’s weight from the first lookalike list (PT, chiro, sporting goods, car dealers and home services highest), +2 under 3 miles,
+1 under 7, +1 a website, +1 local (not a chain). Employers: 6, +2 at 400+ staff, +1 at 100+, +1 under 7 miles, +1 for banks, hospitals, sporting goods and dealers.
A = 9-10, B = 7-8, C = 6 or less. It is our rating, not theirs.</p></div></div>

<h2>The top 50</h2>
{table(['#', 'Company', 'Category', 'Mi', 'Fit', 'Why', 'Phone / email'], top, 'top')}
<p class="sm">The other {len(L) - 50} are in batch-2.csv (same folder), best first.</p>

<h2>What was dropped, and why</h2>
{table(['Reason', 'Count'], drop_rows)}
<p class="names"><b>Already on the desk</b> by {', '.join(f'{k} ({v})' for k, v in desk_by.most_common())}. Which lists they were on: {', '.join(f'{e(k)} {v}' for k, v in desk_lists.most_common(8))}.</p>
<p class="names"><b>Branches of Peak sponsors:</b> {names('sponsor chain')}.</p>
<p class="names"><b>Competitors:</b> {names('competitor')}.</p>
<p class="names"><b>Not a fit:</b> {names('not a fit')}.</p>
<p class="names"><b>From the employer research:</b> {', '.join(e(d['name']) + ' (' + e(d['detail']) + ')' for d in emp_drop)}.</p>

<h2>Sources and licences</h2>
<ul>
<li><b>OpenStreetMap</b> (business names, categories, addresses, many phones and websites): © OpenStreetMap contributors, Open Database Licence (ODbL) 1.0, openstreetmap.org/copyright. The credit stays on each card’s source line and in the batch file. Read through the Overpass API on 30 Nov 2026.</li>
<li><b>Each company’s own website</b> (phones, general inboxes): read once by the desk’s free look-up; robots.txt obeyed. Facts about the business only.</li>
<li><b>Employer research</b> (sources/employers.json): company sites, newsrooms and fact sheets, the Gazette, Denver Gazette / Colorado Politics, New Falcon Herald, El Paso County’s 2024 annual financial report. Every row lists the pages it came from. The Chamber & EDC publishes no current largest-employers list; none was used.</li>
<li><b>Mileage for employers</b>: US Census geocoder (public domain); five that it could not place from OpenStreetMap Nominatim (ODbL).</li>
<li><b>Not used</b>: Hunter, Apollo or any paid tool; any people-search; the Traverse, Sixfold or Surge lists.</li></ul>

<h2>Fact-check log</h2>
{table(['What', 'Status', 'Note'], fc)}
<h2>Fact-check log: employer research ({len(efc)} rows)</h2>
{table(['Claim', 'Status', 'Note and source'], efc)}

<h2>To put it on the desk (after your OK)</h2>
<ol class="tv-steps"><li><b>Teach the page the new list</b>Apply batches/batch-2-2026-12/ui-list-chip.patch (a “Batch 2 (Dec)” list chip, label and board column), run the desk tests, commit and deploy. Tested on a throwaway copy of the desk: the chip shows 194, cards open, no page errors.</li>
<li><b>Load it</b><code>bash matthew/peak-pickleball-sponsorship/tools/load-batch2.sh</code> (a dry run) then the same with <code>--go</code>. It backs up seed.json, adds the batch as its own list and checks that every other card, owner, touch and log row is unchanged; it ends “load: OK”.</li>
<li><b>Undo</b>Copy back seed.json.before-batch2-&lt;time&gt; and run <code>php desk.php rebuild</code>. Nobody’s work is touched either way.</li></ol>
<div class="tv-foot"><span>Peak sponsor desk · Batch 2 (Dec)</span><span>Built 30 Nov 2026 · business data only</span></div>
</body></html>"""
(D / 'batch-2-review.html').write_text(H, encoding='utf-8')
print(D / 'batch-2-review.html')
