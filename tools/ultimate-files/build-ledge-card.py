#!/usr/bin/env python3
"""Read the ledge's card picture (round 1386): public/outlines/melee/cards/ledge.webp, drawn from the trainer's own
outline files (traced from Ultimate's models by build-ledge.mjs): Fox hanging on the ledge, his ledge roll and ledge
attack faint over the stage, where the trainer draws them (the ledge's corner at the fighter's origin).

  python tools/ultimate-files/build-ledge-card.py      (any Python with Pillow)
"""
from PIL import Image, ImageDraw, ImageFilter

from painted import paint

W, H = 800, 440
EDGE_X, TOP, K = 250, 190, 7
PLAIN = (232, 236, 255)
TEAL = (89, 224, 208)


def figure(img, who, state, frame, fill, alpha=255):
    """The fighter as painted from the game (painted.py), ringed in `fill` unless it's the plain color."""
    paint(img, "ledge", who, state, frame, EDGE_X, TOP, K, alpha=alpha, rim=fill)


def main():
    img = Image.new("RGB", (W, H))
    bg = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        bg.line([(0, y), (W, y)], fill=(int(30 - 14 * t), int(24 - 12 * t), int(72 - 30 * t)))
    glow = Image.new("RGB", (W, H))
    ImageDraw.Draw(glow).ellipse([EDGE_X - 160, TOP - 150, EDGE_X + 160, TOP + 150], fill=(30, 90, 90))
    img = Image.blend(img, Image.composite(glow, img, glow.convert("L").point(lambda v: 255 if v else 0)).filter(ImageFilter.GaussianBlur(44)), 0.7).convert("RGBA")
    d = ImageDraw.Draw(img)
    d.rectangle([EDGE_X, TOP, W - 30, TOP + 4], fill=(150, 160, 220))
    d.rectangle([EDGE_X, TOP, EDGE_X + 4, H], fill=(80, 86, 140))
    figure(img, "fox", "Roll", 52, PLAIN, 70)
    figure(img, "fox", "Attack", 22, PLAIN, 110)
    figure(img, "fox", "Hang", 1, TEAL)
    img.convert("RGB").save("public/outlines/melee/cards/ledge.webp", quality=88)
    print("wrote public/outlines/melee/cards/ledge.webp")


if __name__ == "__main__":
    main()
