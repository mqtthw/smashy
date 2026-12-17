#!/usr/bin/env python3
"""Each fighter standing, as one small looping picture (round 1553; animated since round 1555, Matthew: "make sure the
idle animations play"): public/outlines/ultimate/poses/<who>.webp, their standing loop (Wait) cut from the DI trainer's
painted sheets (painted.py), trimmed and fitted in 112 x 112, as an animated WebP (no script needed to play it).
Guess the player shows the mystery player's main as this shape in shadow, then in color; small enough for a
daily puzzle (tens of KB), where the whole painted file (about a megabyte a fighter) would be far too much. Pyra and Mythra share
one main in the player lists ("pyra-and-mythra"), drawn as Pyra.

  python tools/ultimate-files/build-poses.py      (any Python with Pillow)
"""
import glob
import json
import os

from PIL import Image

from painted import paint

BOX = 112
OUT = "public/outlines/ultimate/poses"
ALIAS = {"pyra-and-mythra": "pyra"}


STEP = 2  # every other frame of the loop, each held two frames (33 ms): smooth, and half the size


def pose(who):
    """The standing loop's frames, each cut to one shared box (so the feet stay put) and fitted in BOX."""
    n = len(json.load(open(f"public/outlines/ultimate/di/{who}.json"))["sprites"]["frames"]["Wait"])
    frames = []
    for f in range(1, n + 1, STEP):
        img = Image.new("RGBA", (900, 900))
        paint(img, "di", who, "Wait", f, 450, 700, 8)
        frames.append(img)
    boxes = [b for b in (im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox() for im in frames) if b]
    if not boxes:
        return None
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    w, h = box[2] - box[0], box[3] - box[1]
    s = min(BOX / w, BOX / h)
    size = (max(1, round(w * s)), max(1, round(h * s)))
    return [im.crop(box).resize(size, Image.LANCZOS) for im in frames]


def main():
    os.makedirs(OUT, exist_ok=True)
    names = sorted(os.path.basename(f)[:-5] for f in glob.glob("public/outlines/ultimate/di/*.json"))
    made = 0
    for who in [n for n in names if n != "plate"] + list(ALIAS):
        p = pose(ALIAS.get(who, who))
        if p is None:
            print("no pose:", who)
            continue
        p[0].save(f"{OUT}/{who}.webp", save_all=True, append_images=p[1:], duration=1000 * STEP // 60, loop=0, quality=68, alpha_quality=70, method=6, minimize_size=True)
        made += 1
    print(f"wrote {made} poses to {OUT}")


if __name__ == "__main__":
    main()
