"""Peak Pickleball Christmas card: real Peak photos (Labor Day BBQ Bash folder) + navy holiday panel + Peak's own white logo (untouched).
Feed 1080x1350 and Story 1080x1920."""
import random, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter

SRC = sys.argv[1]; OUT = sys.argv[2]; LOGO = sys.argv[3]
NAVY = (31, 61, 103); CYAN = (35, 197, 226); DEEP = (18, 36, 64); WHITE = (255, 255, 255)
F = '/home/yard/.local/share/fonts/'
script = lambda s: ImageFont.truetype(F + 'GreatVibes-Regular.ttf', s)
semi = lambda s: ImageFont.truetype(F + 'gr/Montserrat-SemiBold.ttf', s)
xbold = lambda s: ImageFont.truetype(F + 'gr/Montserrat-ExtraBold.ttf', s)

def photo(name, w, h, cy=0.45, z=1.0):
    im = ImageOps.exif_transpose(Image.open(f'{SRC}/{name}.JPG')).convert('RGB')
    s = max(w / im.width, h / im.height) * z; im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = (im.width - w) // 2 + round(getattr(photo, 'dx', 0)); y = max(0, min(im.height - h, round(im.height * cy - h / 2)))
    return im.crop((x, y, x + w, y + h))

def flake(d, x, y, r, a):
    import math
    col = (255, 255, 255, a)
    for k in range(6):
        t = math.pi / 3 * k; ex, ey = x + r * math.cos(t), y + r * math.sin(t)
        d.line((x, y, ex, ey), fill=col, width=max(2, r // 9))
        for f in (0.55,):
            bx, by = x + r * f * math.cos(t), y + r * f * math.sin(t)
            for s in (-1, 1):
                u = t + s * math.pi / 4; d.line((bx, by, bx + r * 0.3 * math.cos(u), by + r * 0.3 * math.sin(u)), fill=col, width=max(2, r // 11))

def spaced(d, xy, text, font, fill, track, anchor_center_w=None):
    w = sum(d.textlength(c, font=font) for c in text) + track * (len(text) - 1)
    x = (anchor_center_w - w) / 2 if anchor_center_w else xy[0]; y = xy[1]
    for c in text:
        d.text((x, y), c, font=font, fill=fill); x += d.textlength(c, font=font) + track
    return w

def card(W, H, photo_h, out):
    c = Image.new('RGB', (W, H), NAVY)
    g = 10
    # photos: big group on the court left, two stacked right
    if H < 1500:
        lw = round(W * 0.56)
        c.paste(photo('IMG_4402', lw, photo_h, 0.60), (0, 0))
        rh = (photo_h - g) // 2
        c.paste(photo('IMG_4406', W - lw - g, rh, 0.58), (lw + g, 0))
        c.paste(photo('IMG_4409', W - lw - g, photo_h - rh - g, 0.56), (lw + g, rh + g))
    else:
        th = round(photo_h * 0.5); hw = (W - g) // 2
        c.paste(photo('IMG_4402', W, th, 0.49), (0, 0))
        c.paste(photo('IMG_4406', hw, photo_h - th - g, 0.58), (0, th + g))
        c.paste(photo('IMG_4409', W - hw - g, photo_h - th - g, 0.56), (hw + g, th + g))
    # panel: soft vertical gradient navy -> deep
    panel = Image.new('RGB', (W, H - photo_h), NAVY); pd = ImageDraw.Draw(panel)
    for y in range(panel.height):
        t = y / max(1, panel.height - 1); pd.line((0, y, W, y), fill=tuple(round(NAVY[i] + (DEEP[i] - NAVY[i]) * t) for i in range(3)))
    c.paste(panel, (0, photo_h))
    # fade the photo bottom into the panel
    fade = Image.new('RGBA', (W, 170), (0, 0, 0, 0)); fd = ImageDraw.Draw(fade)
    for y in range(170): fd.line((0, y, W, y), fill=NAVY + (round(255 * (y / 169) ** 1.6),))
    c.paste(fade, (0, photo_h - 170), fade)
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    rnd = random.Random(25)
    for _ in range(26):
        x = rnd.randint(20, W - 20); y = rnd.randint(photo_h + 10, H - 20); r = rnd.choice([6, 8, 10, 13, 17])
        flake(od, x, y, r, rnd.randint(40, 95))
    c.paste(ov, (0, 0), ov)
    d = ImageDraw.Draw(c)
    # cyan rule at the photo edge
    d.rectangle((0, photo_h - 4, W, photo_h + 2), fill=CYAN)
    lgh = round(Image.open(LOGO).height * round(W * 0.62) / Image.open(LOGO).width)
    fs = 150 if H < 1500 else 168
    block = 48 + fs * 1.18 + 58 + lgh
    top = photo_h + (H - photo_h - block) / 2 - 6
    spaced(d, (0, top), 'WE WISH YOU A', semi(34), CYAN, 9, W)
    f = script(fs)
    mc = 'Merry Christmas'; tw = d.textlength(mc, font=f)
    while tw > W - 90: f = script(f.size - 4); tw = d.textlength(mc, font=f)
    ty = top + 48
    d.text(((W - tw) / 2 + 3, ty + 4), mc, font=f, fill=(10, 22, 40))
    d.text(((W - tw) / 2, ty), mc, font=f, fill=WHITE)
    fy = ty + f.size * 1.18
    spaced(d, (0, fy), 'FROM ALL OF US AT', semi(28), (205, 222, 240), 7, W)
    lg = Image.open(LOGO).convert('RGBA'); lw2 = round(W * 0.62); lg = lg.resize((lw2, round(lg.height * lw2 / lg.width)), Image.LANCZOS)
    c.paste(lg, ((W - lw2) // 2, round(fy + 58)), lg)
    c.save(out, quality=92)

card(1080, 1350, 780, f'{OUT}/peak-merry-christmas-feed.jpg')
card(1080, 1920, 1180, f'{OUT}/peak-merry-christmas-story.jpg')
