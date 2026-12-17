#!/usr/bin/env python3
"""The Ultimate tech trainers' card pictures (round 1385), drawn from the trainers' own outline files (traced from
Ultimate's models by build-tech.mjs):
  public/outlines/melee/cards/tech.webp       Wolf tumbling toward the floor, standing up from his tech in place faint below,
                                              over the trainer's frame strip
  public/outlines/melee/cards/tech-read.webp  Fox's forward tech roll, three of its frames, fainter to stronger

  python tools/ultimate-files/build-tech-card.py      (any Python with Pillow)
"""
import json
import re

from PIL import Image, ImageDraw, ImageFilter

from painted import paint

W, H, FLOOR = 800, 440, 330
PLAIN = (232, 236, 255)


def cast():
    text = open("src/lib/tech.data.ts", encoding="utf8").read()
    return json.loads(re.search(r"TECH_CAST: Record<TechWho, TechFighter> = (\{.*\});", text).group(1)), int(re.search(r"TECH_WINDOW = (\d+)", text).group(1))


def figure(img, who, state, frame, x0, y0, k, fill, alpha=255):
    """The fighter as painted from the game (painted.py), ringed in `fill` unless it's the plain color."""
    paint(img, "tech", who, state, frame, x0, y0, k, alpha=alpha, rim=fill)


def backdrop(glow_at, glow_color):
    img = Image.new("RGB", (W, H))
    bg = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        bg.line([(0, y), (W, y)], fill=(int(30 - 14 * t), int(24 - 12 * t), int(72 - 30 * t)))
    glow = Image.new("RGB", (W, H))
    x, y = glow_at
    ImageDraw.Draw(glow).ellipse([x - 130, y - 130, x + 130, y + 110], fill=glow_color)
    img = Image.blend(img, Image.composite(glow, img, glow.convert("L").point(lambda v: 255 if v else 0)).filter(ImageFilter.GaussianBlur(44)), 0.7).convert("RGBA")
    ImageDraw.Draw(img).rectangle([40, FLOOR, W - 40, FLOOR + 4], fill=(150, 160, 220))
    return img


def main():
    c, window = cast()
    purple, orange = (197, 139, 255), (255, 159, 107)
    k = 8
    # The tech trainer: Wolf in tumble, his tech in place faint on the floor where he lands.
    img = backdrop((W / 2, FLOOR - 120), (70, 40, 110))
    figure(img, "wolf", "Tech", 28, W / 2, FLOOR, k, purple, 80)
    figure(img, "wolf", "Fall", 15, W / 2, FLOOR - 22 * k, k, PLAIN)
    draw = ImageDraw.Draw(img)
    cw, cells = 30, 17
    x0, y0 = (W - cells * cw) / 2, FLOOR + 40
    for i in range(cells):
        before = 15 - i
        color = (255, 255, 255) if before == 0 else purple if 0 < before < window else (60, 56, 100)
        draw.rectangle([x0 + i * cw + 2, y0, x0 + (i + 1) * cw - 2, y0 + 20], fill=color)
    at = x0 + 11.5 * cw
    draw.polygon([(at, y0 + 26), (at - 9, y0 + 40), (at + 9, y0 + 40)], fill=(255, 209, 102))
    img.convert("RGB").save("public/outlines/melee/cards/tech.webp", quality=88)
    # Read the tech: Fox's forward roll, three frames along it.
    img = backdrop((W / 2, FLOOR - 60), (110, 60, 40))
    n = c["fox"]["frames"]["TechF"]
    x = W / 2 - 150
    for f, a in ((3, 60), (n // 2, 120), (n - 6, 255)):
        figure(img, "fox", "TechF", f, x, FLOOR, k, orange if a == 255 else PLAIN, a)
    draw = ImageDraw.Draw(img)
    img.convert("RGB").save("public/outlines/melee/cards/tech-read.webp", quality=88)
    print("wrote public/outlines/melee/cards/tech.webp and tech-read.webp")


if __name__ == "__main__":
    main()
