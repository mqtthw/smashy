#!/usr/bin/env python3
"""Makes src/lib/ultIntangible.data.ts (round 1393): the frames each Ultimate trainer's options are intangible (can't be
hit), which the trainers show by flashing the fighter white.

Usage (any Python 3):
  python tools/ultimate-files/build-intangible.py <unpacked files folder> <SSBU-Calculator clone>

- Techs, getups and ledge options: the game's own animation list (fighter/<f>/motion/body/c00/motion_list.bin, copied
  out by extract.py). Each entry ends in four bytes: the first intangible frame, the first frame that can be hit again,
  the frame it can be cancelled and a flag; 0, 0 when the animation has none. Checked against Ultimate Hitboxes' data
  (the calculator's ulthitboxes files): Fox's ledge attack 1-21 there is xlu 1, 22 here, and his getup attack 1-22 is
  1, 23 here.
- Rolls and the spot dodge keep theirs in the fighter settings, not the animation list: round 1515 reads them from the
  game's fighter/common/param/fighter_param_motion.prc (escape_f/b/n_hit_xlu_frame, the first intangible frame, and
  escape_f/b/n_hit_normal_frame, how many frames it lasts). Before, they came from the Smash Ultimate Calculator's
  "DodgeData"; all 82 fighters' numbers were the same.
Each state is written as [first, last] intangible frame, the trainers' state names (frames.py's sets).
- The smash attacks' intangible body parts (round 1399, for DI survival's attackers): Ultimate Hitboxes' hurtbox
  notes in the same calculator clone (Data/ulthitboxes/*.json, "Intangible" hurtboxes on a bone), as ULT_PARTS:
  {fighter: {Fsmash|Usmash|Dsmash: [[part, first, last], ...]}} with the bones put into parts (arms, head, legs).
"""
import glob
import json
import struct
import sys
import zlib

sys.path.insert(0, __import__("os").path.dirname(__file__))
from frames import fall_speeds  # noqa: E402  (round 1515)

WHO = {"mario": "mario", "fox": "fox", "pikachu": "pikachu", "captain": "captain-falcon", "donkey": "donkey-kong", "wolf": "wolf",
       "sonic": "sonic", "snake": "snake", "ness": "ness", "pickel": "steve", "jack": "joker", "cloud": "cloud", "popo": "ice-climbers", "duckhunt": "duck-hunt", "pikmin": "olimar", "rosetta": "rosalina-and-luma", "shizue": "isabelle", "murabito": "villager", "buddy": "banjo-and-kazooie", "brave": "hero", "packun": "piranha-plant", "koopajr": "bowser-jr", "simon": "simon", "richter": "richter", "rockman": "mega-man", "master": "byleth", "reflet": "robin", "krool": "king-k-rool", "dedede": "king-dedede", "bayonetta": "bayonetta", "kamui": "corrin", "wiifit": "wii-fit-trainer", "lucas": "lucas", "toonlink": "toon-link", "mariod": "dr-mario", "samusd": "dark-samus", "littlemac": "little-mac", "purin": "jigglypuff", "ridley": "ridley", "pitb": "dark-pit", "pit": "pit", "zelda": "zelda", "gaogaen": "incineroar", "shulk": "shulk", "pichu": "pichu", "mewtwo": "mewtwo", "edge": "sephiroth", "link": "link", "lucario": "lucario", "ryu": "ryu", "ken": "ken", "dolly": "terry", "younglink": "young-link", "daisy": "daisy", "chrom": "chrom", "gekkouga": "greninja", "gamewatch": "mr-game-and-watch", "koopa": "bowser", "ganon": "ganondorf", "metaknight": "meta-knight", "kirby": "kirby", "falco": "falco", "luigi": "luigi", "pacman": "pac-man", "marth": "marth", "yoshi": "yoshi", "inkling": "inkling", "samus": "samus", "ike": "ike", "robot": "rob", "szerosuit": "zero-suit-samus", "diddy": "diddy-kong", "wario": "wario", "peach": "peach", "sheik": "sheik", "lucina": "lucina", "demon": "kazuya", "tantan": "min-min", "roy": "roy", "palutena": "palutena",
       "eflame": "pyra", "elight": "mythra"}
# The trainers' states (frames.py) and the game's animation-list entries they are.
FROM_LIST = {"Tech": "passive", "TechF": "passive_stand_f", "TechB": "passive_stand_b",
             "Stand": "down_stand_u", "GetupF": "down_forward_u", "GetupB": "down_back_u", "GetupAttack": "down_attack_u",
             "Climb": "cliff_climb_quick", "Roll": "cliff_escape_quick", "Attack": "cliff_attack_quick", "Jump": "cliff_jump_quick1"}
FROM_MOTION = {"Spot": "escape_n", "RollF": "escape_f", "RollB": "escape_b"}
SMASHES = {"Forward Smash": "Fsmash", "Up Smash": "Usmash", "Down Smash": "Dsmash"}
PART = {"arml": "arms", "armr": "arms", "shoulderl": "arms", "shoulderr": "arms", "head": "head",
        "kneel": "legs", "kneer": "legs", "legl": "legs", "legr": "legs"}


def smash_parts(calc, who):
    """[[part, first, last], ...] for each smash attack of `who` that has intangible parts."""
    # Round 1482: the calculator names Mr. Game & Watch's file 26_mr-game-watch.json.
    path = glob.glob(f"{calc}/Data/ulthitboxes/*_{ {'mr-game-and-watch': 'mr-game-watch', 'banjo-and-kazooie': 'banjo-kazooie', 'rosalina-and-luma': 'rosalina-luma'}.get(who, who)}.json")
    out = {}
    for m in json.load(open(path[0], encoding="utf-8-sig"))["moves"] if path else []:
        state = SMASHES.get(m["name"].replace(" (Levin)", "").replace(" (Popo)", ""))  # Round 1502: Robin's Levin Sword smashes; 1507: Ice Climbers' Popo
        for h in (m.get("hurtboxes") or []) if state else []:
            if h["type"] != "Intangible" or h["bone"] not in PART:
                continue
            row = [PART[h["bone"]], h["frames"][0], h["frames"][-1]]
            if row not in out.setdefault(state, []):
                out[state].append(row)
    return out


def h40(name):
    return zlib.crc32(name.encode()) | (len(name) << 32)


def motion_list(path):
    """{entry hash: (xlu start, xlu end)} from a motion_list.bin."""
    b = open(path, "rb").read()
    count = struct.unpack_from("<Q", b, 16)[0]
    o, out = 24, {}
    for _ in range(count):
        kind = struct.unpack_from("<Q", b, o)[0]
        _flags, _blend, anims, size = struct.unpack_from("<HBBI", b, o + 16)
        # the animations' names, then a byte for each, padded to four (round 1436: Steve's list has two-animation entries)
        o += 24 + 8 * anims + (anims + 3) // 4 * 4
        if size % 8 == 4:  # its scripts' names, then the four extra bytes
            o += size - 4
            out[kind] = (b[o], b[o + 1])
            o += 4
        else:
            o += size
    return out


def main():
    files, calc = sys.argv[1:3]
    table, parts = {}, {}
    motion = f"{files}/fighter/common/param/fighter_param_motion.prc"
    dodge = {f"{k}_hit_{w}_frame": fall_speeds(motion, list(WHO), f"{k}_hit_{w}_frame", "fighter_param_motion_table")
             for k in FROM_MOTION.values() for w in ("xlu", "normal")}
    for game, who in WHO.items():
        parts[who] = smash_parts(calc, who)
        ml = motion_list(f"{files}/fighter/{game}/motion/body/c00/motion_list.bin")
        row = {}
        for state, entry in FROM_LIST.items():
            start, end = ml[h40(entry)]
            if start:
                row[state] = [start, end - 1]
        for state, name in FROM_MOTION.items():
            start = int(dodge[f"{name}_hit_xlu_frame"][game])
            row[state] = [start, start + int(dodge[f"{name}_hit_normal_frame"][game]) - 1]
        table[who] = row
        print(who, row)
    with open("src/lib/ultIntangible.data.ts", "w", encoding="utf-8", newline="\n") as f:
        f.write("// MADE BY tools/ultimate-files/build-intangible.py: don't edit by hand. The frames each Ultimate trainer's options\n"
                "// can't be hit (round 1393), as [first, last]: techs, getups and ledge options from Ultimate's own animation list\n"
                "// (version 13.0.1, read from Matthew's copy), rolls and the spot dodge from its fighter_param_motion.prc.\n")
        f.write("export const ULT_INTANGIBLE: Record<string, Record<string, readonly [number, number]>> = " + json.dumps(table) + ";\n")
        f.write("// The smash attacks' intangible body parts (round 1399): Ultimate Hitboxes' data, [part, first, last].\n")
        f.write("export const ULT_PARTS: Record<string, Record<string, readonly (readonly [\"arms\" | \"head\" | \"legs\", number, number])[]>> = " + json.dumps(parts) + ";\n")


if __name__ == "__main__":
    main()
