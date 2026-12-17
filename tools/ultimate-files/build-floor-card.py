#!/usr/bin/env python3
"""Read the getup's and Read the dodge's card pictures (round 1387): public/outlines/melee/cards/getup.webp and
dodge.webp, drawn from the trainers' own outline files (traced from Ultimate's models by build-floor.mjs): Captain
Falcon lying on the floor with his getup rolls faint either side, and Fox shielding with his two rolls faint either side.

  python tools/ultimate-files/build-floor-card.py      (any Python with Pillow)
"""
from PIL import Image, ImageDraw, ImageFilter

from painted import paint

W, H = 800, 440
MID, FLOOR, K = 400, 300, 9
PLAIN = (232, 236, 255)


def figure(img, who, state, frame, fill, alpha=255):
    """The fighter as painted from the game (painted.py), ringed in `fill` unless it's the plain color."""
    paint(img, "floor", who, state, frame, MID, FLOOR, K, alpha=alpha, rim=fill)


def card(name, glow_rgb, who, still, color, faint):
    img = Image.new("RGB", (W, H))
    bg = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        bg.line([(0, y), (W, y)], fill=(int(30 - 14 * t), int(24 - 12 * t), int(72 - 30 * t)))
    glow = Image.new("RGB", (W, H))
    ImageDraw.Draw(glow).ellipse([MID - 190, FLOOR - 230, MID + 190, FLOOR + 60], fill=glow_rgb)
    img = Image.blend(img, Image.composite(glow, img, glow.convert("L").point(lambda v: 255 if v else 0)).filter(ImageFilter.GaussianBlur(44)), 0.7).convert("RGBA")
    ImageDraw.Draw(img).rectangle([40, FLOOR, W - 40, FLOOR + 4], fill=(150, 160, 220))
    for state, frame, alpha in faint:
        figure(img, who, state, frame, PLAIN, alpha)
    figure(img, who, still, 1, color)
    img.convert("RGB").save(f"public/outlines/melee/cards/{name}.webp", quality=88)
    print(f"wrote public/outlines/melee/cards/{name}.webp")


def main():
    card("getup", (90, 74, 20), "captain-falcon", "Lie", (242, 193, 78), [("GetupF", 22, 80), ("GetupB", 22, 80)])
    card("dodge", (20, 70, 100), "fox", "Guard", (127, 209, 255), [("RollF", 20, 80), ("RollB", 22, 80)])


if __name__ == "__main__":
    main()
