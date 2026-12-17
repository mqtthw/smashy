#!/usr/bin/env python3
"""Ultimate's stages as the game draws them, side on (round 1540, Matthew: "include accurate stage visuals that we could
use in guess the stage"), for the Ultimate trainers' screens and cards, and later an Ultimate stage quiz.

Three steps, each its own command:
  python tools/ultimate-files/stage.py extract <WindowSmash tools folder> <romfs.cfg> <files folder>
      (Python 3.14 with pycryptodomex, as extract.py): copies each stage's model sets below (model, skeleton,
      materials, which mesh wears which) and the textures their materials name.
  python tools/ultimate-files/stage.py textures <files folder> <work folder>
      (numpy, Pillow, texture2ddecoder, as textures.py): the textures as pictures, <work>/tex/stage-<stage>/<name>.png.
  python tools/ultimate-files/stage.py paint <files folder> <work folder>
      (Python 3.13 with ssbh_data_py, as frames.py): <work>/stages/<stage>.paint.json and .paint.bin, the format
      frames.py's paint option writes, one picture ("Stage", one frame).
Then node tools/ultimate-files/paint-stage.mjs <work folder> paints them into public/outlines/ultimate/stages/.

Which of a stage's model sets are the stage itself (the rest are its background scenery: sky, birds, waterfalls,
the far city): read from the archive's file list (github.com/ultimate-research/archive-hashes), each set's folder
under stage/<stage>/normal/model/. Final Destination (end): ring_set, the floating stage. Battlefield
(battlefield): ring_nocastshadow_set, the stage, and floating_plate_set, its three platforms. Small Battlefield
(battlefield_s) has its own sets. The game's files stay on this PC; only the painted pictures go into the repo.

The camera: the game's stages run across X with Y up, seen from +Z (the near side has the larger Z). A mesh tied to
one bone is placed by that bone's rest place in the skeleton; skinned meshes stand as stored (the rest pose).
"""
import json
import os
import re
import sys

STAGES = {
    "end": ["ring_set"],
    "battlefield": ["ring_nocastshadow_set", "floating_plate_set"],
}
PARTS = ("model.numshb", "model.nusktb", "model.numatb", "model.numdlb")


def model_dirs(files):
    for stage, sets in STAGES.items():
        for st in sets:
            yield stage, f"{files}/stage/{stage}/normal/model/{st}"


def extract(tools, cfg, out):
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

    for stage, sets in STAGES.items():
        for st in sets:
            base = f"stage/{stage}/normal/model/{st}"
            for part in PARTS:
                copy(f"{base}/{part}")
            mats = arc.get(f"{base}/model.numatb") or b""
            got = 0
            for name in sorted(set(re.findall(rb"[A-Za-z0-9_/]{3,}", mats))):
                n = name.decode().lower()
                got += copy(n.lstrip("/") + ".nutexb" if n.startswith("/") else f"{base}/{n}.nutexb")
            print(stage, st, got, "textures")


def textures(files, work):
    from textures import read  # the fighters' texture reader, beside this file

    for stage, d in model_dirs(files):
        out = f"{work}/tex/stage-{stage}"
        os.makedirs(out, exist_ok=True)
        done = 0
        for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if name.endswith(".nutexb"):
                img, fmt = read(f"{d}/{name}")
                if img is not None:
                    img.save(f"{out}/{name[:-7]}.png")
                    done += 1
        print(stage, os.path.basename(d), done, "textures")


def paint(files, work):
    import numpy as np
    import ssbh_data_py as s

    os.makedirs(f"{work}/stages", exist_ok=True)
    for stage in STAGES:
        mats, objects, chunks = {}, [], []
        for _, d in [x for x in model_dirs(files) if x[0] == stage]:
            if not os.path.exists(f"{d}/model.numshb"):
                print("missing", d)
                continue
            for e in s.matl_data.read_matl(f"{d}/model.numatb").entries:
                mats[e.material_label] = {
                    "shader": e.shader_label,
                    "textures": {t.param_id.name: t.data for t in e.textures},
                    "vectors": {v.param_id.name: list(v.data) for v in e.vectors},
                    "wrap": {sm.param_id.name.replace("Sampler", "Texture"): [sm.data.wraps.name, sm.data.wrapt.name] for sm in e.samplers},
                    "blend": [e.blend_states[0].data.source_color.name, e.blend_states[0].data.destination_color.name] if e.blend_states else ["One", "Zero"],
                }
            wears = {(e.mesh_object_name, e.mesh_object_subindex): e.material_label for e in s.modl_data.read_modl(f"{d}/model.numdlb").entries}
            skel = s.skel_data.read_skel(f"{d}/model.nusktb")
            local = [np.array(b.transform) for b in skel.bones]
            world = []
            for i, b in enumerate(skel.bones):
                world.append(local[i] @ world[b.parent_index] if b.parent_index is not None and b.parent_index >= 0 else local[i])
            index = {b.name: i for i, b in enumerate(skel.bones)}
            for o in s.mesh_data.read_mesh(f"{d}/model.numshb").objects:
                if o.name.lower().startswith("shadow"):
                    continue
                pos = np.array(o.positions[0].data)[:, :3]
                nrm = np.array(o.normals[0].data)[:, :3] if o.normals else np.zeros_like(pos)
                if not o.bone_influences and o.parent_bone_name in index:
                    m = world[index[o.parent_bone_name]]
                    pos = np.c_[pos, np.ones(len(pos))] @ m
                    pos = pos[:, :3]
                    nrm = nrm @ m[:3, :3]
                uvs = {a.name: a for a in o.texture_coordinates}
                uv = uvs.get("map1") or (o.texture_coordinates[0] if o.texture_coordinates else None)
                # [across, up, depth]: across X, up Y, depth toward the far side (-Z), the nearest smallest.
                flip = lambda a: np.stack([a[:, 0], a[:, 1], -a[:, 2]], axis=-1).astype(np.float32)
                objects.append({"name": o.name, "mat": wears.get((o.name, o.subindex)), "n": len(pos),
                                "tri": np.array(o.vertex_indices).ravel().tolist(),
                                "uv": np.round(np.array(uv.data)[:, :2], 5).ravel().tolist() if uv else None})
                chunks.append(flip(pos).tobytes() + flip(nrm).tobytes())
        head = {"materials": mats, "objects": objects, "states": {"Stage": [list(range(len(objects)))]}}
        json.dump(head, open(f"{work}/stages/{stage}.paint.json", "w"))
        with open(f"{work}/stages/{stage}.paint.bin", "wb") as f:
            for c in chunks:
                f.write(c)
        print(stage, len(objects), "meshes,", sum(o["n"] for o in objects), "corners")


if __name__ == "__main__":
    cmd, *args = sys.argv[1:]
    {"extract": extract, "textures": textures, "paint": paint}[cmd](*args)
