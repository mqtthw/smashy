// What build-outlines.mjs (the tech-chase and DI outlines) and build-kill.mjs (Does it kill?, round 1001) share: how a
// character's model is posed on a frame and traced into a flat side-on outline. Moved out of build-outlines.mjs
// unchanged in round 1001 (its files come out the same); see that file's header for how and why.
import { valueAt } from "./figatree.mjs";
import { apply, place, worldMatrices } from "./model.mjs";
import { area, innerLines, simplify, simplifyOpen, trace } from "./outline.mjs";
import { fillDepth } from "./raster.mjs";

// Each character's part defaults (costume 0), from those files.
export const DEFAULT_PARTS = {
  fox: { 0: 0 },
  falco: { 0: 0 },
  marth: { 0: 0, 1: 0 },
  sheik: { 0: 0, 1: -1 },
  "captain-falcon": { 0: 0 },
  peach: { 0: 0, 1: 0, 2: 0, 3: -1, 4: 0, 5: -1, 6: 0 },
  jigglypuff: { 0: 0 },
  ganondorf: { 0: 0, 1: -1 }, // ftganon.c
  samus: { 0: 0 }, // ftsamus.c
  pikachu: { 0: 0, 1: 0 }, // ftpikachu.c (round 1001)
  luigi: { 0: 0 }, // ftluigi.c (round 1001)
  "dr-mario": { 0: 0 }, // ftdrmario.c (round 1001)
};

// Parts each character's code starts hidden (-1) for costume 0 (ftParts_80074A4C in the decompilation's
// ft/kinds/*/); every other part shows its first variant. The trainers' characters keep their own list.
export const HIDDEN = { Gw: [1, 4, 5, 6, 7, 8, 9, 10], Gn: [1], Pe: [3, 1, 6], Fe: [2], Pc: [1, 2, 3], Zd: [1], Sk: [1] };
// Where a character keeps its table of outline pieces (round 1164, outlineLib.mjs partTables): the item slot.
export const OUTLINE_ITEM = { Gw: 10 };
export const CELLS = 6; // grid cells a unit
export const STORE = 4; // stored points a unit

/**
 * The model-part tables of costume 0: per slot, per part, its variants' mesh numbers.
 * `outlineItem` (round 1164, Mr. Game & Watch: 10): the character's own table of outline pieces, kept with its items
 * (ftgamewatch.c ftGw_Init_OnLoad: fp->x5AC.xC[4] = *items[10].visibility). It lists, part for part and look for look,
 * a slightly bigger white copy of each piece, which the game draws as his rim (ftdrawcommon.c ftDrawCommon_80080E18:
 * a pass of those before the body and one after). Unread before, every one of them was drawn all the time: the rims of
 * all nine Judge numbers, the bell, the torch and the rest sat on him as white blocks.
 */
export function partTables(d, outlineItem = -1) {
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const x8 = d.u32(root + 8);
  const count = d.u32(x8);
  const row = d.u32(x8 + 4);
  const table = (lookup) => {
    if (!lookup) return [];
    return Array.from({ length: count }, (_, i) => {
      const n = d.u32(lookup + i * 8);
      const arr = d.u32(lookup + i * 8 + 4);
      return Array.from({ length: n }, (_, j) => [...d.data.subarray(d.u32(arr + j * 8 + 4), d.u32(arr + j * 8 + 4) + d.u32(arr + j * 8))]);
    });
  };
  const slot = (k) => table(d.u32(row + k * 4));
  const outline = outlineItem >= 0 ? table(d.u32(d.u32(root + 0x48) + outlineItem * 4)) : [];
  return { full: slot(0), low: slot(1), outline, scale: d.f32(d.u32(root) + 0x8c) };
}

/** The first bones of the character's physics chains: [bone, count]. */
export function clothChains(d) {
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const dyn = d.u32(root + 0x2c);
  if (!dyn) return [];
  return Array.from({ length: d.u32(dyn) }, (_, i) => [d.u32(d.u32(dyn + 4) + i * 0x18), d.u32(d.u32(dyn + 4) + i * 0x18 + 8)]);
}

/** The meshes hidden on a frame: the low-detail copy, and the variants of each part (and of its outline piece, round
 *  1164) that aren't picked. */
export function hiddenMeshes(parts, picked) {
  const hide = new Set(parts.low.flat(2));
  for (const table of [parts.full, parts.outline ?? []]) table.forEach((variants, i) => variants.forEach((list, j) => j !== (picked[i] ?? -1) && list.forEach((m) => hide.add(m))));
  return hide;
}

/**
 * How far apart (game units, front to back) two parts must be for a line between them, the shortest line kept (cells),
 * and how closely lines follow the cells (round 1032).
 */
export const LINE_GAP = 0.6;
const LINE_MIN = 10;
const LINE_TOL = 0.8;

/** A frame's outline loops (as frameShapes). */
export function frameOutline(model, tracks, f, hide, scale, hang) {
  return frameShapes(model, tracks, f, hide, scale, hang).loops;
}

/**
 * A frame as drawn: `loops`, its outline (holes too), and `lines` (round 1032, Matthew: "make the outlines of every
 * visual in each game more distinct to be accurate to the game's animations"), the inner lines where one part is in
 * front of another (an arm across the body, the near leg over the far one). Seen as the game's camera sees a
 * character facing right: the game turns a fighter a quarter turn about the vertical (facing * pi/2) so the model's
 * Z points right and its X away from the camera (which looks along -Z from in front of the stage); the nearest part
 * of a cell is the one with the smallest X. Both in stored quarter units, x across and y down from the floor.
 */
/**
 * How the root joint (TransN, joint 1) moves the drawn pose. The trainers keep its rise and fall (they move the figure
 * across themselves). The replay player sets `ROOT.still` (round 1086): the game takes the root's whole translation out of
 * the model every frame and into the fighter's position (decomp ftanim.c: HSD_JObjSetTranslate(TransN, 0), kept as
 * transNPos), which a replay already records, so on the ledge, for one, drawing it too hung the body 15 units too low.
 */
export const ROOT = { still: false };

export function frameShapes(model, tracks, f, hide, scale, hang, swordJoint = -1, tolerance = 1.1, lineTolerance = LINE_TOL, lineGap = LINE_GAP, far = false) {
  const world = worldMatrices(model.joints, (j) => {
    const t = tracks.joints[j];
    if (hang.has(j)) return { hang: hang.get(j) };
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    const pos = [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])];
    if (j === 1) pos[2] = jt.pos[2]; // no travel across: the trainer moves the figure itself
    if (j === 1 && ROOT.still) pos.fill(0);
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos, scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
  const pts = model.tris.filter((t) => !hide.has(t.dobj)).map((t) => t.map((vx) => place(vx, model.joints, world).map((c) => c * scale)));
  const flat = pts.flat();
  const minX = Math.floor(Math.min(...flat.map((p) => p[2])) * CELLS) - 2;
  const maxX = Math.ceil(Math.max(...flat.map((p) => p[2])) * CELLS) + 2;
  const minY = Math.floor(Math.min(...flat.map((p) => p[1])) * CELLS) - 2;
  const maxY = Math.ceil(Math.max(...flat.map((p) => p[1])) * CELLS) + 2;
  const w = maxX - minX;
  const h = maxY - minY;
  const depth = fillDepth(w, h, pts.map((t) => t.map((p) => [p[2] * CELLS - minX, maxY - p[1] * CELLS, far ? -p[0] : p[0]])));
  const grid = depth.map((d) => (d === Infinity ? 0 : 1));
  // Back to units (y up), then to stored quarter units: x across, y down from the floor (for the canvas).
  const stored = (run) => run.flatMap(([gx, gy]) => [Math.round(((gx + minX) / CELLS) * STORE), Math.round(((gy - maxY) / CELLS) * STORE)]);
  const loops = trace(grid, w, h)
    .map((loop) => simplify(loop, tolerance))
    .filter((loop) => loop.length >= 3 && Math.abs(area(loop)) >= 6)
    .map(stored);
  const lines = innerLines(depth, w, h, lineGap, LINE_MIN).map((run) => stored(simplifyOpen(run, lineTolerance))).filter((run) => run.length >= 4);
  // The sword (round 1032): where its joint is and which way its blade runs (the joint's own x axis, as the game's
  // trail reads it, ftafterimage.c), in stored units seen from the side, the direction scaled to a game unit.
  let sword = null;
  if (swordJoint >= 0) {
    const at = apply(world[swordJoint], [0, 0, 0]);
    const along = apply(world[swordJoint], [1, 0, 0]);
    const r2 = (v) => Math.round(v * 100) / 100;
    // [x, y, depth, dx, dy, ddepth]: depth too, since the game curves the trail by turning the blade in 3D (round 1033).
    sword = [Math.round(at[2] * scale * STORE), Math.round(-at[1] * scale * STORE), Math.round(at[0] * scale * STORE), r2((along[2] - at[2]) * scale * STORE), r2(-(along[1] - at[1]) * scale * STORE), r2((along[0] - at[0]) * scale * STORE)];
  }
  return { loops, lines, sword };
}

/**
 * The sword trail (round 1032, from the game: ftafterimage.c, and Marth's attributes, PlMs.dat special attributes
 * +0x78): which joint, where along the blade the ribbon runs, how it narrows on older frames, its colours (blade side,
 * tip side) and how see-through. Null for a character without a sword of their own.
 */
export function swordTrail(pl, who) {
  if (who !== "marth") return null;
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const a = pl.u32(root + 4) + 0x78;
  const b = (o) => pl.data[a + o];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { joint: pl.u32(a + 0x14), from: r3(pl.f32(a + 0x18)), to: r3(pl.f32(a + 0x1c)), oldFrom: r3(pl.f32(a)), oldTo: r3(pl.f32(a + 4)), alpha: [b(8), b(9)], inner: [b(0xa), b(0xb), b(0xc)], outer: [b(0xe), b(0xf), b(0x10)] };
}

/**
 * The frames (1 = the first) a state's sword trail records on: from a "C4" command switching it on (on frame N) until
 * one switching it off, as the game records it each frame while it's on (a held item's sword is left out).
 */
export function trailFrames(events, frames) {
  const on = new Set();
  let since = null;
  for (let f = 1; f <= frames; f++) {
    for (const e of events) if (e.what === "trail" && !e.item && Math.max(1, e.frame) === f) since = e.on >= 0 ? f : null;
    if (since !== null) on.add(f);
  }
  return on;
}

/** A loop as [x0, y0, dx1, dy1, ...]: smaller numbers to store. */
export const deltas = (flat) => flat.map((v, i) => (i < 2 ? v : v - flat[i - 2]));

