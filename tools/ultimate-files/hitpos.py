#!/usr/bin/env python3
"""Where each Ultimate DI survival attacker's kill hit lands (round 1394), for the trainer to stand the victim there.

Usage (the py313 Python with ssbh_data_py and numpy, as frames.py):
  python tools/ultimate-files/hitpos.py <unpacked files folder> <SSBU-Calculator clone> <out.json>

For each fighter's three smash attacks, the hit Does it kill? uses (src/lib/ultimateKill.data.ts: the strongest one
that sends by percent) is found among Ultimate Hitboxes' hitboxes for the move (the calculator's Data/ulthitboxes
files) by its damage, angle and knockback; on its first active frame each such hitbox's bone is posed from the game's
animation (frames.py) and the hitbox's offset taken along it ("top", the fighter's own place, is the root bone Trans
without its turn: where the animation has stepped the fighter to). The frontmost one is written: its frame, and where it is
across and up from the attacker's feet (game units, facing right).
"""
import glob
import os
import json
import re
import sys

import numpy as np

sys.path.insert(0, __file__.rsplit("/", 1)[0].rsplit("\\", 1)[0])
import ssbh_data_py as s  # noqa: E402
from frames import RATES, Fighter, anim_index  # noqa: E402

# Hitboxes on a separate object pinned to one of the fighter's bones (round 1445): Ness's yo-yo head's "attach" joint is
# held at his Throw bone (frames.py ARTICLES).
PINNED = {"ness": {"attach": "throw"}}
WHO = {"mario": "mario", "fox": "fox", "pikachu": "pikachu", "captain": "captain-falcon", "donkey": "donkey-kong", "wolf": "wolf",
       "sonic": "sonic", "snake": "snake", "ness": "ness", "pickel": "steve", "jack": "joker", "cloud": "cloud", "popo": "ice-climbers", "duckhunt": "duck-hunt", "pikmin": "olimar", "rosetta": "rosalina-and-luma", "shizue": "isabelle", "murabito": "villager", "buddy": "banjo-and-kazooie", "brave": "hero", "packun": "piranha-plant", "koopajr": "bowser-jr", "simon": "simon", "richter": "richter", "rockman": "mega-man", "master": "byleth", "reflet": "robin", "krool": "king-k-rool", "dedede": "king-dedede", "bayonetta": "bayonetta", "kamui": "corrin", "wiifit": "wii-fit-trainer", "lucas": "lucas", "toonlink": "toon-link", "mariod": "dr-mario", "samusd": "dark-samus", "littlemac": "little-mac", "purin": "jigglypuff", "ridley": "ridley", "pitb": "dark-pit", "pit": "pit", "zelda": "zelda", "gaogaen": "incineroar", "shulk": "shulk", "pichu": "pichu", "mewtwo": "mewtwo", "edge": "sephiroth", "link": "link", "lucario": "lucario", "ryu": "ryu", "ken": "ken", "dolly": "terry", "younglink": "young-link", "daisy": "daisy", "chrom": "chrom", "gekkouga": "greninja", "gamewatch": "mr-game-and-watch", "koopa": "bowser", "ganon": "ganondorf", "metaknight": "meta-knight", "kirby": "kirby", "falco": "falco", "luigi": "luigi", "pacman": "pac-man", "marth": "marth", "yoshi": "yoshi", "inkling": "inkling", "samus": "samus", "ike": "ike", "robot": "rob", "szerosuit": "zero-suit-samus", "diddy": "diddy-kong", "wario": "wario", "peach": "peach", "sheik": "sheik", "lucina": "lucina", "demon": "kazuya", "tantan": "min-min", "roy": "roy", "palutena": "palutena"}
MOVES = {"Fsmash": ("fsmash", "Forward Smash", "attacks4s"), "Usmash": ("usmash", "Up Smash", "attackhi4"), "Dsmash": ("dsmash", "Down Smash", "attacklw4")}


def kill_moves():
    """ultimateKill.data.ts's [damage, angle, base, growth] for each fighter and move."""
    text = open("src/lib/ultimateKill.data.ts", encoding="utf-8").read()
    out = {}
    for who in WHO.values():
        row = re.search(r'^  "%s": \{((?:ftilt|utilt|dtilt|dashAttack|fsmash|usmash|dsmash)[^\n]*)\},?$' % re.escape(who), text, re.M)
        if not row:  # Round 1501: a target-only fighter with no attack row (Rosalina).
            out[who] = {}
            continue
        row = row.group(1)
        out[who] = {k: [float(x) for x in v.split(",")] for k, v in re.findall(r"(\w+): \[([^\]]*)\]", row)}
    return out


def main():
    files, calc, out_path = sys.argv[1:4]
    # Round 1456: smashes the game speeds up or slows down are posed where the game shows them (rates.py, frames.py retime).
    rates = os.path.join(os.path.dirname(os.path.abspath(files)), "work", "rates.json")
    if os.path.exists(rates):
        RATES.update(json.load(open(rates)))
    want = kill_moves()
    hitfiles = {re.sub(r"^\d+e?_", "", p.replace("\\", "/").rsplit("/", 1)[1][:-5]): p for p in glob.glob(f"{calc}/Data/ulthitboxes/*.json")}
    # Round 1482: the calculator names Mr. Game & Watch's file 26_mr-game-watch.json.
    if "mr-game-watch" in hitfiles:
        hitfiles["mr-game-and-watch"] = hitfiles["mr-game-watch"]
        # Round 1500: and Banjo & Kazooie's 73_banjo-kazooie.json.
        hitfiles.setdefault("banjo-and-kazooie", hitfiles.get("banjo-kazooie"))
        hitfiles.setdefault("rosalina-and-luma", hitfiles.get("rosalina-luma"))
    out = {}
    for game, who in WHO.items():
        moves = {m["name"]: m for m in json.load(open(hitfiles[who], encoding="utf-8-sig"))["moves"]}
        # Round 1502: Robin's smashes are listed per sword; the Levin Sword (his default) is his normal smash.
        for n in [n for n in moves if n.endswith((" (Levin)", " (Popo)"))]:
            moves.setdefault(n.rsplit(" (", 1)[0], moves[n])
        motions = json.load(open(f"{files}/fighter/{game}/motions.json"))
        fighter = Fighter(f"{files}/fighter/{game}/model/body/c00")
        index = {n.lower(): i for i, n in enumerate(fighter.names)}
        row = {}
        for state, (key, name, motion) in MOVES.items():
            if key not in want[who]:  # no kill numbers for it in Does it kill? (Snake's up smash, Steve's forward smash)
                continue
            damage, angle, base, growth = want[who][key]
            # (entries without a damage, like Min Min's up smash windbox, aren't hits: skipped)
            boxes = [h for h in moves[name]["hitboxes"] if "damage" in h and abs(float(h["damage"]) - damage) < 0.01 and int(h["angle"]) == angle
                     and int(h["bkb"]) == base and int(h["kbg"]) == growth and h.get("frames")]
            if not boxes:
                print(f"  {who} {key}: no hitbox matches {want[who][key]}")
                continue
            first = min(h["frames"][0] for h in boxes)
            anim = s.anim_data.read_anim(f"{files}/fighter/{game}/motion/body/c00/{motions[motion]}.nuanmb")
            tracks = {}
            for g in anim.groups:
                if g.group_type.name == "Transform":
                    for n in g.nodes:
                        for t in n.tracks:
                            if t.values:
                                tracks[n.name] = t.values[min(anim_index(game, state, first, int(anim.final_frame_index) + 1), len(t.values) - 1)]
            from frames import matrix
            world = fighter.world(lambda i: matrix(tracks[fighter.names[i]]) if fighter.names[i] in tracks else fighter.rest[i])
            best = None
            for h in boxes:
                bone = PINNED.get(game, {}).get(h["bone"].lower(), h["bone"].lower())
                if h["frames"][0] != first or (bone != "top" and bone not in index):
                    continue
                at = world[index[bone]] if bone != "top" else np.vstack([np.eye(4)[:3], world[0][3]])
                p = np.array([float(h["x"]), float(h["y"]), float(h["z"]), 1.0]) @ at
                across, up = float(p[2]), float(p[1])
                if best is None or across > best[0]:
                    best = (across, up, float(h["size"]))
            if best:
                row[state] = {"hit": first, "x": round(best[0], 1), "y": round(best[1], 1), "size": best[2]}
        out[who] = row
        print(who, row)
    json.dump(out, open(out_path, "w"))


if __name__ == "__main__":
    main()
