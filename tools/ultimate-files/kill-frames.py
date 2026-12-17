#!/usr/bin/env python3
"""The frame each Does it kill? move hits on, for every Ultimate fighter (round 1401), so its painted look can show the
attacker on that frame of the game's animation.

Usage (any Python 3):
  python tools/ultimate-files/kill-frames.py <SSBU-Calculator clone> <out.json>

For each move in src/lib/ultimateKill.data.ts (the strongest hit that sends by percent, [damage, angle, base,
growth]) the matching hitbox is found among Ultimate Hitboxes' hitboxes for that move (the calculator's
Data/ulthitboxes files, any variant of the move's name, as "Forward Tilt (Up)") and its first active frame written.
Moves whose numbers match no hitbox are left out (the painted look then shows the fighter standing).
"""
import glob
import json
import re
import sys

NAMES = {"fsmash": "Forward Smash", "usmash": "Up Smash", "dsmash": "Down Smash", "ftilt": "Forward Tilt", "utilt": "Up Tilt",
         "dtilt": "Down Tilt", "dashAttack": "Dash Attack", "nair": "Neutral Air", "fair": "Forward Air", "bair": "Back Air",
         "uair": "Up Air", "dair": "Down Air"}


def main():
    calc, out_path = sys.argv[1:3]
    text = open("src/lib/ultimateKill.data.ts", encoding="utf-8").read()
    rows = {who: {k: [float(x) for x in v.split(",")] for k, v in re.findall(r"(\w+): \[([^\]]*)\]", row)}
            for who, row in re.findall(r'^  "([a-z0-9-]+)": \{([a-zA-Z]+: \[[^\n]*)\},?$', text, re.M)}
    # Files are named like 01_mario.json, echo fighters 04e_dark-samus.json; two names differ from Smashy's.
    files = {re.sub(r"^\d+e?_", "", p.replace("\\", "/").rsplit("/", 1)[1][:-5]): p for p in glob.glob(f"{calc}/Data/ulthitboxes/*.json")}
    files["mr-game-and-watch"] = files.get("mr-game-watch")
    files["banjo-and-kazooie"] = files.get("banjo-kazooie")
    files["rosalina-and-luma"] = files.get("rosalina-luma")
    out, missed = {}, 0
    for who, moves in rows.items():
        if who not in files:
            print("no hitbox file:", who)
            continue
        data = json.load(open(files[who], encoding="utf-8-sig"))["moves"]
        row = {}
        for key, (damage, angle, base, growth) in moves.items():
            name = NAMES.get(key)
            first = None
            for m in data:
                if not name or not (m["name"] == name or m["name"].startswith(name + " (")):
                    continue
                for h in m.get("hitboxes") or []:
                    try:
                        same = abs(float(h["damage"]) - damage) < 0.01 and int(h["angle"]) == angle and int(h["bkb"]) == base and int(h["kbg"]) == growth
                    except (TypeError, ValueError, KeyError):
                        same = False
                    if same and h.get("frames"):
                        first = h["frames"][0] if first is None else min(first, h["frames"][0])
            if first is None:
                missed += 1
            else:
                row[key] = first
        out[who] = row
    json.dump(out, open(out_path, "w"))
    print(len(out), "fighters,", sum(len(r) for r in out.values()), "moves found,", missed, "left out")


if __name__ == "__main__":
    main()
