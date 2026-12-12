#!/usr/bin/env python3
"""Gym Crush 1.0.1 screenshots for the new features: share card, widgets, iCloud backup.
Uses the look of ../render.py. Usage: python3 render_new.py   (writes next to this file)
Captures come from the simulator (captures/): the share images and widget images are the
app's own renders (DEBUG launch flag -GymBroRenderShare), the iCloud screen a screenshot.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
CAP = os.path.join(HERE, "captures")
sys.path.insert(0, os.path.dirname(HERE))
sys.argv = [sys.argv[0], CAP, "", HERE]
import render as R
from PIL import Image, ImageDraw, ImageFont


def cap(name):
    return Image.open(os.path.join(CAP, name))


def card(img, width, radius):
    """Rounded RGBA card from a flat render, `width` px wide."""
    h = int(img.height * width / img.width)
    im = img.convert("RGBA").resize((width, h), Image.LANCZOS)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), R.rounded_mask(im.size, radius))
    # thin cyan edge so the dark card separates from the dark background
    ImageDraw.Draw(out).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius,
                                          outline=R.CYAN + (90,), width=max(2, width // 300))
    return out


def widget(name, width):
    im = cap(name).convert("RGBA")
    return im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)


def lock_accessory(name, width):
    """Turn the app's accessory render (dark text on grey) into Lock Screen style:
    white text on a frosted chip."""
    im = cap(name).convert("RGBA")
    px = im.load()
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    o = out.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            lum = (r * 299 + g * 587 + b * 114) / 1000
            ink = max(0.0, min(1.0, (150 - lum) / 110))  # 1 = text, 0 = chip
            o[x, y] = (255, 255, 255, int(a / 255 * (46 + 209 * ink)))
    return out.resize((width, int(im.height * width / im.width)), Image.LANCZOS)


def lock_screen(width, s):
    """A slim Lock Screen: date, big time, then the two accessory widgets."""
    h = int(width * 0.66)
    panel = Image.new("RGBA", (width, h), (0, 0, 0, 0))
    bg = Image.new("RGBA", (width, h))
    d = ImageDraw.Draw(bg)
    for y in range(h):
        d.line([(0, y), (width, y)], fill=R.lerp((22, 92, 112), (10, 30, 36), y / h) + (255,))
    panel.paste(bg, (0, 0), R.rounded_mask((width, h), int(width * 0.08)))
    d = ImageDraw.Draw(panel)
    k = width / 1000
    fd = ImageFont.truetype(R.FONT_SB, int(44 * k))
    ft = ImageFont.truetype(R.FONT_B, int(210 * k))
    d.text((width / 2, 70 * k), "Friday, December 11", font=fd, fill=(255, 255, 255, 220), anchor="mt")
    d.text((width / 2, 120 * k), "9:41", font=ft, fill=(255, 255, 255, 245), anchor="mt")
    circ = lock_accessory("widget-circular.png", int(215 * k))
    rect = lock_accessory("widget-rectangular.png", int(487 * k))
    gap = 26 * k
    total = circ.width + gap + rect.width
    x0 = (width - total) / 2
    y0 = 360 * k
    panel.alpha_composite(circ, (int(x0), int(y0)))
    panel.alpha_composite(rect, (int(x0 + circ.width + gap), int(y0)))
    return panel


# ------------------------------------------------------------------ slides
def share(W, H, s, seed):
    c = R.background(W, H, (W * 0.5, H * 0.62), seed=seed).convert("RGBA")
    y = R.text_block(c, W, int(150 * s), "Share", "Show off the work.", "Not just the selfie.",
                     "A bold card for your story or feed:\nmuscles hit, time and volume.", s)
    room = H - y - 140 * s
    sw = int(min(W * 0.64, room * 0.86 * 1080 / 1920))
    story = card(cap("share-story.png"), sw, int(40 * s))
    sx = max(W * 0.05, W / 2 - sw * 0.85)
    px = sx + sw * 0.62
    post = card(cap("share-post.png"), int(min(W * 0.56, W * 0.98 - px, sw * 0.9)), int(34 * s))
    R.place(c, post, px, y + 90 * s + story.height * 0.52, angle=-6, blur=int(40 * s))
    R.place(c, story, sx, y + 90 * s, angle=3, blur=int(60 * s))
    R.chip(c, W * 0.97, y + 150 * s, "Your photo or a muscle map", s, anchor="r")
    return c


def widgets(W, H, s, seed):
    c = R.background(W, H, (W * 0.5, H * 0.6), seed=seed).convert("RGBA")
    y = R.text_block(c, W, int(150 * s), "Widgets", "Your streak,", "one glance away.",
                     "Streak, next workout and this week's volume\non your Home Screen and Lock Screen.", s)
    ipad = W / H > 0.6
    medium = widget("widget-medium.png", int(W * (0.72 if ipad else 0.9)))
    small = widget("widget-small.png", int(W * (0.34 if ipad else 0.43)))
    lock = lock_screen(int(W * (0.36 if ipad else 0.45)), s)
    gap = 80 * s
    total = medium.height + gap + max(small.height, lock.height)
    top = y + max(90 * s, (H - y - total) / 2 - 40 * s)
    mx = (W - medium.width) / 2
    R.place(c, medium, mx, top, blur=int(40 * s))
    yy = top + medium.height + gap
    R.place(c, small, mx, yy, blur=int(40 * s))
    R.place(c, lock, mx + medium.width - lock.width, yy + (small.height - lock.height) / 2, blur=int(40 * s))
    return c


def icloud(W, H, s, seed):
    c = R.background(W, H, (W * 0.5, H * 0.62), seed=seed).convert("RGBA")
    y = R.text_block(c, W, int(150 * s), "iCloud backup", "Every workout, safe.", "On iPhone and iPad.", None, s)
    p = R.phone(cap("icloud-prompt.png").convert("RGB"), int(940 * s))
    R.place(c, p, (W - p.width) / 2, y + 70 * s, blur=int(50 * s))
    R.chip(c, W * 0.03, y + 1470 * s, "No account to make", s)
    R.chip(c, W * 0.97, y + 1610 * s, "Stored in your own iCloud", s, anchor="r")
    return c


IPHONE = [(8, "share", share), (9, "widgets", widgets), (10, "icloud", icloud)]
IPAD = [(7, "share", share), (8, "widgets", widgets)]

if __name__ == "__main__":
    for folder, (W, H) in {"iphone-6.9in_1320x2868": (1320, 2868), "iphone-6.3in_1206x2622": (1206, 2622)}.items():
        od = os.path.join(HERE, folder); os.makedirs(od, exist_ok=True)
        for n, name, fn in IPHONE:
            R.finish(fn(W, H, W / 1320, n), os.path.join(od, f"{n:02d}-{name}.png"))
    W, H = 2064, 2752
    od = os.path.join(HERE, "ipad-13in_2064x2752"); os.makedirs(od, exist_ok=True)
    for n, name, fn in IPAD:
        R.finish(fn(W, H, W / 1320 * 0.82, n), os.path.join(od, f"{n:02d}-{name}.png"))
