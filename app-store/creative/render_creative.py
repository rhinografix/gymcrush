#!/usr/bin/env python3
"""Gym Crush App Store creative assets (product page header + search results).
Specs (App Store Connect Help, "Creative assets specifications"):
  header          3840 x 1646 (21:9) PNG, art safe area 1646 x 661 at (1097, 493)
  search results  3840 x 2560 (3:2) PNG/JPEG, art safe area 2168 x 1030 at (836, 765)
No alpha. Uses the look of ../render.py.  Usage: python3 render_creative.py [--guides]
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))  # gymcrush/
GUIDES = "--guides" in sys.argv
sys.path.insert(0, os.path.dirname(HERE))
sys.argv = [sys.argv[0], os.path.join(ROOT, "assets", "screens"), os.path.join(ROOT, "assets", "app-icon.png"), HERE]
import render as R
from PIL import Image, ImageDraw, ImageFont, ImageChops


def fade_bottom(c, W, H, start, color=R.BOT):
    """Fade the lower part of the canvas into the background colour."""
    ov = Image.new("RGBA", (W, H), color + (0,))
    d = ImageDraw.Draw(ov)
    for y in range(int(start) + 1, H):
        t = (y - start) / (H - start)
        d.line([(0, y), (W, y)], fill=color + (int(255 * min(1, t ** 1.4)),))
    c.alpha_composite(ov)


def guides(c, box, label):
    if not GUIDES:
        return
    d = ImageDraw.Draw(c)
    x, y, w, h = box
    d.rectangle((x, y, x + w, y + h), outline=(255, 80, 80, 255), width=6)
    d.text((x + 20, y + 14), label, font=ImageFont.truetype(R.FONT_SB, 48), fill=(255, 80, 80, 255))


def watch_tight(name, width):
    """Watch mockup with the bands trimmed short, so it reads as a compact object."""
    w = R.watch(R.load(name), width)
    s = width / 520
    cut = int(220 * s)  # band_h in render.watch: keep only the case
    return w.crop((0, cut, w.width, w.height - cut))


def header():
    W, H = 3840, 1646
    s = W / 1320
    c = R.background(W, H, (W * 0.5, H * 0.45), seed=21).convert("RGBA")
    # row of phones across the full width; middle phone sits behind the watch
    row = [("calendar", -9, 0.10), ("programs", -5, 0.30), ("recovery", 5, 0.70), ("exercise", 9, 0.90)]
    for name, ang, fx in sorted(row, key=lambda r: -abs(r[1])):
        width = 700 if ang == 0 else 640
        p = R.phone(R.load(name), width)
        pr = p.rotate(ang, resample=Image.BICUBIC, expand=True)
        y = H * (0.12 if ang == 0 else 0.20 + abs(ang) * 0.012)
        R.place(c, p, W * fx - pr.width / 2, y, ang, blur=60)
    fade_bottom(c, W, H, H * 0.62)
    # hero object inside the art safe area: the Watch counting reps
    sx, sy, sw, sh = 1097, 493, 1646, 661
    wt = watch_tight("watch-motion-counting", 470)
    R.place(c, wt, sx + sw / 2 - wt.width / 2, sy + sh / 2 - wt.height / 2 - 10, blur=50)
    guides(c, (sx, sy, sw, sh), "art safe area")
    return c


def search():
    W, H = 3840, 2560
    s = W / 1320
    c = R.background(W, H, (W * 0.5, H * 0.55), seed=34).convert("RGBA")
    sx, sy, sw, sh = 836, 765, 2168, 1030
    # phones fanned behind, rising from the bottom
    row = [("recovery", -10, 0.15), ("programs", -5, 0.30), ("calendar", 5, 0.70), ("rest-timer", 10, 0.85)]
    for name, ang, fx in sorted(row, key=lambda r: -abs(r[1])):
        width = 1000 if ang == 0 else 900
        p = R.phone(R.load(name), width)
        pr = p.rotate(ang, resample=Image.BICUBIC, expand=True)
        y = sy + 420 + abs(ang) * 22
        R.place(c, p, W * fx - pr.width / 2, y, ang, blur=90)
    fade_bottom(c, W, H, H * 0.70)
    # headline at the top of the safe area
    d = ImageDraw.Draw(c)
    f = ImageFont.truetype(R.FONT_B, 140)
    ty = sy + 20
    for line, col in (("Every rep counted.", R.WHITE), ("Every PR earned.", R.CYAN)):
        d.text((W / 2, ty), line, font=f, fill=col, anchor="mt")
        ty += 165
    # watch in front, centred in the safe area
    wt = watch_tight("watch-motion-counting", 520)
    R.place(c, wt, W / 2 - wt.width / 2, sy + 330, blur=70)
    guides(c, (sx, sy, sw, sh), "art safe area")
    return c


if __name__ == "__main__":
    suffix = "-guides" if GUIDES else ""
    R.finish(header(), os.path.join(HERE, f"header_3840x1646{suffix}.png"))
    R.finish(search(), os.path.join(HERE, f"search_3840x2560{suffix}.png"))
