#!/usr/bin/env python3
"""The parry trainer's card picture (round 1381): public/outlines/melee/cards/parry.webp, drawn from the trainer's own
outline files (traced from Ultimate's models by build-parry.mjs): Captain Falcon's forward smash on its hitting frame,
Mario shielding in the shield's color, standing where the trainer stands them, over the trainer's frame strip.

  python tools/ultimate-files/build-parry-card.py      (any Python with Pillow)
"""
import json
import re

from PIL import Image, ImageDraw, ImageFilter

from painted import paint

W, H, FLOOR = 800, 440, 330
SHIELD = (90, 184, 255)
PLAIN = (232, 236, 255)


def cast():
    text = open("src/lib/parry.data.ts", encoding="utf8").read()
    return json.loads(re.search(r"PARRY_CAST: Record<ParryWho, ParryFighter> = (\{.*\});", text).group(1))


def figure(img, who, state, frame, x0, k, flip, fill):
    """The fighter as painted from the game (painted.py), ringed in `fill` unless it's the plain color."""
    paint(img, "parry", who, state, frame, x0, FLOOR, k, flip, rim=fill)


def main():
    c = cast()
    a, d = c["captain-falcon"], c["mario"]
    move = a["moves"]["fsmash"]
    apart = move["reach"] + d["guard"] - 1.5
    k = 11
    ax = W / 2 - apart / 2 * k
    img = Image.new("RGB", (W, H))
    bg = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        bg.line([(0, y), (W, y)], fill=(int(30 - 14 * t), int(24 - 12 * t), int(72 - 30 * t)))
    glow = Image.new("RGB", (W, H))
    ImageDraw.Draw(glow).ellipse([ax + apart * k - 120, FLOOR - 190, ax + apart * k + 120, FLOOR + 20], fill=(30, 70, 120))
    img = Image.blend(img, Image.composite(glow, img, glow.convert("L").point(lambda v: 255 if v else 0)).filter(ImageFilter.GaussianBlur(40)), 0.7)
    img = img.convert("RGBA")
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, FLOOR, W - 40, FLOOR + 4], fill=(150, 160, 220))
    figure(img, "captain-falcon", move["state"], move["hit"], ax, k, False, PLAIN)
    figure(img, "mario", "Guard", 1, ax + apart * k, k, True, SHIELD)
    cw, cells = 44, 11
    x0, y0 = (W - cells * cw) / 2, FLOOR + 40
    for i in range(cells):
        frame = move["hit"] - 9 + i
        color = (255, 255, 255) if frame == move["hit"] else SHIELD if move["hit"] - frame < 5 and frame <= move["hit"] else (60, 56, 100)
        draw.rectangle([x0 + i * cw + 2, y0, x0 + (i + 1) * cw - 2, y0 + 20], fill=color)
    at = x0 + 7.5 * cw
    draw.polygon([(at, y0 + 26), (at - 9, y0 + 40), (at + 9, y0 + 40)], fill=(255, 209, 102))
    img.convert("RGB").save("public/outlines/melee/cards/parry.webp", quality=88)
    print("wrote public/outlines/melee/cards/parry.webp")


if __name__ == "__main__":
    main()
