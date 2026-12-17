#!/usr/bin/env python3
"""Each fighter's size in the game (round 1510): fighter_param.prc's `scale`, the factor the game draws a fighter's model
(and its bones, so its hitboxes) at. The trainers' pictures are posed at the model's own size, so they multiply by it.

  python tools/ultimate-files/build-scale.py <files folder>

Writes src/lib/ultScale.data.ts, keyed by Smashy's names (the casts in the trainers' build-*.mjs).
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from frames import fall_speeds  # noqa: E402

files = sys.argv[1]
cast = {}
for name in ("build-tech.mjs", "build-ledge.mjs", "build-floor.mjs", "build-di.mjs", "build-parry.mjs"):
    src = open(os.path.join(os.path.dirname(__file__), name), encoding="utf8").read()
    block = src[src.index("const CAST = {"):src.index("};", src.index("const CAST = {"))]
    cast.update(re.findall(r'(\w+): "([a-z0-9-]+)"', block))
scale = fall_speeds(f"{files}/fighter/common/param/fighter_param.prc", list(cast) + ["nana"], "scale")
out = {cast[g]: scale[g] for g in cast if g in scale}
missing = [g for g in cast if g not in scale]
if missing:
    print("no scale for", missing)
if "nana" in scale and scale["nana"] != scale.get("popo"):
    print("note: Nana's scale differs from Popo's", scale["nana"], scale.get("popo"))
ts = ("// MADE BY tools/ultimate-files/build-scale.py: don't edit by hand. Each Ultimate fighter's size (round 1510): the\n"
      "// game's fighter_param.prc `scale`, which the game draws the fighter's model, bones and hitboxes at. The trainers'\n"
      "// pictures and the numbers measured on them are at the model's own size, so they're multiplied by it.\n"
      f"export const ULT_SCALE: Record<string, number> = {json.dumps(dict(sorted(out.items())))};\n"
      "export const ultScale = (who: string) => ULT_SCALE[who] ?? 1;\n")
# Round 1517: the body numbers launches fly with (Does it kill?'s UltFighter), from the same file, for the fighters the
# Smash Ultimate Calculator has no row for (Pyra and Mythra); for the others the two agree.
BODY = {"weight": "weight", "gravity": "air_accel_y", "fallSpeed": "air_speed_y_stable",
        "flyGravity": "damage_fly_top_air_accel_y", "flyFallSpeed": "damage_fly_top_speed_y_stable"}
NO_CALC = {"eflame": "pyra", "elight": "mythra"}
fp = f"{files}/fighter/common/param/fighter_param.prc"
vals = {k: fall_speeds(fp, list(NO_CALC), f, digits=6) for k, f in BODY.items()}
body = {who: {k: vals[k][g] for k in BODY} for g, who in NO_CALC.items()}
ts += ("// The game's own weight and falls (fighter_param.prc weight, air_accel_y, air_speed_y_stable and the damage_fly_top_\n"
       "// ones) for the fighters the Smash Ultimate Calculator has no numbers for (round 1517).\n"
       f"export const ULT_BODY: Record<string, {{ weight: number; gravity: number; fallSpeed: number; flyGravity: number; flyFallSpeed: number }}> = {json.dumps(body)};\n")
open("src/lib/ultScale.data.ts", "w", encoding="utf8", newline="\n").write(ts)
print(len(out), "fighters;", "smallest", min(out.items(), key=lambda x: x[1]), "largest", max(out.items(), key=lambda x: x[1]))
