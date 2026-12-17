#!/usr/bin/env python3
"""Ultimate's respawn platform for DI survival (round 1407): the game's own "flying plate" model
(effect/system/common/model/m_cmnflyingplate/c00; found with the community's archive file-name list,
github.com/ultimate-research/archive-hashes), posed and painted like a fighter.

  1. Copy the plate's files out of the archive (WindowSmash arc.py, Arc.get) into a fighter-shaped folder:
     <files>/fighter/plate/model/body/c00/ (model, materials, skeleton, textures) and its model.nuanmb as
     <files>/fighter/plate/motion/body/c00/plate.nuanmb. These stay in the work folder, never the repo.
  2. python tools/ultimate-files/textures.py <files> <work>/tex plate
  3. python tools/ultimate-files/plate.py <files> <work>/plate <frames, e.g. 0,10,...,180>
  4. echo '{"v":1,"unit":4,"states":{},"lines":{}}' > public/outlines/ultimate/di/plate.json
     node tools/ultimate-files/paint.mjs <work> plate plate   (writes public/outlines/ultimate/plate/...; move the
     json's sprites and the sheet into ultimate/di)

The plate's animation turns it (the outer ring once around) over 340 frames; the frames picked are the plate's first
180 (coming down and standing, DI survival's respawn). Its glows (effect_mat, orangelight_mat) are light the
game adds (blend One, One), painted as added light since round 1413 (paint.mjs); its ring's countdown color and the
glows' scrolling follow the animation (see the end of this file).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402

F, work = sys.argv[1], sys.argv[2]
pick = [int(x) for x in sys.argv[3].split(",")]
os.makedirs(work, exist_ok=True)
frames.frames_of = lambda anim, st, state, who=None: [min(f, int(anim.final_frame_index)) for f in pick]
md = f"{F}/fighter/plate/model/body/c00"
fi = frames.Fighter(md)
frames.paint_data(fi, md, F, "plate", {"plate": "plate"}, {"Plate": "plate"}, work)

# The material values the animation changes (round 1408 for the ring's countdown color; round 1413 for all of them:
# the glows' scrolling, CustomVector6, too). paint.mjs takes one value per material, so each painted frame gets its
# own copy of each animated material at the animation's values for its frame, and its own copy of the meshes wearing it
# (same corners, so the posed data needs no change).
import json  # noqa: E402

import ssbh_data_py as s  # noqa: E402

anim = s.anim_data.read_anim(f"{F}/fighter/plate/motion/body/c00/plate.nuanmb")
tracks = {}
for g in anim.groups:
    if g.group_type.name == "Material":
        for n in g.nodes:
            for t in n.tracks:
                if len(t.values) > 1 and t.name.startswith("CustomVector"):
                    tracks.setdefault(n.name, {})[t.name] = t.values
head = json.load(open(f"{work}/plate.paint.json"))
moving = [i for i, o in enumerate(head["objects"]) if o["mat"] in tracks]
for j, ids in enumerate(head["states"]["Plate"]):
    f = min(pick[j], int(anim.final_frame_index))
    copy = {}
    for i in moving:
        mat = head["objects"][i]["mat"]
        label = f"{mat}@{f}"
        if label not in head["materials"]:
            base = head["materials"][mat]
            vec = {name: list(v[min(f, len(v) - 1)]) for name, v in tracks[mat].items()}
            head["materials"][label] = {**base, "vectors": {**base["vectors"], **vec}}
        copy[i] = len(head["objects"])
        head["objects"].append({**head["objects"][i], "mat": label})
    head["states"]["Plate"][j] = [copy.get(i, i) for i in ids]
json.dump(head, open(f"{work}/plate.paint.json", "w"))
print("animated", {m: list(v) for m, v in tracks.items()})
