#!/usr/bin/env python3
"""Builds PLAN.md (post section), preview.html and calendar-manifest.json from posts.json.
usage: python3 -I tools/make-plan.py   (run after build-media.py)
The calendar manifest loads every post as an unapproved DRAFT through traverse/post-calendar/tools/pc.mjs import."""
import json, os, html, datetime, subprocess

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
posts = json.load(open(os.path.join(ROOT, 'posts.json'), encoding='utf-8'))
MEDIA = os.path.join(ROOT, 'media')


def files(p):
    s = p['slug']
    if os.path.exists(os.path.join(MEDIA, s + '.mp4')): return ['media/' + s + '.mp4']
    if os.path.exists(os.path.join(MEDIA, s + '.jpg')): return ['media/' + s + '.jpg']
    return sorted('media/' + f for f in os.listdir(MEDIA) if f.startswith(s + '-') and f.endswith('.jpg'))


def dur(f):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', os.path.join(ROOT, f)], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def when(p):
    d = datetime.datetime.strptime(p['date'] + ' ' + p['time'], '%Y-%m-%d %H:%M')
    return d.strftime('%a %-d %b %Y, %-I:%M %p MT').replace(':00 ', ' ')


# ---- calendar manifest (drafts only; pc.mjs signs in with the editor code, which can never approve)
man = []
for p in posts:
    fs = files(p)
    item = {'brand': 'peak', 'key': 'peak-month-poc-' + p['slug'], 'date': p['date'], 'time': p['time'], 'targets': ['fb', 'ig'],
            'fb_caption': p['caption'], 'ig_caption': p['caption'],
            'note': 'PROOF OF CONCEPT, do not approve (Matthew 3 Dec: nothing posts). ' + ('HOLD/notes: ' + p['hold'] if p['hold'] and p['hold'] != 'None.' else '')}
    if len(fs) > 1: item.update(type='photoset', images=fs)
    else: item.update(type='single', image=fs[0])
    man.append(item)
json.dump(man, open(os.path.join(ROOT, 'calendar-manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---- PLAN.md post section
rows, body = [], []
for p in posts:
    fs = files(p)
    extra = f" ({dur(fs[0]):.0f} s)" if fs[0].endswith('.mp4') else (f" ({len(fs)} photos)" if len(fs) > 1 else '')
    flag = ' **HOLD**' if '[HOLD' in p['caption'] or p['hold'].startswith('HOLD') else ''
    rows.append(f"| {p['n']} | {when(p)} | {p['format']}{extra} | {p['pillar']} | {p['caption'].splitlines()[0]}{flag} |")
    src = '\n'.join(f"  - `{s}`" for s in p['sources'])
    out = ', '.join(f'`{f}`' for f in fs)
    body.append(f"""### {p['n']}. {when(p)}: {p['caption'].splitlines()[0]}

- **Platforms:** Instagram + Facebook (same caption, as Peak does now)
- **Format:** {p['format']}{extra} · **Pillar:** {p['pillar']}
- **From Cammie's plan:** {p['cammie']}
- **Media (Peak's Drive, "Peak Brand & Marketing Library"):**
{src}
- **Prepared file:** {out}
- **Why:** {p['why']}
- **Check / HOLD:** {p['hold']}

```
{p['caption']}
```
""")
open(os.path.join(ROOT, 'plan-posts.md.part'), 'w', encoding='utf-8').write(
    '| # | When | Format | Pillar | Hook |\n|---|---|---|---|---|\n' + '\n'.join(rows) + '\n\n## The posts\n\n' + '\n'.join(body))

# ---- preview.html (IG-style month grid, local thumbnails)
tiles = []
for p in posts:
    fs = files(p); vid = fs[0].endswith('.mp4')
    thumb = 'media/thumbs/' + p['slug'] + '.jpg'
    badge = 'Reel' if vid else ('Carousel · %d' % len(fs) if len(fs) > 1 else 'Single')
    hold = '<span class="hold">HOLD</span>' if ('[HOLD' in p['caption'] or p['hold'].startswith('HOLD')) else ''
    media = (f'<video src="{html.escape(fs[0])}" poster="{thumb}" muted loop playsinline preload="none" onmouseover="this.play()" onmouseout="this.pause()"></video>' if vid
             else f'<img src="{html.escape(fs[0])}" loading="lazy" alt="">')
    tiles.append(f'''<article><div class="m">{media}<span class="b">{badge}</span>{hold}</div>
<div class="t"><b>{html.escape(when(p))}</b><i>{html.escape(p['pillar'])}</i></div>
<p>{html.escape(p['caption']).replace(chr(10), '<br>')}</p></article>''')
counts = {}
for p in posts: counts[p['format']] = counts.get(p['format'], 0) + 1
summary = ' · '.join(f'{v} {k}{"s" if v > 1 else ""}' for k, v in counts.items())
page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peak Pickleball: month of posts (proof of concept)</title>
<style>
:root{{--cyan:#23C5E2;--navy:#1F3D67;--ink:#231F20}}
body{{margin:0;font:15px/1.45 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:#f4f6f8}}
header{{background:var(--navy);color:#fff;padding:20px 24px}} header h1{{margin:0 0 4px;font-size:22px}} header p{{margin:0;opacity:.85}}
.poc{{display:inline-block;background:var(--cyan);color:var(--ink);font-weight:700;padding:3px 8px;border-radius:4px;margin-top:8px}}
main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px;padding:22px;max-width:1500px;margin:0 auto}}
article{{background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px #0002}}
.m{{position:relative;aspect-ratio:4/5;background:#000}} .m img,.m video{{width:100%;height:100%;object-fit:cover;display:block}}
.b{{position:absolute;top:8px;right:8px;background:#000a;color:#fff;font-size:12px;padding:2px 7px;border-radius:10px}}
.hold{{position:absolute;top:8px;left:8px;background:#ffcc00;color:#000;font-weight:700;font-size:12px;padding:2px 7px;border-radius:10px}}
.t{{display:flex;justify-content:space-between;gap:8px;padding:10px 12px 0;font-size:13px}} .t i{{color:var(--navy);font-style:normal}}
article p{{margin:6px 12px 14px;font-size:13.5px;white-space:normal}}
</style></head><body>
<header><h1>Peak Pickleball · 4 Dec 2026 to 3 Jan 2027</h1>
<p>{len(posts)} feed posts for Instagram + Facebook: {summary}. Real Peak photos and video only. Hover a Reel to play it.</p>
<span class="poc">PROOF OF CONCEPT: nothing posted or scheduled</span></header>
<main>
{chr(10).join(tiles)}
</main></body></html>'''
open(os.path.join(ROOT, 'preview.html'), 'w', encoding='utf-8').write(page)
print('manifest', len(man), '| preview', len(tiles), '|', summary)
