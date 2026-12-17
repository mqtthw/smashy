#!/usr/bin/env python3
"""Copies what Smashy's Ultimate trainers read out of Matthew's unpacked copy of the game (round 1381).

Usage (Python 3.14 with pycryptodomex, the Python WindowSmash's tools need):
  python tools/ultimate-files/extract.py <WindowSmash tools folder> <romfs.cfg> <out folder> <fighter>...

The game's data must be unpacked first with WindowSmash's own tools (github.com/OpenSmash-Ultimate/WindowSmash,
tools/nca.py and tools/update.py, run with the console's keys folder): <romfs.cfg> is the one update.py writes. Its
arc.py reads data.arc; this script only names the files. Nothing here reads or needs the keys.

Copies, under <out folder> with the archive's own folders:
  fighter/common/param/common.prc, fighter_param.prc   the shared settings (parry window, shield drop)
  fighter/<f>/model/body/c00/model.numshb, .nusktb     each fighter's default-costume model and skeleton
  fighter/<f>/model/body/c00/model.numatb, .numdlb     its materials and which mesh wears which (round 1390)
  fighter/<f>/model/body/c00/<name>.nutexb             the textures its materials name (round 1390, for the painted look)
  fighter/<f>/motion/body/c00/<name>.nuanmb             the animations named in MOTIONS
  fighter/<f>/motion/body/c00/a00defaulteyelid.nuanmb   the resting face (round 1422; frames.py starts from it)
(Round 1436: Steve has a d63downstandu before the f03downstandu his motion_list.bin names for down_stand_u; his
motions.json was set to f03 by hand. Check a new fighter's picks against its motion_list.bin. Round 1444: Steve's "fall"
animation's name isn't in the archive's file list; each archive path entry (32 bytes: path, extension, folder with its
trailing "/", file name, as hash40s) also holds the hash of the file's name, which motion_list.bin gives (0xf9c2fe7ce),
so it was found by that among the entries of fighter/pickel/motion/body/c00/, saved as z00fallf9c2fe7ce.nuanmb and
named in his motions.json by hand.) It writes fighter/<f>/motions.json: which file each animation is (the files' names start with a group prefix, such
as b00guard or c03attacks4s, that differs between fighters, so each is found by trying the prefixes).
These are the game's own files: they stay on this PC and never go into the repo.
"""
import json
import os
import re
import string
import sys

# The animations a trainer uses, by the names in the game's files (without the group prefix).
MOTIONS = ["wait1", "guardon", "guard", "guardoff", "guarddamage", "damagen1", "attacks3s", "attacks3", "attacklw3", "attacks4s", "attacks4",
           # the tech trainers (round 1385): tumbling, the three techs, a missed tech and lying there
           "damagefall", "passive", "passivestandf", "passivestandb", "downboundu", "downboundd", "downwaitu", "downwaitd",
           # the ledge trainer (round 1386): hanging, the four ways up, and the jump's second part and falling (letting go)
           "cliffwait", "cliffclimb", "cliffescape", "cliffattack", "cliffjump1", "cliffjump2", "fall",
           # the getup and dodge trainers (round 1387): getting up from lying face up, and rolling and spot dodging
           "downstandu", "downforwardu", "downbacku", "downattacku", "escapef", "escapeb", "escapen",
           # Ultimate DI survival (round 1394): the other two smash attacks, and being launched (the game's two launch poses)
           "attackhi4", "attacklw4", "damageflyn", "damageflytop",
           # Does it kill? (round 1401): the rest of its moves (tilts, dash attack, aerials)
           "attackhi3", "attackdash", "attackairn", "attackairf", "attackairb", "attackairhi", "attackairlw"]


def main():
    tools, cfg, out, *fighters = sys.argv[1:]
    sys.path.insert(0, tools)
    from arc import Arc  # WindowSmash's reader (GPL-3.0), used from its own folder, not copied

    arc = Arc(cfg)

    def copy(path):
        data = arc.get(path)
        if data is None:
            return False
        dest = os.path.join(out, *path.split("/"))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "wb") as f:
            f.write(data)
        return True

    for p in ("fighter/common/param/common.prc", "fighter/common/param/fighter_param.prc",
              "fighter/common/param/fighter_param_motion.prc"):  # round 1515: the rolls' and spot dodge's intangible frames
        assert copy(p), p
    for f in fighters:
        for part in ("model.numshb", "model.nusktb", "model.numatb", "model.numdlb"):
            assert copy(f"fighter/{f}/model/body/c00/{part}"), (f, part)
        # The textures (round 1390): every name in the materials file that is a texture beside the model, or one of the
        # game's shared ones (a path from the archive's root, such as /common/shader/sfxpbs/default_white).
        mats = arc.get(f"fighter/{f}/model/body/c00/model.numatb")
        textures = 0
        for name in sorted(set(re.findall(rb"[A-Za-z0-9_/]{3,}", mats))):
            n = name.decode().lower()
            path = n.lstrip("/") + ".nutexb" if n.startswith("/") else f"fighter/{f}/model/body/c00/{n}.nutexb"
            textures += copy(path)
        print(f, textures, "textures")
        copy(f"fighter/{f}/motion/body/c00/a00defaulteyelid.nuanmb")  # none for Samus and Dark Samus (helmets)
        found = {}
        for name in MOTIONS:
            for letter in string.ascii_lowercase:
                hit = next((f"{letter}{n:02d}{name}" for n in range(100) if arc.get(f"fighter/{f}/motion/body/c00/{letter}{n:02d}{name}.nuanmb")), None)
                if hit:
                    copy(f"fighter/{f}/motion/body/c00/{hit}.nuanmb")
                    found[name] = hit
                    break
        with open(os.path.join(out, "fighter", f, "motions.json"), "w") as fh:
            json.dump(found, fh, indent=1)
        print(f, ", ".join(f"{k}={v}" for k, v in found.items()))


if __name__ == "__main__":
    main()
