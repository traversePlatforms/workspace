#!/usr/bin/env python3
"""Peak Pickleball month POC (4 Dec 2026 - 3 Jan 2027): cut the Reels and prepare the photos.

Real footage and photos only (Peak's own Drive library, copied read-only). No AI, no added text, no music:
each Reel keeps its own on-court sound so Cammie can lay a trending sound over it in the app.

usage: python3 -I tools/build-media.py            (writes media/ and media/thumbs/ next to this tools/ folder)
Sources: SRC (the Drive copies in the old scratchpad) and GR (the Golden Ring video project's read-only library copies).
"""
import os, subprocess, sys
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'media')
THUMBS = os.path.join(OUT, 'thumbs')
SRC = os.environ.get('PEAK_SRC', '/tmp/claude-1000/-home-yard-main/3e5499a3-6a20-4e1e-a17e-4c243da3ee6e/scratchpad/peakpoc/media')
GR = os.path.join(HERE, '..', '..', '..', 'golden-ring-video-2026-11', 'source')
VET = os.path.join(SRC, 'photos', 'Tournaments ', "5th Annual Veteran's Tournament")
D1, D2, D3 = (os.path.join(VET, x) for x in ('Day 1 Singles Content ', 'Day 2 Gender Doubles Content ', 'Day 3 Mixed Doubles Content '))
LAB = os.path.join(SRC, 'photos', 'Holidays ', 'Labor Day BBQ Bash')
NEON = os.path.join(SRC, 'photos', 'Events ', 'Neon Nights ', 'Neon Nights ')
PIKES = os.path.join(SRC, 'photos', 'Tournaments ', 'Pike Peak or Bust Tournament ')
GFX = os.path.join(SRC, 'gfx')
VD2, VD3 = os.path.join(GR, 'library-veterans', 'd2'), os.path.join(GR, 'library-veterans', 'd3')

# Peak's Canon clips (MVI_*) were shot with the camera on its side: transpose=2 stands them up.
# Phone clips (IMG_*) and Cammie's ring clips carry rotation metadata, which ffmpeg applies by itself.
SIDE = 'transpose=2,'

# name: [(file, start s, length s or None for to-the-end, extra filter)]
REELS = {
    '02-2026-12-06-find-your-people': [(f'{SRC}/women/IMG_4738.MOV', 0, None, ''), (f'{SRC}/women/IMG_4743.MOV', 0, None, ''), (f'{SRC}/women/IMG_4746.MOV', 0, None, '')],
    '04-2026-12-08-paddle-line': [(f'{SRC}/random/IMG_4441.MOV', 0, None, ''), (f'{SRC}/random/IMG_4442.MOV', 0, None, '')],
    '05-2026-12-09-quick-hands': [(f'{VD2}/MVI_0817.MOV', 0, None, SIDE)],
    '06-2026-12-10-less-is-moore': [(f'{SRC}/moore/MVI_0159.MOV', 0, None, SIDE), (f'{SRC}/moore/MVI_0163.MOV', 0, None, SIDE), (f'{SRC}/moore/MVI_0167.MOV', 0, None, SIDE)],
    '09-2026-12-15-ppl-teaser': [(f'{VD3}/MVI_0012.MOV', 0, None, SIDE)],
    '10-2026-12-16-womens-play': [(f'{SRC}/women/IMG_4736.MOV', 0, None, ''), (f'{SRC}/women/IMG_4737.MOV', 0, None, '')],
    '11-2026-12-17-less-is-moore': [(f'{SRC}/moore/MVI_0185.MOV', 0, None, SIDE), (f'{SRC}/moore/MVI_0186.MOV', 0, None, SIDE), (f'{SRC}/moore/MVI_0187.MOV', 0, None, SIDE)],
    '13-2026-12-20-walk-into-peak': [(f'{SRC}/random/IMG_4445.MOV', 0, None, ''), (f'{SRC}/random/IMG_4441.MOV', 0, None, ''), (f'{SRC}/random/IMG_4444.MOV', 0, None, '')],
    '14-2026-12-21-holiday-footwork': [(f'{SRC}/learn/IMG_4232.MOV', 0, None, ''), (f'{SRC}/learn/IMG_4219.MOV', 0, None, '')],
    '15-2026-12-22-golden-ring-hero': [(f'{GR}/MVI_0149.mov', 0, None, ''), (f'{GR}/MVI_0150.mov', 0, None, ''), (f'{GR}/MVI_0151.mov', 0, None, '')],
    '16-2026-12-23-rally': [(f'{VD2}/MVI_0980.MOV', 0, None, SIDE), (f'{VD2}/MVI_0984.MOV', 0, None, SIDE)],
    '19-2026-12-29-resolution': [(f'{SRC}/women/IMG_4747.MOV', 0, None, '')],
    '20-2026-12-30-adaptive-play': [(f'{VD3}/MVI_0032.MOV', 0, None, SIDE), (f'{VD3}/MVI_0024.MOV', 0, None, SIDE)],
    '21-2026-12-31-front-desk': [(f'{SRC}/moore/MVI_0196.MOV', 0, None, SIDE)],
}

# name: (list of sources, aspect w/h to crop to or None to keep)
PHOTOS = {
    '01-2026-12-04-dupr-sessions': ([f'{D2}/_MG_0815.JPG', f'{D2}/_MG_0757.JPG', f'{D1}/_MG_0251.JPG', f'{D3}/_MG_0102.JPG'], 4 / 5),
    '03-2026-12-07-golden-ring': ([f'{GFX}/GoldenRing2027/Goldenringlogo2027.png'], None),
    '07-2026-12-11-christmas-cup': ([f'{GFX}/TheChristmasCup2026/Peak Pickleball Christmas Cup 2026 copy.png'], None),
    '08-2026-12-14-best-of-the-springs': ([f'{LAB}/IMG_4402.JPG', f'{LAB}/IMG_4395.JPG', f'{LAB}/IMG_4409.JPG', f'{LAB}/IMG_4407.JPG'], 4 / 5),
    '12-2026-12-18-new-years-teaser': ([f'{NEON}/IMG_4560.JPG', f'{NEON}/IMG_4566.JPG', f'{NEON}/IMG_4580.JPG', f'{NEON}/IMG_4591.JPG'], 4 / 5),
    '17-2026-12-25-merry-christmas': ([f'{D2}/_MG_0725.JPG'], 4 / 5),
    '18-2026-12-28-golden-ring-push': ([f'{GFX}/GoldenRing2027/Peak Pickleball Golden Ring Badge.png', f'{D2}/_MG_0973.JPG', f'{D2}/_MG_0641.JPG', f'{D3}/_MG_0029.JPG'], 1199 / 1312),
    '22-2027-01-01-happy-new-year': ([f'{NEON}/IMG_4563.JPG'], 4 / 5),
    '23-2027-01-03-thank-you-2026': ([f'{LAB}/IMG_4413.JPG', f'{PIKES}/IMG_5724.JPG', f'{D3}/_MG_0019 (1).JPG', f'{PIKES}/IMG_5771.JPG', f'{LAB}/IMG_4387.JPG'], 4 / 5),
}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit('ffmpeg failed: ' + r.stderr[-800:])


def reel(name, parts):
    out = os.path.join(OUT, name + '.mp4')
    args, chains, labels = ['ffmpeg', '-v', 'error', '-y'], [], ''
    for i, (f, ss, t, flt) in enumerate(parts):
        args += ['-ss', str(ss)] + (['-t', str(t)] if t else []) + ['-i', f]
        chains.append(f'[{i}:v]{flt}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,format=yuv420p[v{i}];'
                      f'[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo[a{i}];')
        labels += f'[v{i}][a{i}]'
    fc = ''.join(chains) + f'{labels}concat=n={len(parts)}:v=1:a=1[v][a]'
    run(args + ['-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21',
                '-profile:v', 'high', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-map_metadata', '-1', out])
    run(['ffmpeg', '-v', 'error', '-y', '-ss', '1', '-i', out, '-frames:v', '1', '-vf', 'scale=360:-2', os.path.join(THUMBS, name + '.jpg')])
    return out


def photo(src, out, aspect):
    im = ImageOps.exif_transpose(Image.open(src))
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA'); bg = Image.new('RGB', im.size, 'black'); bg.paste(im, mask=im.split()[-1]); im = bg
    im = im.convert('RGB')
    if aspect:
        w, h = im.size
        if w / h > aspect: nw = int(h * aspect); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else: nh = int(w / aspect); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    if im.width > 1440: im = im.resize((1440, round(im.height * 1440 / im.width)), Image.LANCZOS)
    im.save(out, 'JPEG', quality=88, optimize=True)   # no EXIF carried over: no camera or location data
    return im


if __name__ == '__main__':
    os.makedirs(THUMBS, exist_ok=True)
    only = sys.argv[1:]
    for name, parts in REELS.items():
        if only and name not in only: continue
        print('reel ', reel(name, parts))
    for name, (srcs, aspect) in PHOTOS.items():
        if only and name not in only: continue
        for k, s in enumerate(srcs):
            suffix = '' if len(srcs) == 1 else '-' + 'abcdefghij'[k]
            im = photo(s, os.path.join(OUT, name + suffix + '.jpg'), aspect)
            if k == 0: im.copy().resize((360, round(im.height * 360 / im.width))).save(os.path.join(THUMBS, name + '.jpg'), quality=80)
        print('photo', name, len(srcs))
