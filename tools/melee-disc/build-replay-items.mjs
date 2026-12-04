// Projectiles in the replay player, painted from the game's own models (round 1102; Matthew 2026-11-28 on effects:
// "From the disc only", and he named lasers). A replay records each projectile as an item: its kind, place and speed.
// Until now src/lib/replayDraw.ts drew them by hand (round 1049). A character's projectiles are "articles" in their
// own file (Pl??.dat ftData +0x48: a list of it/types.h Article; +0x04 the kind's own numbers, +0x0C its states'
// animations, +0x10 its model). This paints each one from the side, as the characters and effects are painted, into
// one sheet with a list saying where each is and how the game moves it.
//
//   node tools/melee-disc/build-replay-items.mjs "<path to the NTSC 1.02 disc image>" [--sheet <png to look at>]
//
// Files go to public/outlines/melee/replay/items/ (made from the disc, so kept out of the public copy with the rest
// of public/outlines): items.webp and items.json, read by src/lib/replayItems.ts.
//
// What is and isn't the game's:
// - The pictures are the article's model with its materials, textures and vertex colours (the stage pictures' colour
//   rules, build-stages.mjs stageSurface), added as light where the material's pixel settings add it. No lighting.
// - A ray (Fox's and Falco's lasers, it/kinds/inlines.h Item_UpdateRayAnimation): the model lies along its path and
//   is stretched along it, its length scale growing by speed / 11.25 each frame up to the kind's own limit. The
//   picture is the model at scale 1; `ray` gives the limit and the divisor so the player stretches it the same way.
// - Its size is the model's times the kind's own scale (it/types.h ItemAttr +0x60, which item.c gives the model).
// - The model is painted as it stands on its first frame; articles' own animations aren't played. A boomerang is
//   turned a fixed amount each frame by the player instead (`spin`: the amount is Smashy's, not read from the game).
// - `turn`: the picture points along the way the item flies (an arrow, a missile), as the game turns those.
// - Round 1114: a part the game keeps facing the camera (a fireball's flame, a glow) is laid flat to the picture
//   instead of edge on, which is why those kinds had no picture before. `anim`: the article's first state's own
//   animation is played (its joints' and its materials': a flame's texture changes each frame) and every frame of
//   its loop is painted; the player steps through them by the replay's frame, not by the item's own age.
//   `grow`: Samus's Charge Shot and Mewtwo's Shadow Ball are sized by their charge, between the two sizes among the
//   kind's own numbers (itsamuschargeshot.c, itmewtwoshadowball.c: +0x18 at no charge, +0x1C at full).
import crypto from "node:crypto";
import fs from "node:fs";
import sharp from "sharp";
import { applyMatAnims, stageSurface } from "./build-stages.mjs";
import { openDisc } from "./disc.mjs";
import { animJointTracks, aobjTracks, valueAt } from "./figatree.mjs";
import { place, readModelAt, worldMatrices } from "./model.mjs";
import { KIND, billboardQuad, createSystem, readParticleBank } from "./particles.mjs";
import { intensityAlpha, readMaterials } from "./texture.mjs";

/** Pixels a game unit: twice the characters' (projectiles are small). */
const PX = 8;
const OUT = "public/outlines/melee/replay/items";

/**
 * The projectiles painted: Slippi's item number (decomp it/forward.h, as src/lib/replayDraw.ts ITEM lists them), the
 * character file and which of its articles. `ray`: stretched along its path (see the header), with where the kind
 * keeps its length limit among its own numbers (itFoxLaserAttributes: lifetime, then scale).
 */
const ITEMS = [
  { type: 54, name: "fox-laser", code: "Fx", article: 0, turn: true, ray: { limitAt: 4, divisor: 11.25 } },
  { type: 55, name: "falco-laser", code: "Fc", article: 0, turn: true, ray: { limitAt: 4, divisor: 11.25 } },
  { type: 79, name: "sheik-needle", code: "Sk", article: 0, turn: true },
  // Round 1108: the rest of the projectiles whose article is a model (found with --survey).
  { type: 50, name: "kirby-cutter", code: "Kb", article: 0, turn: true },
  { type: 58, name: "link-bomb", code: "Lk", article: 0 },
  { type: 59, name: "young-link-bomb", code: "Cl", article: 0 },
  { type: 60, name: "link-boomerang", code: "Lk", article: 1, spin: 0.45 },
  { type: 61, name: "young-link-boomerang", code: "Cl", article: 1, spin: 0.45 },
  { type: 64, name: "link-arrow", code: "Lk", article: 3, turn: true },
  { type: 65, name: "young-link-fire-arrow", code: "Cl", article: 3, turn: true },
  { type: 67, name: "pk-fire-pillar", code: "Ns", article: 1 },
  { type: 69, name: "pk-thunder", code: "Ns", article: 3 },
  { type: 86, name: "yoshi-egg", code: "Ys", article: 0 },
  { type: 88, name: "yoshi-star", code: "Ys", article: 1 },
  { type: 93, name: "samus-bomb", code: "Ss", article: 0 },
  { type: 95, name: "samus-missile", code: "Ss", article: 2, turn: true },
  { type: 99, name: "peach-turnip", code: "Pe", article: 1 },
  { type: 106, name: "ice-block", code: "Pp", article: 0 },
  { type: 122, name: "sausage", code: "Gw", article: 8 },
  // Round 1114: the kinds whose picture is a flat part facing the camera, with their own animation.
  { type: 48, name: "mario-fireball", code: "Mr", article: 0, anim: true, zoom: 2 },
  // The pill's material animation isn't a loop: each frame is one of its nine colour pairs, which the game picks
  // by chance for each pill. A replay doesn't say which, so every pill is shown as the first pair.
  { type: 49, name: "dr-mario-pill", code: "Dr", article: 1 },
  { type: 105, name: "luigi-fireball", code: "Lg", article: 0, anim: true, zoom: 2 },
  { type: 66, name: "pk-fire", code: "Ns", article: 0, turn: true, anim: true },
  { type: 68, name: "pk-flash", code: "Ns", article: 2, anim: true, zoom: 2 },
  { type: 70, name: "pk-thunder-tail-1", code: "Ns", article: 4, anim: true, centre: true, toward: [69, 70, 71, 72, 73] },
  { type: 71, name: "pk-thunder-tail-2", code: "Ns", article: 5, anim: true, centre: true, toward: [69, 70, 71, 72, 73] },
  { type: 72, name: "pk-thunder-tail-3", code: "Ns", article: 6, anim: true, centre: true, toward: [69, 70, 71, 72, 73] },
  { type: 73, name: "pk-thunder-tail-4", code: "Ns", article: 7, anim: true, centre: true, toward: [69, 70, 71, 72, 73] },
  { type: 81, name: "pikachu-thunder", code: "Pk", article: 0, anim: true, zoom: 2 },
  { type: 82, name: "pichu-thunder", code: "Pc", article: 0, anim: true, zoom: 2 },
  { type: 94, name: "samus-charge-shot", code: "Ss", article: 1, anim: true, zoom: 2, state: 1, grow: [0x18, 0x1c] },
  { type: 112, name: "mewtwo-shadow-ball", code: "Mt", article: 1, anim: true, state: 1, grow: [0x18, 0x1c] },
  // Round 1120: what a Thunder Jolt hops along (itpikachutjoltair.c): a model that stays where the jolt touched down,
  // a splash there and an arc of sparks that swings round once in 24 frames; the jolt itself (kinds 89 and 91) is put
  // on the arc's end each frame. `vis`: its parts are shown and hidden by its animation. `most`: all 25 frames are
  // painted, by how long it has been at that spot. `hop`: the kinds that ride it, which the player turns it by (the
  // game turns it to the ground's slope, which a replay doesn't carry).
  { type: 90, name: "pikachu-thunder-jolt-hop", code: "Pk", article: 2, anim: true, vis: true, most: 25, zoom: 2, hop: [89, 91] },
  { type: 92, name: "pichu-thunder-jolt-hop", code: "Pc", article: 2, anim: true, vis: true, most: 25, zoom: 2, hop: [89, 91] },
];
/**
 * Round 1115: the kinds that have no model at all, only particles (tools/melee-disc/particles.mjs runs the game's own
 * particle programs). Each starts one generator on the item when it appears, as its code does:
 * - Thunder Jolt on the ground (itpikachutjoltground.c: efSync_Spawn 0x4BD, which efsync.c makes generator 7000 of
 *   Pikachu's bank on the item's joint); Pichu's is the same call.
 * - Din's Fire in flight (itzeldadinfire.c: 1272, efsync.c 0x4F8: generator 0x6E of the common bank, with the item's
 *   own size) and its blast (itzeldadinfireexplode.c: 0x4FA, generator 0x166).
 * - Bowser's flame (itkoopaflame.c: 1243 + a number the game picks, efsync.c 0x4DB: generator 12005 of Bowser's
 *   bank; the first of them is painted).
 * `file` and `gen`: the effect file and the generator (its bank is the generator's number / 1000, eflib.c).
 * `srt`: started the way efLib_CreateGenerator_Attach_Scale does (with a placement of its own that follows the
 * item), not straight on the joint as the jolt is (hsd_8039EFAC).
 * `speedAt`: where the kind keeps its speed among its own numbers; the generator is moved that far each frame along
 * the way the item faces, so its particles trail behind as they do in a game. A kind that loops is run for a while
 * first and then painted for `frames` frames; `once`: painted from its first frame, and the player shows the frame
 * for how long the item has been out. `flip`: mirrored when it flies left (not turned along its path).
 */
const PARTICLES = [
  { type: 89, name: "pikachu-thunder-jolt", code: "Pk", article: 1, file: "EfPkData.dat", gen: 7000, speedAt: 8, flip: true, frames: 8 },
  { type: 91, name: "pichu-thunder-jolt", code: "Pc", article: 1, file: "EfPkData.dat", gen: 7000, speedAt: 8, flip: true, frames: 8 },
  { type: 108, name: "dins-fire", code: "Zd", article: 0, file: "EfCoData.dat", gen: 0x6e, srt: true, speedAt: 0x14, flip: true, frames: 12 },
  { type: 109, name: "dins-fire-blast", code: "Zd", article: 1, file: "EfCoData.dat", gen: 0x166, srt: true, once: true, frames: 24, zoom: 4 },
  { type: 100, name: "bowser-flame", code: "Kp", article: 0, file: "EfKpData.dat", gen: 12005, srt: true, speedAt: 8, flip: true, once: true, frames: 24 },
];
/** Frames a looping particle kind is run before it's painted. */
const WARM = 30;

// PK Thunder's tail pieces: a replay gives each piece its own place and no speed, so the picture is put on its own
// middle (`centre`: the model sets each piece back from the head instead) and the player turns it toward the nearest
// other piece of the bolt (`toward`: those kinds; that turning is Smashy's way of joining them up, not the game's).
// `zoom: 2`: a big soft kind (a bolt of Thunder, a glow) is painted at half the pixels a unit, the characters' own, to
// keep the sheet small; the player draws it twice as big.
/** The most frames of one kind's loop that are painted. */
const MOST_FRAMES = 16;

const args = process.argv.slice(2);
const iso = args[0];
if (!iso) throw new Error("Give the path to the disc image.");
const sheetOut = args.includes("--sheet") ? args[args.indexOf("--sheet") + 1] : null;
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);

/**
 * An article's model as triangles in its own space, each with its colour rule. `frame`: its first state's material
 * animation on that frame (a fireball's flame is one flat picture whose texture changes), when it has one.
 * A part on a joint the game keeps facing the camera (a "billboard": hsd jobj.h's JOBJ_BILLBOARD bits) is laid flat
 * to the side view instead of edge on: its own X runs across the picture (round 1114).
 */
function articleTriangles(d, art, frame = null, state = 0, vis = false) {
  const md = d.u32(art + 0x10);
  if (!md) return [];
  const model = readModelAt(d, d.u32(md));
  const anims = frame === null ? { joint: 0, mat: 0 } : stateAnims(d, art, state);
  const tracks = anims.joint ? animJointTracks(d, anims.joint) : [];
  const world = worldMatrices(model.joints, (j) => {
    const tj = tracks[j];
    if (!tj) return null;
    const jt = model.joints[j];
    const v = (type, def) => (tj[type] ? valueAt(tj[type], frame) : def);
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
  // Textures that are only a brightness carry it as see-through too (texture.mjs intensityAlpha), but only on parts
  // the game draws see-through (JOBJ_XLU): a solid part ignores it (a turnip's white body).
  const solidMats = readMaterials(d, model.dobjs);
  const clearMats = intensityAlpha(readMaterials(d, model.dobjs));
  if (anims.mat) {
    applyMatAnims(d, model, solidMats, anims.mat, frame);
    applyMatAnims(d, model, clearMats, anims.mat, frame);
  }
  const mats = model.dobjs.map((o, i) => (model.joints[o.joint].flags & (1 << 19) ? clearMats[i] : solidMats[i]));
  const facing = (j) => {
    for (let k = j; k >= 0; k = model.joints[k].parent) if (model.joints[k].flags & 0xe00) return k;
    return -1;
  };
  // `vis`: the animation's own showing and hiding is followed as the game does it (jobj.c: track 12 shows or hides
  // a joint and everything under it, track 11 the joint alone; a hidden joint's children still draw). Without it a
  // joint marked hidden hides everything under it (what rounds 1108 and 1114 were checked with).
  const own = model.joints.map((j) => !!(j.flags & (1 << 4))); // JOBJ_HIDDEN
  if (vis) model.joints.forEach((_, j) => {
    const tj = tracks[j];
    if (tj?.[12]) {
      const hide = !(valueAt(tj[12], frame) > 0.5);
      model.joints.forEach((__, k) => {
        for (let a = k; a >= 0; a = model.joints[a].parent) if (a === j) own[k] = hide;
      });
    }
    if (tj?.[11]) own[j] = !(valueAt(tj[11], frame) > 0.5);
  });
  const hidden = (j) => {
    if (vis) return own[j];
    for (let k = j; k >= 0; k = model.joints[k].parent) if (own[k]) return true;
    return false;
  };
  const out = [];
  for (const t of model.tris) {
    const o = model.dobjs[t.dobj];
    if (hidden(o.joint)) continue;
    const mobj = d.u32(o.ptr + 8);
    const pe = mobj ? d.u32(mobj + 0x14) : 0;
    // mobj.h HSD_PEDesc: +4 type (1 = blend), +5 source factor, +6 destination factor (1 = one: light is added).
    const add = pe ? d.data[pe + 4] === 1 && d.data[pe + 6] === 1 : false;
    const bj = facing(o.joint);
    const p = t.map((v) => {
      const q = place(v, model.joints, world);
      if (bj < 0) return q;
      const [ox, oz] = [world[bj][3], world[bj][11]];
      return [ox + (q[2] - oz), q[1], oz + (q[0] - ox)];
    });
    out.push({ p, t, mat: mats[t.dobj], add, srcOne: pe ? d.data[pe + 5] === 1 : false });
  }
  return out;
}

/** One state of an article: its joints' animation and its materials' (it/types.h ItemStateDesc +0 and +4), 0 for none. */
function stateAnims(d, art, state) {
  const states = d.u32(art + 0xc);
  const at = states + state * 16;
  if (!states || at + 16 > d.data.length) return { joint: 0, mat: 0 };
  const ok = (p) => (p && p < d.data.length ? p : 0);
  return { joint: ok(d.u32(at)), mat: ok(d.u32(at + 4)) };
}

/** How many frames a state's animations run before they loop: the longest end frame among them (aobj.h AObjDesc +4). */
function stateFrames(d, art, state) {
  const { joint, mat } = stateAnims(d, art, state);
  let most = 0;
  const end = (aobj) => {
    if (aobj && aobj < d.data.length - 8 && Object.keys(aobjTracks(d, aobj)).length) most = Math.max(most, d.f32(aobj + 4));
  };
  const walk = (p, each) => {
    for (; p; p = d.u32(p + 4)) {
      each(d.u32(p + 8));
      if (d.u32(p)) walk(d.u32(p), each);
    }
  };
  walk(joint, end);
  walk(mat, (first) => {
    for (let ma = first; ma; ma = d.u32(ma)) {
      end(d.u32(ma + 4));
      for (let ta = d.u32(ma + 8); ta; ta = d.u32(ta)) end(d.u32(ta + 8));
    }
  });
  return Math.max(1, Math.min(MOST_FRAMES, Math.round(most)));
}

/**
 * Triangles painted from the side: across is the model's Z (the way a ray points before the game turns it along its
 * path), up is Y. `along` and `across`: the kind's scale along that way and across it (a ray's length is left at 1:
 * the player stretches it). Returns { w, h, rgba, left, top, light } with left/top the picture's corner in pixels from
 * the model's origin (y down), `light` true when everything in it is added light; null when nothing shows.
 */
function paint(tris, along = 1, across = 1, px = PX) {
  const k = px * 2; // painted at twice the size, then halved
  const pts = tris.map((tri) => tri.p.map(([x, y, z]) => [z * k * along, -y * k * across, x]));
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const tri of pts) for (const [x, y] of tri) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (!(x1 > x0) && !(y1 > y0)) return null;
  x0 = Math.floor(x0 / 2) * 2 - 2;
  y0 = Math.floor(y0 / 2) * 2 - 2;
  const W = Math.min(2048, (Math.ceil((x1 - x0) / 2) + 2) * 2);
  const H = Math.min(2048, (Math.ceil((y1 - y0) / 2) + 2) * 2);
  const img = new Float32Array(W * H * 4); // r, g, b (already times alpha), and how much of what's behind is hidden
  const order = pts.map((_, i) => i).sort((a, b) => Math.min(...pts[a].map((q) => q[2])) - Math.min(...pts[b].map((q) => q[2])));
  for (const i of order) {
    const tri = tris[i];
    const [a, b, c] = pts[i].map(([x, y]) => [x - x0, y - y0]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const ys = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const ye = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const xs = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const xe = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const { t, mat } = tri;
    for (let y = ys; y <= ye; y++) {
      for (let x = xs; x <= xe; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.005 || w1 < -0.005 || w2 < -0.005) continue;
        const uv = [];
        for (let s = 0; s < 8; s++) {
          const [ua, ub, uc] = [t[0].uv[s], t[1].uv[s], t[2].uv[s]];
          if (ua && ub && uc) uv[s] = [ua[0] * w0 + ub[0] * w1 + uc[0] * w2, (ua[1] ?? 0) * w0 + (ub[1] ?? 0) * w1 + (uc[1] ?? 0) * w2];
        }
        const col = stageSurface(mat, uv, null);
        if (t[0].clr && t[1].clr && t[2].clr) {
          for (let ch = 0; ch < 3; ch++) col[ch] = (col[ch] * (t[0].clr[ch] * w0 + t[1].clr[ch] * w1 + t[2].clr[ch] * w2)) / 255;
          col[3] = (col[3] * (t[0].clr[3] * w0 + t[1].clr[3] * w1 + t[2].clr[3] * w2)) / 255;
        }
        const al = Math.max(0, Math.min(1, col[3] / 255));
        const o = (y * W + x) * 4;
        if (tri.add) {
          const k2 = tri.srcOne ? 1 : al;
          img[o] += col[0] * k2;
          img[o + 1] += col[1] * k2;
          img[o + 2] += col[2] * k2;
        } else if (al > 0.004) {
          img[o] = img[o] * (1 - al) + col[0] * al;
          img[o + 1] = img[o + 1] * (1 - al) + col[1] * al;
          img[o + 2] = img[o + 2] * (1 - al) + col[2] * al;
          img[o + 3] = img[o + 3] + (1 - img[o + 3]) * al;
        }
      }
    }
  }
  const w = W / 2;
  const h = H / 2;
  const rgba = new Uint8ClampedArray(w * h * 4);
  let any = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const o = ((y * 2 + dy) * W + x * 2 + dx) * 4;
        r += img[o];
        g += img[o + 1];
        b += img[o + 2];
        a += img[o + 3];
      }
      r /= 4;
      g /= 4;
      b /= 4;
      a /= 4;
      const lit = Math.min(1, Math.max(r, g, b) / 255);
      const alpha = Math.max(a, lit);
      if (alpha < 0.008) continue;
      any = true;
      const o = (y * w + x) * 4;
      rgba[o] = Math.min(255, r / alpha);
      rgba[o + 1] = Math.min(255, g / alpha);
      rgba[o + 2] = Math.min(255, b / alpha);
      rgba[o + 3] = alpha * 255;
    }
  }
  return any ? { w, h, rgba, left: x0 / 2, top: y0 / 2, light: tris.every((t) => t.add) } : null;
}

const bankCache = new Map();
/** An effect file's particle bank (its "...DataTable" root). */
function bankOf(file) {
  if (!bankCache.has(file)) {
    const d = disc.dat(file);
    const root = Object.entries(d.roots).find(([n]) => n.endsWith("DataTable"));
    if (!root) throw new Error(`${file} has no data table`);
    bankCache.set(file, readParticleBank(d, root[1]));
  }
  return bankCache.get(file);
}

/**
 * A particle kind's frames: one generator on a point that moves `speed` units a frame to the right (the game's X; the
 * camera looks along -Z, so the picture is X across and Y up), each frame's particles as the squares the game draws
 * (particles.mjs billboardQuad), placed from where the point is on that frame.
 */
function particleFrames(p, speed, px) {
  const bankNo = Math.floor(p.gen / 1000);
  const banks = { 0: bankOf("EfCoData.dat"), [bankNo]: bankOf(p.file) };
  const sys = createSystem({ banks, seed: 1, camera: { eye: [0, 0, 600], up: [0, 1, 0] } });
  const at = (x) => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0];
  const gen = sys.spawnGenerator(bankNo, p.gen, { transform: at(0), appSRT: !!p.srt });
  if (!gen) throw new Error(`${p.name}: no generator ${p.gen}`);
  const joint = gen.jobj;
  const out = [];
  const total = (p.once ? 0 : WARM) + p.frames;
  for (let f = 0; f < total; f++) {
    const x = f * speed;
    // The joint is kept and moved in place: the first generator may be gone after a frame, and the ones it started
    // (the jolt's star is three of them) hold the same joint.
    joint.mtx[0][3] = x;
    sys.step();
    if (!p.once && f < WARM) continue;
    const quads = sys
      .particles()
      .filter((q) => q.visible)
      .map((q) => {
        const b = billboardQuad(q, { right: [1, 0, 0], up: [0, 1, 0] });
        const tg = banks[q.bank]?.texGroups[q.texGroup];
        const rgba = q.textured && tg ? tg.texture(q.poseNum, q.palNum, q.kind) : null;
        return { corners: b.corners.map(([cx, cy]) => [cx - x, cy]), uv: b.uv, alpha: b.alpha, wrap: b.wrap, tex: rgba ? { w: tg.w, h: tg.h, rgba } : null, prim: q.primCol, env: q.envCol, primEnv: !!(q.kind & KIND.PrimEnv), blend: q.blend };
      });
    out.push(paintQuads(quads, px));
  }
  return out;
}

/**
 * Particle squares painted (psdisp.c, as build-replay-effects.mjs paints them): the texture coloured env + (prim -
 * env) x texture with PrimEnv, prim x texture without, prim alone untextured; added as light (blend 1) or laid over.
 * Returns what `paint` returns; null when nothing shows.
 */
function paintQuads(quads, px) {
  if (!quads.length) return null;
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const q of quads) for (const [x, y] of q.corners) {
    x0 = Math.min(x0, x * px);
    x1 = Math.max(x1, x * px);
    y0 = Math.min(y0, -y * px);
    y1 = Math.max(y1, -y * px);
  }
  x0 = Math.floor(x0) - 1;
  y0 = Math.floor(y0) - 1;
  const W = Math.min(1024, Math.ceil(x1 - x0) + 2);
  const H = Math.min(1024, Math.ceil(y1 - y0) + 2);
  const img = new Float32Array(W * H * 4);
  const wrap = (v, n, mode) => {
    if (mode !== "mirror") return Math.max(0, Math.min(n - 1, v));
    const m = ((v % (2 * n)) + 2 * n) % (2 * n);
    return m < n ? m : 2 * n - 1 - m;
  };
  for (const q of quads) {
    const pts = q.corners.map(([x, y]) => [x * px - x0, -y * px - y0]);
    const tex = q.tex;
    for (const [ia, ib, ic] of [[0, 1, 2], [0, 2, 3]]) {
      const [a, b, c] = [pts[ia], pts[ib], pts[ic]];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const xs = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const xe = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const ys = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const ye = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = ys; y <= ye; y++) {
        for (let x = xs; x <= xe; x++) {
          const [qx, qy] = [x + 0.5, y + 0.5];
          const w0 = ((b[0] - qx) * (c[1] - qy) - (b[1] - qy) * (c[0] - qx)) / area;
          const w1 = ((c[0] - qx) * (a[1] - qy) - (c[1] - qy) * (a[0] - qx)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.005 || w1 < -0.005 || w2 < -0.005) continue;
          const va = q.alpha[ia] * w0 + q.alpha[ib] * w1 + q.alpha[ic] * w2;
          let t = [255, 255, 255, 255];
          if (tex) {
            const u = q.uv[ia][0] * w0 + q.uv[ib][0] * w1 + q.uv[ic][0] * w2;
            const v = q.uv[ia][1] * w0 + q.uv[ib][1] * w1 + q.uv[ic][1] * w2;
            const k = (wrap(Math.floor(v * tex.h), tex.h, q.wrap[1]) * tex.w + wrap(Math.floor(u * tex.w), tex.w, q.wrap[0])) * 4;
            t = [tex.rgba[k], tex.rgba[k + 1], tex.rgba[k + 2], tex.rgba[k + 3]];
          }
          const col = [0, 1, 2, 3].map((ch) => (tex ? (q.primEnv ? q.env[ch] + ((q.prim[ch] - q.env[ch]) * t[ch]) / 255 : (q.prim[ch] * t[ch]) / 255) : q.prim[ch]));
          const al = Math.max(0, Math.min(1, (col[3] / 255) * va));
          if (al <= 0.003) continue;
          const o = (y * W + x) * 4;
          if (q.blend === 1) {
            for (let ch = 0; ch < 3; ch++) img[o + ch] += col[ch] * al;
          } else {
            for (let ch = 0; ch < 3; ch++) img[o + ch] = img[o + ch] * (1 - al) + col[ch] * al;
            img[o + 3] = img[o + 3] + (1 - img[o + 3]) * al;
          }
        }
      }
    }
  }
  const rgba = new Uint8ClampedArray(W * H * 4);
  let any = false;
  for (let i = 0; i < W * H; i++) {
    const [r, g, b, a] = [img[i * 4], img[i * 4 + 1], img[i * 4 + 2], img[i * 4 + 3]];
    const alpha = Math.max(a, Math.min(1, Math.max(r, g, b) / 255));
    if (alpha < 0.008) continue;
    any = true;
    rgba[i * 4] = Math.min(255, r / alpha);
    rgba[i * 4 + 1] = Math.min(255, g / alpha);
    rgba[i * 4 + 2] = Math.min(255, b / alpha);
    rgba[i * 4 + 3] = alpha * 255;
  }
  if (!any) return null;
  // Cut to what can be seen: a glow's faintest edge (under 1 part in 20) is left off, which keeps the sheet small.
  let [l, r, t, b] = [W, -1, H, -1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4 + 3] > 12) [l, r, t, b] = [Math.min(l, x), Math.max(r, x), Math.min(t, y), Math.max(b, y)];
  if (r < 0) return null;
  const [w, h] = [r - l + 1, b - t + 1];
  const cut = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) cut.set(rgba.subarray(((t + y) * W + l) * 4, ((t + y) * W + l + w) * 4), y * w * 4);
  return { w, h, rgba: cut, left: x0 + l, top: y0 + t, light: quads.every((q) => q.blend === 1) };
}

// --survey <png>: every character's every article that has a model, painted and labelled (file code and article
// number), to see which is which before adding one to ITEMS. Writes nothing else.
if (args.includes("--survey")) {
  const to = args[args.indexOf("--survey") + 1];
  const CODES = ["Mr", "Fx", "Ca", "Dk", "Kb", "Kp", "Lk", "Sk", "Ns", "Pe", "Pp", "Nn", "Pk", "Ss", "Ys", "Pr", "Mt", "Lg", "Ms", "Zd", "Cl", "Dr", "Fc", "Pc", "Gw", "Gn", "Fe"];
  const [TW, TH, COLS] = [170, 130, 9];
  const tiles = [];
  for (const code of CODES) {
    let d;
    try {
      d = disc.dat(`Pl${code}.dat`);
    } catch {
      continue;
    }
    const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))?.[1];
    const list = root === undefined ? 0 : d.u32(root + 0x48);
    for (let i = 0; list && i < 16; i++) {
      const art = d.u32(list + i * 4);
      // The list has no count: it ends at the first entry that isn't an article with a model in this file.
      if (!art) continue; // an empty place in the list (Dr. Mario's first)
      if (art >= d.data.length - 0x18) break;
      const md = d.u32(art + 0x10);
      if (!md || md >= d.data.length - 0x10) continue;
      let pic = null;
      let n = 0;
      try {
        const tris = articleTriangles(d, art);
        n = tris.length;
        pic = n ? paint(tris) : null;
      } catch {
        pic = null;
      }
      tiles.push({ label: `${code} ${i} · ${n}t${pic ? ` · ${(pic.w / PX).toFixed(0)}x${(pic.h / PX).toFixed(0)}u` : " · nothing"}`, pic });
    }
  }
  const rows = Math.ceil(tiles.length / COLS);
  const layers = [];
  for (const [k, t] of tiles.entries()) {
    const [x, y] = [(k % COLS) * TW, Math.floor(k / COLS) * TH];
    layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="18"><text x="4" y="13" font-family="sans-serif" font-size="12" fill="#fff">${t.label}</text></svg>`), left: x, top: y });
    if (!t.pic) continue;
    const fit = Math.min((TW - 10) / t.pic.w, (TH - 28) / t.pic.h, 4);
    const [w, h] = [Math.max(1, Math.round(t.pic.w * fit)), Math.max(1, Math.round(t.pic.h * fit))];
    const img = await sharp(Buffer.from(t.pic.rgba.buffer), { raw: { width: t.pic.w, height: t.pic.h, channels: 4 } }).resize(w, h, { kernel: fit > 1 ? "nearest" : "lanczos3" }).png().toBuffer();
    layers.push({ input: img, left: x + 5, top: y + 22 });
  }
  await sharp({ create: { width: COLS * TW, height: rows * TH, channels: 4, background: { r: 40, g: 40, b: 70, alpha: 1 } } }).composite(layers).png().toFile(to);
  console.log("surveyed", tiles.length, "articles to", to);
  process.exit(0);
}

const pictures = [];
for (const it of ITEMS) {
  const d = disc.dat(`Pl${it.code}.dat`);
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const art = d.u32(d.u32(root + 0x48) + it.article * 4);
  if (!art) throw new Error(`${it.name}: Pl${it.code}.dat has no article ${it.article}`);
  // The kind's own scale (ItemAttr +0x60), which the game gives the model; a ray's length is set each frame instead.
  const common = d.u32(art);
  const scale = common ? d.f32(common + 0x60) : 1;
  if (!(scale > 0.05 && scale < 20)) throw new Error(`${it.name}: a scale of ${scale} can't be right`);
  const state = it.state ?? 0;
  const count = it.anim ? (it.most ?? stateFrames(d, art, state)) : 1;
  const pics = [];
  let tris = [];
  for (let f = 0; f < count; f++) {
    tris = articleTriangles(d, art, it.anim ? f : null, state, it.vis);
    const one = paint(tris, it.ray ? 1 : scale, scale, PX / (it.zoom ?? 1));
    if (one && it.centre) [one.left, one.top] = [-Math.round(one.w / 2), -Math.round(one.h / 2)];
    if (one) pics.push(one);
    else if (it.most) pics.push({ w: 1, h: 1, rgba: new Uint8ClampedArray(4), left: 0, top: 0, light: false }); // a frame with nothing showing keeps its place
  }
  const pic = pics[0];
  if (!pic) throw new Error(`${it.name}: nothing to paint`);
  const own = d.u32(art + 4);
  const grow = it.grow ? it.grow.map((o) => Math.round(d.f32(own + o) * 1000) / 1000) : null;
  if (grow && !grow.every((g) => g > 0.01 && g < 20)) throw new Error(`${it.name}: sizes of ${grow} can't be right`);
  const ray = it.ray ? { limit: Math.round(d.f32(own + it.ray.limitAt) * 1000) / 1000, divisor: it.ray.divisor } : null;
  if (ray && !(ray.limit > 0 && ray.limit < 100)) throw new Error(`${it.name}: a length limit of ${ray.limit} can't be right`);
  pictures.push({ ...it, pic, pics, rayOut: ray, growOut: grow, tris: tris.length });
  console.log(it.name, "triangles", tris.length, "scale", Math.round(scale * 100) / 100, `${pic.w}x${pic.h}`, "at", pic.left, pic.top, pic.light ? "added light" : "blended", ray ? `ray limit ${ray.limit}` : "", pics.length > 1 ? `frames ${pics.length}` : "", grow ? `grows ${grow}` : "");
}

for (const p of PARTICLES) {
  const d = disc.dat(`Pl${p.code}.dat`);
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const art = d.u32(d.u32(root + 0x48) + p.article * 4);
  if (!art) throw new Error(`${p.name}: Pl${p.code}.dat has no article ${p.article}`);
  const speed = p.speedAt === undefined ? 0 : d.f32(d.u32(art + 4) + p.speedAt);
  if (!(speed >= 0 && speed < 20)) throw new Error(`${p.name}: a speed of ${speed} can't be right`);
  const zoom = p.zoom ?? 2; // soft kinds: painted smaller, drawn bigger (the blast most of all)
  const all = particleFrames(p, speed, PX / zoom);
  // A kind shown once ends at its last frame with anything in it; an empty frame in the middle stays, as a clear dot.
  let last = all.length - 1;
  while (last > 0 && !all[last]) last--;
  const pics = all.slice(0, last + 1).map((q) => q ?? { w: 1, h: 1, rgba: new Uint8ClampedArray(4), left: 0, top: 0, light: true });
  if (!all.some(Boolean)) throw new Error(`${p.name}: nothing to paint`);
  pictures.push({ type: p.type, name: p.name, pic: pics[0], pics, zoom, flip: p.flip, once: p.once, keepFrames: true });
  console.log(p.name, "generator", p.gen, "speed", Math.round(speed * 100) / 100, "frames", pics.length, "biggest", Math.max(...pics.map((q) => q.w)) + "x" + Math.max(...pics.map((q) => q.h)));
}

// One sheet: every picture (each frame of an animated kind) on shelves, a clear pixel between them.
const WIDE = 1024;
const cells = pictures.flatMap((p) => p.pics.map((pic, f) => ({ p, pic, f })));
// A picture that's the same as one already placed (Pichu's Thunder is Pikachu's; a frame that holds) shares its place.
const placed = new Map();
let [cx, cy, shelf, width] = [1, 1, 0, 0];
for (const c of cells) {
  const key = `${c.pic.w}x${c.pic.h}:${crypto.createHash("sha1").update(c.pic.rgba).digest("hex")}`;
  const same = placed.get(key);
  if (same) {
    [c.x, c.y, c.copy] = [same.x, same.y, true];
    continue;
  }
  placed.set(key, c);
  if (cx + c.pic.w + 1 > WIDE && cx > 1) {
    cx = 1;
    cy += shelf + 1;
    shelf = 0;
  }
  c.x = cx;
  c.y = cy;
  cx += c.pic.w + 1;
  shelf = Math.max(shelf, c.pic.h);
  width = Math.max(width, cx);
}
const height = cy + shelf + 1;
const sheet = Buffer.alloc(width * height * 4);
const items = {};
for (const c of cells) {
  const { p, pic } = c;
  for (let y = 0; !c.copy && y < pic.h; y++) for (let x = 0; x < pic.w; x++) {
    const from = (y * pic.w + x) * 4;
    const o = ((c.y + y) * width + c.x + x) * 4;
    sheet[o] = pic.rgba[from];
    sheet[o + 1] = pic.rgba[from + 1];
    sheet[o + 2] = pic.rgba[from + 2];
    sheet[o + 3] = pic.rgba[from + 3];
  }
  // [x, y, w, h] in the sheet; [left, top] the picture's corner from the item's position, in sheet pixels (y down);
  // `turn`: the picture points along the way the item flies; `spin`: turned this many radians each frame;
  // `frames`: an animated kind's every frame as [x, y, w, h, left, top] (the first is `at` and `from` too);
  // `grow`: its size at no charge and at full charge; `toward`: turned toward the nearest other item of these kinds;
  // `zoom`: its pixels are this many times bigger than the sheet's `unit` says; `flip`: mirrored when it flies left;
  // `once`: its frames are shown by how long the item has been out, holding the last; `hop`: its frames are shown by
  // how long it has been at this spot, turned so the nearest item of these kinds sits on its arc.
  if (c.f === 0) items[p.type] = { name: p.name, ...(p.turn ? { turn: true } : {}), ...(p.spin ? { spin: p.spin } : {}), at: [c.x, c.y, pic.w, pic.h], from: [pic.left, pic.top], light: p.pics.every((q) => q.light), ...(p.rayOut ? { ray: p.rayOut } : {}), ...(p.growOut ? { grow: p.growOut } : {}), ...(p.toward ? { toward: p.toward } : {}), ...(p.hop ? { hop: p.hop } : {}), ...(p.zoom ? { zoom: p.zoom } : {}), ...(p.flip ? { flip: true } : {}), ...(p.once ? { once: true } : {}), ...(p.pics.length > 1 || p.keepFrames ? { frames: [] } : {}) };
  items[p.type].frames?.push([c.x, c.y, pic.w, pic.h, pic.left, pic.top]);
}
fs.mkdirSync(OUT, { recursive: true });
await sharp(sheet, { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toFile(`${OUT}/items.webp`);
fs.writeFileSync(`${OUT}/items.json`, JSON.stringify({ v: 2, unit: PX, sheet: "/outlines/melee/replay/items/items.webp", items }));
if (sheetOut) {
  // To look at: the sheet six times bigger on the replay's dark blue.
  await sharp({ create: { width, height, channels: 4, background: { r: 13, g: 11, b: 42, alpha: 1 } } })
    .composite([{ input: sheet, raw: { width, height, channels: 4 } }])
    .resize(width * 6, height * 6, { kernel: "nearest" })
    .png()
    .toFile(sheetOut);
}
console.log("items", pictures.length, "sheet", `${width}x${height}`, fs.statSync(`${OUT}/items.webp`).size, "bytes");
