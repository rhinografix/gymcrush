#!/usr/bin/env python3
"""Render Gym Crush App Store screenshots from website screen captures.
Usage: render.py <screens_dir> <icon> <out_dir>
"""
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

SRC, ICON, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
FONT_B = "/Users/ryanadvantage/Desktop/Github/gymbro/gymcrush/app-store/fonts/InterDisplay-Bold.otf"
FONT_SB = "/Users/ryanadvantage/Desktop/Github/gymbro/gymcrush/app-store/fonts/InterDisplay-SemiBold.otf"
FONT_M = "/Users/ryanadvantage/Desktop/Github/gymbro/gymcrush/app-store/fonts/InterDisplay-Medium.otf"
if not os.path.exists(FONT_SB):
    FONT_SB = FONT_B

TOP, MID, BOT = (13, 112, 140), (16, 75, 92), (18, 28, 31)
CYAN = (139, 227, 250)
WHITE = (255, 255, 255)
GREY = (190, 214, 220)


def load(name):
    for ext in (".webp", ".jpg", ".png"):
        p = os.path.join(SRC, name + ext)
        if os.path.exists(p):
            return Image.open(p).convert("RGB")
    raise FileNotFoundError(name)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def background(W, H, glow_xy, seed=1):
    # vertical brand gradient
    g = Image.new("RGB", (1, 256))
    for y in range(256):
        t = y / 255
        c = lerp(TOP, MID, t / 0.45) if t < 0.45 else lerp(MID, BOT, (t - 0.45) / 0.55)
        g.putpixel((0, y), c)
    bg = g.resize((W, H), Image.BICUBIC)
    # cyan glow
    glow = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(glow)
    gx, gy = glow_xy
    r = int(W * 0.55)
    d.ellipse((gx - r, gy - r, gx + r, gy + r), fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(W * 0.22))
    bg = Image.composite(Image.new("RGB", (W, H), (43, 214, 217)), bg, glow.point(lambda v: v * 0.55))
    # fine particles
    rnd = random.Random(seed)
    pts = Image.new("L", (W, H), 0)
    pd = ImageDraw.Draw(pts)
    for _ in range(int(W * H / 9000)):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        s = rnd.uniform(0.8, 2.4) * W / 1320
        pd.ellipse((x - s, y - s, x + s, y + s), fill=rnd.randint(30, 110))
    bg = Image.composite(Image.new("RGB", (W, H), CYAN), bg, pts)
    return bg


def rounded_mask(size, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), r, fill=255)
    return m


def phone(screen, width):
    """Return RGBA phone mockup whose screen is `width` px wide."""
    s = width / 900
    sh = int(screen.height * width / screen.width)
    scr = screen.resize((width, sh), Image.LANCZOS)
    bez = int(26 * s)
    rim = int(6 * s)
    W, H = width + 2 * (bez + rim), sh + 2 * (bez + rim)
    R = int(150 * s)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # titanium rim
    rimimg = Image.new("RGBA", (W, H))
    rd = ImageDraw.Draw(rimimg)
    for y in range(H):
        t = y / H
        rd.line([(0, y), (W, y)], fill=lerp((120, 150, 160), (40, 55, 60), t) + (255,))
    out.paste(rimimg, (0, 0), rounded_mask((W, H), R))
    body = Image.new("RGBA", (W - 2 * rim, H - 2 * rim), (6, 9, 10, 255))
    out.paste(body, (rim, rim), rounded_mask(body.size, R - rim))
    out.paste(scr, (rim + bez, rim + bez), rounded_mask(scr.size, R - rim - bez))
    return out


def watch(screen, width):
    s = width / 520
    sw = width
    sh = int(screen.height * sw / screen.width)
    scr = screen.resize((sw, sh), Image.LANCZOS)
    bez = int(34 * s)
    case = int(16 * s)
    cw, ch = sw + 2 * (bez + case), sh + 2 * (bez + case)
    band_w = int(cw * 0.78)
    band_h = int(220 * s)
    W, H = cw + int(30 * s), ch + 2 * band_h
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    bx = (cw - band_w) // 2
    for top in (True, False):
        y0, y1 = (0, band_h + 40 * s) if top else (H - band_h - 40 * s, H)
        band = Image.new("RGBA", (band_w, int(y1 - y0)))
        bd = ImageDraw.Draw(band)
        for y in range(band.height):
            t = y / band.height
            t = 1 - t if top else t
            bd.line([(0, y), (band_w, y)], fill=lerp((22, 46, 54), (8, 20, 24), t) + (255,))
        m = rounded_mask(band.size, int(40 * s))
        out.paste(band, (bx, int(y0)), m)
    # side button + crown
    d.rounded_rectangle((cw - 10 * s, band_h + ch * 0.22, cw + 26 * s, band_h + ch * 0.36), int(10 * s), fill=(150, 120, 90, 255))
    d.rounded_rectangle((cw - 10 * s, band_h + ch * 0.5, cw + 14 * s, band_h + ch * 0.66), int(8 * s), fill=(90, 100, 105, 255))
    R = int(110 * s)
    caseimg = Image.new("RGBA", (cw, ch))
    cd = ImageDraw.Draw(caseimg)
    for y in range(ch):
        cd.line([(0, y), (cw, y)], fill=lerp((170, 175, 170), (70, 75, 75), y / ch) + (255,))
    out.paste(caseimg, (0, band_h), rounded_mask((cw, ch), R))
    inner = Image.new("RGBA", (cw - 2 * case, ch - 2 * case), (0, 0, 0, 255))
    out.paste(inner, (case, band_h + case), rounded_mask(inner.size, R - case))
    out.paste(scr, (case + bez, band_h + case + bez), rounded_mask(scr.size, int(R * 0.55)))
    return out


def shadow(img, blur, alpha=150):
    a = img.split()[-1].point(lambda v: alpha if v else 0)
    pad = blur * 3
    sh = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", img.size, (0, 10, 14, 255)), (pad, pad), a)
    return sh.filter(ImageFilter.GaussianBlur(blur)), pad


def place(canvas, img, x, y, angle=0, blur=40):
    if angle:
        img = img.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh, pad = shadow(img, blur)
    canvas.alpha_composite(sh, (int(x - pad), int(y - pad + blur * 0.6)))
    canvas.alpha_composite(img, (int(x), int(y)))
    return img.size


def text_block(canvas, W, top, eyebrow, line1, line2, sub, s):
    d = ImageDraw.Draw(canvas)
    y = top
    if eyebrow:
        f = ImageFont.truetype(FONT_SB, int(40 * s))
        txt = "  ".join(eyebrow.upper())  # wide tracking
        txt = eyebrow.upper()
        # manual letter spacing
        spacing = 6 * s
        widths = [d.textlength(ch, font=f) + spacing for ch in txt]
        x = (W - (sum(widths) - spacing)) / 2
        for ch, w in zip(txt, widths):
            d.text((x, y), ch, font=f, fill=CYAN)
            x += w
        y += int(78 * s)
    fh = ImageFont.truetype(FONT_B, int(112 * s))
    for line, col in ((line1, WHITE), (line2, CYAN)):
        if not line:
            continue
        w = d.textlength(line, font=fh)
        if w > W * 0.9:
            fh2 = ImageFont.truetype(FONT_B, int(112 * s * W * 0.9 / w))
        else:
            fh2 = fh
        w = d.textlength(line, font=fh2)
        d.text(((W - w) / 2, y), line, font=fh2, fill=col)
        y += int(128 * s)
    if sub:
        fs = ImageFont.truetype(FONT_M, int(46 * s))
        y += int(22 * s)
        for ln in sub.split("\n"):
            w = d.textlength(ln, font=fs)
            d.text(((W - w) / 2, y), ln, font=fs, fill=GREY)
            y += int(60 * s)
    return y


def chip(canvas, x, y, label, s, icon=None, anchor="l"):
    d = ImageDraw.Draw(canvas)
    f = ImageFont.truetype(FONT_SB, int(40 * s))
    tw = d.textlength(label, font=f)
    padx, h = 36 * s, 92 * s
    dot = 30 * s
    w = tw + 2 * padx + dot + 20 * s
    if anchor == "r":
        x = x - w
    box = Image.new("RGBA", (int(w), int(h)), (0, 0, 0, 0))
    bd = ImageDraw.Draw(box)
    bd.rounded_rectangle((0, 0, w - 1, h - 1), int(h / 2), fill=(9, 33, 40, 235), outline=CYAN + (160,), width=max(2, int(3 * s)))
    bd.ellipse((padx, (h - dot) / 2, padx + dot, (h + dot) / 2), fill=CYAN)
    bd.text((padx + dot + 20 * s, h / 2), label, font=f, fill=WHITE, anchor="lm")
    place(canvas, box, x, y, blur=int(18 * s))


def finish(canvas, path):
    canvas.convert("RGB").save(path, "PNG", optimize=True)
    print("wrote", path, canvas.size)


# ---------------------------------------------------------------- slides
def slide(n, W, H):
    s = W / 1320
    c = background(W, H, (W * 0.5, H * 0.62), seed=n).convert("RGBA")
    hdr = int(150 * s)
    pw = int(940 * s)

    def phone_at(name, y_top, x_center=W / 2, width=pw, angle=0):
        p = phone(load(name), width)
        return place(c, p, x_center - p.width / 2 if not angle else x_center - p.rotate(angle, expand=True).width / 2, y_top, angle, blur=int(50 * s))

    if n == 1:
        # hero: icon + headline, two phones
        icon = Image.open(ICON).convert("RGBA").resize((int(150 * s),) * 2, Image.LANCZOS)
        icon.putalpha(ImageChops.multiply(icon.split()[-1], rounded_mask(icon.size, int(34 * s))))
        place(c, icon, (W - icon.width) / 2, hdr - 30 * s, blur=int(20 * s))
        y = text_block(c, W, hdr + 170 * s, None, "Every rep counted.", "Every PR earned.",
                       "Plan, lift and progress with\nthe tracker that tells you when to add weight.", s)
        back = phone(load("programs"), int(700 * s))
        place(c, back, W * 0.56, y + 150 * s, angle=-7, blur=int(40 * s))
        front = phone(load("today"), int(760 * s))
        place(c, front, W * 0.06, y + 70 * s, angle=4, blur=int(60 * s))
    elif n == 2:
        y = text_block(c, W, hdr, "Progressive overload", "Know your next weight", "before you load the bar.", None, s)
        phone_at("rest-timer", y + 60 * s)
        chip(c, W * 0.03, y + 330 * s, "Rest timer starts itself", s)
        chip(c, W * 0.97, y + 1800 * s, "Suggests when to add weight", s, anchor="r")
    elif n == 3:
        y = text_block(c, W, hdr, "Apple Watch · optional", "Reps counted", "from your wrist.", "Live heart rate, zones and calories,\nand one tap to log the set.", s)
        w1 = watch(load("watch-set"), int(560 * s))
        w2 = watch(load("watch-motion-counting"), int(640 * s))
        place(c, w1, -W * 0.07, y + 700 * s, angle=9, blur=int(40 * s))
        place(c, w2, W * 0.37, y + 260 * s, angle=-6, blur=int(50 * s))
    elif n == 4:
        y = text_block(c, W, hdr, "Plan", "Your program,", "built your way.", None, s)
        phone_at("programs", y + 70 * s)
        chip(c, W * 0.97, y + 420 * s, "Weekly programs", s, anchor="r")
        chip(c, W * 0.03, y + 1700 * s, "Supersets and circuits", s)
    elif n == 5:
        y = text_block(c, W, hdr, "Recover", "See which muscles", "are ready to work.", None, s)
        phone_at("recovery", y + 70 * s)
        chip(c, W * 0.03, y + 900 * s, "Recovery per muscle group", s)
    elif n == 6:
        y = text_block(c, W, hdr, "Progress", "Watch the streak grow.", "Then don't break it.", None, s)
        phone_at("calendar", y + 70 * s)
        chip(c, W * 0.97, y + 360 * s, "Syncs with Apple Health", s, anchor="r")
    elif n == 7:
        y = text_block(c, W, hdr, "Exercise library", "Every lift,", "every muscle mapped.", None, s)
        phone_at("exercise", y + 70 * s)
    return c


NAMES = {1: "hero", 2: "next-weight", 3: "watch", 4: "programs", 5: "recovery", 6: "streak", 7: "exercises"}

if __name__ == "__main__":
    only = sys.argv[4:] and [int(a) for a in sys.argv[4:]]
    for folder, (W, H) in {"iphone-6.9in_1320x2868": (1320, 2868), "iphone-6.3in_1206x2622": (1206, 2622)}.items():
        od = os.path.join(OUT, folder)
        os.makedirs(od, exist_ok=True)
        for n in NAMES:
            if only and n not in only:
                continue
            finish(slide(n, W, H), os.path.join(od, f"{n:02d}-{NAMES[n]}.png"))
        if only:
            break
