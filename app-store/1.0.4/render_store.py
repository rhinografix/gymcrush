#!/usr/bin/env python3
"""Gym Crush 1.0.4: Program store screenshots (iPhone 6.9"/6.3" and iPad 13"), in the look of
../render.py. Captures in captures/ come from the simulator (-GymBroRoute store, store-glute-lab).
Usage: python3 render_store.py   (writes next to this file)
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
CAP = os.path.join(HERE, "captures")
sys.path.insert(0, os.path.dirname(HERE))
sys.argv = [sys.argv[0], CAP, "", HERE]
import render as R
from PIL import Image, ImageDraw

EYEBROW, L1, L2 = "Program store", "Programs from people", "who trained them."
SUB = "Buy once, keep forever.\nEach one downloads straight into Templates."


def cap(n):
    return Image.open(os.path.join(CAP, n)).convert("RGB")


def iphone(W, H):
    s = W / 1320
    c = R.background(W, H, (W * 0.5, H * 0.62), seed=11).convert("RGBA")
    y = R.text_block(c, W, int(150 * s), EYEBROW, L1, L2, SUB, s)
    back = R.phone(cap("store-detail.png"), int(700 * s))
    R.place(c, back, W * 0.50, y + 170 * s, angle=-6, blur=int(40 * s))
    front = R.phone(cap("store.png"), int(780 * s))
    R.place(c, front, W * 0.04, y + 80 * s, angle=4, blur=int(60 * s))
    R.chip(c, W * 0.97, y + 1520 * s, "Buy once. No subscription.", s, anchor="r")
    return c


def ipad_frame(screen, width):
    s = width / 1560
    sh = int(screen.height * width / screen.width)
    scr = screen.resize((width, sh), Image.LANCZOS)
    bez, rim = int(40 * s), int(8 * s)
    W, H = width + 2 * (bez + rim), sh + 2 * (bez + rim)
    Rr = int(90 * s)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rimimg = Image.new("RGBA", (W, H)); rd = ImageDraw.Draw(rimimg)
    for yy in range(H):
        rd.line([(0, yy), (W, yy)], fill=R.lerp((120, 150, 160), (40, 55, 60), yy / H) + (255,))
    out.paste(rimimg, (0, 0), R.rounded_mask((W, H), Rr))
    body = Image.new("RGBA", (W - 2 * rim, H - 2 * rim), (6, 9, 10, 255))
    out.paste(body, (rim, rim), R.rounded_mask(body.size, Rr - rim))
    out.paste(scr, (rim + bez, rim + bez), R.rounded_mask(scr.size, int(Rr * 0.6)))
    return out


def ipad(W=2064, H=2752):
    s = W / 1320 * 0.82
    c = R.background(W, H, (W * 0.5, H * 0.65), seed=7).convert("RGBA")
    y = R.text_block(c, W, int(120 * s), EYEBROW, L1, L2, "Buy once, keep forever. Each one downloads straight into Templates.", s)
    dev = ipad_frame(cap("ipad-store.png"), int(1360 * W / 2064))
    R.place(c, dev, (W - dev.width) / 2, y + 60 * s, blur=60)
    return c


if __name__ == "__main__":
    for folder, size in {"iphone-6.9in_1320x2868": (1320, 2868), "iphone-6.3in_1206x2622": (1206, 2622)}.items():
        od = os.path.join(HERE, folder); os.makedirs(od, exist_ok=True)
        R.finish(iphone(*size), os.path.join(od, "04-store.png"))
    od = os.path.join(HERE, "ipad-13in_2064x2752"); os.makedirs(od, exist_ok=True)
    R.finish(ipad(), os.path.join(od, "07-store.png"))
