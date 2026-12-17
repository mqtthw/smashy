#!/usr/bin/env python3
"""Unpacks Ultimate fighters' textures into plain pictures (round 1390), for the painted look (paint.mjs).

Usage (Python 3.13 with numpy, Pillow and texture2ddecoder):
  python tools/ultimate-files/textures.py <files folder> <out folder> <fighter>...

Reads each <files>/fighter/<f>/model/body/c00/*.nutexb that extract.py copied and writes <out>/<f>/<name>.png, the
texture's full-size picture (RGBA, as stored, no color-space change). These are the game's own pictures: they stay
on this PC (the work folder) and never go into the repo; only the small painted frames made from them do.

A .nutexb file is the picture's data, then a footer (its last 112 bytes): " XNT", the name, width, height, depth, the
format, the mipmap count, the layer count and the data's size, ending " XET". The data is in the Switch graphics
chip's tiled ("block linear") layout: rows of 64-byte by 8-row tiles (GOBs) grouped into blocks several GOBs tall,
so each 4x4 block of the compressed picture (8 or 16 bytes) is found by the address below, then decompressed
(texture2ddecoder) from BC1, BC3, BC4, BC5 or BC7, or read as plain RGBA.
"""
import os
import struct
import sys

import numpy as np
import texture2ddecoder as t2d
from PIL import Image

# format byte -> (bytes per 4x4 block, or per pixel for plain formats; decoder; is it block-compressed)
FORMATS = {
    0x80: (8, t2d.decode_bc1), 0x85: (8, t2d.decode_bc1),
    0xA0: (16, t2d.decode_bc3), 0xA5: (16, t2d.decode_bc3),
    0xB0: (8, t2d.decode_bc4),
    0xC0: (16, t2d.decode_bc5),
    0xE0: (16, t2d.decode_bc7), 0xE5: (16, t2d.decode_bc7),
    0x04: (4, None), 0x05: (4, None), 0x0E: (4, "bgra"), 0x0F: (4, "bgra"),
}


def block_height(rows):
    """How many GOBs tall a block is for the full-size picture, from its height in rows of 4x4 blocks (tegra_swizzle's
    block_height_mip0)."""
    h = rows + rows // 2
    return 16 if h >= 128 else 8 if h >= 64 else 4 if h >= 32 else 2 if h >= 16 else 1


def untile(data, width_bytes, rows, unit):
    """The tiled data as plain rows: `width_bytes` per row, `rows` rows, read in `unit`-byte pieces."""
    bh = block_height(rows)
    gobs_across = -(-width_bytes // 64)
    x = np.arange(0, width_bytes, unit)
    y = np.arange(rows)
    X, Y = np.meshgrid(x, y)
    addr = ((Y // (8 * bh)) * 512 * bh * gobs_across + (X // 64) * 512 * bh + ((Y % (8 * bh)) // 8) * 512
            + ((X % 64) // 32) * 256 + ((Y % 8) // 2) * 64 + ((X % 32) // 16) * 32 + (Y % 2) * 16 + (X % 16))
    src = np.frombuffer(data, np.uint8)
    need = int(addr.max()) + unit
    if len(src) < need:
        src = np.concatenate([src, np.zeros(need - len(src), np.uint8)])
    take = addr[..., None] + np.arange(unit)
    return src[take].reshape(rows, -1).tobytes()


def read(path):
    raw = open(path, "rb").read()
    foot = raw[-112:]
    assert foot[:4] == b" XNT" and foot[-8:-4] == b" XET", path
    width, height, depth = struct.unpack_from("<3I", foot, 0x44)
    fmt = foot[0x50]
    if fmt not in FORMATS:
        return None, fmt
    size, decode = FORMATS[fmt]
    if decode in (None, "bgra"):
        plain = untile(raw, width * 4, height, 4)
        a = np.frombuffer(plain, np.uint8).reshape(height, width, 4)
        if decode == "bgra":
            a = a[..., [2, 1, 0, 3]]
        return Image.fromarray(a, "RGBA"), fmt
    bw, bh = -(-width // 4), -(-height // 4)
    plain = untile(raw, bw * size, bh, size)
    out = decode(plain, bw * 4, bh * 4)  # BGRA bytes
    a = np.frombuffer(out, np.uint8).reshape(bh * 4, bw * 4, 4)[:height, :width][..., [2, 1, 0, 3]]
    return Image.fromarray(np.ascontiguousarray(a), "RGBA"), fmt


def main():
    files, out, *fighters = sys.argv[1:]
    for f in fighters:
        os.makedirs(f"{out}/{f}", exist_ok=True)
        done, skipped = 0, []
        # The body's, then a held weapon's of its own (round 1441, Pyra's and Mythra's Aegis in model/esword; round 1520,
        # Steve's down-smash lava, model/melt).
        srcs = [f"{files}/fighter/{f}/model/{m}/c00" for m in ("body", "esword", "yoyo", "yoyohead", "sword", "melt")]
        for src, name in sorted((d, n) for d in srcs if os.path.isdir(d) for n in os.listdir(d)):
            if not name.endswith(".nutexb"):
                continue
            img, fmt = read(f"{src}/{name}")
            if img is None:
                skipped.append(f"{name}:{fmt:#x}")
                continue
            img.save(f"{out}/{f}/{name[:-7]}.png")
            done += 1
        print(f, done, "textures", ("skipped " + ", ".join(skipped)) if skipped else "")


if __name__ == "__main__":
    main()
