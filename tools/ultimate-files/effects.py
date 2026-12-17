#!/usr/bin/env python3
"""Reads Ultimate's particle effects (round 1415, Matthew: the parry trainer "should include accurate shield bubble and
hit effects"; he chose "Try the effects file").

Usage (Python 3.13 with numpy, Pillow and texture2ddecoder):
  python tools/ultimate-files/effects.py <ef_common.eff> <out folder> [list | textures]

An .eff file (effect/system/common/ef_common.eff, taken out of the game's archive with WindowSmash's arc.py) is an
"EFFN" table of the game's effect names (SYS_HIT_NORMAL, SYS_SHIELD, SYS_JUST_SHIELD...) followed by a "VFXB"
particle file, NintendoWare's: a tree of sections, each a 4-letter tag, its size, the offsets of its first child and
its next sibling (from the section's start, 0xffffffff for none), of its attributes and its data, and its child count.
The tree is ESTA (all the effect sets) > ESET (one effect, P_CmnShield...) > EMTR (one emitter: a stream of particles,
shield1...). After it, GRTF names the textures and BNTX holds them: 196 pictures, each a BRTI header (size, format,
tiling, and which channel the game reads for red, green, blue and alpha) whose data is in the Switch's tiled layout
(textures.py untiles it). The channel choice matters: most effect textures hold two masks (BC5, red and green) that
the game reads as (red, red, red, green), a grey picture whose opacity is the green mask; one-mask ones (BC4) as red
in all four. The pictures written here have that applied.

`list` prints every effect set and its emitters; `textures` writes each texture as <out>/<name>.png; `emitters
<set>,<set>...` prints each emitter's numbers (EMITTER below). Like the fighters' textures, these stay on this PC (the
work folder), never in the repo.

An emitter's data (EMTR section + its data offset) is laid out as KillzXGaming's EffectLibrary (MIT,
EffectLibrary/FileData/EFT2/EmitterStructs/Emitter.cs) declares it for this version (22), checked here against the file:
the name at 0x10 and the texture IDs at 0x9F0 / 0xA10 line up, and lifetimes, fades and size curves read sensibly.
Animation tables are 8 keys of (x, y, z, time 0-1).
"""
import os
import re
import struct
import sys

import numpy as np
import texture2ddecoder as t2d
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from textures import untile  # noqa: E402


def sections(b, o, depth=0):
    """(depth, tag, offset, data offset) for the section at `o`, its children and its later siblings."""
    while True:
        tag = b[o:o + 4].decode("latin1")
        _size, child, nxt, _attr, data, _pad, _count = struct.unpack_from("<IIIIIIH", b, o + 4)
        yield depth, tag, o, o + data
        if child != 0xFFFFFFFF and tag in ("ESTA", "ESET"):
            yield from sections(b, o + child, depth + 1)
        if nxt == 0xFFFFFFFF:
            return
        o += nxt


def name_at(b, o):
    m = re.search(rb"[A-Za-z][A-Za-z0-9_]{2,}", b[o:o + 0x80])
    return m.group().decode() if m else ""


def tree(b):
    """[(set name, offset, [(emitter name, offset)])]."""
    v = b.find(b"VFXB")
    out = []
    for depth, tag, o, data in sections(b, b.find(b"ESTA", v)):
        if tag == "ESET":
            out.append((name_at(b, data), o, []))
        elif tag == "EMTR":
            out[-1][2].append((name_at(b, data), o))
    return out


# BNTX formats (type << 8 | channel kind) -> (bytes per 4x4 block or per pixel, decoder)
BNTX_FORMATS = {
    0x1A: (8, t2d.decode_bc1), 0x1C: (16, t2d.decode_bc3), 0x1D: (8, t2d.decode_bc4), 0x1E: (16, t2d.decode_bc5),
    0x20: (16, t2d.decode_bc7), 0x0B: (4, None), 0x02: (1, "r8"), 0x09: (2, "rg8"),
}


def swizzle(a, pick):
    """The picture as the game reads it: each output channel from the channel (or 0 / 1) the texture names."""
    src = [np.zeros(a.shape[:2], np.uint8), np.full(a.shape[:2], 255, np.uint8), a[..., 0], a[..., 1], a[..., 2], a[..., 3]]
    return np.dstack([src[c] if c < 6 else a[..., k] for k, c in enumerate(pick)])


def textures(b):
    """{name: PIL image} for every texture in the BNTX bundle."""
    base = b.find(b"BNTX", b.find(b"VFXB"))
    out = {}
    o = base
    while True:
        o = b.find(b"BRTI", o + 4)
        if o < 0:
            break
        fmt, _access, width, height, _depth, _layers, layout = struct.unpack_from("<IIiiiii", b, o + 0x1C)
        pick = b[o + 0x58:o + 0x5C]  # per output channel: 0 zero, 1 one, 2 red, 3 green, 4 blue, 5 alpha
        name_off, _parent, ptrs = struct.unpack_from("<QQQ", b, o + 0x60)
        n = struct.unpack_from("<H", b, base + name_off)[0]
        name = b[base + name_off + 2: base + name_off + 2 + n].decode()
        data = base + struct.unpack_from("<Q", b, base + ptrs)[0]
        kind = fmt >> 8
        if kind not in BNTX_FORMATS:
            print(f"  {name}: format {fmt:#x} not read", file=sys.stderr)
            continue
        size, decode = BNTX_FORMATS[kind]
        if isinstance(decode, str) or decode is None:
            plain = untile(b[data:], width * size, height, size)
            a = np.frombuffer(plain, np.uint8).reshape(height, width, size)
            if decode == "r8":
                a = np.repeat(a, 4, axis=2)
            elif decode == "rg8":
                a = np.dstack([a[..., 0], a[..., 0], a[..., 0], a[..., 1]])
            out[name] = Image.fromarray(np.ascontiguousarray(swizzle(a, pick)), "RGBA")
            continue
        bw, bh = -(-width // 4), -(-height // 4)
        plain = untile(b[data:], bw * size, bh, size)
        px = decode(plain, bw * 4, bh * 4)
        a = np.frombuffer(px, np.uint8).reshape(bh * 4, bw * 4, 4)[:height, :width][..., [2, 1, 0, 3]]
        out[name] = Image.fromarray(np.ascontiguousarray(swizzle(a, pick)), "RGBA")
    return out


# Emitter data offsets (version 22): name, key counts, the animation tables, emission, shape, render state, particle.
EMITTER = {
    "keys": 0x60,  # 5 ints: color0, alpha0, color1, alpha1, scale key counts
    "color0": 0x3C0, "alpha0": 0x440, "color1": 0x4C0, "alpha1": 0x540, "scale_anim": 0x600,
    "emission": 0x7F0,  # one-time (byte), ..., start, timing, duration (uint) at +4, rate (float) at +0x10
    "volume": 0x838, "volume_radius": 0x85C,  # shape kind (byte), radius xyz (floats)
    "blend": 0x89E, "billboard": 0x8AA, "life": 0x8B8,  # blend kind (byte), billboard kind (byte), life + random (ints)
    "all_direction": 0x964,  # speed outward in every direction
    "color_kinds": 0x99C, "color_const": 0x9A0,  # 4 bytes (color0, color1, alpha0, alpha1: 0 constant, 2 animated...)
    "scale": 0x9C0, "samplers": 0x9F0,  # particle size xyz; texture IDs (u64) every 0x20
}


def texture_names(b):
    """{texture ID: name} from GRTF's GTNT table: entries of (u64 ID, u32 next offset, u32 name length, name)."""
    p = b.find(b"GTNT", b.find(b"GRTF", b.find(b"VFXB"))) + 0x20
    out = {}
    while True:
        tid, nxt, n = struct.unpack_from("<QII", b, p)
        out[tid] = b[p + 16:p + 16 + n].split(b"\0")[0].decode()
        if nxt == 0:
            return out
        p += nxt


def emitter(b, o, ids):
    """One emitter's numbers, from its EMTR section at `o`."""
    d = o + struct.unpack_from("<I", b, o + 0x14)[0]
    f = lambda at, n=1: [round(x, 3) for x in struct.unpack_from(f"<{n}f", b, d + at)]  # noqa: E731
    counts = struct.unpack_from("<5i", b, d + EMITTER["keys"])
    table = lambda at, n: [f(at + 16 * k, 4) for k in range(n)]  # noqa: E731
    return {
        "textures": [ids.get(struct.unpack_from("<Q", b, d + EMITTER["samplers"] + 0x20 * k)[0]) for k in range(3)],
        "life": struct.unpack_from("<2i", b, d + EMITTER["life"]),
        "one_time": b[d + EMITTER["emission"]], "start_timing_duration": struct.unpack_from("<3I", b, d + EMITTER["emission"] + 4),
        "rate": f(EMITTER["emission"] + 0x10)[0],
        "volume": b[d + EMITTER["volume"]], "radius": f(EMITTER["volume_radius"], 3),
        "blend": b[d + EMITTER["blend"]], "billboard": b[d + EMITTER["billboard"]],
        "speed": f(EMITTER["all_direction"])[0], "scale": f(EMITTER["scale"], 3),
        "color_kinds": tuple(b[d + EMITTER["color_kinds"]:d + EMITTER["color_kinds"] + 4]),
        "color0": f(EMITTER["color_const"], 4), "color1": f(EMITTER["color_const"] + 0x10, 4),
        "color0_keys": table(EMITTER["color0"], counts[0]), "alpha0_keys": table(EMITTER["alpha0"], counts[1]),
        "color1_keys": table(EMITTER["color1"], counts[2]), "alpha1_keys": table(EMITTER["alpha1"], counts[3]),
        "scale_keys": table(EMITTER["scale_anim"], counts[4]),
    }


def main():
    path, out_dir, what = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else "list")
    b = open(path, "rb").read()
    if what == "list":
        for name, o, emitters in tree(b):
            print(f"{name} {o:#x}: " + ", ".join(e for e, _ in emitters))
    elif what == "emitters":
        ids = texture_names(b)
        want = set(sys.argv[4].split(","))
        for name, _o, emitters in tree(b):
            if name in want:
                print("==", name)
                for en, eo in emitters:
                    print(" ", en, emitter(b, eo, ids))
    elif what == "textures":
        os.makedirs(out_dir, exist_ok=True)
        for name, img in textures(b).items():
            img.save(os.path.join(out_dir, f"{name}.png"))
        print(len(os.listdir(out_dir)), "textures")


if __name__ == "__main__":
    main()
