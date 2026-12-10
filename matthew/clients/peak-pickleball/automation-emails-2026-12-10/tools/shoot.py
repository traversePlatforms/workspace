#!/usr/bin/env python3
"""Screenshots of a few preview copies, desktop (640 wide) and phone (390 wide). Fresh Chrome profile per shot."""
import subprocess, os, sys, tempfile, shutil
from PIL import Image
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); pv = os.path.join(OUT, 'previews')
CH = shutil.which('google-chrome') or shutil.which('chromium')
for base in sys.argv[1:]:
    for tag, w in (('desktop', 660), ('phone', 390)):
        png = os.path.join(pv, '%s-%s.png' % (base, tag)); prof = tempfile.mkdtemp()
        subprocess.run([CH, '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=' + prof, '--allow-file-access-from-files',
                        '--force-device-scale-factor=1', '--window-size=%d,4200' % w, '--virtual-time-budget=4000', '--screenshot=' + png,
                        'file://' + os.path.join(pv, 'html', base + '.html')], check=True, capture_output=True)
        shutil.rmtree(prof, ignore_errors=True)
        im = Image.open(png).convert('RGB'); W, H = im.size; bg = im.getpixel((2, H - 2)); px = im.load(); last = 0
        for y in range(H - 1, 0, -1):
            if any(px[x, y] != bg for x in range(0, W, 3)): last = y; break
        im.crop((0, 0, W, min(H, last + 24))).save(png, optimize=True); print(png, W, last)
