#!/usr/bin/env python3
"""Poses Ultimate fighters' models on every frame of their trainer animations (round 1381), for build-parry.mjs.

Usage (Python 3.13 with ssbh_data_py and numpy; ssbh_data_py has no build for 3.14 yet):
  python tools/ultimate-files/frames.py <files folder> <work folder> [set=tech|ledge|floor] [paint] <fighter>...

set= (tech, ledge, floor) picks which trainer's states to pose (SETS; parry when left out).

paint (round 1390): writes, instead of the triangles, what paint.mjs paints the frames from: <work>/<fighter>.paint.json
(each mesh's material, texture positions and triangles, the materials' textures and colors, and per frame which
meshes show) and <work>/<fighter>.paint.bin (per frame, per mesh shown: its corners posed, then which way each faces,
float32 [across, up, depth]). Big; paint.mjs deletes nothing, so remove it once painted.

<files folder> is what extract.py copied. For each fighter it writes <work>/<fighter>.json (the states, their frame
counts and each frame's triangle count) and <work>/<fighter>.bin (float32 triangles, three corners of
[across, up, depth] in game units, as the game's camera sees the fighter facing right), and <work>/params.json: the
shared settings the trainer uses, read from common.prc. The game's own files are read, never copied.

How a frame is posed: the skeleton's bones take the animation's transform for that frame (scale, rotation, place),
each relative to its parent; a vertex moves with its bones by their weights (from where the bone sits in the model's
rest pose); a mesh tied to one bone moves with it. A fighter faces +Z, so facing right the camera sees Z across, Y
up and X toward the far side (the near side is the smaller X). Meshes whose names carry _VIS are the faces and
extras the game switches on and off: shown when the animation's visibility track says so, else only the default
face (…FaceN…), so the outline has one face and no spare hands or hats.
"""
import json
import os
import re
import struct
import sys
import zlib

import numpy as np
import ssbh_data_py as s

# Trainer states: the name the site uses, and the animation's name in the game's files (extract.py's MOTIONS).
PARRY = {
    "Wait": "wait1",
    "GuardOn": "guardon",
    "Guard": "guard",
    "GuardOff": "guardoff",
    "GuardDamage": "guarddamage",
    "Damage": "damagen1",
    "Fsmash": "attacks4s",
    # Round 1414 (Matthew: "The parry trainer is almost unreactable"): smash attacks only, up and down too; the tilts
    # (Ftilt attacks3s, Dtilt attacklw3) hit too soon to react to (build-parry.mjs keeps moves hitting on frame 13+).
    "Usmash": "attackhi4",
    "Dsmash": "attacklw4",
}
# The tech trainers (round 1385): tumbling, teching in place, rolling forward and back, and a missed tech (the
# bounce, then lying face up).
TECH = {
    "Fall": "damagefall",
    "Tech": "passive",
    "TechF": "passivestandf",
    "TechB": "passivestandb",
    "Bounce": "downboundu",
    "Lie": "downwaitu",
}
# The ledge trainer (round 1386): hanging, the four ways up (getting up, rolling, attacking, jumping, the jump in two
# parts), falling (letting go, and the jump coming down) and standing (after landing).
LEDGE = {
    "Hang": "cliffwait",
    "Climb": "cliffclimb",
    "Roll": "cliffescape",
    "Attack": "cliffattack",
    "Jump": "cliffjump1",
    "Jump2": "cliffjump2",
    "Fall": "fall",
    "Wait": "wait1",
}
# The getup and dodge trainers (round 1387): lying face up and the four ways up from it; shielding and the two rolls
# and the spot dodge out of it.
FLOOR = {
    "Lie": "downwaitu",
    "Stand": "downstandu",
    "GetupF": "downforwardu",
    "GetupB": "downbacku",
    "GetupAttack": "downattacku",
    "Guard": "guard",
    "RollF": "escapef",
    "RollB": "escapeb",
    "Spot": "escapen",
    "Wait": "wait1",
}
# Ultimate DI survival (round 1394): standing, the three smash attacks, and the two poses a launch is flown in.
DI = {
    "Wait": "wait1",
    "Fsmash": "attacks4s",
    "Usmash": "attackhi4",
    "Dsmash": "attacklw4",
    "Fly": "damageflyn",
    "FlyTop": "damageflytop",
}
# Does it kill? (round 1401): one frame each, for every fighter: standing, launched, and each kill move on the frame
# its hit comes out (kill-frames.py's hitframes.json in the work folder; a move it has no frame for is skipped).
KILL = {"Wait": "wait1", "Fly": "damageflyn", "fsmash": "attacks4s", "usmash": "attackhi4", "dsmash": "attacklw4",
        "ftilt": "attacks3s", "utilt": "attackhi3", "dtilt": "attacklw3", "dashAttack": "attackdash", "nair": "attackairn",
        "fair": "attackairf", "bair": "attackairb", "uair": "attackairhi", "dair": "attackairlw"}
SETS = {"parry": PARRY, "tech": TECH, "ledge": LEDGE, "floor": FLOOR, "di": DI, "kill": KILL}
HITS = {}  # the kill set's hit frames, by Smashy's fighter name (filled in main)
CAST = {}  # the game's fighter folder name to Smashy's (kill-cast.json)
# Each fighter's top fall speed, from fighter_param.prc (the tumble falls at it).
FALL = "air_speed_y_stable"


# A held state's animation (the shield's, 361 frames for Mario) is cut to its first second; the trainer loops it.
LONGEST = 60


def hash40(name):
    """The game's name hash: CRC-32 of the text, with its length above it."""
    return (len(name) << 32) | zlib.crc32(name.encode())


def prc_values(path, names):
    """Top-level values of a param file by name (ints and floats; the names are hashed in the file)."""
    b = open(path, "rb").read()
    assert b[:8] == b"paracobn", path
    hs, rs = struct.unpack_from("<II", b, 8)
    hashes = [struct.unpack_from("<Q", b, 16 + 8 * i)[0] for i in range(hs // 8)]
    ref0, data0 = 16 + hs, 16 + hs + rs
    assert b[data0] == 12
    n, r = struct.unpack_from("<iI", b, data0 + 1)
    want = {hash40(x): x for x in names}
    out = {}
    for i in range(n):
        hi, off = struct.unpack_from("<iI", b, ref0 + r + 8 * i)
        name = want.get(hashes[hi])
        if not name:
            continue
        t = b[data0 + off]
        fmt = {2: "<b", 3: "<B", 4: "<h", 5: "<H", 6: "<i", 7: "<I", 8: "<f"}[t]
        out[name] = struct.unpack_from(fmt, b, data0 + off + 1)[0]
    return out


def fall_speeds(path, fighters, field=FALL, table_name="fighter_param_table", digits=4):
    """Each fighter's value of a fighter_param.prc field (the top fall speed unless named), from its table (one struct
    per fighter, named by fighter_kind; round 1515: or another file's such table, e.g. fighter_param_motion.prc's)."""
    b = open(path, "rb").read()
    hs, rs = struct.unpack_from("<II", b, 8)
    hashes = [struct.unpack_from("<Q", b, 16 + 8 * i)[0] for i in range(hs // 8)]
    ref0, data0 = 16 + hs, 16 + hs + rs
    h = lambda x: hashes.index(hash40(x))

    def fields(o):
        n, r = struct.unpack_from("<iI", b, o + 1)
        return {hashes[hi]: o + off for hi, off in (struct.unpack_from("<iI", b, ref0 + r + 8 * i) for i in range(n))}

    table = fields(data0)[hashes[h(table_name)]]
    n, = struct.unpack_from("<i", b, table + 1)
    out = {}
    for i in range(n):
        off, = struct.unpack_from("<I", b, table + 5 + 4 * i)
        f = fields(table + off)
        kind = hashes[struct.unpack_from("<I", b, f[hashes[h("fighter_kind")]] + 1)[0]]
        who = next((w for w in fighters if hash40("fighter_kind_" + w) == kind), None)
        if who:
            out[who] = round(struct.unpack_from("<f", b, f[hashes[h(field)]] + 1)[0], digits)
    return out


def matrix(t):
    """An animation transform as a 4x4 matrix for row vectors (v @ M), as the skeleton stores its own."""
    x, y, z, w = t.rotation
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
                  [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
                  [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * np.array(t.scale)[:, None]
    m[3, :3] = t.translation
    return m


# Meshes a move's script shows that its animation keeps hidden (round 1442): fighter -> motion (without its letter and
# number) -> [(first frame, frame it hides again, {mesh: shown})], animation frames (the script's frame n is n - 1).
# Ness's bat: game_attacks4 sets "bat" to bat_visible at its start and bat_invisible at frame 50 (the community's dumped
# scripts, github.com/WuBoytH/SSBU-Dumped-Scripts, smashline/ness/ness/AttackS4.txt); NormalBatM is the bat as drawn
# facing right (NormalBatFLIP is its mirror for facing left).
# Ness's yo-yo (round 1445): his down and up smash scripts show the yo-yo head on frame 3
# (ArticleModule::set_visibility_whole) and remove it on frame 54 (down) and 56 (up) (ness/AttackLw4.txt, AttackHi4.txt).
_YOYO = {"GamemodelShape#art": True, "YoyoStringMShape#art": True}
# Yoshi's shield (round 1473): he shields inside an egg, not a bubble. The egg is his own model's TamagoM mesh
# ("tamago", egg), which his guard animations keep hidden; the game's code shows it while he shields.
_EGG = [(0, 9999, {"TamagoM": True})]
# Ganondorf's sword (round 1480): a model of its own (model/sword, one mesh). His forward, up and down smash scripts
# remove and generate it (ArticleModule::generate_article, FIGHTER_GANON_GENERATE_ARTICLE_SWORD) at their start and
# never remove it during the move (ganon/AttackS4.txt, AttackHi4.txt, AttackLw4.txt), so it shows through each smash.
_SWORD = [(0, 9999, {"ZBrush_defualt_groupShape1#art": True})]
# Pac-Man's ghosts (round 1483): meshes of his body model on the Ghost1/Ghost2 bones his smash animations move, kept
# hidden by the animations. His smash scripts' expression_ code shows one with VisibilityModule::set_int64("monster",
# ...) and hides it with "monster_disp_off" (pacman/AttackS4.txt, AttackHi4.txt, AttackLw4.txt): forward smash Blinky
# (Aaka) script frames 16-30, up smash Inky (Aosuke) 15-29, down smash Clyde (Guzuta, Ghost1) with Pinky (Pinkey,
# Ghost2; the script's effects and hitboxes use both bones) 15-29.
# Steve's down-smash lava (round 1520): an object of its own (model/melt, one root bone, Trans), which his down smash
# places at his feet: its own animation (motion/melt/c04attacklw4) shows the poured block (melt_02) on its frames 0-9,
# the lava spreading both ways (melt_00) on 4-9 and the flat pool (melt_01) on 10-14, and its script
# (lua2cpp_pickel.nro, the lava's game_attacklw4) puts its kill hits out on its frame 5. Ultimate Hitboxes has that
# hit on his down smash's frame 12, so the lava starts on his frame 8 (the frame his lava bucket's effect stops, his
# effect_attacklw4): its frame n is his frame n + 7. The game's code that makes it (his status code) isn't read here.
_LAVA = [(7, 17, {"melt_02Shape#art": True}), (11, 17, {"melt_00Shape#art": True}), (17, 22, {"melt_01Shape#art": True})]
SCRIPT_VIS = {"pacman": {"attacks4s": [(15, 29, {"Aaka": True})], "attackhi4": [(14, 28, {"Aosuke": True})],
                         "attacklw4": [(14, 28, {"Guzuta": True, "Pinkey": True})]},
              "ganon": {"attacks4s": _SWORD, "attackhi4": _SWORD, "attacklw4": _SWORD},
              "ness": {"attacks4s": [(0, 49, {"NormalBatM": True})],
                       "attacklw4": [(2, 53, _YOYO)], "attackhi4": [(2, 55, _YOYO)]},
              "yoshi": {"guardon": _EGG, "guard": _EGG, "guarddamage": _EGG},
              "pickel": {"attacklw4": _LAVA}}
_motion_of = {}
_read_anim = s.anim_data.read_anim


def _tagged_read_anim(path):
    """Reads an animation and remembers which motion it is, so posed() can apply SCRIPT_VIS."""
    anim = _read_anim(path)
    m = re.match(r".*/fighter/([^/]+)/motion/body/c00/[a-z]\d\d([a-z0-9]+)\.nuanmb$", path.replace("\\", "/"))
    if m:
        _motion_of[id(anim)] = (m.group(1), m.group(2), anim)
    return anim


s.anim_data.read_anim = _tagged_read_anim

# Held weapons that are models of their own, drawn with the fighter (round 1441): fighter -> its model folders.
# Each: (folder, the body's bone its root follows, or None for the bone of the same name; shown always, or only where
# SCRIPT_VIS shows it). Steve's craft sword (model/sword, root "Have", held at the body's WeaponR): round 1521, shown
# in the DI states STATE_VIS adds, one per material.
# Ness's yo-yo (round 1445): its head (model/yoyohead) is pinned by its "Attach" joint to Ness's Throw bone: the yo-yo
# head's code in lua2cpp_ness.nro calls LinkModule::set_model_constraint_pos_ort(.., hash40("attach"), hash40("throw"),
# ..), and his smash animations sweep Throw along the yo-yo's path (behind him then in front for the down smash, over
# his head for the up smash). Its string (model/yoyo, a chain of bones Yoyo01..Yoyo18 from "Have") is a rope the game
# simulates (vl.prc param_yoyo: gravity, head_accel); it is drawn here taut and straight from his hand (HaveR) to the
# head (ROPES), as it is while the yo-yo spins out, not with the game's sag.
ARTICLES = {"eflame": (("esword", None, True),), "elight": (("esword", None, True),),
            "ness": (("yoyohead", "Throw", False), ("yoyo", "HaveR", False)),
            "ganon": (("sword", "HaveR", False),),
            "pickel": (("melt", "Trans", False), ("sword", "WeaponR", False))}  # 1520: his down smash's lava (SCRIPT_VIS); 1521: his sword
ROPES = {"ness": ("yoyo", "HaveR", "Throw")}
# Round 1521: extra states for one fighter in one set, each an animation and the meshes shown through it. Steve's forward
# smash with each craft sword: the sword model has one mesh per material (swordwood_VIS_O_OBJShape and so on); which
# one the game shows is his material, so each is its own state (steve-tools.py reads each one's speed and numbers).
STATE_VIS = {("pickel", "di"): {"Fsmash" + m.capitalize(): ("attacks4s", {"sword" + m + "Shape#art": True})
                                for m in ("wood", "stone", "iron", "gold", "diamond")}}


def with_extra(states, who):
    """The set's states, and the fighter's extra ones (STATE_VIS): [(state, motion, meshes shown)]."""
    name = next((k for k, v in SETS.items() if v is states), None)
    extra = STATE_VIS.get((who, name), {})
    return [(st, m, {}) for st, m in states.items()] + [(st, m, shown) for st, (m, shown) in extra.items()]
# Min Min's arms (round 1453): her body model holds every arm type (punchL1, punchR1 the coils; punch2, punch3 and its
# ring the others), and each animation's visibility track shows a different set, since the game's code picks her arms
# at run time. Her standing pose and resting face both show type 1 on each side, so every pose keeps that pair: a
# drawing choice, not read from the game's code.
# Kazuya (demon, round 1455): his skin and clothes are _VIS meshes (demon_other, demon_lod) that many animations never
# list (falls, techs, shielding, flying), so they'd be hidden there; every animation that lists them shows them, so
# they're always shown. His devil parts (wings, third eye) stay as each smash's own tracks switch them.
FIXED_VIS = {"tantan": {"punchL1": True, "punchR1": True, "punch2": False, "punch3": False, "punch3Ring": False},
             "demon": {"demon_other": True, "demon_lod": True},
             # Pac-Man's frightened ghost (round 1483): the one ghost mesh without a _VIS tag, so it would always show
             # once the ghosts face the camera; none of the scripts drawn here picks it (monster_akabee, monster_aosuke,
             # monster_guzuda, monster_disp_off), so it stays hidden.
             "pacman": {"Ijike_O_OBJ_NSCShape": False}}


# Ice Climbers (round 1503): Popo's partner Nana is a second fighter the game runs beside him, with her own model
# (fighter/nana) and animations of the same names. The game's own settings (fighter/popo/param/vl.prc, param_private,
# named by the community's ParamLabels list) place her: nana_pos_x_offset -3.0 (3 units behind him) and nana_delay 6
# (she does what he does 6 frames later). She is drawn there, DEPTH units farther from the camera than him so he stays
# in front where they overlap: that depth is a drawing choice (the game keeps both on the stage's plane).
PAIRS = {"popo": ("nana", -3.0, 6)}
PAIR_DEPTH = 3.0


class Fighter:
    def __init__(self, model_dir):
        skel = s.skel_data.read_skel(f"{model_dir}/model.nusktb")
        mesh = s.mesh_data.read_mesh(f"{model_dir}/model.numshb")
        self.names = [b.name for b in skel.bones]
        index = {n: i for i, n in enumerate(self.names)}
        self.parent = [b.parent_index for b in skel.bones]
        self.rest = [np.array(b.transform) for b in skel.bones]
        self.inv_rest_world = [np.linalg.inv(m) for m in self.world(lambda i: self.rest[i])]
        self.objects = []
        self.extra = []  # per mesh, for painting: normals, texture positions, the material's name
        wears = {}
        if os.path.exists(f"{model_dir}/model.numdlb"):
            for e in s.modl_data.read_modl(f"{model_dir}/model.numdlb").entries:
                wears[(e.mesh_object_name, e.mesh_object_subindex)] = e.material_label
        # Round 1402: a model's ground shadow (Bayonetta's shadowShape), and its far-away copies (body_lowShape beside
        # body_highShape), aren't part of the fighter as the game shows it up close.
        high = any("_high" in o.name for o in mesh.objects)
        keep = [o for o in mesh.objects if not o.name.lower().startswith("shadow") and not (high and re.search(r"_low(Shape)?$|lowShape$", o.name))]
        for o in keep:
            uvs = {a.name: a for a in o.texture_coordinates}
            uv = uvs.get("map1") or (o.texture_coordinates[0] if o.texture_coordinates else None)
            self.extra.append((np.array(o.normals[0].data)[:, :3] if o.normals else None,
                               np.array(uv.data)[:, :2] if uv else None, wears.get((o.name, o.subindex))))
            pos = np.array(o.positions[0].data)[:, :3]
            p = np.c_[pos, np.ones(len(pos))]
            if o.bone_influences:
                bones = [(index[bi.bone_name], np.array([v.vertex_index for v in bi.vertex_weights]), np.array([v.vertex_weight for v in bi.vertex_weights]))
                         for bi in o.bone_influences if bi.bone_name in index and bi.vertex_weights]
                single = None
            else:
                bones, single = None, index.get(o.parent_bone_name, 0)  # no parent bone (Zero Suit Samus, Bayonetta): the root
            self.objects.append((o.name, p, bones, single, np.array(o.vertex_indices).reshape(-1, 3)))
        # Round 1422 (Matthew: "several fighters are missing key visuals like DK's eyes pikachu's eyes"): the face the
        # game shows when an animation doesn't set one (standing still, most of all). Each fighter's motion folder has
        # a00defaulteyelid, whose visibility tracks are that resting face (open eyes, the plain mouth, Mario's hair);
        # an animation's own tracks still win. Without it, meshes an animation doesn't mention stay hidden.
        self.default_vis = {}
        self.article_dirs = []
        self.state_vis = {}  # round 1521: meshes the state being posed shows (STATE_VIS)
        self.rope = None
        who = model_dir.replace("\\", "/").split("/fighter/")[-1].split("/")[0]
        self.who = who
        for art, bone, always in ARTICLES.get(who, ()):
            art_dir = model_dir.replace("/model/body/", f"/model/{art}/")
            if os.path.exists(f"{art_dir}/model.numshb"):
                start = len(self.names)
                self.attach(art_dir, bone, always)
                if who in ROPES and ROPES[who][0] == art:
                    chain = [i for i in range(start, len(self.names)) if re.fullmatch(r"Yoyo\d+", self.names[i])]
                    self.rope = (chain, self.names.index(ROPES[who][1]), self.names.index(ROPES[who][2]))
        rest = model_dir.replace("/model/body/", "/motion/body/") + "/a00defaulteyelid.nuanmb"
        try:
            groups = s.anim_data.read_anim(rest).groups if os.path.exists(rest) else []
        except Exception:  # not one the reader takes (as with some animations): no resting face
            groups = []
        if groups:
            for g in groups:
                if g.group_type.name == "Visibility":
                    for n in g.nodes:
                        if n.tracks and n.tracks[0].values:
                            self.default_vis[n.name] = n.tracks[0].values[0]

    def attach(self, art_dir, bone=None, always=True):
        """Round 1441: a held weapon that is a model of its own (Pyra's and Mythra's Aegis, fighter/<f>/model/esword),
        drawn in the hand. Its skeleton has the hand bone (HaveR) too: its bones are added after the body's, its HaveR
        glued to the body's (so it follows the animation's hand) and the rest at their own rest pose, unless an
        animation moves them by name. Its meshes skin against its own rest pose; the far-away copies (_low) are left
        out, and it is always shown (the game shows it held throughout the moves drawn)."""
        skel = s.skel_data.read_skel(f"{art_dir}/model.nusktb")
        mesh = s.mesh_data.read_mesh(f"{art_dir}/model.numshb")
        body = {n: i for i, n in enumerate(self.names)}
        base = len(self.names)
        own = [np.array(b.transform) for b in skel.bones]
        own_parent = [b.parent_index for b in skel.bones]
        own_world = [None] * len(own)
        for i in range(len(own)):
            p = own_parent[i]
            own_world[i] = own[i] if p is None or p < 0 else own[i] @ own_world[p]
        glue = 0 if bone else next(i for i, b in enumerate(skel.bones) if b.name in body and b.name.startswith("Have"))
        index = {}
        for i, b in enumerate(skel.bones):
            index[b.name] = base + i
            if i == glue:  # follows the body's hand exactly
                self.names.append(f"{b.name}#{os.path.basename(os.path.dirname(art_dir))}")
                self.parent.append(body[bone or b.name])
                self.rest.append(np.eye(4))
            else:
                p = own_parent[i]
                self.names.append(b.name if b.name not in body else f"{b.name}#art")
                self.parent.append(-1 if p is None or p < 0 else base + p)
                self.rest.append(own[i])
            self.inv_rest_world.append(np.linalg.inv(own_world[i]))
        wears = {(e.mesh_object_name, e.mesh_object_subindex): e.material_label for e in s.modl_data.read_modl(f"{art_dir}/model.numdlb").entries}
        for o in mesh.objects:
            if re.search(r"_low(Shape)?$|lowShape$", o.name):
                continue
            uvs = {a.name: a for a in o.texture_coordinates}
            uv = uvs.get("map1") or (o.texture_coordinates[0] if o.texture_coordinates else None)
            self.extra.append((np.array(o.normals[0].data)[:, :3] if o.normals else None,
                               np.array(uv.data)[:, :2] if uv else None, wears.get((o.name, o.subindex))))
            pos = np.array(o.positions[0].data)[:, :3]
            p = np.c_[pos, np.ones(len(pos))]
            bones = [(index[bi.bone_name], np.array([v.vertex_index for v in bi.vertex_weights]), np.array([v.vertex_weight for v in bi.vertex_weights]))
                     for bi in o.bone_influences if bi.bone_name in index and bi.vertex_weights]
            if not always:
                self.default_vis[o.name.replace("_VIS_O_OBJ", "") + "#art"] = False
            self.objects.append((o.name.replace("_VIS_O_OBJ", "") + "#art", p, bones or None, index.get(o.parent_bone_name, base), np.array(o.vertex_indices).reshape(-1, 3)))
        self.article_dirs.append(art_dir)

    def world(self, local):
        out = [None] * len(self.names)

        def at(i):
            if out[i] is None:
                p = self.parent[i]
                out[i] = local(i) if p is None or p < 0 else local(i) @ at(p)
            return out[i]

        for i in range(len(self.names)):
            at(i)
        return out

    partner = None
    partner_mode = None  # Round 1505: "own" poses only Popo, "partner" only Nana (paint_data paints them apart)

    def pair(self, files, who, dx, delay):
        """Ice Climbers (PAIRS): Nana's meshes follow Popo's in self.objects, named name#who, their materials
        material#who; posed() poses them with her own animation of the same name, `delay` frames later, `dx` across."""
        self.partner = Fighter(f"{files}/fighter/{who}/model/body/c00")
        self.partner_motions = json.load(open(f"{files}/fighter/{who}/motions.json"))
        self.partner_dir, self.partner_dx, self.partner_delay = f"{files}/fighter/{who}/motion/body/c00", dx, delay
        self.partner_anims = {}
        self.own_count = len(self.objects)
        self.objects = self.objects + [(f"{n}#{who}", *rest) for n, *rest in self.partner.objects]
        self.extra = self.extra + [(nrm, uv, f"{mat}#{who}" if mat else mat) for nrm, uv, mat in self.partner.extra]

    def _partner_posed(self, anim, f, normals):
        tag = _motion_of.get(id(anim))
        if not tag or tag[1] not in self.partner_motions:
            return
        key = id(anim)
        if key not in self.partner_anims:
            self.partner_anims[key] = s.anim_data.read_anim(f"{self.partner_dir}/{self.partner_motions[tag[1]]}.nuanmb")
        other = self.partner_anims[key]
        g = min(max(0, f - self.partner_delay), int(other.final_frame_index))
        for i, q, n in self.partner.posed(other, g, normals):
            q = q.copy()
            q[:, 2] += self.partner_dx
            q[:, 0] += PAIR_DEPTH
            yield self.own_count + i, q, n

    def posed(self, anim, f, normals=False):
        """Each mesh shown on frame f, posed: (its index in self.objects, its corners [x, y, z, 1], and with `normals`
        which way each faces [x, y, z], else None)."""
        tracks, vis = {}, dict(self.default_vis)
        for g in anim.groups:
            kind = g.group_type.name
            for n in g.nodes:
                for t in n.tracks:
                    if t.values:
                        v = t.values[min(f, len(t.values) - 1)]
                        if kind == "Transform":
                            tracks[n.name] = v
                        elif kind == "Visibility":
                            vis[n.name] = v
        vis.update(FIXED_VIS.get(self.who, {}))
        vis.update(self.state_vis)
        tag = _motion_of.get(id(anim))
        if tag and tag[2] is anim:
            for first, until, shown in SCRIPT_VIS.get(tag[0], {}).get(tag[1], ()):
                if first <= f < until:
                    vis.update(shown)
        world = self.world(lambda i: matrix(tracks[self.names[i]]) if self.names[i] in tracks else self.rest[i])
        if self.rope:  # a rope drawn taut from one bone to another (ROPES)
            chain, a_, b_ = self.rope
            p0, p1 = world[a_][3, :3], world[b_][3, :3]
            d = p1 - p0
            x = d / (np.linalg.norm(d) or 1.0)
            y = np.cross(x, [0.0, 0.0, 1.0] if abs(x[2]) < 0.9 else [1.0, 0.0, 0.0])
            y /= np.linalg.norm(y)
            z = np.cross(x, y)
            for j, i in enumerate(chain):
                m = np.eye(4)
                m[0, :3], m[1, :3], m[2, :3] = x, y, z
                m[3, :3] = p0 + d * (j / max(1, len(chain) - 1))
                world[i] = m
        skin = [ir @ w for ir, w in zip(self.inv_rest_world, world)]
        for i, (name, p, bones, single, tri) in enumerate([] if self.partner_mode == "partner" else self.objects[:self.own_count] if self.partner else self.objects):
            base = name.split("_VIS")[0]
            if base in vis:
                if not vis[base]:
                    continue
            elif "_VIS" in name and "FaceN" not in name:
                continue
            nrm = self.extra[i][0] if normals else None
            if bones is None and "_BILLBOARD" in self.names[single]:
                # Round 1483: a mesh on a BILLBOARD bone (Pac-Man's ghosts, flat cards) turns to face the camera in the
                # game, whatever way the bone turns. Drawn here at the bone's place and size, its flat side to the
                # camera, which looks along X (frame(): Z across, Y up, X depth). Only Pac-Man has such bones.
                w = world[single]
                c, k = w[3, :3], np.linalg.norm(w[:3, :3], axis=1)
                q = np.c_[c[0] + p[:, 2] * k[2], c[1] + p[:, 1] * k[1], c[2] + p[:, 0] * k[0], p[:, 3]]
                n = nrm[:, [2, 1, 0]] if nrm is not None else None
            elif bones is None:
                q = p @ world[single]
                n = nrm @ world[single][:3, :3] if nrm is not None else None
            else:
                q = np.zeros_like(p)
                n = np.zeros_like(nrm) if nrm is not None else None
                for b, idx, wt in bones:
                    q[idx] += (p[idx] @ skin[b]) * wt[:, None]
                    if n is not None:
                        n[idx] += (nrm[idx] @ skin[b][:3, :3]) * wt[:, None]
            yield i, q, n
        if self.partner and self.partner_mode != "own":
            yield from self._partner_posed(anim, f, normals)

    def frame(self, anim, f):
        t = np.concatenate([q[:, :3][self.objects[i][4]] for i, q, _ in self.posed(anim, f)])
        return np.stack([t[..., 2], t[..., 1], t[..., 0]], axis=-1).astype(np.float32)  # across (Z), up (Y), depth (X)


# Round 1456: smash animations retimed to the game's speed (rates.py writes <work>/rates.json; main() loads it).
RATES = {}


def _positions(rates, until):
    """Where the animation is (1-based frame, fractional) on each game frame 1, 2, ...: it moves 1 / rate frames per
    game frame, the rate being the last FT_MOTION_RATE call at or before where it is."""
    calls, pos, out = sorted(rates or [], key=lambda x: x[0]), 1.0, [1.0]
    while pos < until and len(out) < 10000:
        r = next((cr for cf, cr in reversed(calls) if cf <= pos + 1e-6), 1.0)
        pos += 1.0 / r
        out.append(pos)
    return out


def game_frame_of(rates, a):
    """The game frame (1-based) a script's frame(a) fires on: the first one the animation reaches frame a."""
    return next(g for g, p in enumerate(_positions(rates, a), 1) if p >= a - 1e-6)


def retime(rates, count, cap=None):
    """Each game frame's animation frame (0-based), for an animation of `count` frames."""
    if not rates:
        return list(range(count))[:cap]
    return [min(count - 1, int(p + 1e-6) - 1) for p in _positions(rates, count)][:cap]


def anim_index(who, state, g, count):
    """The animation frame (0-based) game frame g (1-based) shows, for a retimed smash, else g - 1."""
    m = retime(RATES.get(who, {}).get(state), count)
    return m[min(g, len(m)) - 1]


def frames_of(anim, states, state, who=None):
    """Which frames of a state are posed: the ledge and floor sets keep their one-off animations whole (rolls run to
    68 frames); only loops are cut. The kill set poses one frame (see KILL)."""
    last = int(anim.final_frame_index)
    if states is KILL:
        f = 1 if state == "Wait" else 4 if state == "Fly" else HITS.get(CAST.get(who, who), {}).get(state)
        if not f:
            return []
        rates = RATES.get(who, {}).get(state.capitalize() if state in ("fsmash", "usmash", "dsmash") else state)
        if rates:  # round 1457 (smashes), 1460 (the rest): the hit frame is a game frame; a sped-up or slowed move shows another animation frame then
            m = retime(rates, last + 1)
            return [m[min(f, len(m)) - 1]]
        return [min(f, last + 1) - 1]
    if states in (PARRY, DI) and RATES.get(who, {}).get(state):
        return retime(RATES[who][state], int(anim.final_frame_index) + 1, LONGEST)
    return range(_count(anim, states, state))


def _count(anim, states, state):
    cap = LONGEST if states not in (LEDGE, FLOOR) or state in ("Hang", "Fall", "Wait", "Lie", "Guard") else 10**6
    return min(int(anim.final_frame_index) + 1, cap)


def paint_data(fighter, model_dir, files, who, motions, states, work):
    """The paint option (round 1390): see the top of this file."""
    mats = {}
    tagged = [(e, "") for d in [model_dir, *fighter.article_dirs] for e in s.matl_data.read_matl(f"{d}/model.numatb").entries]
    if fighter.partner:  # Ice Climbers (PAIRS): Nana's materials, named material#nana
        part = fighter.partner_dir.replace("/motion/body/", "/model/body/")
        tagged += [(e, "#" + part.split("/fighter/")[1].split("/")[0]) for e in s.matl_data.read_matl(f"{part}/model.numatb").entries]
    for e, suffix in tagged:
        mats[e.material_label + suffix] = {
            "shader": e.shader_label,
            "textures": {t.param_id.name: t.data for t in e.textures},
            "vectors": {v.param_id.name: list(v.data) for v in e.vectors},
            "wrap": {sm.param_id.name.replace("Sampler", "Texture"): [sm.data.wraps.name, sm.data.wrapt.name] for sm in e.samplers},
            "blend": [e.blend_states[0].data.source_color.name, e.blend_states[0].data.destination_color.name] if e.blend_states else ["One", "Zero"],
        }
    objects = []
    for (name, p, bones, single, tri), (nrm, uv, mat) in zip(fighter.objects, fighter.extra):
        objects.append({"name": name, "mat": mat, "n": len(p), "tri": tri.ravel().tolist(),
                        "uv": np.round(uv, 5).ravel().tolist() if uv is not None else None})
    head = {"materials": mats, "objects": objects, "states": {}}
    swap = lambda a: np.stack([a[:, 2], a[:, 1], a[:, 0]], axis=-1).astype(np.float32)  # across (Z), up (Y), depth (X)
    with open(f"{work}/{who}.paint.bin", "wb") as out:
        for state, motion, fighter.state_vis in with_extra(states, who):
            if motion not in motions:
                continue
            try:
                anim = s.anim_data.read_anim(f"{files}/fighter/{who}/motion/body/c00/{motions[motion]}.nuanmb")
            except Exception:  # not an animation the reader takes (Ken's, Byleth's): that pose is left out
                continue
            if not frames_of(anim, states, state, who):
                continue
            # Round 1505: a pair (PAIRS) is painted as two pictures per frame, Popo's under the state's name and Nana's
            # under "<state>#partner", so the trainers can wash each with its own intangible frames (she is 6 behind).
            for mode, name in ((("own", state), ("partner", f"{state}#partner")) if fighter.partner else ((None, state),)):
                fighter.partner_mode = mode
                shown = []
                for f in frames_of(anim, states, state, who):
                    ids = []
                    for i, q, n in fighter.posed(anim, f, normals=True):
                        ids.append(i)
                        out.write(swap(q[:, :3]).tobytes())
                        out.write(swap(n if n is not None else np.zeros((len(q), 3))).tobytes())
                    shown.append(ids)
                head["states"][name] = shown
            fighter.partner_mode = None
    json.dump(head, open(f"{work}/{who}.paint.json", "w"))
    print(who, "paint data", {k: len(v) for k, v in head["states"].items()})


def main():
    files, work, *fighters = sys.argv[1:]
    states = PARRY
    if fighters and fighters[0].startswith("set="):
        states = SETS[fighters.pop(0)[4:]]
    paint = bool(fighters) and fighters[0] == "paint"
    if paint:
        fighters.pop(0)
    os.makedirs(work, exist_ok=True)
    params = prc_values(f"{files}/fighter/common/param/common.prc", ["shield_just_frame", "guard_off_cancel_frame", "passive_trigger_frame"])
    params["fall"] = fall_speeds(f"{files}/fighter/common/param/fighter_param.prc", fighters)
    if states is LEDGE:  # how high and how fast forward the ledge jump goes, and gravity (the game moves the fighter, not the animation)
        for field in ("cliff_jump_y", "cliff_jump_x_speed", "air_accel_y"):
            params[field] = fall_speeds(f"{files}/fighter/common/param/fighter_param.prc", fighters, field)
    if states is KILL:
        HITS.update(json.load(open(f"{work}/hitframes.json")))
        CAST.update(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kill-cast.json"))))
    json.dump(params, open(f"{work}/params.json", "w"))
    rates = os.path.join(os.path.dirname(os.path.abspath(work)), "rates.json")
    if os.path.exists(rates):
        RATES.update(json.load(open(rates)))
    for who in fighters:
        motions = json.load(open(f"{files}/fighter/{who}/motions.json"))
        fighter = Fighter(f"{files}/fighter/{who}/model/body/c00")
        if who in PAIRS:
            fighter.pair(files, *PAIRS[who])
        head = {"states": {}}
        if paint:
            paint_data(fighter, f"{files}/fighter/{who}/model/body/c00", files, who, motions, states, work)
            continue
        with open(f"{work}/{who}.bin", "wb") as out:
            for state, motion, fighter.state_vis in with_extra(states, who):
                if motion not in motions:
                    continue
                try:
                    anim = s.anim_data.read_anim(f"{files}/fighter/{who}/motion/body/c00/{motions[motion]}.nuanmb")
                except Exception:  # not an animation the reader takes (Ken's, Byleth's): that pose is left out
                    continue
                if not frames_of(anim, states, state, who):
                    continue
                counts = []
                # The ledge and floor sets keep their one-off animations whole (rolls run to 68 frames); only its loops are cut.
                for f in frames_of(anim, states, state, who):
                    t = fighter.frame(anim, f)
                    out.write(t.tobytes())
                    counts.append(len(t))
                head["states"][state] = counts
        json.dump(head, open(f"{work}/{who}.json", "w"))
        print(who, {k: len(v) for k, v in head["states"].items()})


if __name__ == "__main__":
    main()
