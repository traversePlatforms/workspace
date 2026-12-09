import subprocess, os, sys, json, tempfile
from PIL import Image
OUT = sys.argv[1]
pv = os.path.join(OUT, 'previews')
man = json.load(open(os.path.join(pv, 'manifest.json')))
for m in man:
    f = m['file']; png = os.path.join(pv, f + '.png')
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=' + tempfile.mkdtemp(), '--allow-file-access-from-files',
                    '--force-device-scale-factor=1', '--window-size=640,3200', '--virtual-time-budget=4000', '--screenshot=' + png,
                    'file://' + os.path.join(pv, 'html', f + '.html')], check=True, capture_output=True)
    im = Image.open(png).convert('RGB'); w, h = im.size
    bg = im.getpixel((2, h - 2)); px = im.load(); last = 0
    for y in range(h - 1, 0, -1):
        if any(px[x, y] != bg for x in range(0, w, 3)):
            last = y; break
    im.crop((0, 0, w, min(h, last + 24))).save(png, optimize=True)
    print(f, im.crop((0, 0, w, min(h, last + 24))).size)
