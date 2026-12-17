#!/usr/bin/env python3
"""Ultimate DI survival's card picture (round 1540, Matthew: "make an accurate ultimate visual for ultimate's DI
Survival"): public/outlines/melee/cards/ult-di.webp. Final Destination as the game draws it (paint-stage.mjs), Captain
Falcon's forward smash on its hitting frame at the stage's middle and Fox launched off it in his launch pose, both
painted from the game (the DI trainer's own painted frames, painted.py), the launch path without DI (red dashes) and
held in (white), all at one scale in game units.

  python tools/ultimate-files/build-ult-di-card.py      (any Python with Pillow)
"""
import json
import math
import re

from PIL import Image, ImageDraw, ImageFilter

from painted import paint

W, H = 800, 440
K = 7.5  # pixels a game unit
FLOOR = 300  # where the stage's floor is on the card


def cast():
    text = open("src/lib/ultDi.data.ts", encoding="utf8").read()
    return json.loads(re.search(r"ULT_DI_CAST: Record<UltDiWho, UltDiFighter> = (\{.*\});", text).group(1))


def main():
    c = cast()
    move = c["captain-falcon"]["moves"]["fsmash"]
    cx = W * 0.3 + 34 * K  # the stage's middle on the card (off to the right: the action is left of it)
    img = Image.new("RGB", (W, H))
    bg = ImageDraw.Draw(img)
    for y in range(H):  # Final Destination's deep space, darker at the top
        t = y / H
        bg.line([(0, y), (W, y)], fill=(int(8 + 22 * t), int(6 + 14 * t), int(28 + 40 * t)))
    stars = ImageDraw.Draw(img)
    for i in range(70):  # a scatter of fixed stars
        x, y = (i * 137) % W, (i * 89 + i * i * 7) % (FLOOR - 40)
        stars.point((x, y), fill=(200, 205, 255) if i % 3 else (255, 220, 170))
    img = img.convert("RGBA")
    meta = json.load(open("public/outlines/ultimate/stages/end.json"))
    stage = Image.open("public/outlines/ultimate/stages/end.webp").convert("RGBA")
    s = K / meta["cells"]
    stage = stage.resize((round(stage.width * s), round(stage.height * s)), Image.LANCZOS)
    img.alpha_composite(stage, (round(cx + meta["left"] * s), round(FLOOR + meta["top"] * s)))
    # The attacker a little left of the middle, facing right; Fox launched from where the hit lands.
    ax = cx - 34 * K
    paint(img, "di", "captain-falcon", move["state"], move["hit"], ax, FLOOR, K)
    hx, hy = ax + move["x"] * K, FLOOR - move["y"] * K
    # The two paths up and to the right: the launch as it comes (red), and with DI held in (white), curving lower.
    draw = ImageDraw.Draw(img)

    def path(angle, length, bend, color, dash):
        pts = []
        for i in range(41):
            t = i / 40
            a = math.radians(angle - bend * t)
            pts.append((hx + math.cos(a) * length * t * K, hy - math.sin(a) * length * t * K))
        for i in range(0, 40, 2 if dash else 1):
            draw.line([pts[i], pts[i + 1]], fill=color, width=4)
        return pts

    path(44, 80, 0, (255, 107, 94, 255), True)
    end = path(44, 70, 16, (240, 244, 255, 255), False)
    # Fox along the held path, in his launch pose, with the hit's spark where it landed.
    fx, fy = end[17]
    paint(img, "di", "fox", "Fly", 8, fx, fy + 9 * K, K, flip=True)
    glow = Image.new("RGBA", (W, H))
    ImageDraw.Draw(glow).ellipse([hx - 26, hy - 26, hx + 26, hy + 26], fill=(255, 220, 140, 200))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(9)))
    ImageDraw.Draw(img).ellipse([hx - 7, hy - 7, hx + 7, hy + 7], fill=(255, 250, 230, 255))
    img.convert("RGB").save("public/outlines/melee/cards/ult-di.webp", quality=88)
    print("wrote public/outlines/melee/cards/ult-di.webp")


if __name__ == "__main__":
    main()
