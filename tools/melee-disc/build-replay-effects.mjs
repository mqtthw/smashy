// Move effects for the replay player, from the disc (round 1094, Matthew 2026-11-28: "we need visual effects for things
// like fox's up b", then "Yes, from the disc"; plan in docs/replay-effects-plan.md). Each character's effect file
// (Ef??Data.dat, root eff<Name>DataTable: a particle command bank, a particle texture bank, then effect descriptions of
// 0x14 bytes: lifetime, joint, joint animation, material animation, shape animation) holds the effects that are
// models. This paints each model effect frame by frame, posed by its joint animation and coloured by its material
// animation with the stage pictures' colour rules (build-stages.mjs stageSurface), seen side-on as a fighter facing
// right is (the model's Z across, Y up), glows added and see-through parts blended.
//
//   node tools/melee-disc/build-replay-effects.mjs "<disc image>" [--preview | --timing]
//
// --preview writes a contact sheet per effect to the scratch folder named by EFFECT_PREVIEW_DIR instead.
import fs from "node:fs";
import sharp from "sharp";
import { applyMatAnims } from "./build-stages.mjs";
import { actionRows, actions, openDisc, stateAnims } from "./disc.mjs";
import { allTracks, animJointTracks, valueAt } from "./figatree.mjs";
import { apply, place, readModel, readModelAt, worldMatrices } from "./model.mjs";
import { partTables } from "./outlineLib.mjs";
import { billboardQuad, createSystem, KIND, readParticleBank } from "./particles.mjs";
import { placeNormal } from "./paint.mjs";
import { applyTev, intensityAlpha, readMaterials, sample, textureCoord } from "./texture.mjs";

/**
 * An effect's colour at a point: build-stages.mjs stageSurface, with each texture's own colour stage applied to what it
 * samples (applyTev), which is how effect models tint a grey texture into fire.
 */
function effectSurface(mat, uv) {
  let c = [mat.diffuse[0] * 255, mat.diffuse[1] * 255, mat.diffuse[2] * 255];
  let alpha = 255 * (Number.isFinite(mat.alpha) ? Math.max(0, Math.min(1, mat.alpha)) : 1);
  for (const t of mat.textures) {
    if (!(t.lightmap & 0x10) && t.lightmap & 0x1e0) continue;
    const st = t.coord === 0 ? uv[t.set] : null;
    if (!st) continue;
    const s = applyTev(t.tev, sample(t, ...textureCoord(t, st[0], st[1] ?? 0)));
    const mix = (k) => [c[0] + (s[0] - c[0]) * k[0], c[1] + (s[1] - c[1]) * k[1], c[2] + (s[2] - c[2]) * k[2]];
    if (t.op === 5) c = [s[0], s[1], s[2]];
    else if (t.op === 4) c = [(c[0] * s[0]) / 255, (c[1] * s[1]) / 255, (c[2] * s[2]) / 255];
    else if (t.op === 3) c = mix([t.blend, t.blend, t.blend]);
    else if (t.op === 1) c = mix([s[3] / 255, s[3] / 255, s[3] / 255]);
    else if (t.op === 2) c = mix([s[0] / 255, s[1] / 255, s[2] / 255]);
    else if (t.op === 7) c = [Math.min(255, c[0] + s[0]), Math.min(255, c[1] + s[1]), Math.min(255, c[2] + s[2])];
    else if (t.op === 8) c = [Math.max(0, c[0] - s[0]), Math.max(0, c[1] - s[1]), Math.max(0, c[2] - s[2])];
    if (t.alphaOp === 4) alpha = s[3];
    else if (t.alphaOp === 3 || t.alphaOp === 1) alpha = (alpha * s[3]) / 255;
    else if (t.alphaOp === 2) alpha = alpha + (s[3] - alpha) * t.blend;
    else if (t.alphaOp === 6) alpha = Math.min(255, alpha + s[3]);
    else if (t.alphaOp === 7) alpha = Math.max(0, alpha - s[3]);
  }
  return [c[0], c[1], c[2], alpha];
}

let PX = 4; // pixels a game unit, as the characters are painted (build-replay.mjs PAINT_CELLS)
// Falco has no effect file of his own: his up-B and reflector run Fox's code (ftFx_*), which spawns Fox's effects.
const FILES = {
  fox: ["EfFxData.dat", "effFoxDataTable"],
  falco: ["EfFxData.dat", "effFoxDataTable"],
  "captain-falcon": ["EfCaData.dat", "effCaptainDataTable"],
  ganondorf: ["EfGnData.dat", "effGanonDataTable"],
  samus: ["EfSsData.dat", "effSamusDataTable"],
  marth: ["EfMsData.dat", "effMarsDataTable"],
  jigglypuff: ["EfPrData.dat", "effPurinDataTable"],
  pikachu: ["EfPkData.dat", "effPikachuDataTable"],
  // Round 1108: Sheik's and Peach's particles are in the common bank (EfCoData, bank 0); their own files are read for
  // the rest (Sheik shares Zelda's).
  sheik: ["EfZdData.dat", "effZeldaDataTable"],
  peach: ["EfPeData.dat", "effPeachDataTable"],
};
/**
 * Which of a character's action states shows which model effect, as its own code spawns them (decomp
 * ft/kinds/ftFox/ftfoxspecialhi.c: 1163 the charge on TransN, 1164 the launch on HipN turned with the fighter;
 * ftfoxspeciallw.c: 1160-1162 the reflector's start, loop and end on HipN; efAlt_Spawn turns 1160-1164 into the Fox
 * table's 0-4). [effect, where ("root": the position; "hip": the body's middle), and "travel" when it turns with the
 * way the fighter moves]. Action states as Slippi numbers them.
 */
const STATES = {
  // [effect, the joint it's on (1 TransN, 4 HipN), true when it turns with the way the fighter moves].
  fox: {
    353: [3, 1], 354: [3, 1],
    // The launch fire (round 1131): efalt.c 0x48C is efLib_Create_Attach (HipN's place only, its own size) with
    // efLib_Cb_SetRotYZ_FromFighter turning it each frame: a quarter turn about Y for the way he faces, then about Z by
    // -(90 degrees - the flight angle). It's painted for a flight angle of 0 (straight ahead: Z turn -90 degrees), and
    // the player turns it, and the body, about XRotN by the angle he flies at (ftFox_SpecialHi_RotateModel turns
    // XRotN, joint 2, by that angle; the animation leaves him lying straight ahead).
    355: [{ fx: 4, joint: 4, place: "face", scaled: false, rotZ: -Math.PI / 2, turn: true, pivot: 2 }],
    356: [{ fx: 4, joint: 4, place: "face", scaled: false, rotZ: -Math.PI / 2, turn: true, pivot: 2 }],
    // The reflector (ftfoxspeciallw.c): starting it spawns 1161 (effect 1, 20 frames); the loop 1160 (effect 0: lifetime
    // 0, so it stays, its animation looping every 6 frames, kept through the loop and end by Ft_MF_KeepGfx); a reflect
    // 1162 (effect 2). [.., true] would hold an effect's last frame instead of repeating it.
    360: [1, 4], 365: [1, 4], 361: [0, 4], 364: [0, 4], 366: [0, 4], 369: [0, 4], 362: [2, 4], 367: [2, 4], 363: [0, 4], 368: [0, 4],
  },
  // Falco: the same states, spawning the same effects (his own animations place them).
  get falco() {
    return STATES.fox;
  },
  // Captain Falcon (round 1096; decomp ft/kinds/ftCaptain): the punch (ftcaptainspecialn.c) spawns 1167 when its script
  // sets its flag: efAlt_Spawn makes it the Captain table's 0 on TopN and 1 on joint 57, each at the joint's place,
  // scaled as he is and turned the way he faces (efLib_Create_Attach_Scale_FacingDir). The Raptor Boost
  // (ftcaptainspecials.c): starting it spawns 1169, effect 4 at joint 34 (efLib_Create_Attach: its place only, neither
  // scaled nor turned); the hit on the ground 1170 (effect 3) and in the air 1171 (effect 5), on TransN, scaled and facing.
  "captain-falcon": {
    347: [{ fx: 0, joint: 0, place: "face", from: "flag", once: true }, { fx: 1, joint: 57, place: "face", from: "flag", once: true }],
    349: [{ fx: 4, joint: 34, place: "world", scaled: false, once: true }],
    350: [{ fx: 3, joint: 1, place: "face", once: true }],
    352: [{ fx: 5, joint: 1, place: "face", once: true }],
    // Falcon Kick (ftcaptainspeciallw.c, round 1100): the script's first flag spawns efAsync 0x490, effect 2, at the foot
    // the fighter-parts table names (PlCo.dat ftLoadCommonData +0x10: his RFootJA is joint 15 on the ground, LFootJA
    // joint 9 in the air), its place only, turned the way he faces and tilted by Z (efLib_Cb_SetRotYZ_FromParamZ_
    // FighterDir: 0 on the ground, his speciallw_flame_particle_angle, 60 degrees, in the air).
    357: [{ fx: 2, joint: 15, place: "face", scaled: false, from: "flag", once: true }],
    359: [{ fx: 2, joint: 9, place: "face", scaled: false, from: "flag", once: true, rotZ: (-60 * Math.PI) / 180 }],
    get 348() {
      return this[347];
    },
    get 351() {
      return this[349];
    },
  },
  // Ganondorf runs Captain Falcon's code with his own effects (efsync.c 0x50B-0x50F: the Ganon table's 19000-19005):
  // the punch 1291 (0 on TopN, 1 on joint 78), the start 1293 (3 at joint 25), the hits 1294 and 1295 (4 and 5, TransN).
  ganondorf: {
    347: [{ fx: 0, joint: 0, place: "face", from: "flag", once: true }, { fx: 1, joint: 78, place: "face", from: "flag", once: true }],
    349: [{ fx: 3, joint: 25, place: "world", scaled: false, once: true }],
    350: [{ fx: 4, joint: 1, place: "face", once: true }],
    352: [{ fx: 5, joint: 1, place: "face", once: true }],
    // Wizard's Foot (0x50C, the Ganon table's 2): his RFootJA is joint 14, LFootJA joint 8; the same 60 degrees.
    357: [{ fx: 2, joint: 14, place: "face", scaled: false, from: "flag", once: true }],
    359: [{ fx: 2, joint: 8, place: "face", scaled: false, from: "flag", once: true, rotZ: (-60 * Math.PI) / 180 }],
    get 348() {
      return this[347];
    },
    get 351() {
      return this[349];
    },
  },
};
// Round 1098, more of the characters' own code (decomp ft/kinds):
// - Samus's Screw Attack (ftsamusspecialhi.c): entering 353/354 spawns 1154, the Samus table's 0 on YRotN (joint 3),
//   scaled and turned the way she faces each frame (efLib_Cb_SetScaleRotY_FromFighter).
// - Marth's Shield Breaker (ftmarsspecialn.c, ftmars.c): its release (343/344 on the ground) spawns 1266, the Marth
//   table's 0, and in the air (347/348) 1267, effect 1; both on TopN, scaled and facing.
// - Jigglypuff's Sing (ftpurinspecialhi.c, ftpurin.c): 365-368 spawn 1238, the Jigglypuff table's 0 on WaistN
//   (joint 5), scaled (efLib_Create_Attach_Scale), not turned.
Object.assign(STATES, {
  samus: { 353: [{ fx: 0, joint: 3, place: "face", once: true }], 354: [{ fx: 0, joint: 3, place: "face", once: true }] },
  marth: {
    343: [{ fx: 0, joint: 0, place: "face", once: true }], 344: [{ fx: 0, joint: 0, place: "face", once: true }],
    347: [{ fx: 1, joint: 0, place: "face", once: true }], 348: [{ fx: 1, joint: 0, place: "face", once: true }],
  },
  jigglypuff: Object.fromEntries([365, 366, 367, 368].map((k) => [k, [{ fx: 0, joint: 5, place: "world", once: true }]])),
  // Round 1102: Pikachu's Thunder (ftpikachuspeciallw.c): when the bolt reaches him he goes to 361 (365 in the air) and
  // efAsync spawns 1216, efLib_Create_Attach of the Pikachu table's 0 on TopN: its place only, not scaled or turned.
  pikachu: {
    361: [{ fx: 0, joint: 0, place: "world", scaled: false, once: true }],
    365: [{ fx: 0, joint: 0, place: "world", scaled: false, once: true }],
    // Round 1106, particles: Skull Bash (ftpikachuspecials.c). Charging (344, 349 in the air) starts 1214, hsd_8039EFAC
    // of generator 7004 on HipN (joint 4); the launch (347 / 352) 1215, generator 7005 (ftPk_SpecialN_SpawnEffect0/1).
    344: [{ gen: 7004, joint: 4 }],
    349: [{ gen: 7004, joint: 4 }],
    347: [{ gen: 7005, joint: 4 }],
    352: [{ gen: 7005, joint: 4 }],
  },
  // Round 1108, common-bank particles (bank 0, EfCoData):
  // - Sheik's Vanish (ftseakspecialhi.c): its start (355, 358 in the air) spawns 1284, efsync 0x504: generator 0x6D placed
  //   once at her hip (HipN, joint 4) and sized as she is (AppSRT); reappearing (357 / 360) spawns 1285, 0x79, the same
  //   way (fn_80112ED8 / fn_80113038, on the state's first frame).
  // - Peach's float (ftpeachfloat.c ftPe_8011BB6C): 341 spawns 1236, efLib_CreateGenerator_Attach of 0x11E on TransN
  //   (joint 1), which it follows.
  sheik: {
    355: [{ gen: 0x6d, bank: 0, joint: 4, placed: true }],
    358: [{ gen: 0x6d, bank: 0, joint: 4, placed: true }],
    357: [{ gen: 0x79, bank: 0, joint: 4, placed: true }],
    360: [{ gen: 0x79, bank: 0, joint: 4, placed: true }],
  },
  peach: { 341: [{ gen: 0x11e, bank: 0, joint: 1 }] },
});
/**
 * A state's effects as a list of { fx, joint, place, scaled, turn, hold, from, once }: `place` "joint" turns the effect
 * with its joint (Fox's, as round 1094 placed and checked them), "face" puts it at the joint's place turned the way the
 * fighter faces, "world" at the joint's place unturned (its X across the screen); `scaled` false keeps the effect's own
 * size (efLib_Create_Attach); `from` the frame it's spawned on ("flag": the script's flag); `once` gone after its last frame.
 */
function entriesOf(v) {
  const list = Array.isArray(v) && typeof v[0] === "number" ? [v] : v;
  return list.map((e) => (Array.isArray(e) ? { fx: e[0], joint: e[1], turn: e[2], hold: e[3] } : e)).map((e) => ({ place: "joint", scaled: true, from: 0, ...e }));
}
/** The fighters: file code and internal character number (as Slippi records it). */
const FIGHTERS = { fox: { code: "Fx", kind: 1 }, falco: { code: "Fc", kind: 22 }, "captain-falcon": { code: "Ca", kind: 2 }, ganondorf: { code: "Gn", kind: 25 }, samus: { code: "Ss", kind: 13 }, marth: { code: "Ms", kind: 18 }, jigglypuff: { code: "Pr", kind: 15 }, pikachu: { code: "Pk", kind: 12 }, sheik: { code: "Sk", kind: 7 }, peach: { code: "Pe", kind: 9 } };
const OUT = "public/outlines/melee/replay/effects";
fs.mkdirSync(OUT, { recursive: true });

const [iso, ...flags] = process.argv.slice(2);
if (!iso) throw new Error("Give the path to the disc image.");
const preview = flags.includes("--preview");
const timing = flags.includes("--timing"); // round 1664: only the power shield trainer's effects (the end of this file)
const disc = openDisc(iso);

/** One frame of an effect model: its triangles placed and coloured, drawn side-on into RGBA. */
function paintEffect(d, model, mats, tracks, f) {
  const world = worldMatrices(model.joints, (j) => {
    const t = tracks[j];
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
  const hidden = new Set();
  // Shown or hidden as its animation says on this frame (jobj.c: track 11 the joint alone, 12 it and all below it, shown
  // above 0.5), else by its own flag (0x10).
  // jobj.c: a branch track (12) sets or clears the hidden flag on the joint and all below it, a node track (11) on the
  // joint alone, each overriding the flag it starts with (0x10); applied from the root down, as the game animates them.
  const hid = new Map();
  for (const j of model.joints) {
    const t = tracks[j.index] ?? {};
    // A branch track above it sets the joint's flag either way, hidden or shown (round 1096: Captain Falcon's punch bird
    // is shown by its root's track over children that start hidden); its own tracks come after, as the game animates
    // parents first.
    const above = j.parent >= 0 ? hid.get(j.parent) : undefined;
    let h = above ?? (j.flags & 0x10) !== 0;
    let branch = above;
    if (t[12]) {
      h = valueAt(t[12], f) <= 0.5;
      branch = h;
    }
    if (branch !== undefined) hid.set(j.index, branch);
    if (t[11]) h = valueAt(t[11], f) <= 0.5;
    if (h) hidden.add(j.index);
  }
  const tris = [];
  for (const t of model.tris) {
    if (hidden.has(model.dobjs[t.dobj].joint)) continue;
    const p = t.map((v) => place(v, model.joints, world));
    if (!p.every((q) => q.every(Number.isFinite))) continue;
    const mobj = d.u32(model.dobjs[t.dobj].ptr + 8);
    const xlu = mobj ? (d.u32(mobj + 4) & (1 << 30)) !== 0 : false;
    const pe = mobj ? d.u32(mobj + 0x14) : 0;
    const add = pe ? d.data[pe + 4] === 1 && d.data[pe + 6] === 1 : false;
    // See-through by its joint too (jobj.h JOBJ_XLU 0x80000), as effect models mark it.
    const jxlu = (model.joints[model.dobjs[t.dobj].joint].flags & 0x80000) !== 0;
    // A billboard (jobj.h 0x200-0xE00, 0x2000: the launch fire's glow) faces the camera: kept as its joint's place
    // and its vertices' offsets from it in the joint's own axes, turned to face the camera once it's on the fighter.
    const bj = billboardOf(model, model.dobjs[t.dobj].joint);
    const bb = bj >= 0 ? { origin: [world[bj][3], world[bj][7], world[bj][11]], local: t.map((v) => unturned(model.joints, world, bj, place(v, model.joints, world))) } : null;
    tris.push({ t, p, n: t.map((v) => placeNormal(v, model.joints, world)), mat: mats[t.dobj], xlu: xlu || add || jxlu, add, bb });
  }
  // The root's own place, which the game replaces with the joint's when it attaches the effect (eflib.c
  // efLib_Create_Attach: HSD_JObjSetTranslate to the joint, and a position constraint after; round 1100).
  tris.root = [world[0][3], world[0][7], world[0][11]];
  return tris;
}


/** The billboard joint a joint is under (itself included), or -1. */
function billboardOf(model, j) {
  for (let k = j; k >= 0; k = model.joints[k].parent) if (model.joints[k].flags & 0x2e00) return k;
  return -1;
}
/** A point's offset from joint `j` in that joint's own axes, its size kept (the joint's turn taken out). */
function unturned(joints, world, j, p) {
  const m = world[j];
  const d = [p[0] - m[3], p[1] - m[7], p[2] - m[11]];
  // Each axis of the joint (a column of its matrix) carries its scale: project on it and keep the length.
  const out = [];
  for (let c = 0; c < 3; c++) {
    const ax = [m[c], m[4 + c], m[8 + c]];
    const len = Math.hypot(...ax) || 1;
    out.push(((d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]) / len));
  }
  return out;
}

/** Triangles drawn side-on (x = the model's Z, y = up, nearer = smaller X) into a w x h picture around (ox, oy). */
function raster(tris, box, quads = [], light = true) {
  // Two triangles that meet both draw their shared edge by default, so no gap can show; on a big see-through picture
  // that's a line across it, so the timing effects (round 1664) keep each to its own side, sampled just off centre.
  const [SEAM, MID] = timing ? [0, 0.5013] : [0.005, 0.5];
  const [x0, x1, y0, y1] = box;
  const W = Math.max(1, Math.ceil((x1 - x0) * PX));
  const H = Math.max(1, Math.ceil((y1 - y0) * PX));
  const img = new Float32Array(W * H * 4);
  const depth = new Float32Array(W * H).fill(Infinity);
  // Particles (round 1106; psdisp.c): a camera-facing square per particle, its texture coloured env + (prim - env) x
  // texture (with PrimEnv; prim x texture without; prim alone untextured), alpha the same way times the corners'
  // trail alpha, added (blend 1) or laid over (blend 0).
  const drawQuad = (q) => {
    const pts = q.corners.map(([x, y]) => [(x - x0) * PX, (y1 - y) * PX]);
    const tex = q.tex;
    const wrap = (v, n, mode) => {
      if (mode !== "mirror") return Math.max(0, Math.min(n - 1, v));
      const m = ((v % (2 * n)) + 2 * n) % (2 * n);
      return m < n ? m : 2 * n - 1 - m;
    };
    for (const [ia, ib, ic] of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      const [a, b, c] = [pts[ia], pts[ib], pts[ic]];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const xs = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const xe = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const ys = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const ye = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = ys; y <= ye; y++) {
        for (let x = xs; x <= xe; x++) {
          const px = x + MID;
          const py = y + 0.5;
          const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -SEAM || w1 < -SEAM || w2 < -SEAM) continue;
          const va = q.alpha[ia] * w0 + q.alpha[ib] * w1 + q.alpha[ic] * w2;
          let t = [255, 255, 255, 255];
          if (tex) {
            const u = q.uv[ia][0] * w0 + q.uv[ib][0] * w1 + q.uv[ic][0] * w2;
            const v = q.uv[ia][1] * w0 + q.uv[ib][1] * w1 + q.uv[ic][1] * w2;
            const tx = wrap(Math.floor(u * tex.w), tex.w, q.wrap[0]);
            const ty = wrap(Math.floor(v * tex.h), tex.h, q.wrap[1]);
            const k = (ty * tex.w + tx) * 4;
            t = [tex.rgba[k], tex.rgba[k + 1], tex.rgba[k + 2], tex.rgba[k + 3]];
          }
          const col = [0, 1, 2, 3].map((ch) => (tex ? (q.primEnv ? q.env[ch] + ((q.prim[ch] - q.env[ch]) * t[ch]) / 255 : (q.prim[ch] * t[ch]) / 255) : q.prim[ch]));
          const al = Math.max(0, Math.min(1, (col[3] / 255) * va));
          if (al <= 0.003) continue;
          const i = y * W + x;
          if (q.blend === 1) {
            for (let ch = 0; ch < 3; ch++) img[i * 4 + ch] = Math.min(255, img[i * 4 + ch] + col[ch] * al);
            img[i * 4 + 3] = Math.min(1, img[i * 4 + 3] + (al * Math.max(col[0], col[1], col[2])) / 255);
          } else {
            for (let ch = 0; ch < 3; ch++) img[i * 4 + ch] = img[i * 4 + ch] * (1 - al) + col[ch] * al;
            img[i * 4 + 3] = img[i * 4 + 3] + (1 - img[i * 4 + 3]) * al;
          }
        }
      }
    }
  };
  const draw = (tri, blend) => {
    const pts = tri.p.map(([x, y, z]) => [(z - x0) * PX, (y1 - y) * PX, x]);
    const [a, b, c] = pts;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const xs = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const xe = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const ys = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const ye = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = ys; y <= ye; y++) {
      for (let x = xs; x <= xe; x++) {
        const px = x + MID;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -SEAM || w1 < -SEAM || w2 < -SEAM) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const i = y * W + x;
        if (z >= depth[i]) continue;
        const uv = [];
        for (let s = 0; s < 8; s++) {
          const [ua, ub, uc] = [tri.t[0].uv[s], tri.t[1].uv[s], tri.t[2].uv[s]];
          if (ua && ub && uc) uv[s] = [ua[0] * w0 + ub[0] * w1 + uc[0] * w2, (ua[1] ?? 0) * w0 + (ub[1] ?? 0) * w1 + (uc[1] ?? 0) * w2];
        }
        const col = effectSurface(tri.mat, uv);
        const clr = tri.t.map((v) => v.clr);
        if (clr[0] && clr[1] && clr[2]) {
          for (let ch = 0; ch < 3; ch++) col[ch] = (col[ch] * (clr[0][ch] * w0 + clr[1][ch] * w1 + clr[2][ch] * w2)) / 255;
          col[3] = (col[3] * (clr[0][3] * w0 + clr[1][3] * w1 + clr[2][3] * w2)) / 255;
        }
        const al = Math.max(0, Math.min(1, col[3] / 255));
        if (!blend) {
          if (al < 0.5) continue;
          depth[i] = z;
          img.set([col[0], col[1], col[2], 1], i * 4);
        } else if (tri.add) {
          img[i * 4] = Math.min(255, img[i * 4] + col[0] * al);
          img[i * 4 + 1] = Math.min(255, img[i * 4 + 1] + col[1] * al);
          img[i * 4 + 2] = Math.min(255, img[i * 4 + 2] + col[2] * al);
          img[i * 4 + 3] = Math.min(1, img[i * 4 + 3] + (al * Math.max(col[0], col[1], col[2])) / 255);
        } else if (al > 0.01) {
          for (let ch = 0; ch < 3; ch++) img[i * 4 + ch] = img[i * 4 + ch] * (1 - al) + col[ch] * al;
          img[i * 4 + 3] = img[i * 4 + 3] + (1 - img[i * 4 + 3]) * al;
        }
      }
    }
  };
  for (const t of tris.filter((x) => !x.xlu)) draw(t, false);
  // See-through parts back to front (furthest first: largest X).
  for (const t of tris.filter((x) => x.xlu).sort((a, b) => Math.max(...b.p.map((q) => q[0])) - Math.max(...a.p.map((q) => q[0])))) draw(t, true);
  for (const q of quads) drawQuad(q);
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const a = img[i * 4 + 3];
    // `light` false (round 1664, the shield bubble): laid over what's behind it, not added, so its own see-through
    // is kept (the colours were gathered already times it).
    if (!light) {
      for (let ch = 0; ch < 3; ch++) rgba[i * 4 + ch] = a > 0 ? Math.min(255, img[i * 4 + ch] / a) : 0;
      rgba[i * 4 + 3] = a * 255;
      continue;
    }
    rgba[i * 4] = Math.min(255, img[i * 4]);
    rgba[i * 4 + 1] = Math.min(255, img[i * 4 + 1]);
    rgba[i * 4 + 2] = Math.min(255, img[i * 4 + 2]);
    // Effects are added to the scene as light (the player draws them "lighter", as their pixel settings add them):
    // full alpha wherever there's light, so it's added whole; black adds nothing.
    rgba[i * 4 + 3] = Math.max(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) > 2 || a > 0.99 ? 255 : 0;
  }
  return { W, H, rgba };
}

fs.mkdirSync(OUT, { recursive: true });
/** A frame cut to what it draws (an empty one to a single clear pixel), remembering where the cut starts. */
function trim(p) {
  let [l, r, t, b] = [p.W, -1, p.H, -1];
  for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) if (p.rgba[(y * p.W + x) * 4 + 3] > 4) [l, r, t, b] = [Math.min(l, x), Math.max(r, x), Math.min(t, y), Math.max(b, y)];
  if (r < 0) return { W: 1, H: 1, rgba: Buffer.alloc(4), dx: 0, dy: 0 };
  const W = r - l + 1;
  const H = b - t + 1;
  const rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) p.rgba.copy(rgba, y * W * 4, ((t + y) * p.W + l) * 4, ((t + y) * p.W + l + W) * 4);
  return { W, H, rgba, dx: l, dy: t };
}

/**
 * A model effect of a table (round 1112: shared by the characters' loop and the hit sparks): its frames' triangles in
 * its own space, null for a particle-only entry, or "end" past the table's last.
 */
function readEffect(d, t, i) {
  const e = t + 8 + i * 0x14;
  if (e + 0x14 > d.data.length) return "end";
  const joint = d.u32(e + 4);
  if (joint >= d.data.length) return "end";
  if (!joint) return null; // a particle-only effect: no model
  let fx;
  try {
    fx = readModelAt(d, joint);
  } catch {
    return "end";
  }
  const life = d.f32(e);
  const animRoot = d.u32(e + 8);
  const matRoot = d.u32(e + 12);
  let tracks;
  try {
    tracks = animRoot ? animJointTracks(d, animRoot) : [];
  } catch {
    return "end"; // past the table's real entries (Pikachu's ends in data that isn't an effect)
  }
  let last = 1;
  for (const j of tracks) if (j) for (const ks of Object.values(j)) last = Math.max(last, ks.at(-1)?.frame ?? 0);
  // Its length: a looping animation (aobj.h AOBJ_LOOP on its first joint) repeats every `end` frames; else it runs
  // through its last key (or its lifetime).
  let aobj = 0;
  for (let p = animRoot; p && !aobj; p = d.u32(p) || d.u32(p + 4)) aobj = d.u32(p + 8);
  const loops = aobj ? (d.u32(aobj) & (1 << 29)) !== 0 : false;
  const end = aobj ? Math.round(d.f32(aobj + 4)) : 0;
  const n = loops && end > 0 ? end : Math.max(1, Math.round(life > 1 ? Math.min(life, last + 1) : last + 1));
  const mats = intensityAlpha(readMaterials(d, fx.dobjs));
  const frames = [];
  for (let f = 0; f < n; f++) {
    if (matRoot) applyMatAnims(d, fx, mats, matRoot, f);
    frames.push(paintEffect(d, fx, mats.map((m) => ({ ...m, diffuse: [...m.diffuse], textures: m.textures.map((x) => ({ ...x })) })), tracks, f));
  }
  return frames;
}

/** Each effect file's bank number: its place in efasync.c's list (EfCoData 0, EfMrData 1, ...). */
const BANK_OF = Object.fromEntries(
  ["Co", "Mr", "Ss", "Fx", "Ca", "Kb", "Lk", "Pk", "Dk", "Ys", "Ns", "Pr", "Kp", "Mt", "Ic", "Pe", "Ms", "Zd", "Lg", "Gn"].map((c, i) => [`Ef${c}Data.dat`, i]),
);
// The common particle bank (EfCoData.dat, bank 0), for generators any character starts (round 1108).
const COMMON_BANK = (() => {
  const d = disc.dat("EfCoData.dat");
  return readParticleBank(d, d.roots.effCommonDataTable);
})();

for (const [who, [file, table]] of timing ? [] : Object.entries(FILES)) {
  const d = disc.dat(file);
  const t = d.roots[table];
  const { code, kind } = FIGHTERS[who];
  // The fighter: its model, its scale, its animations, and which animation each action state plays.
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  const scale = partTables(disc.dat(`Pl${code}.dat`)).scale;
  const acts = actions(disc, code);
  const rows = actionRows(disc, code);
  const stateRows = stateAnims(disc, kind);
  // Its particle programs (round 1106). The bank number is the file's place in the game's list (efasync.c; round 1108:
  // Peach's bank says num 0, so its first id can't be trusted for it).
  const pbank = readParticleBank(d, t);
  const pbankNo = BANK_OF[file] ?? Math.floor(pbank.num / 1000);
  const banks = { 0: COMMON_BANK, [pbankNo]: pbank };
  // Each model effect in the table: its frames' triangles in its own space.
  const effects = [];
  for (let i = 0; i < 64; i++) {
    const r = readEffect(d, t, i);
    if (r === "end") break;
    if (!r) continue;
    effects[i] = r;
    if (preview) console.log(who, "effect", i, "frames", r.length);
  }
  // Each action state that shows an effect: the fighter's animation posed frame by frame (the root still, as the
  // replay's pictures are, build-replay.mjs ROOT), the effect on its joint as that joint is turned and placed, in the
  // fighter's space (Z across facing right, Y up, scaled as the fighter is), painted relative to the position.
  const states = {};
  const cells = [];
  for (const state of Object.keys(STATES[who])) {
    const list = entriesOf(STATES[who][state]).filter((e) => e.gen !== undefined || effects[e.fx]);
    const name = rows[stateRows[Number(state)]];
    const a = name ? acts.get(name) : null;
    if (!list.length || !a?.anim) continue;
    const turn = list.some((e) => e.turn);
    const k = list.map((e) => (e.gen !== undefined ? "gen" + e.gen : e.fx)).join("+");
    const flag = a.events.find((e) => e.what === "flag")?.frame ?? 0;
    const tracks = allTracks(a.anim);
    const n = Math.max(1, Math.round(tracks.frames));
    const placed = [];
    const quadFrames = [];
    // Where a turning effect's fighter is turned about: its `pivot` joint's place on the first frame (across, up).
    let pivot = null;
    // Particle generators (round 1106): one system per state, a generator started on its frame on its joint (the
    // joint's world matrix in game units, hsd_8039EFAC's jobj) and moved with it each frame, then stepped.
    const gens = list.filter((e) => e.gen !== undefined);
    const sys = gens.length ? createSystem({ banks, seed: 1 }) : null;
    const live = new Map();
    for (let g = 0; g < n; g++) {
      const world = worldMatrices(model.joints, (j) => {
        const tj = tracks.joints[j];
        if (!tj) return null;
        const jt = model.joints[j];
        const v = (type, def) => (tj[type] ? valueAt(tj[type], Math.min(g + 1, tracks.frames)) : def);
        return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: j === 1 ? [0, 0, 0] : [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
      });
      const tris = [];
      const pj = list.find((e) => e.pivot !== undefined)?.pivot;
      if (pj !== undefined && !pivot) pivot = [world[pj][11] * scale, world[pj][7] * scale];
      if (sys) {
        for (const e of gens) {
          const start = e.from === "flag" ? flag : e.from;
          const m = world[e.joint].slice(0, 12).map((v) => v * scale);
          const bankNo = e.bank ?? pbankNo;
          if (g === start) live.set(e, e.placed ? sys.spawnGeneratorAppSRT(bankNo, e.gen, { translate: [m[3], m[7], m[11]], scale }) : sys.spawnGenerator(bankNo, e.gen, { transform: m }));
          const gen = live.get(e);
          if (gen?.jobj && !e.placed) gen.jobj.mtx = [m.slice(0, 4), m.slice(4, 8), m.slice(8, 12)];
        }
        sys.step();
        // The side view: the camera's right is the fighter's Z, up is Y (as raster lays them out).
        quadFrames.push(
          sys
            .particles()
            .filter((p) => p.visible)
            .map((p) => {
              const q = billboardQuad(p, { right: [0, 0, 1], up: [0, 1, 0] });
              const tg = banks[p.bank]?.texGroups[p.texGroup];
              const rgba = p.textured && tg ? tg.texture(p.poseNum, p.palNum, p.kind) : null;
              return {
                corners: q.corners.map(([x, y, z]) => [z, y, x]),
                uv: q.uv,
                alpha: q.alpha,
                wrap: q.wrap,
                tex: rgba ? { w: tg.w, h: tg.h, rgba } : null,
                prim: p.primCol,
                env: p.envCol,
                primEnv: !!(p.kind & KIND.PrimEnv),
                blend: p.blend,
              };
            }),
        );
      } else quadFrames.push([]);
      for (const e of list) {
        if (e.gen !== undefined) continue;
        const frames = effects[e.fx];
        const start = e.from === "flag" ? flag : e.from;
        let at = g - start;
        if (at < 0 || (e.once && at >= frames.length)) continue;
        at = e.hold ? Math.min(at, frames.length - 1) : at % frames.length;
        const J = world[e.joint];
        // Where a point of the effect goes, in the fighter's space before scaling ("joint": turned with the joint;
        // "face": at the joint's place, its own axes the fighter's; "world": unturned, so its X runs across the screen,
        // the fighter's Z, and its Z toward the camera, the fighter's -X). Its own size kept unless it's `scaled`.
        const size = e.scaled ? 1 : 1 / scale;
        // `rotZ`: the effect's own Z turn on top of facing (its RotY a quarter turn): in the fighter's space, turned
        // about Y a quarter turn, then Z, then back.
        const tilt = e.rotZ
          ? (q) => {
              const a = [q[2], q[1], -q[0]]; // Ry(+90°)
              const c = Math.cos(e.rotZ), sn = Math.sin(e.rotZ);
              const b = [a[0] * c - a[1] * sn, a[0] * sn + a[1] * c, a[2]];
              return [-b[2], b[1], b[0]]; // Ry(-90°)
            }
          : (q) => q;
        const turnQ = e.place === "world" ? (q) => [-q[2], q[1], q[0]] : tilt;
        const r0 = frames[at].root ?? [0, 0, 0];
        const local = (q) => [q[0] - r0[0], q[1] - r0[1], q[2] - r0[2]];
        const put = e.place === "joint" ? (q) => apply(J, local(q)) : (q) => turnQ(local(q)).map((c, i) => [J[3], J[7], J[11]][i] + c * size);
        for (const tri of frames[at]) {
          if (!tri.bb) {
            tris.push({ ...tri, p: tri.p.map((q) => put(q).map((c) => c * scale)) });
            continue;
          }
          // A billboard faces the camera, which looks across the fighter's X: the joint's own X across (the fighter's
          // Z), Y up, Z toward the camera (the fighter's -X).
          const o = put(tri.bb.origin);
          const m = e.place === "joint" ? 1 : size;
          tris.push({ ...tri, p: tri.bb.local.map(([lx, ly, lz]) => [o[0] - lz * m, o[1] + ly * m, o[2] + lx * m].map((c) => c * scale)) });
        }
      }
      placed.push(tris);
    }
    // Particle corners as fighter-space points (z across, y up) for the box.
    const all = [...placed.flat().flatMap((x) => x.p), ...quadFrames.flat().flatMap((q) => q.corners.map(([zx, y]) => [0, y, zx]))];
    if (!all.length) continue;
    const box = [Math.min(...all.map((q) => q[2])) - 1, Math.max(...all.map((q) => q[2])) + 1, Math.min(...all.map((q) => q[1])) - 1, Math.max(...all.map((q) => q[1])) + 1];
    const pics = placed.map((tr, g) => trim(raster(tr, box, quadFrames[g])));
    states[state] = { box: box.map((x) => Math.round(x * 100) / 100), frames: pics.map((p) => cells.push(p) - 1), ...(turn ? { turn: true } : {}), ...(pivot ? { pivot: pivot.map((x) => Math.round(x * 100) / 100) } : {}) };
    console.log(who, "state", state, name, "effect", k, "frames", n, "box", box.map((x) => x.toFixed(1)).join(","));
    if (preview) {
      const dir = process.env.EFFECT_PREVIEW_DIR;
      const W = Math.max(...pics.map((p) => p.dx + p.W));
      const H = Math.max(...pics.map((p) => p.dy + p.H));
      const cols = Math.min(10, pics.length);
      await sharp({ create: { width: W * cols, height: H * Math.ceil(pics.length / cols), channels: 4, background: { r: 24, g: 20, b: 60, alpha: 1 } } })
        .composite(pics.map((p, q) => ({ input: p.rgba, raw: { width: p.W, height: p.H, channels: 4 }, left: (q % cols) * W + p.dx, top: Math.floor(q / cols) * H + p.dy })))
        .png()
        .toFile(`${dir}/${who}-state-${state}.png`);
    }
  }
  if (preview) continue;
  // One picture sheet for the character: the frames in rows, each where the settings say.
  const SHEET = 2048;
  let x = 0;
  let y = 0;
  let row = 0;
  const at = [];
  for (const p of cells) {
    if (x + p.W > SHEET) {
      x = 0;
      y += row;
      row = 0;
    }
    at.push([x, y, p.W, p.H]);
    x += p.W;
    row = Math.max(row, p.H);
  }
  const H = y + row;
  await sharp({ create: { width: SHEET, height: Math.max(1, H), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(cells.map((p, q) => ({ input: p.rgba, raw: { width: p.W, height: p.H, channels: 4 }, left: at[q][0], top: at[q][1] })))
    .webp({ quality: 85, alphaQuality: 90 })
    .toFile(`${OUT}/${who}.webp`);
  // Each state: its box (game units from the position: left, right, bottom, top) and each frame's [x, y, w, h] in the
  // sheet and [dx, dy] where it sits in the box (pixels from its top left); `turn` when it turns with the way they move.
  const meta = { v: 2, unit: PX, sheet: `/outlines/melee/replay/effects/${who}.webp`, states: Object.fromEntries(Object.entries(states).map(([s, e]) => [s, { box: e.box, frames: e.frames.map((q) => [...at[q], cells[q].dx, cells[q].dy]), ...(e.turn ? { turn: true } : {}), ...(e.pivot ? { pivot: e.pivot } : {}) }])) };
  fs.writeFileSync(`${OUT}/${who}.json`, JSON.stringify(meta));
  console.log(who, "sheet", `${SHEET}x${H}`, cells.length, "frames", Math.round(fs.statSync(`${OUT}/${who}.webp`).size / 1024), "KB");
}

const TURNED = [[0, 0, 1, 0], [0, 1, 0, 0], [-1, 0, 0, 0]]; // a quarter turn about Y: the model's Z runs the way it faces
const STILL = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
/** What a joint's animation starts (jobj.c, track type 40): [frame, bank (the low 6 bits), generator (the rest)] each. */
const starts = (d, animRoot) => {
  const out = [];
  let at = 0;
  const walk = (p) => {
    for (; p; p = d.u32(p + 4)) {
      const mine = at++;
      const aobj = d.u32(p + 8);
      for (let f = aobj ? d.u32(aobj + 8) : 0; f; f = d.u32(f)) {
        if (d.data[f + 0xc] !== 40) continue;
        const [to, end] = [d.u32(f + 0x10), d.u32(f + 0x10) + d.u32(f + 4)];
        // Its keys as jobj.c reads them: a kind and a count (6: a jump), the value's two bytes, the wait to the next.
        let when = d.f32(f + 8);
        for (let q = to; q < end && (d.data[q] & 15) === 6; ) {
          const many = ((d.data[q] >> 4) & 7) + 1;
          q++;
          for (let k = 0; k < many && q + 1 < end; k++) {
            const v = d.data.readUInt16LE(q);
            q += 2;
            if (v) out.push([when, mine, v & 0x3f, v >> 6]);
            let [wait, shift] = [0, 0];
            for (;;) {
              const c = d.data[q++];
              wait |= (c & 0x7f) << shift;
              shift += 7;
              if (!(c & 0x80)) break;
            }
            when += wait;
          }
        }
      }
      if (d.u32(p)) walk(d.u32(p));
    }
  };
  if (animRoot) walk(animRoot);
  return out;
};
/** Particles from generators, frame by frame: `gens` [[from frame, bank, id, how it's placed on a frame], ...]. */
const particlesOf = (banks, gens, n) => {
  const sys = createSystem({ banks, seed: 1 });
  const live = [];
  const out = [];
  for (let g = 0; g < n; g++) {
    for (const [from, bank, id, place] of gens) if (Math.round(from) === g) live.push([sys.spawnGenerator(bank, id, { transform: place(g) }), place]);
    for (const [gen, place] of live) if (gen?.jobj) gen.jobj.mtx = place(g);
    sys.step();
    out.push(sys.particles().filter((p) => p.visible).map((p) => {
      const q = billboardQuad(p, { right: [1, 0, 0], up: [0, 1, 0] });
      const tg = banks[p.bank]?.texGroups[p.texGroup];
      const rgba = p.textured && tg ? tg.texture(p.poseNum, p.palNum, p.kind) : null;
      return { corners: q.corners.map(([x, y]) => [x, y]), uv: q.uv, alpha: q.alpha, wrap: q.wrap, tex: rgba ? { w: tg.w, h: tg.h, rgba } : null, prim: p.primCol, env: p.envCol, primEnv: !!(p.kind & KIND.PrimEnv), blend: p.blend };
    }));
  }
  while (out.length > 1 && !out.at(-1).length) out.pop();
  return out;
};
/** The particles a table's model `index` starts, as particlesOf takes them: each on its joint as the model moves it. */
function startsOf(d, t, index, base, size = 1) {
  const e = t + 8 + index * 0x14;
  const fx = readModelAt(d, d.u32(e + 4));
  const tracks = d.u32(e + 8) ? animJointTracks(d, d.u32(e + 8)) : [];
  const place = (j) => (g) => {
    const w = worldMatrices(fx.joints, (k) => {
      const q = tracks[k];
      if (!q) return null;
      const jt = fx.joints[k];
      const v = (type, def) => (q[type] ? valueAt(q[type], g) : def);
      return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
    })[j];
    return base.map((r) => [0, 1, 2, 3].map((c) => size * (r[0] * w[c] + r[1] * w[4 + c] + r[2] * w[8 + c])));
  };
  return starts(d, d.u32(e + 8)).map(([when, j, bank, id]) => [when, bank, id, place(j)]);
}

// Hit sparks (round 1112; ft/ftcoll.c spawnHitEffect and ftColl_80078538, ef/efasync.c): a normal hit (element 0)
// shows the common table's effect 10 (9 one time in 8), placed where the hit met and sized 0.04 x damage + 0.3
// (0.3 to 1.5) by the player; a hit whose knockback reaches ftCommonData +0x3F0 (180) starts generator 0xB there
// instead. Each is painted at the origin, the game's way up (no facing), into the "hits" sheet.
if (!timing) {
  const d = disc.dat("EfCoData.dat");
  const t = d.roots.effCommonDataTable;
  const toWorld = (q) => [-q[2], q[1], q[0]]; // world X across, as raster lays the fighter's Z
  const sparks = {};
  // Entry 10 is bursts its joints start, with no model of its own; until round 1667 only entry 9's model was painted, and
  // every hit showed it.
  for (const [name, i] of [
    ["normal", 10],
    ["rare", 9],
  ]) {
    const frames = readEffect(d, t, i);
    const quads = particlesOf({ 0: COMMON_BANK }, startsOf(d, t, i, STILL), 60);
    const model = Array.isArray(frames) ? frames : [];
    const n = Math.max(quads.length, model.length);
    sparks[name] = { tris: Array.from({ length: n }, (_, g) => (model[g] ?? []).map((x) => ({ ...x, p: x.p.map(toWorld) }))), quads: Array.from({ length: n }, (_, g) => quads[g] ?? []) };
  }
  // The elements' own (round 1122; efasync.c): slash 1004 is model effect 8 (turned at random in the game; drawn
  // unturned here); fire 1002 starts generator 0x14 (0x3EA), electric 1001 generator 0xC (0x3E9).
  {
    const frames = readEffect(d, t, 8);
    if (frames && frames !== "end") sparks.slash = { tris: frames.map((tr) => tr.map((x) => ({ ...x, p: x.p.map(toWorld) }))), quads: frames.map(() => []) };
  }
  for (const [name, gid] of [
    ["strong", 0xb],
    ["fire", 0x14],
    ["electric", 0xc],
  ]) {
    const sys = createSystem({ banks: { 0: COMMON_BANK }, seed: 1 });
    sys.spawnGenerator(0, gid, { pos: [0, 0, 0] });
    const quads = [];
    for (let g = 0; g < 90; g++) {
      sys.step();
      const ps = sys.particles().filter((p) => p.visible);
      if (g > 0 && !ps.length && !sys.generators().length) break;
      quads.push(
        ps.map((p) => {
          const q = billboardQuad(p, { right: [1, 0, 0], up: [0, 1, 0] });
          const tg = COMMON_BANK.texGroups[p.texGroup];
          const rgba = p.textured && tg ? tg.texture(p.poseNum, p.palNum, p.kind) : null;
          return { corners: q.corners.map(([x, y]) => [x, y]), uv: q.uv, alpha: q.alpha, wrap: q.wrap, tex: rgba ? { w: tg.w, h: tg.h, rgba } : null, prim: p.primCol, env: p.envCol, primEnv: !!(p.kind & KIND.PrimEnv), blend: p.blend };
        }),
      );
    }
    sparks[name] = { tris: quads.map(() => []), quads };
  }
  const states = {};
  const cells = [];
  for (const [name, sp] of Object.entries(sparks)) {
    const pts = [...sp.tris.flat().flatMap((x) => x.p), ...sp.quads.flat().flatMap((q) => q.corners.map(([x, y]) => [0, y, x]))];
    if (!pts.length) continue;
    const box = [Math.min(...pts.map((q) => q[2])) - 1, Math.max(...pts.map((q) => q[2])) + 1, Math.min(...pts.map((q) => q[1])) - 1, Math.max(...pts.map((q) => q[1])) + 1];
    const pics = sp.tris.map((tr, g) => trim(raster(tr, box, sp.quads[g])));
    states[name] = { box: box.map((x) => Math.round(x * 100) / 100), frames: pics.map((p) => cells.push(p) - 1) };
    console.log("hits", name, "frames", pics.length, "box", box.map((x) => x.toFixed(1)).join(","));
  }
  if (!preview) {
    const SHEET = 2048;
    let x = 0;
    let y = 0;
    let row = 0;
    const at = [];
    for (const p of cells) {
      if (x + p.W > SHEET) {
        x = 0;
        y += row;
        row = 0;
      }
      at.push([x, y, p.W, p.H]);
      x += p.W;
      row = Math.max(row, p.H);
    }
    const H = y + row;
    await sharp({ create: { width: SHEET, height: Math.max(1, H), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(cells.map((p, q) => ({ input: p.rgba, raw: { width: p.W, height: p.H, channels: 4 }, left: at[q][0], top: at[q][1] })))
      .webp({ quality: 85, alphaQuality: 90 })
      .toFile(`${OUT}/hits.webp`);
    const meta = { v: 2, unit: PX, sheet: "/outlines/melee/replay/effects/hits.webp", states: Object.fromEntries(Object.entries(states).map(([k, e]) => [k, { box: e.box, frames: e.frames.map((q) => [...at[q], cells[q].dx, cells[q].dy]) }])) };
    fs.writeFileSync(`${OUT}/hits.json`, JSON.stringify(meta));
    console.log("hits sheet", `${SHEET}x${H}`, cells.length, "frames", Math.round(fs.statSync(`${OUT}/hits.webp`).size / 1024), "KB");
  }
}

// The power shield trainer's effects (round 1664, Matthew: "The art and characters needs to be accurate to melee"):
// - "shield": the bubble (ftCo_Guard.c spawns 1048, efasync.c 0x418: the common table's model 0xC), a unit across its
//   middle, which the game puts on the shield's joint and grows to the shield's size;
// - "block": what an ordinary block shows in its place while it holds the hit off (ftCo_80092F2C spawns 1049: model 0xD);
// - "reflect": what a power shield shows in its place (ftCo_80093790 spawns 1050, 0x41A: model 0xE), which swells to
//   1.66 times that on its second frame;
//   both coloured by the player's own colour (PlCo.dat ftLoadCommonData +0x48; here player 2's) through the texture's
//   colour stage, as efLib_SetTevKonstColor sets it, and as see-through as a full press makes them;
// - "muzzle": the Blaster's flash (1166: Fox's model 5, turned a quarter about Y and to the barrel's angle, and the
//   particles its first joint starts), painted for a level barrel at the muzzle.
if (timing) {
  const dir = "public/outlines/melee/timing";
  fs.mkdirSync(dir, { recursive: true });
  const co = disc.dat("EfCoData.dat");
  const pc = disc.dat("PlCo.dat");
  const at = pc.u32(pc.roots.ftLoadCommonData + 0x48) + 4;
  const you = [pc.data[at], pc.data[at + 1], pc.data[at + 2]];
  const across = (q) => [-q[2], q[1], q[0]]; // effect X across the picture
  const cells = [];
  const states = {};
  const keep = (name, box, pics, px) => {
    states[name] = { unit: px, box: box.map((x) => Math.round(x * 1000) / 1000), frames: pics.map((p) => cells.push(p) - 1) };
    console.log("timing", name, "frames", pics.length, "box", box.map((x) => x.toFixed(2)).join(","));
  };
  // The game colours the first mesh of the bubble and of the flash, and all seven of the ripple's (efasync.c); of the
  // coming shield's two textures, the second (0x417: efLib_SetTevKonstColor's 1).
  for (const [name, i] of [["rise", 0xb], ["shield", 0xc], ["block", 0xd], ["reflect", 0xe]]) {
    PX = 48;
    const frames = readEffect(co, co.roots.effCommonDataTable, i);
    const mine = i === 0xb ? 1 : 0;
    const tris = frames.map((tr) => tr.map((x) => ({
      ...x,
      p: x.p.map(across),
      mat: { ...x.mat, textures: x.mat.textures.map((q, n) => (n !== mine || !q.tev || !(name === "block" || x.t.dobj === 0) ? q : { ...q, tev: { ...q.tev, tev0: [...you, 255], konst: [255, 255, 255, 255] } })) },
    })));
    const box = [-1.7, 1.7, -1.7, 1.7];
    keep(name, box, tris.map((tr) => trim(raster(tr, box, [], false))), PX);
  }
  /**
   * A whole effect: a table's model `index` (turned the way it faces, `size` times its own size) with every particle its
   * joints start, or bare generators. `light`: added to the picture as light, else laid over it.
   */
  const whole = (name, { file = "EfCoData.dat", table = "effCommonDataTable", index, gens = [], turned = true, size = 1, px = 8, light = false, model = true, most = 60, near = Infinity, grows = false }) => {
    PX = px;
    const d = disc.dat(file);
    const t = d.roots[table];
    const banks = { 0: COMMON_BANK, ...(file === "EfCoData.dat" ? {} : { [BANK_OF[file]]: readParticleBank(d, t) }) };
    const base = turned ? TURNED : STILL;
    let frames = [];
    let from = gens.map((id) => [0, 0, id, () => base.map((r) => [...r])]);
    if (index !== undefined) {
      frames = readEffect(d, t, index) ?? [];
      if (frames === "end") throw new Error(`${table} has no ${index}`);
      from = startsOf(d, t, index, base, size);
      console.log("timing", name, "model frames", frames.length, "starts", from.map(([w, b, i]) => `${w}: ${b}/${i.toString(16)}`).join(" "));
    }
    let quads = from.length ? particlesOf(banks, from, most) : [];
    // These follow their joint's size as well as its place (seen in the running game, round 1666).
    if (grows) {
      const big = quads.map((_, g) => Math.hypot(...from[0][3](g).map((r) => r[0])));
      console.log("timing", name, "sizes", big.map((x) => x.toFixed(2)).join(" "));
      quads = quads.map((list, g) => list.map((q) => ({ ...q, corners: q.corners.map(([x, y]) => [x * big[g], y * big[g]]) })));
    }
    const n = Math.max(quads.length, model ? frames.length : 0);
    const tris = Array.from({ length: n }, (_, g) => (model && g < frames.length ? frames[g].map((x) => ({ ...x, p: x.p.map((q) => (turned ? q : across(q)).map((c) => c * size)) })) : []));
    const pts = [...tris.flat().flatMap((x) => x.p), ...quads.flat().flatMap((q) => q.corners.map(([x, y]) => [0, y, x]))];
    const hold = (v) => Math.max(-near, Math.min(near, v));
    const box = [Math.min(...pts.map((q) => q[2])) - 1, Math.max(...pts.map((q) => q[2])) + 1, Math.min(...pts.map((q) => q[1])) - 1, Math.max(...pts.map((q) => q[1])) + 1].map(hold);
    const pics = tris.map((tr, g) => trim(raster(tr, box, quads[g] ?? [], light)));
    while (pics.length > 1 && pics.at(-1).W <= 1 && pics.at(-1).H <= 1) pics.pop();
    keep(name, box, pics, PX);
  };
  // The rays and rings that come with a shield (its first frames) and with a reflected shot, started by the same models
  // on the shield's joint: in game units, for Marth's shield (0.575 x 11.75 x his size 1.15; lib/timingArt.ts).
  const SHIELD = (0.85 * 0.5 + 0.15) * 11.75 * 1.15;
  whole("riseGlow", { index: 0xb, turned: false, size: SHIELD, light: true, model: false, px: 5, grows: true });
  whole("burst", { index: 0xe, turned: false, size: SHIELD, light: true, model: false, px: 5, grows: true });
  whole("muzzle", { file: "EfFxData.dat", table: "effFoxDataTable", index: 5, light: true, most: 24 });
  // Dust: the Blaster's shot (0x3F7), Ganondorf's and Bowser's smashes (0x3FD), Donkey Kong's (0x3F9), the Falcon Punch (0x3FF).
  whole("dustShot", { index: 0x12, px: 5 });
  whole("dustSmash", { index: 3, px: 5 });
  whole("dustPunch", { index: 0x14, px: 5 });
  whole("dustFalcon", { index: 5, px: 5 });
  // The splash at the feet when an attack is power shielded: 0x404, started by its color animation, 118 (round 1666).
  whole("dustPower", { index: 0x18, px: 5 });
  // Where a hit meets the shield (ftcoll.c): an ordinary block 0x41C, a power shield 0x1B; and a smash's glint (0x3F3).
  whole("sparkBlock", { gens: [0x5d], turned: false, light: true, px: 5 });
  whole("sparkPower", { gens: [0x1b], turned: false, light: true, px: 5 });
  // An ordinary hit (0x3E8, ftColl_80078538): 7 times in 8 entry 10, bursts its joints start and no model of its own; at
  // size 1 here, the game draws it at 0.04 x damage + 0.3.
  whole("hit", { index: 10, turned: false, light: true, px: 6 });
  whole("glint", { gens: [0xb], turned: false, light: true });
  const SHEET = 1024;
  let [x, y, row] = [0, 0, 0];
  if (process.env.EFFECT_PREVIEW_DIR) {
    for (const [name, e] of Object.entries(states)) {
      const [W, H] = [Math.ceil((e.box[1] - e.box[0]) * e.unit), Math.ceil((e.box[3] - e.box[2]) * e.unit)];
      const list = e.frames.slice(0, 24);
      const cols = Math.min(6, list.length);
      await sharp({ create: { width: W * cols, height: H * Math.ceil(list.length / cols), channels: 4, background: { r: 24, g: 20, b: 60, alpha: 1 } } })
        .composite(list.map((q, k) => ({ input: cells[q].rgba, raw: { width: cells[q].W, height: cells[q].H, channels: 4 }, left: (k % cols) * W + cells[q].dx, top: Math.floor(k / cols) * H + cells[q].dy })))
        .png()
        .toFile(`${process.env.EFFECT_PREVIEW_DIR}/timing-${name}.png`);
    }
  }
  const put = cells.map((p) => {
    if (x + p.W > SHEET) [x, y, row] = [0, y + row + 1, 0];
    const to = [x, y, p.W, p.H];
    x += p.W + 1;
    row = Math.max(row, p.H);
    return to;
  });
  await sharp({ create: { width: SHEET, height: Math.max(1, y + row), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(cells.map((p, q) => ({ input: p.rgba, raw: { width: p.W, height: p.H, channels: 4 }, left: put[q][0], top: put[q][1] })))
    .webp({ quality: 88, alphaQuality: 95 })
    .toFile(`${dir}/effects.webp`);
  fs.writeFileSync(`${dir}/effects.json`, JSON.stringify({ sprites: { sheets: ["effects.webp"] }, states: Object.fromEntries(Object.entries(states).map(([k, e]) => [k, { ...e, frames: e.frames.map((q) => [...put[q], cells[q].dx, cells[q].dy]) }])) }));
  console.log("timing effects sheet", `${SHEET}x${y + row}`, Math.round(fs.statSync(`${dir}/effects.webp`).size / 1024), "KB");
}
