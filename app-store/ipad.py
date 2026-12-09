#!/usr/bin/env python3
"""Render iPad 13" App Store screenshots. Usage: ipad.py <captures_dir> <out_dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.argv = [sys.argv[0], sys.argv[1], "", sys.argv[2]]
import render as R
from PIL import Image, ImageDraw

CAP, OUT = sys.argv[1], sys.argv[3]

def ipad(screen, width):
    s = width / 1560
    sh = int(screen.height * width / screen.width)
    scr = screen.resize((width, sh), Image.LANCZOS)
    bez, rim = int(40 * s), int(8 * s)
    W, H = width + 2 * (bez + rim), sh + 2 * (bez + rim)
    Rr = int(90 * s)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rimimg = Image.new("RGBA", (W, H)); rd = ImageDraw.Draw(rimimg)
    for y in range(H):
        rd.line([(0, y), (W, y)], fill=R.lerp((120, 150, 160), (40, 55, 60), y / H) + (255,))
    out.paste(rimimg, (0, 0), R.rounded_mask((W, H), Rr))
    body = Image.new("RGBA", (W - 2 * rim, H - 2 * rim), (6, 9, 10, 255))
    out.paste(body, (rim, rim), R.rounded_mask(body.size, Rr - rim))
    out.paste(scr, (rim + bez, rim + bez), R.rounded_mask(scr.size, int(Rr * 0.6)))
    return out

SLIDES = [
    ("workout", "Lift", "Every rep counted.", "Every PR earned.", "Your plan and your current set, side by side."),
    ("programs", "Plan", "Your program,", "built your way.", "Weekly programs, supersets and circuits."),
    ("recovery", "Recover", "See which muscles", "are ready to work.", None),
    ("calendar", "Progress", "Watch the streak grow.", "Then don't break it.", "Syncs with Apple Health."),
    ("exercise", "Exercise library", "Every lift,", "every muscle mapped.", None),
    ("today", "Today", "Your training,", "at a glance.", "Score, minutes, recovery and what's up next."),
]

def main():
    W, H = 2064, 2752
    s = W / 1320 * 0.82
    od = os.path.join(OUT, "ipad-13in_2064x2752"); os.makedirs(od, exist_ok=True)
    n = 0
    for name, eb, l1, l2, sub in SLIDES:
        p = os.path.join(CAP, f"ipad-{name}.png")
        if not os.path.exists(p):
            print("skip", p); continue
        n += 1
        c = R.background(W, H, (W * 0.5, H * 0.65), seed=n).convert("RGBA")
        y = R.text_block(c, W, int(120 * s), eb, l1, l2, sub, s)
        dev = ipad(Image.open(p).convert("RGB"), int(1360 * W / 2064))
        R.place(c, dev, (W - dev.width) / 2, y + 60 * s, blur=60)
        R.finish(c, os.path.join(od, f"{n:02d}-{name}.png"))

main()
