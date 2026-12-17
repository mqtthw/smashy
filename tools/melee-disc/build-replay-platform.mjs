// The respawn platform for the replay player, from the disc (round 1195, Matthew: "we also need a visual for the
// respawn platform"). When a fighter comes back after losing a stock (ft/ft_0D4D.c, the Rebirth state's start), the
// game hangs a model under them: PlCo.dat ftLoadCommonData +0x20 holds two pointers, the platform's joint tree
// (ftCommon_SetAccessory) and its joint animation (ftCommon_8007E690: added and played from frame 0). It's scaled by
// the character's own respawn_platform_scale (their common attributes +0x160; the model scale is 1 in versus) and put
// at the fighter's position each frame (fn_800D54A4) until they leave it. This paints every frame of the animation's
// loop as the stages are painted (build-stages.mjs render: the materials, textures and vertex colours, the camera
// looking down 10 degrees), side on.
//
//   node tools/melee-disc/build-replay-platform.mjs "<disc image>"
//
// Files go to public/outlines/melee/replay/platform/ (made from the disc, so kept out of the public copy with the rest
// of public/outlines): platform.webp (one row of frames) and platform.json, read by src/lib/replayPlatform.ts.
import fs from "node:fs";
import sharp from "sharp";
import { render, stageSurface } from "./build-stages.mjs";
import { openDisc } from "./disc.mjs";
import { animJointTracks, valueAt } from "./figatree.mjs";
import { place, readModelAt, worldMatrices } from "./model.mjs";
import { placeNormal } from "./paint.mjs";
import { intensityAlpha, readMaterials } from "./texture.mjs";

void stageSurface; // render() colours with it
const OUT = "public/outlines/melee/replay/platform";
/** Pixels a game unit in the sheet: render() paints 4, and the model is doubled first (the platform is small). */
const ZOOM = 2;
const PX = 4 * ZOOM;
/** The most frames painted (the loop is painted whole when it's shorter). */
const MOST = 60;
/** Internal character numbers to their files, as build-replay-items.mjs lists them. */
const CODES = ["Mr", "Fx", "Ca", "Dk", "Kb", "Kp", "Lk", "Sk", "Ns", "Pe", "Pp", "Nn", "Pk", "Ss", "Ys", "Pr", "Mt", "Lg", "Ms", "Zd", "Cl", "Dr", "Fc", "Pc", "Gw", "Gn", "Fe"];

const iso = process.argv[2];
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const d = disc.dat("PlCo.dat");
const pair = d.u32(d.roots.ftLoadCommonData + 0x20);
const jointAt = d.u32(pair);
const animAt = d.u32(pair + 4);
const model = readModelAt(d, jointAt);
const tracks = animAt ? animJointTracks(d, animAt) : [];

// How long the animation runs: the longest end frame among its joints' AObjDescs (aobj.h: +4 end frame).
let length = 1;
(function walk(p) {
  for (; p; p = d.u32(p + 4)) {
    const aobj = d.u32(p + 8);
    if (aobj && aobj < d.data.length - 8) length = Math.max(length, d.f32(aobj + 4));
    if (d.u32(p)) walk(d.u32(p));
  }
})(animAt);
const frames = Math.max(1, Math.min(MOST, Math.round(length)));

const mats = intensityAlpha(readMaterials(d, model.dobjs));
/** The platform's triangles at frame f of its animation, in game units, doubled for painting. */
function trianglesAt(f) {
  const world = worldMatrices(model.joints, (j) => {
    const t = tracks[j];
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
  // Shown or hidden by the animation (jobj.c: track 12 a joint and everything under it), else by JOBJ_HIDDEN.
  const hidden = (j) => {
    for (let k = j; k >= 0; k = model.joints[k].parent) {
      const vis = tracks[k]?.[12];
      if (vis) return !(valueAt(vis, f) > 0.5);
      if (model.joints[k].flags & 0x10) return true;
    }
    return false;
  };
  const out = [];
  for (const t of model.tris) {
    const jt = model.dobjs[t.dobj].joint;
    if (hidden(jt)) continue;
    const p = t.map((v) => place(v, model.joints, world).map((c) => c * ZOOM));
    if (!p.every((q) => q.every(Number.isFinite))) continue;
    const mobj = d.u32(model.dobjs[t.dobj].ptr + 8);
    const xlu = mobj ? (d.u32(mobj + 4) & (1 << 30)) !== 0 : false;
    const pe = mobj ? d.u32(mobj + 0x14) : 0;
    const add = pe ? d.data[pe + 4] === 1 && d.data[pe + 6] === 1 : false;
    out.push({ t, p, n: t.map((v) => placeNormal(v, model.joints, world)), mat: mats[t.dobj], xlu: xlu || add, add, srcOne: pe ? d.data[pe + 5] === 1 : false });
  }
  return out;
}

// One box for every frame (game units, doubled), so each frame lines up: round every frame's extent.
const all = Array.from({ length: frames }, (_, f) => trianglesAt(f));
let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
for (const tris of all) for (const tri of tris) for (const [x, y, z] of tri.p) {
  const yy = y - z * Math.tan((10 * Math.PI) / 180);
  x0 = Math.min(x0, x);
  x1 = Math.max(x1, x);
  y0 = Math.min(y0, yy);
  y1 = Math.max(y1, yy);
}
x0 = Math.floor(x0) - 1;
x1 = Math.ceil(x1) + 1;
y0 = Math.floor(y0) - 1;
y1 = Math.ceil(y1) + 1;
// Far enough that the view is nearly flat, as the stage camera is at fighter size.
const EYE = 4000;
const pics = all.map((tris) => render(tris, [x0, x1, y0, y1], EYE, false));
const fw = pics[0].w;
const fh = pics[0].h;
const sheet = Buffer.alloc(fw * frames * fh * 4);
pics.forEach((p, i) => {
  for (let y = 0; y < fh; y++) p.rgba.copy(sheet, (y * fw * frames + i * fw) * 4, y * fw * 4, (y + 1) * fw * 4);
});

// Each character's platform size (ftCommonAttributes +0x160, respawn_platform_scale).
const scale = CODES.map((c) => {
  const p = disc.dat(`Pl${c}.dat`);
  const root = Object.entries(p.roots).find(([n]) => n.startsWith("ftData"))[1];
  return Math.round(p.f32(p.u32(root) + 0x160) * 1000) / 1000;
});

fs.mkdirSync(OUT, { recursive: true });
await sharp(sheet, { raw: { width: fw * frames, height: fh, channels: 4 } }).webp({ lossless: true }).toFile(`${OUT}/platform.webp`);
// box: the frame's edges in game units from the fighter's position (left, right, bottom, top) at scale 1.
fs.writeFileSync(
  `${OUT}/platform.json`,
  JSON.stringify({ v: 1, unit: PX, sheet: "/outlines/melee/replay/platform/platform.webp", w: fw, h: fh, frames, box: [x0 / ZOOM, x1 / ZOOM, y0 / ZOOM, y1 / ZOOM], scale }),
);
console.log("platform", frames, "frames of", `${fw}x${fh}`, "box", [x0, x1, y0, y1].map((v) => v / ZOOM), "scales", scale.join(","), fs.statSync(`${OUT}/platform.webp`).size, "bytes");
