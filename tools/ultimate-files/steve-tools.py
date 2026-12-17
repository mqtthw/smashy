#!/usr/bin/env python3
"""Steve's forward smash with each craft sword (round 1521, Matthew: "For steve do wood, stone, iron, gold, and diamond
tools"), read from the game's own move script.

Usage (Python 3.13, as scripts.py):
  python tools/ultimate-files/steve-tools.py <work folder>

His game_attacks4 (in lua2cpp_pickel.nro) asks which material his sword is (scripts.py STEVE_MATERIALS) and picks the
hit's numbers, and how fast the swing plays, by the answer: read here once per material (scripts.py material_jumps).
Writes, for frames.py, movefx.py and build-di.mjs, under the DI states Fsmash<Material>:
  <work>/rates.json       pickel: the swing's FT_MOTION_RATE calls (gold's is faster), and Fsmash, the punch (no tool)
  <work>/di/hits.json     steve: the hit's game frame, where it is (the sword tip's hitbox, id 2: across and up from his
                          feet, on his "top" bone, which doesn't move) and its kill numbers [damage, angle, base, growth]
Run it after rates.py and hitpos.py (they rewrite those files) and before frames.py.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from scripts import Module, STEVE_MATERIALS, material_jumps, timeline  # noqa: E402
from frames import game_frame_of  # noqa: E402

STATES = {"Fsmash" + m.capitalize(): m for m in ("wood", "stone", "iron", "gold", "diamond")}


def main():
    work = sys.argv[1]
    mod = Module(f"{work}/nro/lua2cpp_pickel.nro", {"top"})
    body = mod.scripts(["game_attacks4"])["game_attacks4"]
    rates_path, hits_path = f"{work}/rates.json", f"{work}/di/hits.json"
    rates, hits = json.load(open(rates_path)), json.load(open(hits_path))
    for state, material in [("Fsmash", None), *STATES.items()]:
        tl = timeline(mod.run(body, take=material_jumps(mod, body, material)))
        by = {}
        for st in tl:
            for c in st["do"]:
                if c[0] == "FT_MOTION_RATE":
                    by[int(st["frame"])] = c[1]  # a later call on the same frame wins
        rate = [[f, r] for f, r in sorted(by.items())]
        rates.setdefault("pickel", {})[state] = rate
        if material is None:
            continue
        first = next(st for st in tl if any(c[0] == "ATTACK" for c in st["do"]))
        tip = max((c for c in first["do"] if c[0] == "ATTACK"), key=lambda c: c[12])  # [ATTACK, id, part, bone, damage, angle, growth, fixed, base, size, x, y, z (across), ...]
        hits.setdefault("steve", {})[state] = {"hit": game_frame_of(rate, int(first["frame"])), "x": tip[12], "y": tip[11],
                                               "size": tip[9], "kill": [tip[4], tip[5], tip[8], tip[6]]}
        print(state, rate, hits["steve"][state])
    json.dump(rates, open(rates_path, "w"))
    json.dump(hits, open(hits_path, "w"))


if __name__ == "__main__":
    main()
