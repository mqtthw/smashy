#!/usr/bin/env python3
"""The parry trainer's hitbox bubbles (round 1427, Matthew: "use the hitbox bubbles instead" of the moves' effects).

Usage (the py313 Python with ssbh_data_py and numpy, as frames.py):
  python tools/ultimate-files/hitbubbles.py <unpacked files folder> <SSBU-Calculator clone> src/lib/parryHitboxes.data.ts

For each move in the trainer (src/lib/parry.data.ts), Ultimate Hitboxes' hitboxes for it (the calculator's
Data/ulthitboxes files, already used by hitpos.py) are placed on every frame they're out: the hitbox's bone is posed
from the game's own animation (frames.py) and its offset taken along it, as hitpos.py does ("top" is the fighter's
own place: the root bone's spot without its turn). A stretched hitbox (x2, y2, z2) also gets its other end. Written as
across and up from the attacker's feet, in game units, facing right, with the radius.
"""
import glob
import os
import json
import re
import sys

import numpy as np

sys.path.insert(0, __file__.rsplit("/", 1)[0].rsplit("\\", 1)[0])
import ssbh_data_py as s  # noqa: E402
from frames import RATES, Fighter, anim_index, matrix  # noqa: E402

GAME = {"mario": "mario", "fox": "fox", "pikachu": "pikachu", "captain-falcon": "captain", "donkey-kong": "donkey", "wolf": "wolf",
        "sonic": "sonic", "snake": "snake", "joker": "jack", "ness": "ness", "cloud": "cloud", "ice-climbers": "popo", "duck-hunt": "duckhunt", "olimar": "pikmin", "rosalina-and-luma": "rosetta", "isabelle": "shizue", "villager": "murabito", "banjo-and-kazooie": "buddy", "hero": "brave", "piranha-plant": "packun", "bowser-jr": "koopajr", "simon": "simon", "richter": "richter", "mega-man": "rockman", "byleth": "master", "robin": "reflet", "king-k-rool": "krool", "king-dedede": "dedede", "bayonetta": "bayonetta", "corrin": "kamui", "wii-fit-trainer": "wiifit", "lucas": "lucas", "toon-link": "toonlink", "dr-mario": "mariod", "dark-samus": "samusd", "little-mac": "littlemac", "jigglypuff": "purin", "ridley": "ridley", "dark-pit": "pitb", "pit": "pit", "zelda": "zelda", "incineroar": "gaogaen", "shulk": "shulk", "pichu": "pichu", "mewtwo": "mewtwo", "sephiroth": "edge", "link": "link", "lucario": "lucario", "ryu": "ryu", "ken": "ken", "terry": "dolly", "young-link": "younglink", "daisy": "daisy", "chrom": "chrom", "greninja": "gekkouga", "mr-game-and-watch": "gamewatch", "bowser": "koopa", "ganondorf": "ganon", "meta-knight": "metaknight", "kirby": "kirby", "falco": "falco", "luigi": "luigi", "pac-man": "pacman", "marth": "marth", "yoshi": "yoshi", "inkling": "inkling", "samus": "samus", "ike": "ike", "rob": "robot", "zero-suit-samus": "szerosuit", "diddy-kong": "diddy", "wario": "wario", "peach": "peach", "sheik": "sheik", "lucina": "lucina", "kazuya": "demon", "palutena": "palutena", "roy": "roy"}
MOVES = {"fsmash": ("Forward Smash", "attacks4s"), "usmash": ("Up Smash", "attackhi4"), "dsmash": ("Down Smash", "attacklw4")}


def cast():
    """parry.data.ts's moves: {who: [move key, ...]}."""
    text = open("src/lib/parry.data.ts", encoding="utf-8").read()
    data = json.loads(re.search(r"PARRY_CAST: [^=]+= (\{.*\});", text).group(1))
    return {who: list(f["moves"]) for who, f in data.items()}


def num(v):
    """A number, not the data's "lua_void" (no second end)."""
    try:
        float(v)
        return True
    except (TypeError, ValueError):
        return False


def main():
    files, calc, out_path = sys.argv[1:4]
    # Round 1456: smashes the game speeds up or slows down are posed where the game shows them (rates.py, frames.py retime).
    rates = os.path.join(os.path.dirname(os.path.abspath(files)), "work", "rates.json")
    if os.path.exists(rates):
        RATES.update(json.load(open(rates)))
    hitfiles = {re.sub(r"^\d+e?_", "", p.replace("\\", "/").rsplit("/", 1)[1][:-5]): p for p in glob.glob(f"{calc}/Data/ulthitboxes/*.json")}
    # Round 1482: the calculator names Mr. Game & Watch's file 26_mr-game-watch.json.
    if "mr-game-watch" in hitfiles:
        hitfiles["mr-game-and-watch"] = hitfiles["mr-game-watch"]
        # Round 1500: and Banjo & Kazooie's 73_banjo-kazooie.json.
        hitfiles.setdefault("banjo-and-kazooie", hitfiles.get("banjo-kazooie"))
        hitfiles.setdefault("rosalina-and-luma", hitfiles.get("rosalina-luma"))
    out = {}
    for who, keys in cast().items():
        if not keys:
            continue
        game = GAME[who]
        moves = {m["name"]: m for m in json.load(open(hitfiles[who], encoding="utf-8-sig"))["moves"]}
        # Round 1502: Robin's smashes are listed per sword; the Levin Sword (his default) is his normal smash.
        for n in [n for n in moves if n.endswith((" (Levin)", " (Popo)"))]:
            moves.setdefault(n.rsplit(" (", 1)[0], moves[n])
        motions = json.load(open(f"{files}/fighter/{game}/motions.json"))
        fighter = Fighter(f"{files}/fighter/{game}/model/body/c00")
        index = {n.lower(): i for i, n in enumerate(fighter.names)}
        row = {}
        for key in keys:
            name, motion = MOVES[key]
            # Round 1500: some entries (one of the new fighters') have no bone: nothing to place, so skip them.
            boxes = [h for h in moves[name]["hitboxes"] if h.get("frames") and h.get("bone")]
            anim = s.anim_data.read_anim(f"{files}/fighter/{game}/motion/body/c00/{motions[motion]}.nuanmb")
            nodes = [n for g in anim.groups if g.group_type.name == "Transform" for n in g.nodes]
            frames = {}
            for h in boxes:
                bone = h["bone"].lower()
                if bone != "top" and bone not in index:
                    print(f"  {who} {key}: no bone {bone}")
                    continue
                first, last = h["frames"][0], h["frames"][-1]
                for f in range(first, last + 1):
                    tracks = {}
                    for n in nodes:
                        for t in n.tracks:
                            if t.values:
                                tracks[n.name] = t.values[min(anim_index(game, key.capitalize(), f, int(anim.final_frame_index) + 1), len(t.values) - 1)]
                    world = fighter.world(lambda i: matrix(tracks[fighter.names[i]]) if fighter.names[i] in tracks else fighter.rest[i])
                    at = world[index[bone]] if bone != "top" else np.vstack([np.eye(4)[:3], world[0][3]])
                    ends = [(h["x"], h["y"], h["z"])] + ([(h["x2"], h["y2"], h["z2"])] if all(num(h.get(k)) for k in ("x2", "y2", "z2")) else [])
                    spot = []
                    for e in ends:
                        p = np.array([float(e[0]), float(e[1]), float(e[2]), 1.0]) @ at
                        spot += [round(float(p[2]), 2), round(float(p[1]), 2)]
                    frames.setdefault(f, []).append([round(float(h["size"]), 2)] + spot)
            row[key] = {str(f): v for f, v in sorted(frames.items())}
            print(who, key, "frames", sorted(frames))
        out[who] = row
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("// Made by tools/ultimate-files/hitbubbles.py (round 1427): each parry trainer move's hitboxes on each frame they're\n"
                 "// out, from Ultimate Hitboxes' data (via the SSBU Calculator, MIT) placed on the game's own animation.\n"
                 "// [radius, across, up] or [radius, across, up, across2, up2] for a stretched one; game units from the attacker's feet.\n"
                 "export const PARRY_HITBOXES: Record<string, Record<string, Record<string, number[][]>>> = "
                 + json.dumps(out, separators=(",", ":")) + ";\n")


if __name__ == "__main__":
    main()
