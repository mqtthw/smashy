#!/usr/bin/env python3
"""The effects a move plays, drawn frame by frame where the game puts them (round 1423).

Usage (Python 3.13 with ssbh_data_py, numpy and Pillow):
  python tools/ultimate-files/movefx.py <files> <work> <out folder> <px> <fighter>...
  python tools/ultimate-files/movefx.py common <work> <out folder> <px> <effect>[+<effect>[@floor]]=<name>...   (shared effects, round 1431)

A missed tech (round 1446): the game's bounce script (effect_downboundu/d, every fighter) starts sys_down_smoke with
DOWN_EFFECT at the fighter's feet. Read in the main program (sv_animcmd::DOWN_EFFECT): it is an ordinary effect request
(EffectModule's request on a joint, the same position, turn and size as EFFECT), with only a flag that depends on the
floor's material; nothing lays the dust flat. Its puffs spread above and below the feet, and in the game the stage's
solid front hides the lower half, so `@floor` cuts an effect at the floor line.

Matthew: "the smash attacks should include their effects such as pikachus f smash because the effects can be critical
visual cues". For each fighter's forward, up and down smash (the parry trainer's moves), scripts.py reads the move's
effect script from the game's code: which effect starts on which frame, on which bone, moved and turned how far and
how big, which it switches off and when, and its speed (LAST_EFFECT_SET_RATE), opacity and color. Each effect is played
with sparks.py from the fighter's own effect file (ef_<fighter>.eff) or the shared one (ef_common.eff), its particles
placed through the effect's position on the bone: offset, turned by the angles (x, then y, then z, in degrees), scaled,
then the bone's place on that frame of the animation (an EFFECT_FOLLOW effect moves with the bone; EFFECT stays where
it started), then seen side on as the trainers draw fighters (across = the fighter's forward axis, up = up).

Writes <out>/<who>.<move>.webp and .json per move (lib/ultEffects.ts's moveFx form): the frames with anything in them,
each a cell of the same size around the fighter's feet, normal layer over added light, packed in rows; `at` maps each
of the move's frames (from 1) to its cell, -1 for none. The fighter faces right.

Read from the game: the script (names, bones, frames, numbers), the effects' particles and textures. Not read: what an
emitter's primitive shape would be (emitters painted with a plain gradient or band, ef_cmn_grade* and ef_cmn_rainbow*, only make sense on one, so
they're left out) (sparks.py draws every particle as a flat picture), effects the script starts only
in some cases (read as always, see scripts.py), and the "flip" names (the trainers' attacker always faces right, so
the first name is the one used).
"""
import json
import math
import os
import random
import sys

import numpy as np
import ssbh_data_py as s
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from effects import texture_names, tree  # noqa: E402
from frames import RATES, Fighter, game_frame_of, matrix, retime  # noqa: E402
from scripts import Module, material_jumps, timeline  # noqa: E402
from sparks import Emitter, play, sprite  # noqa: E402
import prims  # noqa: E402

MOVES = {"fsmash": ("attacks4s", "effect_attacks4"), "usmash": ("attackhi4", "effect_attackhi4"),
         "dsmash": ("attacklw4", "effect_attacklw4")}
# Round 1521: Steve's forward smash with each craft sword (frames.py STATE_VIS): its effect script picks the sword's
# glint and slash by material (scripts.py material_jumps), named fsmash<Material> as DI survival's moves.
MATERIAL_MOVES = {"pickel": {"fsmash" + m.capitalize(): ("attacks4s", "effect_attacks4", m) for m in ("wood", "stone", "iron", "gold", "diamond")}}
# Round 1433: the ledge trainer's ways up (`--ledge` before the fighters), named ledge-<option>.
LEDGE = {"ledge-climb": ("cliffclimb", "effect_cliffclimb"), "ledge-roll": ("cliffescape", "effect_cliffescape"),
         "ledge-attack": ("cliffattack", "effect_cliffattack"), "ledge-jump": ("cliffjump1", "effect_cliffjump1")}
# Round 1434: the floor trainers' options (`--floor`), named floor-<the trainer's state>.
FLOOR = {"floor-Stand": ("downstandu", "effect_downstandu"), "floor-GetupF": ("downforwardu", "effect_downforwardu"),
         "floor-GetupB": ("downbacku", "effect_downbacku"), "floor-GetupAttack": ("downattacku", "effect_downattacku"),
         "floor-RollF": ("escapef", "effect_escapef"), "floor-RollB": ("escapeb", "effect_escapeb"),
         "floor-Spot": ("escapen", "effect_escapen")}
NAMES = {"tantan": "min-min", "demon": "kazuya", "captain": "captain-falcon", "donkey": "donkey-kong", "pickel": "steve", "jack": "joker", "eflame": "pyra", "elight": "mythra",
         "diddy": "diddy-kong", "szerosuit": "zero-suit-samus", "robot": "rob", "pacman": "pac-man", "metaknight": "meta-knight", "ganon": "ganondorf", "koopa": "bowser", "gamewatch": "mr-game-and-watch", "gekkouga": "greninja", "younglink": "young-link", "dolly": "terry", "edge": "sephiroth", "gaogaen": "incineroar", "pitb": "dark-pit", "purin": "jigglypuff", "littlemac": "little-mac", "samusd": "dark-samus", "mariod": "dr-mario", "toonlink": "toon-link", "wiifit": "wii-fit-trainer", "kamui": "corrin", "dedede": "king-dedede", "krool": "king-k-rool", "reflet": "robin", "master": "byleth", "rockman": "mega-man", "koopajr": "bowser-jr", "packun": "piranha-plant", "brave": "hero", "buddy": "banjo-and-kazooie", "murabito": "villager", "shizue": "isabelle", "rosetta": "rosalina-and-luma", "pikmin": "olimar", "duckhunt": "duck-hunt", "popo": "ice-climbers"}  # last three: round 1469
# Round 1486: effects that are the weapon itself, the thing the hitboxes sit on, kept like a held weapon model (Ganondorf's
# sword, frames.py). Greninja's smash blade is the water kunai gekkouga_sword (a 3D kunai model in ef_gekkouga.eff), which
# his smash scripts start on his hands: effect_attacks4 frame 8 on haver until EFFECT_OFF_KIND on 23, up smash 9-44 and
# down smash 5-37 on both hands. The scripts start it behind FIGHTER_STATUS_ATTACK_FLAG_SMASH_SMASH_HOLD_TO_ATTACK (read as
# taken, scripts.py); an uncharged smash's own start is in effect_attack*4charge (the community's dumped scripts,
# gekkouga/AttackS4Charge.txt etc.), so it's on either way.
# Round 1520: Steve's up smash hits with the magma block his effect_attackhi4 makes over his head: pickel_block_magma_heat
# (EFFECT_FOLLOW on top, 26.5 up, frame 8 until EFFECT_OFF_KIND on 22) where his game_attackhi4's kill hit is (top,
# 26.5 up, frame 22), then pickel_block_break_magma (frame 22, 25 up) as it breaks.
# Round 1521: his forward smash's swing is drawn by pickel_atks4_slash_<material> (effect_attacks4 frame 10, on top),
# his sword's own trail, in the material's color: kept as the other swords' trails are.
WEAPONS = ("gekkouga_sword", "pickel_block_magma_heat", "pickel_block_break_magma",
           *("pickel_atks4_slash_" + m for m in ("wood", "stone", "iron", "gold", "diamond")))
# Round 1492 (Matthew said yes to the swoosh trails): a weapon's trail is AFTER_IMAGE4_ON_arg29, which the scripts build
# as sv_module_access::effect (scripts.py reads it as MODULE_EFFECT; most fighters' modules call it by name instead): two trail textures, its length in frames, then two
# points, each a bone and an offset on it (the blade's base and tip), and more numbers (where the trail's own effect
# sits, and its blend and cull settings, some computed at run time). AFTER_IMAGE_OFF(n) ends it: it stops growing and is
# gone n frames later. The texture is effect/fighter/<fighter>/trail/<name>.nutexb (arc.py, then textures.py's read,
# saved as <work>/eff/trail/<name>.png; Hashes_FullPath names them, Young Link's without "tex_"). The second texture is a
# grey mask (white keeps, black cuts: Joker's crescent), applied to the first's opacity on the same spot; Greninja's
# script names his colored texture twice, so his has none. The trail's own effect (Marth's marth_sword_blue, its 14th
# argument) isn't drawn. Greninja's forward smash: tex_gekkouga_sword1 from haver (0, -1.7, 0) to haver
# (0, -11.7, 0), 7 frames, from frame 11 until AFTER_IMAGE_OFF(6) on 20; up smash 8 frames from 17 (off 21, 4) and down
# smash 6 frames from 9 (off 22, 5), on both hands.
TRAIL_STEPS = 4  # points per frame along the trail, through a Catmull-Rom curve (the game draws it smooth between frames)
STARTS = {"EFFECT", "EFFECT_FLIP", "FOOT_EFFECT", "LANDING_EFFECT", "EFFECT_FOLLOW", "EFFECT_FOLLOW_NO_STOP",
          "EFFECT_FOLLOW_FLIP", "EFFECT_FOLLOW_FLIP_ALPHA", "EFFECT_FOLLOW_ALPHA", "EFFECT_FOLLOW_NO_SCALE",
          "EFFECT_FLW_POS", "EFFECT_FLW_POS_NO_STOP", "EFFECT_ALPHA", "FOOT_EFFECT_FLIP", "LANDING_EFFECT_FLIP"}


class Library:
    """Effect names -> (file bytes, its emitters' set, texture folder) from the fighter's file, then the shared one."""

    def __init__(self, files):
        self.sets = {}
        self.models = {}  # round 1424: the 3D models particles can be (prims.py), by id
        for path, tex in files:
            b = open(path, "rb").read()
            n = int.from_bytes(b[8:10], "little")
            start = 0x10 + 16 * n + 4 * int.from_bytes(b[0xC:0xE], "little")  # past the entries and a short second table
            names = [x.lstrip(bytes(range(1, 32))).decode().lower() for x in b[start:b.find(b"VFXB")].split(b"\0") if x][:n]  # in table order
            index = [int.from_bytes(b[0x14 + 16 * k:0x18 + 16 * k], "little") for k in range(n)]
            sets = tree(b)
            ids = texture_names(b)
            shapes = prims.models(b)
            self.models.update({k: v for k, v in shapes.items() if k not in self.models})
            for k, name in enumerate(names[:n]):
                if name not in self.sets and 0 < index[k] <= len(sets):
                    self.sets[name] = (b, sets[index[k] - 1], ids, tex)

    def emitters(self, name):
        b, (set_name, _o, ems), ids, tex = self.sets[name]
        return [Emitter(b, o, ids) for _n, o in ems], tex


def euler(rx, ry, rz):
    """Turned by x, then y, then z (degrees), for row vectors."""
    def axis(a, i):
        c, s_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        m = np.eye(4)
        j, k = [(1, 2), (2, 0), (0, 1)][i]
        m[j, j], m[j, k], m[k, j], m[k, k] = c, s_, -s_, c
        return m
    return axis(rx, 0) @ axis(ry, 1) @ axis(rz, 2)


def bones(fighter, anim, frames):
    """Each frame's bone matrices (model space)."""
    out = []
    for f in range(frames):
        tracks = {}
        for g in anim.groups:
            if g.group_type.name == "Transform":
                for n in g.nodes:
                    for t in n.tracks:
                        if t.values:
                            tracks[n.name] = t.values[min(f, len(t.values) - 1)]
        out.append(fighter.world(lambda i: matrix(tracks[fighter.names[i]]) if fighter.names[i] in tracks else fighter.rest[i]))
    return out


def spawns(tl):
    """The effects a timeline starts: name, bone, offset, angles, scale, frame, follow, stop frame, speed, alpha, tint."""
    out = []
    for step in tl:
        f = int(round(step["frame"] or 1))
        for cmd in step["do"]:
            kind, args = cmd[0], cmd[1:]
            if kind in STARTS:
                flip = "FLIP" in kind
                name, bone = args[0], args[2 if flip else 1]
                nums = [a if isinstance(a, (int, float)) and not isinstance(a, bool) else 0 for a in args[(3 if flip else 2):(3 if flip else 2) + 7]]
                scale = nums[6] if len(nums) > 6 and nums[6] else 1
                alpha = args[-1] if kind.endswith("ALPHA") and isinstance(args[-1], (int, float)) and not isinstance(args[-1], bool) else 1
                out.append(dict(name=name, bone=bone, pos=nums[:3], rot=nums[3:6], scale=scale, frame=f,
                                follow="FOLLOW" in kind or "FLW" in kind, stop=None, rate=1, alpha=alpha, tint=[1, 1, 1]))
            elif kind == "EFFECT_OFF_KIND" and args:
                for sp in out:
                    if sp["name"] == args[0] and sp["stop"] is None:
                        sp["stop"] = f
            elif out and kind == "LAST_EFFECT_SET_RATE" and isinstance(args[0], (int, float)):
                out[-1]["rate"] = args[0]
            elif out and kind == "LAST_EFFECT_SET_ALPHA" and isinstance(args[0], (int, float)):
                out[-1]["alpha"] = args[0]
            elif out and kind in ("LAST_EFFECT_SET_COLOR", "LAST_PARTICLE_SET_COLOR") and all(isinstance(a, (int, float)) for a in args[:3]):
                out[-1]["tint"] = list(args[:3])
    return out


def trail_spans(tl):
    """Round 1492: the trails a timeline starts: texture, length, the two points (bone, offset), start frame, and the
    frame AFTER_IMAGE_OFF ends it with its fade frames."""
    out = []
    for step in tl:
        f = int(round(step["frame"] or 1))
        for c in step["do"]:
            if c[0].startswith("AFTER_IMAGE") and "_ON" in c[0]:  # the same arguments, without the command's number
                c = ["MODULE_EFFECT", None, *c[1:]]
            if c[0] == "MODULE_EFFECT" and len(c) > 12 and all(isinstance(c[i], str) and not c[i].startswith("0x") for i in (5, 9)):
                num = lambda v: v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0  # noqa: E731
                out.append(dict(tex=c[2], mask=c[3], length=num(c[4]) or 1, a=(c[5], [num(v) for v in c[6:9]]),
                                b=(c[9], [num(v) for v in c[10:13]]), frame=f, off=None, fade=0))
            elif c[0] == "AFTER_IMAGE_OFF":
                for t in out:
                    if t["off"] is None:
                        t["off"], t["fade"] = f, (c[1] if isinstance(c[1], (int, float)) else 0)
    return out


def draw_trails(trails, mats, index, at, layers, px, box, trail_dir):
    """Round 1492: each trail as a strip from its tip point (the texture's top) to its base point (bottom), the newest
    end on the texture's right, older positions to the left over its length in frames, drawn over (alpha) on the
    normal layer. After AFTER_IMAGE_OFF it stops growing and its old end catches up to the new end over the fade frames."""
    frames = len(layers)
    for t in trails:
        p = os.path.join(trail_dir, f"{t['tex']}.png")
        if not os.path.exists(p):
            print("  no trail texture", t["tex"])
            continue
        im = Image.open(p).convert("RGBA")
        tex = np.asarray(im, np.float32) / 255
        mp = os.path.join(trail_dir, f"{t['mask']}.png")
        if t["mask"] != t["tex"] and os.path.exists(mp):  # the second texture: grey, white keeps the trail, black cuts it
            mask = np.asarray(Image.open(mp).convert("RGBA").resize(im.size, Image.BILINEAR), np.float32) / 255
            if np.abs(mask[..., 0] - mask[..., 1]).max() < 0.02:
                tex[..., 3] *= mask[..., 0]
        tex[..., :3] *= tex[..., 3:4]
        ia, ib = index.get(t["a"][0]), index.get(t["b"][0])
        if ia is None or ib is None:
            continue
        pa = np.array([np.array(t["a"][1] + [1.0]) @ m[ia] for m in mats])[:, :3]
        pb = np.array([np.array(t["b"][1] + [1.0]) @ m[ib] for m in mats])[:, :3]

        def at_time(pts, s):  # Catmull-Rom through the frames' points
            i = int(math.floor(s))
            u = s - i
            q = [pts[min(max(k, 0), len(pts) - 1)] for k in (i - 1, i, i + 1, i + 2)]
            return 0.5 * ((2 * q[1]) + (-q[0] + q[2]) * u + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * u * u
                          + (-q[0] + 3 * q[1] - 3 * q[2] + q[3]) * u ** 3)

        start = at(t["frame"]) - 1
        off = None if t["off"] is None else at(t["off"]) - 1
        L = float(t["length"])
        for g in range(max(0, start), frames):
            head = g if off is None or g < off else off
            tail = max(start, head - L)
            if off is not None and g >= off:
                if t["fade"] <= 0 or g - off >= t["fade"]:
                    break
                tail = tail + (head - tail) * (g - off) / t["fade"]
            if head - tail < 1e-3:
                continue
            n = max(2, int(math.ceil((head - tail) * TRAIL_STEPS)) + 1)
            times = np.linspace(tail, head, n)
            pos, uv = [], []
            for s_ in times:
                u = 1 - (head - s_) / L
                pos += [at_time(pb, s_), at_time(pa, s_)]
                uv += [(u, 0.0), (u, 1.0)]
            tris = [(2 * k + i, 2 * k + j, 2 * k + l) for k in range(n - 1) for i, j, l in ((0, 1, 2), (1, 3, 2))]
            mesh = (np.array(pos, np.float32), np.array(uv, np.float32), np.array(tris), np.ones((2 * n, 4), np.float32))
            prims.draw(layers[g][0], False, mesh, tex, (1.0, 1.0), wrap=2, to_screen=
                       (lambda q: (np.stack([box[0] + q[:, 2] * px, box[1] - q[:, 1] * px], 1), q[:, 0])))


def draw_move(lib, fighter, anim, tl, px, box, rates=None, trail_dir=None):
    """[(normal, light)] per frame of the move, each HxWx4 floats, the fighter's feet at (box[0], box[1]) px.
    With `rates` (round 1456, rates.py) the frames are the game's: the animation sped up or slowed down as its script
    says, each effect starting on the game frame the animation reaches its script frame (effects run in game time)."""
    count = int(anim.final_frame_index) + 1
    amap = retime(rates, count)
    by_anim = bones(fighter, anim, count)
    mats = [by_anim[a] for a in amap]
    frames = len(amap)
    at = (lambda f: game_frame_of(rates, f)) if rates else (lambda f: f)
    index = {n.lower(): i for i, n in enumerate(fighter.names)}
    w_px, h_px = box[2], box[3]
    layers = [(np.zeros((h_px, w_px, 4), np.float32), np.zeros((h_px, w_px, 4), np.float32)) for _ in range(frames)]
    texs = {}
    if trail_dir:  # round 1492: under the effects (the blade is drawn over its own trail)
        draw_trails(trail_spans(tl), mats, index, at, layers, px, box, trail_dir)
    for k, sp in enumerate(spawns(tl)):
        if sp["name"] not in lib.sets:
            print("  no effect named", sp["name"])
            continue
        emitters, tex_dir = lib.emitters(sp["name"])
        start = at(sp["frame"]) - 1
        span = frames - start
        if span <= 0:
            continue
        local = np.diag([sp["scale"]] * 3 + [1.0]) @ euler(*sp["rot"])
        local[3, :3] = sp["pos"]
        bi = index.get(sp["bone"])
        rate = sp["rate"] or 1
        steps = int(math.ceil(span * rate)) + 1
        until = None if sp["stop"] is None else int((at(sp["stop"]) - at(sp["frame"])) * rate)
        for j, e in enumerate(emitters):
            mesh = lib.models.get(e.model)
            if not e.texture or (mesh is None and e.texture.startswith(("ef_cmn_grade", "ef_cmn_rainbow"))):
                continue  # a gradient or band only makes sense on a 3D model; without one it's left out
            if sp["name"] in WEAPONS and e.texture.startswith("ef_cmn_indirect"):
                continue  # round 1486: a distortion map (it bends what's behind it in the game), not a color; only weapons so far
            if e.texture not in texs:
                p = os.path.join(tex_dir, f"{e.texture}.png")
                texs[e.texture] = Image.open(p).convert("RGBA") if os.path.exists(p) else None
            tex = texs[e.texture]
            if tex is None:
                continue
            parts = play(e, steps, random.Random(7 + 31 * k + j), until, flat=True)
            for f in range(span):
                g = frames - 1 if False else start + f
                bone = mats[g if sp["follow"] else start][bi] if bi is not None else np.eye(4)
                m = local @ bone
                for x, y, w, h, turn, cell, t, pick, z, vel in parts[min(len(parts) - 1, int(f * rate))]:
                    if mesh is not None:  # round 1424: the particle is a 3D model wrapped in the texture
                        dx_, dy_ = int(e.uv_div[0]) or 1, int(e.uv_div[1]) or 1
                        colored = sprite(e, tex, cell, t, max(1, tex.width // dx_), max(1, tex.height // dy_), pick)
                        colored[..., :3] *= np.array(sp["tint"], np.float32)
                        colored *= sp["alpha"]
                        r = prims.rot3(e.rot[0], e.rot[1], turn) * np.array([w, h, w])[:, None]
                        if e.billboard == 0:  # round 1427: a camera-facing piece faces our side view (its x across, y up), only placed by the bone
                            centre = np.array([x, y, z, 1.0]) @ m
                            placed = (mesh[0] @ r) * sp["scale"] @ FACE + centre[:3]
                        else:
                            placed = (mesh[0] @ r + np.array([x, y, z])) @ m[:3, :3] + m[3, :3]
                        normal, light = layers[start + f]
                        if e.blend in (0, 1):
                            prims.draw(light if e.blend == 1 else normal, e.blend == 1, (placed, mesh[1], mesh[2], mesh[3]), colored, e.uv_scale,
                                       uv_shift=(e.uv_offset[0] + e.uv_speed[0] * t * e.life, e.uv_offset[1] + e.uv_speed[1] * t * e.life), wrap=e.wrap, to_screen=
                                       (lambda p: (np.stack([box[0] + p[:, 2] * px, box[1] - p[:, 1] * px], 1), p[:, 0])))
                        continue
                    q = np.array([x, y, z, 1.0]) @ m
                    across, up = q[2], q[1]
                    sw, sh = abs(w) * sp["scale"] * px, abs(h) * sp["scale"] * px
                    wp, hp = int(sw), int(sh)
                    if wp < 1 or hp < 1 or wp > 4 * w_px or hp > 4 * h_px:
                        continue
                    if e.billboard in (3, 5) and (vel[0] or vel[1] or vel[2]):
                        v = np.array(vel) @ m[:3, :3]
                        turn = math.atan2(v[2], v[1])
                    im = sprite(e, tex, cell, t, wp, hp, pick)
                    im[..., :3] *= np.array(sp["tint"], np.float32)
                    im *= sp["alpha"]
                    im = np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8), "RGBA").rotate(
                        math.degrees(turn), Image.BILINEAR, expand=True), np.float32) / 255
                    cx, cy = int(box[0] + across * px - im.shape[1] / 2), int(box[1] - up * px - im.shape[0] / 2)
                    x0, y0, x1, y1 = max(0, cx), max(0, cy), min(w_px, cx + im.shape[1]), min(h_px, cy + im.shape[0])
                    if x1 <= x0 or y1 <= y0:
                        continue
                    part = im[y0 - cy:y1 - cy, x0 - cx:x1 - cx]
                    normal, light = layers[start + f]
                    if e.blend == 1:
                        light[y0:y1, x0:x1, :3] += part[..., :3]
                        light[y0:y1, x0:x1, 3] = np.maximum(light[y0:y1, x0:x1, 3], part[..., 3])
                    elif e.blend == 0:
                        dst = normal[y0:y1, x0:x1]
                        dst[..., :3] = part[..., :3] + dst[..., :3] * (1 - part[..., 3:4])
                        dst[..., 3] = part[..., 3] + dst[..., 3] * (1 - part[..., 3])
    return layers


def write(layers, out_dir, name, px, box):
    """The frames with anything drawn, packed in rows of cells (normal over light), and which frame is which."""
    used = [k for k, (n, l) in enumerate(layers) if n[..., 3].max() > 0.02 or l[..., 3].max() > 0.02]
    if not used:
        return None
    ys, xs = [], []
    for k in used:
        a = np.maximum(layers[k][0][..., 3], layers[k][1][..., 3])
        r, c = np.nonzero(a > 0.02)
        ys += [r.min(), r.max()]
        xs += [c.min(), c.max()]
    x0, x1, y0, y1 = int(max(0, min(xs) - 2)), int(max(xs) + 3), int(max(0, min(ys) - 2)), int(max(ys) + 3)
    cw, ch = x1 - x0, y1 - y0
    cols = max(1, min(len(used), 8000 // cw))
    rows = -(-len(used) // cols)
    sheet = Image.new("RGBA", (cw * cols, 2 * ch * rows))
    at = [-1] * len(layers)
    for i, k in enumerate(used):
        normal, light = (a[y0:y1, x0:x1] for a in layers[k])
        n = np.clip(normal, 0, 1)
        n_rgb = np.clip(n[..., :3] / np.maximum(n[..., 3:4], 1e-6), 0, 1)
        lc = np.clip(light[..., :3], 0, 1)
        m = lc.max(axis=2)
        cx, cy = (i % cols) * cw, (i // cols) * 2 * ch
        sheet.paste(Image.fromarray((np.dstack([n_rgb, n[..., 3]]) * 255).astype(np.uint8), "RGBA"), (cx, cy))
        sheet.paste(Image.fromarray((np.dstack([lc / np.maximum(m, 1e-6)[..., None], m]) * 255).astype(np.uint8), "RGBA"), (cx, cy + ch))
        at[k] = i
    sheet.save(os.path.join(out_dir, f"{name}.webp"), lossless=True, method=6)
    meta = {"v": 1, "px": px, "w": cw, "h": ch, "x": box[0] - x0, "y": box[1] - y0, "cols": cols, "at": at,
            "sprites": {"sheets": [f"{name}.webp"]}}
    with open(os.path.join(out_dir, f"{name}.json"), "w") as out:
        json.dump(meta, out)
    return meta


FACE = np.array([[0.0, 0, 1], [0, 1, 0], [1, 0, 0]])  # a model's x across the screen (our view's z), y up, z toward us
DUST = {"LANDING_EFFECT", "LANDING_EFFECT_FLIP", "FOOT_EFFECT", "FOOT_EFFECT_FLIP"}


def cues(tl):
    """Round 1427 (Matthew: "What is important is the smash attack spark as a visual cue and the ground poof dash
    effects"): only the smash charge spark and the ground dust are kept; the trainer shows the hitboxes instead."""
    keep = lambda c: c[0] in DUST or (c[0] in STARTS and c[1] in ("sys_smash_flash", *WEAPONS))  # noqa: E731
    out = []
    for step in tl:
        do, last = [], False
        for c in step["do"]:
            if c[0] in STARTS or c[0] in DUST:
                last = keep(c)
                if last:
                    do.append(c)
            elif c[0].startswith("LAST_"):
                if last:
                    do.append(c)
            elif c[0] == "EFFECT_OFF_KIND" and c[1:] and c[1] in ("sys_smash_flash", *WEAPONS):
                do.append(c)
            elif c[0] in ("MODULE_EFFECT", "AFTER_IMAGE_OFF") or (c[0].startswith("AFTER_IMAGE") and "_ON" in c[0]):  # round 1492: weapon trails (trail_spans picks them out)
                do.append(c)
        if do:
            out.append({**step, "do": do})
    return out


def common(work, out_dir, px, pairs):
    """Round 1431: shared effects (ef_common.eff) by name, each drawn from frame 1 at the fighter's feet with no bone to
    follow, as movefx draws a move's: `common <work> <out folder> <px> sys_passive=tech ...`."""
    eff = os.path.join(work, "eff")
    lib = Library([(f"{eff}/ef_common.eff", f"{eff}/tex")])
    class Still:  # no skeleton: the effect sits where it starts
        names = []

    global bones
    bones = lambda _f, _a, n: [[] for _ in range(n)]  # noqa: E731
    for pair in pairs:
        # Round 1508: `=<name>:<units>:<frames>` for a bigger or longer effect (the KO blast): <units> each side and up,
        # half that down, for <frames> frames. Default 40 units and 40 frames.
        names, out = pair.split("=")
        out, size, length = (out.split(":") + ["40", "40"])[:3]
        size, length = float(size), int(length)
        box = (int(size * px), int(size * px), int(2 * size * px), int(1.5 * size * px))

        class Span:
            final_frame_index = length - 1

        layers = None
        for name in names.split("+"):  # several effects into one picture, each drawn over the ones before
            name, floor = name.removesuffix("@floor"), name.endswith("@floor")
            tl = [{"frame": 1, "do": [["EFFECT", name, "top", 0, 0, 0, 0, 0, 0, 1]]}]
            more = draw_move(lib, Still, Span, tl, px, box)
            if floor:  # round 1446: cut at the floor line, below which the stage's solid front hides it in the game
                for normal, light in more:
                    normal[box[1]:] = 0
                    light[box[1]:] = 0
            if layers is None:
                layers = more
                continue
            for (n0, l0), (n1, l1) in zip(layers, more):
                n0[..., :3] = n1[..., :3] + n0[..., :3] * (1 - n1[..., 3:4])
                n0[..., 3] = n1[..., 3] + n0[..., 3] * (1 - n1[..., 3])
                l0[..., :3] += l1[..., :3]
                l0[..., 3] = np.maximum(l0[..., 3], l1[..., 3])
        meta = write(layers, out_dir, out, px, box)
        print(names, out, "nothing drawn" if not meta else f"{sum(1 for a in meta['at'] if a >= 0)} frames, cell {meta['w']}x{meta['h']}")


def main():
    if sys.argv[1] == "common":
        work, out_dir, px, *pairs = sys.argv[2:]
        os.makedirs(out_dir, exist_ok=True)
        return common(work, out_dir, float(px), pairs)
    files, work, out_dir, px, *fighters = sys.argv[1:]
    moves = MOVES
    if fighters and fighters[0] in ("--ledge", "--floor"):
        moves, fighters = (LEDGE if fighters[0] == "--ledge" else FLOOR), fighters[1:]
    px = float(px)
    os.makedirs(out_dir, exist_ok=True)
    eff = os.path.join(work, "eff")
    box = (int(60 * px), int(50 * px), int(120 * px), int(80 * px))  # 60 units behind to 60 in front, 50 up to 30 down
    rates = os.path.join(work, "rates.json")
    if os.path.exists(rates):
        RATES.update(json.load(open(rates)))
    for who in fighters:
        lib = Library([(f"{eff}/ef_{who}.eff", f"{eff}/{who}"), (f"{eff}/ef_common.eff", f"{eff}/tex")])
        skel = f"{files}/fighter/{who}/model/body/c00/model.nusktb"
        trail_dir = os.path.join(eff, "trail")
        trail_names = {n[:-4] for n in os.listdir(trail_dir) if n.endswith(".png")} if os.path.isdir(trail_dir) else set()
        names = set(lib.sets) | {"top"} | {b.name.lower() for b in s.skel_data.read_skel(skel).bones} | trail_names
        mod = Module(f"{work}/nro/lua2cpp_{who}.nro", names)
        bodies = mod.scripts([v[1] for v in moves.values()])
        fighter = Fighter(f"{files}/fighter/{who}/model/body/c00")
        motions = json.load(open(f"{files}/fighter/{who}/motions.json"))
        extra = MATERIAL_MOVES.get(who, {}) if moves is MOVES else {}
        for move, (motion, script, *material) in [*moves.items(), *extra.items()]:
            if script not in bodies or motion not in motions:
                continue
            take = material_jumps(mod, bodies[script], material[0]) if material else ()
            tl = cues(timeline(mod.run(bodies[script], take=take)))
            anim = s.anim_data.read_anim(f"{files}/fighter/{who}/motion/body/c00/{motions[motion]}.nuanmb")
            layers = draw_move(lib, fighter, anim, tl, px, box, RATES.get(who, {}).get(move[0].upper() + move[1:]) if moves is MOVES else None,
                               trail_dir)
            meta = write(layers, out_dir, f"{NAMES.get(who, who)}.{move}", px, box)
            print(who, move, "nothing drawn" if not meta else f"{sum(1 for a in meta['at'] if a >= 0)} frames, cell {meta['w']}x{meta['h']}")


if __name__ == "__main__":
    main()
