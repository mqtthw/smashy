#!/usr/bin/env python3
"""How fast each smash attack's animation plays, from the game's move scripts (round 1456).

Usage (Python 3.13, as scripts.py):
  python tools/ultimate-files/rates.py <files folder> <work folder> <SSBU-Calculator clone> <fighter>...

A move script can change how fast its animation plays: FT_MOTION_RATE(r) from some animation frame on makes each
animation frame last r game frames (Kazuya's up smash runs at 0.7 then 0.6, so its animation's hitting frame, 17, comes
on game frame 12). The trainers count game frames (the hit data, Ultimate Hitboxes', is in game frames), so the smash
poses are taken where the game shows them (frames.py retime()).

scripts.py reads a script as a straight line, so a call the game makes only in some cases (two different rates on one
frame: Snake's down smash, Steve's forward smash) is read as if always made. Each reading is checked: the script's
first ATTACK frame, retimed, must land on the hit data's first hitting frame. Where one reading does, it's kept; where
none does, the move is left at the animation's own speed and listed. Writes <work>/rates.json:
{fighter: {state: [[from animation frame, rate], ...]}}.
"""
import itertools
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from scripts import Module, timeline  # noqa: E402
from frames import game_frame_of  # noqa: E402

SMASHES = {"Fsmash": (("game_attacks4", "game_attacks4s"), "Forward Smash"), "Usmash": (("game_attackhi4",), "Up Smash"),
           "Dsmash": (("game_attacklw4",), "Down Smash"),
           # round 1460: Does it kill?'s other moves, by its own state names (frames.py KILL)
           "ftilt": (("game_attacks3", "game_attacks3s"), "Forward Tilt"), "utilt": (("game_attackhi3",), "Up Tilt"),
           "dtilt": (("game_attacklw3",), "Down Tilt"), "dashAttack": (("game_attackdash",), "Dash Attack"),
           "nair": (("game_attackairn",), "Neutral Air"), "fair": (("game_attackairf",), "Forward Air"),
           "bair": (("game_attackairb",), "Back Air"), "uair": (("game_attackairhi",), "Up Air"), "dair": (("game_attackairlw",), "Down Air")}


def main():
    files, work, calc, *fighters = sys.argv[1:]
    cast = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kill-cast.json")))
    hitfiles = {re.sub(r"^\d+e?_", "", p.replace("\\", "/").rsplit("/", 1)[1][:-5]): p for p in glob.glob(f"{calc}/Data/ulthitboxes/*.json")}
    for ours, theirs in (("mr-game-and-watch", "mr-game-watch"), ("banjo-and-kazooie", "banjo-kazooie"), ("rosalina-and-luma", "rosalina-luma")):
        hitfiles.setdefault(ours, hitfiles.get(theirs))  # as kill-frames.py
    path = f"{work}/rates.json"
    out = json.load(open(path)) if os.path.exists(path) else {}
    for who in fighters:
        mod = Module(f"{work}/nro/lua2cpp_{who}.nro", {"top"})
        bodies = mod.scripts([n for names, _ in SMASHES.values() for n in names])
        if not hitfiles.get(cast.get(who)):
            print(who, "no hit data file")
            continue
        moves_ = json.load(open(hitfiles[cast[who]], encoding="utf-8-sig"))["moves"]
        row = {}
        for state, (names, move) in SMASHES.items():
            name = next((n for n in names if n in bodies), None)
            parts = [m for m in moves_ if m["name"] == move or m["name"].startswith(move + " (")]  # "Forward Smash (Up)" and the like
            if name is None or not parts:
                continue
            tl = timeline(mod.run(bodies[name]))
            calls = [(int(round(st["frame"] or 1)), c[1]) for st in tl for c in st["do"] if c[0] == "FT_MOTION_RATE" and isinstance(c[1], (int, float))]
            if not calls:
                continue
            first = min((int(round(st["frame"] or 1)) for st in tl if any(c[0] == "ATTACK" for c in st["do"])), default=None)
            if first is None:  # the hit comes from something else (a shot, an item), not the script's own ATTACK
                print(who, state, "left at its own speed: its script makes no hit of its own")
                continue
            hit = min((h["frames"][0] for m in parts for h in m.get("hitboxes") or [] if h.get("frames") and "damage" in h), default=None)
            if hit is None:
                print(who, state, "left at its own speed: no hit frames in the hit data")
                continue
            by = {}
            for f, r in calls:
                by.setdefault(f, []).append(r)
            frames_ = sorted(by)
            readings = [list(zip(frames_, pick)) for pick in itertools.product(*[sorted(set(by[f]), key=by[f].index) for f in frames_])]
            ok = [r for r in readings if game_frame_of(r, first) == hit]
            if ok:
                row[state] = [[f, r] for f, r in ok[-1]]
                print(who, state, "rates", row[state], f"(animation frame {first} on game frame {hit})")
            else:
                print(who, state, "left at its own speed: no reading puts animation frame", first, "on game frame", hit,
                      [game_frame_of(r, first) for r in readings])
        out[who] = row
    json.dump(out, open(path, "w"))


if __name__ == "__main__":
    main()
