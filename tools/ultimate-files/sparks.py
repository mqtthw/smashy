#!/usr/bin/env python3
"""Plays Ultimate's own particle effects frame by frame into pictures (round 1416, for the parry trainer's hit sparks;
effects.py reads the file).

Usage (Python 3.13 with numpy, Pillow and texture2ddecoder):
  python tools/ultimate-files/sparks.py <ef_common.eff> <texture folder> <out folder> <px per unit> <set>=<name>...

For each effect set (P_CmnJustShield...) every emitter is played the way its numbers say: when it gives off particles
(start frame, for how many frames, how many a frame), how long each lives (with its random share), which way and how
fast they fly (outward in every direction, plus a set direction; random speed share; gravity and air resistance), how
big each is (size times the size curve, random share), how it spins, which cell of its texture it shows, and its color
and opacity over its life (kind 0 constant, 2 the key curve, 3 one of the table's colors picked at random per
particle: its keys all sit at time 0). The emitter's mix settings (EffectLibrary's names) say how
texture and colors combine: color mode 0 color0, 1 color0 x texture, 2 color0 x texture + color1 x (1 - texture),
3 color0 x texture + color1; alpha mode 0 texture alpha x alpha0, 1 (texture alpha - (1 - alpha0)) x 2, 2 and 3 the
same from the red channel, 4 texture alpha x alpha0 x alpha1. Blend 0 is drawn over (normal), 1 added (light),
2 taken away. The game looks at it side on, so x is across, y up and depth is dropped.

Written per set: <out>/<name>.json (frame count, px per unit, the frame's half size) and <out>/<name>.webp, a strip of
frames, each two pictures stacked: what's drawn over, and the added light (stored as its color at full strength with
the strength as opacity, so drawing it with "lighter" adds back exactly the light). Not read (left as the game's code sets
them): the effect's overall size and turn where the code places it, and the shader extras some emitters use (the
second and third textures, distortion).
"""
import json
import math
import os
import random
import struct
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from effects import texture_names, tree  # noqa: E402


def keyed(table, t):
    """A key curve's value at life share t (keys: x, y, z, time); held before the first key and after the last."""
    if t <= table[0][3]:
        return table[0][:3]
    for a, b in zip(table, table[1:]):
        if t <= b[3]:
            u = (t - a[3]) / max(1e-6, b[3] - a[3])
            return [a[i] + (b[i] - a[i]) * u for i in range(3)]
    return table[-1][:3]


class Emitter:
    def __init__(self, b, o, ids):
        d = o + struct.unpack_from("<I", b, o + 0x14)[0]
        f = lambda at, n=1: list(struct.unpack_from(f"<{n}f", b, d + at))  # noqa: E731
        i = lambda at, n=1: list(struct.unpack_from(f"<{n}i", b, d + at))  # noqa: E731
        table = lambda at, n: [f(at + 16 * k, 4) for k in range(n)]  # noqa: E731
        n = i(0x60, 5)
        self.tables = [table(0x3C0, n[0]), table(0x440, n[1]), table(0x4C0, n[2]), table(0x540, n[3])]
        self.scale_keys = table(0x600, n[4])
        self.gravity = f(0xB0, 4)
        self.air = f(0xC0)[0]
        self.pattern = f(0x110, 3) + [list(struct.unpack_from("<32i", b, d + 0x120))]
        self.uv_scale = f(0x2C0 + 0x20, 2)
        self.uv_div = f(0x2C0 + 0x48, 2)
        self.rot = f(0x700, 3) + f(0x710, 3) + f(0x720, 3) + f(0x730, 3)
        self.one_time = b[d + 0x7F0]
        self.start, self.timing, self.duration = struct.unpack_from("<3I", b, d + 0x7F4)
        self.rate = f(0x800)[0]
        self.volume = b[d + 0x838]
        self.radius = f(0x85C, 3)
        # Round 1446/1447: a circle emitter's arc: its span (0x840: a full turn for most, 1 degree for the dust's
        # left/right puffs, half a turn for the dash dust) and where it starts (0x848), in radians.
        self.arc_span, self.arc_start = f(0x840)[0], f(0x848)[0]
        self.blend = b[d + 0x89E]
        self.billboard = b[d + 0x8AA]
        self.life, self.life_random = i(0x8B8, 2)
        self.color_mode, self.alpha_mode = b[d + 0x8F8], b[d + 0x8F9]
        self.color_input, self.alpha_input = b[d + 0x900], b[d + 0x903]
        self.speed = f(0x964)[0]
        self.dir_scale = f(0x968)[0]
        self.direction = f(0x96C, 3)
        self.speed_random = f(0x98C)[0]
        self.kinds = tuple(b[d + 0x99C:d + 0x9A0])  # color0, color1, alpha0, alpha1
        self.consts = [f(0x9A0, 3), f(0x9AC)[0], f(0x9B0, 3), f(0x9BC)[0]]  # color0, alpha0, color1, alpha1
        # Round 1429: the color scale (+0x3B0, just before the color keys) multiplies both colors; field order from
        # GoldenCarrotMLP/PokeModelExporter's VFXB reader (version 22). Was left out before.
        self.color_scale = f(0x3B0)[0]
        self.size = f(0x9C0, 3)
        self.size_random = f(0x9CC, 3)
        self.pattern_kind = b[d + 0xA50]
        self.texture = ids.get(struct.unpack_from("<Q", b, d + 0x9F0)[0])
        # Round 1424: the 3D model each particle is (prims.py), or None for a flat picture.
        # Round 1424: the 3D model each particle is (prims.py; used when the file has a model with this id), the
        # texture's scroll per frame and starting offset (u, v), and its edge rule (0 mirror, 1 repeat, 2 clamp: a guess).
        self.model = struct.unpack_from("<I", b, d + 0x8C8)[0]
        self.uv_speed, self.uv_offset = f(0x2C0, 2), f(0x2C8, 2)
        self.wrap = b[d + 0x9F9]

    def colors(self, t, pick=0.0):
        """(color0 rgb, alpha0, color1 rgb, alpha1) at life share t; `pick` (0-1) chooses for the random kind."""
        def one(kind, table, const, k):
            if kind == 3 and table:
                v = table[min(len(table) - 1, int(pick * len(table)))][:3]
            elif kind == 2 and table:
                v = keyed(table, t)
            else:
                return const
            return v if k == 3 else v[0]
        k = self.color_scale
        c0, c1 = one(self.kinds[0], self.tables[0], self.consts[0], 3), one(self.kinds[1], self.tables[2], self.consts[2], 3)
        return ([v * k for v in c0], one(self.kinds[2], self.tables[1], self.consts[1], 1),
                [v * k for v in c1], one(self.kinds[3], self.tables[3], self.consts[3], 1))


def play(emitter, frames, rnd, until=None, flat=False):
    """Each frame's particles: (x, y, w, h, turn, cell, life share, color pick, z, (vx, vy, vz)). `until`: the frame
    the effect is switched off (EFFECT_OFF_KIND, round 1423): no particles are born from then, the living ones live on.
    `flat` (movefx.py, rounds 1446-1447): circle emitters lie flat in the effect's own floor plane, as the file says. Left
    off for this file's own pictures (the parry and hit effects), whose turn the game's code sets where it places them
    and isn't read: unturned, a flat circle would show edge-on as a line."""
    e = emitter
    born = []
    for f in range(frames if until is None else min(frames, until)):
        emitting = e.start <= f < e.start + max(1, e.duration) if e.one_time else f >= e.start
        if emitting and (e.one_time or (f - e.start) % max(1, e.timing or 1) == 0):
            n = max(1, round(e.rate))
            for i in range(n):
                life = max(1, round(e.life * (1 - rnd.random() * e.life_random / 100)))
                th, ph = rnd.uniform(0, 2 * math.pi), math.acos(rnd.uniform(-1, 1))
                u = (math.sin(ph) * math.cos(th), math.cos(ph), math.sin(ph) * math.sin(th))
                if flat and e.volume in (1, 2, 3):  # rounds 1446-1447: a flat circle on the floor (1: a random spot on its arc,
                    # 2: spaced equally along it, 3: anywhere inside), angle 0 along the fighter's forward axis (z), so
                    # the dust's L and R puffs (P_CmnDownSmoke smoke1_L at 0, smoke1_R at half a turn) go out to either side
                    full = abs(e.arc_span - 2 * math.pi) < 1e-3
                    k = i / n if e.volume == 2 else rnd.random()
                    a = e.arc_start + e.arc_span * (k if full or e.volume != 2 or n == 1 else i / max(1, n - 1))
                    u = (math.sin(a), 0.0, math.cos(a))
                r = e.radius[0] * (rnd.random() if e.volume in (3, 7, 9, 11) else 1) if e.volume else 0
                pos = [u[k] * r * (e.radius[k] / max(1e-6, e.radius[0])) for k in range(3)]
                sp = (1 - rnd.random() * e.speed_random / 100)
                vel = [(u[k] * e.speed + e.direction[k] * e.dir_scale) * sp for k in range(3)]
                size = [e.size[k] * (1 - rnd.random() * e.size_random[k] / 100) for k in range(2)]
                turn = e.rot[2] + rnd.random() * e.rot[5]
                spin = e.rot[8] + rnd.random() * e.rot[11]
                cells = int(e.uv_div[0] * e.uv_div[1]) or 1
                cell = rnd.randrange(max(1, int(e.pattern[2]))) if e.pattern_kind == 4 else 0
                born.append(dict(pick=rnd.random(), f=f, life=life, pos=pos, vel=vel, size=size, turn=turn, spin=spin, cell=cell % cells))
    out = []
    for f in range(frames):
        now = []
        for p in born:
            age = f - p["f"]
            if not 0 <= age < p["life"]:
                continue
            t = age / p["life"]
            x, y, z = p["pos"]
            vx, vy, vz = p["vel"]
            for _ in range(age):  # per-frame motion: air resistance, gravity, then the step
                vx, vy, vz = vx * e.air, vy * e.air, vz * e.air
                vx += e.gravity[0] * e.gravity[3]
                vy += e.gravity[1] * e.gravity[3]
                x, y, z = x + vx, y + vy, z + vz
            sk = keyed(e.scale_keys, t) if e.scale_keys else [1, 1, 1]
            w, h = p["size"][0] * sk[0], p["size"][1] * sk[1]
            if e.billboard in (3, 5) and (vx or vy):  # stretched along the way it flies
                turn = math.atan2(vx, vy)
            else:
                turn = p["turn"] + p["spin"] * age
            cell = p["cell"]
            kind, num, freq = e.pattern_kind, int(e.pattern[0]), max(1e-6, e.pattern[1])
            if kind in (1, 2, 3) and num:
                k = int(t * num) if kind == 1 else int(age / freq)
                k = min(k, num - 1) if kind != 3 else k % num
                cell = e.pattern[3][k]
            now.append((x, y, w, h, turn, cell, t, p["pick"], z, (vx, vy, vz)))
        out.append(now)
    return out


def sprite(e, tex, cell, t, w_px, h_px, pick):
    """One particle's picture (premultiplied RGBA floats, 0-1) at its life share t."""
    dx, dy = int(e.uv_div[0]) or 1, int(e.uv_div[1]) or 1
    cw, ch = tex.width // dx, tex.height // dy
    cx, cy = cell % dx, (cell // dx) % dy
    im = tex.crop((cx * cw, cy * ch, cx * cw + cw, cy * ch + ch))
    if e.uv_scale[0] < 0.999 or e.uv_scale[1] < 0.999 or e.uv_scale[0] > 1.001 or e.uv_scale[1] > 1.001:
        pass  # texture scaling (the shield's hit noise) isn't played; drawn at 1
    im = im.resize((max(1, w_px), max(1, h_px)), Image.BILINEAR)
    a = np.asarray(im, np.float32) / 255
    c0, a0, c1, a1 = e.colors(t, pick)
    T = a[..., :3] if e.color_input == 0 else np.repeat(a[..., :1], 3, axis=2)
    c0, c1 = np.array(c0, np.float32), np.array(c1, np.float32)
    rgb = {0: lambda: np.broadcast_to(c0, T.shape), 1: lambda: c0 * T, 2: lambda: c0 * T + c1 * (1 - T),
           3: lambda: c0 * T + c1}.get(e.color_mode, lambda: c0 * T)()
    ta = a[..., 3] if e.alpha_mode in (0, 1, 4) else a[..., 0]
    if e.alpha_input == 1:
        ta = a[..., 0]
    alpha = {0: ta * a0, 1: (ta - (1 - a0)) * 2, 2: ta * a0, 3: (ta - (1 - a0)) * 2, 4: ta * a0 * a1}[e.alpha_mode]
    alpha = np.clip(alpha, 0, 1)
    return np.dstack([np.clip(rgb, 0, 4) * alpha[..., None], alpha])


def render(b, ids, tex_dir, set_name, px, frames=None):
    """[(normal layer, added light layer)] per frame, each an HxWx4 float array, and the box they share."""
    sets = {n: ems for n, _o, ems in tree(b)}
    emitters = [Emitter(b, o, ids) for _n, o in sets[set_name]]
    frames = frames or max(e.start + max(1, e.duration) + e.life for e in emitters)
    played = [play(e, frames, random.Random(7 + k)) for k, e in enumerate(emitters)]
    texs = {e.texture: Image.open(os.path.join(tex_dir, f"{e.texture}.png")).convert("RGBA") for e in emitters if e.texture}
    half = 0
    for parts in played:
        for now in parts:
            for x, y, w, h, *_rest in now:
                half = max(half, (abs(x) + abs(y) + max(w, h)) * px)
    half = int(min(half, 40 * px)) + 2
    size = 2 * half
    layers = []
    for f in range(frames):
        normal = np.zeros((size, size, 4), np.float32)
        light = np.zeros((size, size, 4), np.float32)
        for e, parts in zip(emitters, played):
            if not e.texture:
                continue
            for x, y, w, h, turn, cell, t, pick, *_rest in parts[f]:
                wp, hp = int(abs(w) * px), int(abs(h) * px)
                if wp < 1 or hp < 1 or wp > 4 * size or hp > 4 * size:
                    continue
                s = sprite(e, texs[e.texture], cell, t, wp, hp, pick)
                im = Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8), "RGBA").rotate(math.degrees(turn), Image.BILINEAR, expand=True)
                s = np.asarray(im, np.float32) / 255
                cx, cy = int(half + x * px - s.shape[1] / 2), int(half - y * px - s.shape[0] / 2)
                x0, y0, x1, y1 = max(0, cx), max(0, cy), min(size, cx + s.shape[1]), min(size, cy + s.shape[0])
                if x1 <= x0 or y1 <= y0:
                    continue
                part = s[y0 - cy:y1 - cy, x0 - cx:x1 - cx]
                if e.blend == 1:
                    light[y0:y1, x0:x1, :3] += part[..., :3]
                    light[y0:y1, x0:x1, 3] = np.maximum(light[y0:y1, x0:x1, 3], part[..., 3])
                elif e.blend == 0:
                    dst = normal[y0:y1, x0:x1]
                    dst[..., :3] = part[..., :3] + dst[..., :3] * (1 - part[..., 3:4])
                    dst[..., 3] = part[..., 3] + dst[..., 3] * (1 - part[..., 3])
        layers.append((normal, light))
    return layers, half


def main():
    eff, tex_dir, out_dir, px = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
    b = open(eff, "rb").read()
    ids = texture_names(b)
    os.makedirs(out_dir, exist_ok=True)
    for arg in sys.argv[5:]:
        set_name, name = arg.split("=")
        layers, half = render(b, ids, tex_dir, set_name, px)
        size = 2 * half
        strip = Image.new("RGBA", (size * len(layers), size * 2))
        for k, (normal, light) in enumerate(layers):
            n = np.clip(normal, 0, 1)
            n_rgb = np.clip(n[..., :3] / np.maximum(n[..., 3:4], 1e-6), 0, 1)  # past 1 would wrap round in 8 bits
            strip.paste(Image.fromarray((np.dstack([n_rgb, n[..., 3]]) * 255).astype(np.uint8), "RGBA"), (k * size, 0))
            lc = np.clip(light[..., :3], 0, 1)
            m = lc.max(axis=2)
            strip.paste(Image.fromarray((np.dstack([lc / np.maximum(m, 1e-6)[..., None], m]) * 255).astype(np.uint8), "RGBA"), (k * size, size))
        strip.save(os.path.join(out_dir, f"{name}.webp"), lossless=True, method=6)  # lossy WebP shifts thin lines' colors
        with open(os.path.join(out_dir, f"{name}.json"), "w") as out:
            json.dump({"v": 1, "frames": len(layers), "px": px, "half": half, "sprites": {"sheets": [f"{name}.webp"]}}, out)
        print(set_name, name, len(layers), "frames", size, "px")


if __name__ == "__main__":
    main()
