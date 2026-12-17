#!/usr/bin/env python3
"""Each fighter's shield bubble for the parry trainer (round 1417, Matthew picked "Hip, noted as guess").

Usage (Python 3.13 with ssbh_data_py, numpy and Pillow):
  python tools/ultimate-files/shield.py <files folder> <work folder> <fighter>...
  python tools/ultimate-files/shield.py picture <effects texture folder> <out folder> <r> <g> <b>

Writes <work>/shield.json: per fighter, the bubble's radius (fighter_param.prc shield_radius, game units, its size at
full shield) and where the "Hip" bone sits on the shielding pose's first frame (across and up from the feet, game
units, facing right as the outlines are traced). The game's own files say how big the bubble is and what it looks like
(effects.py: P_CmnShield, ef_cmn_shield00) but not which bone it follows: that's set in the game's code, so centering
it on the hip is Matthew's chosen stand-in, and the trainer says so.

`picture` writes <out>/bubble.webp and bubble.json in lib/ultEffects.ts's form (one frame; a diameter of 1 game unit
is the picture's width, so the trainer scales it by the bubble's diameter). The picture is the bubble effect's main
layer (P_CmnShield's shield1): light added on top, white times the texture's red channel, which holds the bubble's
shading, inside its alpha (the disc), tinted by the player's shield color (effect.prc shield_effect_color, which the
game's code applies; the trainer's defender is player 2: 0.1, 0.2, 1.0). ef_cmn_shield00 is half the disc; mirrored, it makes the whole one, as the emitter's sampler
mirrors it. The bubble's other layers (a dark fill and a subtracted one) mix in ways not read yet, so they're left out.
"""
import json
import os
import sys

import numpy as np
import ssbh_data_py as s

sys.path.insert(0, os.path.dirname(__file__))
from frames import PARRY, Fighter, fall_speeds, matrix  # noqa: E402


def picture(tex_dir, out_dir, color):
    from PIL import Image
    half = np.asarray(Image.open(f"{tex_dir}/ef_cmn_shield00.png").convert("RGBA"), np.float32) / 255
    disc = np.concatenate([half, half[:, ::-1]], axis=1)  # height x (2 x width): the texture's right edge is the middle
    size = disc.shape[0]
    disc = np.asarray(Image.fromarray((disc * 255).astype(np.uint8), "RGBA").resize((size, size), Image.BILINEAR), np.float32) / 255
    light = np.clip(disc[..., :1] * disc[..., 3:] * np.array(color, np.float32), 0, 1)  # added light per pixel
    m = light.max(axis=2)
    stored = np.dstack([light / np.maximum(m, 1e-6)[..., None], m])  # its color at full strength, the strength as opacity
    strip = np.concatenate([np.zeros_like(stored), stored], axis=0)  # nothing drawn over; the added light below
    os.makedirs(out_dir, exist_ok=True)
    Image.fromarray((strip * 255).astype(np.uint8), "RGBA").save(f"{out_dir}/bubble.webp", lossless=True, method=6)
    json.dump({"v": 1, "frames": 1, "px": size, "half": size // 2, "sprites": {"sheets": ["bubble.webp"]}}, open(f"{out_dir}/bubble.json", "w"))
    print("bubble", size, "px, brightest", round(float(m.max()), 3))


def main():
    if sys.argv[1] == "picture":
        return picture(sys.argv[2], sys.argv[3], [float(x) for x in sys.argv[4:7]])
    files, work, *fighters = sys.argv[1:]
    radius = fall_speeds(f"{files}/fighter/common/param/fighter_param.prc", fighters, "shield_radius")
    out = {}
    for who in fighters:
        motions = json.load(open(f"{files}/fighter/{who}/motions.json"))
        fighter = Fighter(f"{files}/fighter/{who}/model/body/c00")
        anim = s.anim_data.read_anim(f"{files}/fighter/{who}/motion/body/c00/{motions[PARRY['Guard']]}.nuanmb")
        tracks = {}
        for g in anim.groups:
            if g.group_type.name == "Transform":
                for n in g.nodes:
                    for t in n.tracks:
                        if t.values:
                            tracks[n.name] = t.values[0]
        world = fighter.world(lambda i: matrix(tracks[fighter.names[i]]) if fighter.names[i] in tracks else fighter.rest[i])
        hip = world[fighter.names.index("Hip")][3, :3]
        # Round 1448: where a parry's flash goes. The shared fighter scripts (lua2cpp_common.nro) request sys_just_shield
        # on the "throw" joint with no offset or turn, so it sits on the Throw bone, unturned (flat to the floor).
        throw = world[fighter.names.index("Throw")][3, :3]
        out[who] = {"r": radius[who], "x": round(float(hip[2]), 2), "y": round(float(hip[1]), 2),
                    "fx": round(float(throw[2]), 2), "fy": round(float(throw[1]), 2)}
        print(who, out[who])
    json.dump(out, open(f"{work}/shield.json", "w"))


if __name__ == "__main__":
    main()
