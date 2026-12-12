#!/usr/bin/env python3
# January 2027 Traverse posts (12 Dec 2026): crops of real app screenshots, made-up data only, for the post cards.
# Sources (all on invented data, checked by eye 12 Dec):
#  - traverse/videos/tools/out/demo-universal/raw/scene-*.png: the ONE local demo copy (made-up company Example Co, 555 numbers,
#    homeowner names hidden, real streets and house numbers swapped for made-up ones by mask-demo.mjs), 8 Nov 2026. Gitignored there,
#    so the crops are kept here.
#  - matthew/hiring-system/tests/hiring-cai5-demo-desktop-demo-dashboard.png: the Hiring desk's demo mode (invented applicants).
#    The location name is cropped off.
#  - the post calendar's own UI test (test/pc-ui-test.mjs, a throwaway local site): 03-post.png. The client name is cropped off and
#    the date on the Approve button is painted over with plain "Approve".
#   python3 traverse/drafts/january-2027-posts/crop-shots.py <pc-ui-test shots folder>
import sys, os
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
RAW = os.path.join(ROOT, 'traverse/videos/tools/out/demo-universal/raw')
OUT = os.path.join(HERE, 'src')
os.makedirs(OUT, exist_ok=True)
PCSHOTS = sys.argv[1] if len(sys.argv) > 1 else ''

def crop(src, box, name):
    im = Image.open(src).convert('RGB').crop(box)
    im.save(os.path.join(OUT, name), optimize=True)
    print(name, im.size)

r = lambda n: os.path.join(RAW, n)
crop(r('scene-04-desk.png'), (540, 0, 1440, 900), 'desk-map-card.png')          # intro: map + house card
crop(r('scene-02-phone.png'), (0, 590, 780, 1530), 'phone-roof-list.png')     # roofing: best doors first, each says why
crop(r('scene-05-phone.png'), (0, 120, 780, 1545), 'phone-lawn.png')          # lawn: size + property line
crop(r('scene-12-phone.png'), (0, 0, 780, 1300), 'phone-quote.png')           # quote: Good / Better / Best
crop(r('scene-13-phone.png'), (0, 700, 780, 1340), 'phone-sign.png')          # the homeowner signs
crop(r('scene-14-phone.png'), (0, 0, 780, 1380), 'phone-deposit.png')         # deposit and form
crop(r('scene-09-desk.png'), (0, 0, 1000, 900), 'desk-plan.png')              # plan: street ticked, assign
crop(r('scene-10-phone.png'), (0, 0, 780, 1530), 'phone-assigned.png')        # on the rep's phone
crop(r('scene-22-desk.png'), (260, 0, 1200, 900), 'desk-customer-emails.png') # aftercare email + review link
crop(r('scene-20-desk.png'), (440, 255, 1440, 900), 'desk-eod.png')           # end-of-day email (subject line with its date cropped off)
im = Image.open(os.path.join(OUT, 'desk-eod.png')); d = ImageDraw.Draw(im)   # the date under "End of day" painted out (seasonless pictures)
d.rectangle((222, 98, 420, 124), fill=im.getpixel((700, 110))); im.save(os.path.join(OUT, 'desk-eod.png'), optimize=True)
crop(r('scene-17-desk.png'), (230, 0, 1160, 900), 'desk-pipeline.png')          # every lead in one pipeline
crop(os.path.join(ROOT, 'matthew/hiring-system/tests/hiring-cai5-demo-desktop-demo-dashboard.png'), (15, 245, 800, 860), 'desk-hiring.png')

if PCSHOTS:
    im = Image.open(os.path.join(PCSHOTS, '03-post.png')).convert('RGB').crop((0, 250, 780, 1060))
    d = ImageDraw.Draw(im)
    # the Approve button (x 62-718, y 282-411 on the full shot = 32-161 here): same orange, plain "Approve"
    fill = im.getpixel((90, 50))
    d.rounded_rectangle((64, 34, 716, 159), radius=14, fill=fill)
    font = None
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(f): font = ImageFont.truetype(f, 34)
    w = d.textlength('Approve', font=font)
    d.text(((780 - w) / 2, 76), 'Approve', fill=(255, 255, 255), font=font)
    im.save(os.path.join(OUT, 'phone-posts-approve.png'), optimize=True)
    print('phone-posts-approve.png', im.size)
