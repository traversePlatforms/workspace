#!/usr/bin/env python3
"""Peak Design studio, the Drive copy (10 Dec 2026): make the server's copies of Peak's Drive pictures.

    python3 -I design-drive-prep.py <raw dir> <out dir> < list.tsv > meta.jsonl

list.tsv: one line per picture: <hid>\t<path in the Drive>\t<modtime>. Each <raw dir>/<path> is read (as rclone copied it down), turned
upright, made at most 2000 px on its long side and saved again as <out>/files/<hid>.jpg (or .png when it has see-through parts), with
a 360 px <out>/thumbs/<hid>.jpg. Saving again keeps the picture only: no EXIF, no GPS, no camera data. One JSON line per picture on
stdout (hid, name, folder, w, h, ext, mtime, bytes) or {"hid", "skip": why}. Never touches the Drive: it only reads <raw dir>."""
import json, os, sys
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 120_000_000
raw, out = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(out, 'files'), exist_ok=True)
os.makedirs(os.path.join(out, 'thumbs'), exist_ok=True)
NAVY = (31, 61, 103)
for line in sys.stdin:
    line = line.rstrip('\n')
    if not line:
        continue
    hid, path, mtime = (line.split('\t') + ['', '', ''])[:3]
    src = os.path.join(raw, path)
    try:
        with Image.open(src) as im:
            im.load()
            try:
                im = ImageOps.exif_transpose(im)
            except Exception:  # a broken EXIF block: the picture as it is
                pass
            alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
            if alpha:
                im = im.convert('RGBA')
                if im.getextrema()[3][0] == 255:
                    alpha = False
            im = im.convert('RGBA') if alpha else im.convert('RGB')
            im.thumbnail((2000, 2000), Image.LANCZOS)
            ext = 'png' if alpha else 'jpg'
            dst = os.path.join(out, 'files', hid + '.' + ext)
            if alpha:
                im.save(dst, 'PNG', optimize=True)
            else:
                im.save(dst, 'JPEG', quality=82, optimize=True, progressive=True)
            th = im.copy()
            th.thumbnail((360, 360), Image.LANCZOS)
            if alpha:
                bg = Image.new('RGB', th.size, NAVY)
                bg.paste(th, mask=th.split()[3])
                th = bg
            th.convert('RGB').save(os.path.join(out, 'thumbs', hid + '.jpg'), 'JPEG', quality=75, optimize=True)
            w, h = im.size
        folder, name = os.path.split(path)
        print(json.dumps({'hid': hid, 'name': name, 'folder': folder.strip(), 'w': w, 'h': h, 'ext': ext, 'mtime': mtime, 'bytes': os.path.getsize(dst)}), flush=True)
    except Exception as e:  # a picture PIL can't read is left out and counted
        print(json.dumps({'hid': hid, 'skip': type(e).__name__, 'name': os.path.basename(path)}), flush=True)
