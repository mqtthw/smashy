// Pictures of the six legal stages as the game draws them (round 1044, Matthew OK'd rendering stages from his disc on
// 2026-11-28: "work harder to make the replay player, character select, and games look more accurate to the game").
// Each stage's parts (the map_head's ground objects: the stage itself, its background) are read from Gr??.dat, put
// in place by their own animation at its first frame, and drawn with their textures and colours through one camera
// looking down the Z axis: a point on the fighters' plane (z = 0) lands exactly where the game puts it, so the picture
// lines up with the stage shapes the games already use (stageShapes.data.ts), and things further back get smaller,
// as they do in the game. One WebP a stage in public/outlines/melee/stages/ (kept out of the public copy, like the
// characters), and src/lib/stageArt.data.ts says where each picture sits in game units.
//
//   npx tsx tools/melee-disc/build-stages.mjs "<path to the Melee v1.02 disc image>"
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { openDisc } from "./disc.mjs";
import { pathToPositions } from "./spline.mjs";
import { animJointTracks, aobjTracks, valueAt } from "./figatree.mjs";
import { place, readModelAt, worldMatrices } from "./model.mjs";
import { placeNormal } from "./paint.mjs";
import { applyTev, decodeTexture, intensityAlpha, intensityPixels, readMaterials, sample, textureCoord } from "./texture.mjs";

const OUT = "public/outlines/melee/stages";
/** Pixels a game unit on the fighters' plane: sharp at the size the replay player shows a stage on a laptop. */
const PPU = 4;
/** tan of the game camera's fixed downward look (grGroundParam +0x14: -10 degrees on all six stages; round 1101). */
export const PITCH_TAN = Math.tan((10 * Math.PI) / 180);
/**
 * Each stage: its file, which ground objects to draw (by number; the others are effects, placeholders filled in by
 * other files, or pieces the game shows only now and then), and the area to draw (game units, a little past the blast
 * lines). `eye` is the camera's distance from the fighters' plane: how much smaller the background gets.
 */
const STAGES = {
  fd: { file: "GrNLa.dat", parts: [3, 4, 5, 6, 7, 8, 9], box: [-250, 250, -145, 195], eye: 600 },
  battlefield: { file: "GrNBa.dat", parts: [1, 3, 4, 5, 6], box: [-230, 230, -115, 205], eye: 600 },
  // Round 1114: part 2 is Randall (grstory.c grStory_801E3370: the decomp's comments have it the other way round),
  // riding a path round the stage every 1,200 frames: drawn live only (a still picture would freeze him in one place),
  // its animation 9 frames behind the replay's frame count (fitted on Matthew's replays, 22 frames standing on him).
  yoshis: { file: "GrSt.dat", parts: [1, 3], liveParts: [1, 2, 3], liveStart: 9, box: [-180, 180, -95, 175], eye: 600 },
  // Fountain's side platforms move (round 1051): they're left out of the picture and drawn on their own at the heights
  // the replay records (part 2's joints 2 and 3, at x -47 and 47, their top at 0 here).
  fountain: { file: "GrIz.dat", parts: [1, 2, 3], box: [-205, 205, -150, 210], eye: 600, movers: { fodLeft: [2, 2, [-68, -26, -4, 2]], fodRight: [2, 3, [26, 68, -4, 2]] }, fill: "black" },
  dreamland: { file: "GrOp.dat", parts: [3, 4, 5, 7], box: [-260, 260, -130, 255], eye: 600 },
  // Round 1120: live, part 5 (the normal terrain) is its own file, so it can squash and sink as the forms come and go.
  // `screens` (round 1125): the big screen's pictures, eight joints of part 1 in one place (gr/grpstadium.c
  // grStadium_801D2528 and the display update show one, hiding the rest). `base` is the everyday screen (bit 0x40,
  // joint 2); `forms` the next form's picture by its kind (3 fire, 4 grass, 5 normal, 6 rock, 9 water).
  stadium: {
    file: "GrPs.dat",
    parts: [1, 2, 5],
    liveParts: [1, 2],
    box: [-235, 235, -115, 185],
    eye: 600,
    // `logo` (round 1126, Matthew's ask): Smashy's logo on the everyday screen, in place of the game's live camera view.
    screens: { part: 1, base: 2, joints: [2, 3, 4, 5, 6, 7, 8, 9], forms: { 3: 3, 4: 4, 5: 6, 6: 7, 9: 9 }, logo: "assets/logo/wordmark-gg.png" },
  },
  // Pokémon Stadium's forms (round 1121; grpstadium.c, each a part of its own file at the stage's origin): drawn live
  // only, over the stadium, by the replay's transformation events. Rock's cart rolls in once and holds (`hold`).
  stadiumNormal: { file: "GrPs.dat", parts: [5], box: [-235, 235, -115, 185], eye: 600, liveOnly: true },
  // `over` (round 1124): also a still picture, the form drawn over that stage's live parts, for when live stages are off.
  stadiumFire: { file: "GrPs1.dat", parts: [3], box: [-235, 235, -115, 185], eye: 600, liveOnly: true, over: "stadium" },
  stadiumGrass: { file: "GrPs2.dat", parts: [4], box: [-235, 235, -115, 185], eye: 600, liveOnly: true, over: "stadium" },
  // The windmill turns in code, not by animation (grStadium_801D1B48, Ground_801C3FA4: the joint 7 steps depth first
  // from the part root under the stage scale joint, the windmill hub, turns -0.5 degrees about Z a frame): `spin`
  // [part, joint, radians a frame].
  stadiumWater: { file: "GrPs3.dat", parts: [9, 7, 8], box: [-235, 235, -115, 185], eye: 600, liveOnly: true, over: "stadium", spin: [[9, 7, (-0.5 * Math.PI) / 180]] },
  stadiumRock: { file: "GrPs4.dat", parts: [6], box: [-235, 235, -115, 185], eye: 600, liveOnly: true, over: "stadium", hold: true },
};

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A stage mesh's colour at a point: material colour, vertex colour and textures (reflections from the normal). */
function stageSurface(mat, uv, n) {
  let c = [mat.diffuse[0] * 255, mat.diffuse[1] * 255, mat.diffuse[2] * 255];
  let alpha = 255 * (Number.isFinite(mat.alpha) ? Math.max(0, Math.min(1, mat.alpha)) : 1);
  for (const t of mat.textures) {
    // Specular, extra and shadow maps change the light, not the colour: left out.
    if (!(t.lightmap & 0x10) && t.lightmap & 0x1e0) continue;
    let st = null;
    if (t.coord === 0) st = uv[t.set];
    else if (t.coord === 1 && n) st = [0.5 + n[0] * 0.5, 0.5 - n[1] * 0.5]; // a reflection, as a sphere map
    if (!st) continue;
    // The texture's own colour stage (tobj.c MakeColorGenTExp), as effects have had since round 1095: round 1099.
    const s = applyTev(t.tev, sample(t, ...textureCoord(t, st[0], st[1] ?? 0)));
    // Colour (tobj.h TEX_COLORMAP_*): 1 alpha mask, 2 RGB mask, 3 blend, 4 modulate, 5 replace, 7 add, 8 subtract;
    // 0 and 6 leave it.
    const mix = (k) => [c[0] + (s[0] - c[0]) * k[0], c[1] + (s[1] - c[1]) * k[1], c[2] + (s[2] - c[2]) * k[2]];
    if (t.op === 5) c = [s[0], s[1], s[2]];
    else if (t.op === 4) c = [(c[0] * s[0]) / 255, (c[1] * s[1]) / 255, (c[2] * s[2]) / 255];
    else if (t.op === 3) c = mix([t.blend, t.blend, t.blend]);
    else if (t.op === 1) c = mix([s[3] / 255, s[3] / 255, s[3] / 255]);
    else if (t.op === 2) c = mix([s[0] / 255, s[1] / 255, s[2] / 255]);
    else if (t.op === 7) c = [Math.min(255, c[0] + s[0]), Math.min(255, c[1] + s[1]), Math.min(255, c[2] + s[2])];
    else if (t.op === 8) c = [Math.max(0, c[0] - s[0]), Math.max(0, c[1] - s[1]), Math.max(0, c[2] - s[2])];
    // Alpha (TEX_ALPHAMAP_*): 1 alpha mask, 2 blend, 3 modulate, 4 replace, 6 add, 7 subtract; 0 and 5 leave it.
    if (t.alphaOp === 4) alpha = s[3];
    else if (t.alphaOp === 3 || t.alphaOp === 1) alpha = (alpha * s[3]) / 255;
    else if (t.alphaOp === 2) alpha = alpha + (s[3] - alpha) * t.blend;
    else if (t.alphaOp === 6) alpha = Math.min(255, alpha + s[3]);
    else if (t.alphaOp === 7) alpha = Math.max(0, alpha - s[3]);
  }
  return [c[0], c[1], c[2], alpha];
}

/** Sets materials `mats` (one per mesh of `model`) as their animations have them on frame `frame`. */
function applyMatAnims(d, model, mats, root, frame) {
  // The MatAnimJoints in the joints' order: a joint, its children, its next sibling.
  const perJoint = [];
  const walk = (p) => {
    for (; p; p = d.u32(p + 4)) {
      perJoint.push(d.u32(p + 8));
      if (d.u32(p)) walk(d.u32(p));
    }
  };
  walk(root);
  const seen = new Map();
  model.dobjs.forEach((o, di) => {
    const n = seen.get(o.joint) ?? 0;
    seen.set(o.joint, n + 1);
    let ma = perJoint[o.joint] ?? 0;
    for (let k = 0; ma && k < n; k++) ma = d.u32(ma);
    if (!ma) return;
    const mat = mats[di];
    mat.anim = ma; // for the live drawing (round 1060), which plays it
    const tr = aobjTracks(d, d.u32(ma + 4));
    const v = (type) => (tr[type] ? valueAt(tr[type], frame) : null);
    // Colours are kept 0-1 here; a track may give them 0-1 or 0-255.
    const unit = (x) => (x > 1.5 ? x / 255 : x);
    if (v(4) !== null || v(5) !== null || v(6) !== null) mat.diffuse = [unit(v(4) ?? mat.diffuse[0] * 255), unit(v(5) ?? mat.diffuse[1] * 255), unit(v(6) ?? mat.diffuse[2] * 255)];
    if (v(10) !== null) mat.alpha = unit(v(10));
    for (let ta = d.u32(ma + 8); ta; ta = d.u32(ta)) {
      const id = d.u32(ta + 4);
      const tt = aobjTracks(d, d.u32(ta + 8));
      const tex = mat.textures.find((t) => t.id === id);
      if (!tex) continue;
      if (tt[1]) {
        const i = Math.round(valueAt(tt[1], frame));
        const desc = d.u32(d.u32(ta + 12) + i * 4);
        const nt = d.data.readUInt16BE(ta + 22);
        const tl = tt[10] ? Math.round(valueAt(tt[10], frame)) : i;
        const tlut = nt ? d.u32(d.u32(ta + 16) + Math.max(0, Math.min(nt - 1, tl)) * 4) : 0;
        if (desc) {
          const w = d.data.readUInt16BE(desc + 4);
          const h = d.data.readUInt16BE(desc + 6);
          try {
            tex.rgba = intensityPixels(d.u32(desc + 8), decodeTexture(d.data, d.u32(desc), w, h, d.u32(desc + 8), tlut ? { off: d.u32(tlut), format: d.u32(tlut + 4) } : null));
            tex.w = w;
            tex.h = h;
          } catch {
            /* a picture format the reader doesn't know: keep the first */
          }
        }
      }
      if (tt[2]) tex.translate = [valueAt(tt[2], frame), tex.translate[1]];
      if (tt[3]) tex.translate = [tex.translate[0], valueAt(tt[3], frame)];
      // Round 1098 (tobj.h HSD_A_T_*, tobj.c TObjUpdateFunc): 4/5 the scale, 9 the blend (Jigglypuff's Sing notes fade
      // in by it), 12-23 the texture colour stage's konst, tev0 and tev1 (0-1, kept 0-255 as the stage reads them).
      if (tt[4]) tex.scale = [valueAt(tt[4], frame), tex.scale[1]];
      if (tt[5]) tex.scale = [tex.scale[0], valueAt(tt[5], frame)];
      if (tt[9]) tex.blend = valueAt(tt[9], frame);
      if (tex.tev && [...Array(12).keys()].some((k) => tt[12 + k])) {
        const tev = { ...tex.tev, konst: [...tex.tev.konst], tev0: [...tex.tev.tev0], tev1: [...tex.tev.tev1] };
        for (let k = 0; k < 12; k++) {
          if (!tt[12 + k]) continue;
          const v = Math.round(255 * Math.max(0, Math.min(1, valueAt(tt[12 + k], frame))));
          [tev.konst, tev.tev0, tev.tev1][Math.floor(k / 4)][k % 4] = v;
        }
        tex.tev = tev;
      }
    }
  });
}

/**
 * The stage's own scale (round 1119): gr/ground.c puts each part's joint tree under a joint scaled by grGroundParam's
 * first float (get_jobj_inline, HSD_JObjAddNext makes it the parent): Battlefield 0.8, Fountain 0.75, Yoshi's Story 0.7,
 * the others 1. The collision lines and the fighters' positions are already in those units; the models aren't.
 */
export function stageScale(d) {
  const r = d.roots.grGroundParam;
  return r ? d.f32(r) : 1;
}
/** Triangles scaled about the origin (the stage's scale joint), for the pictures. */
function scaledTris(tris, k) {
  return k === 1 ? tris : tris.map((t) => ({ ...t, p: t.p.map(([x, y, z]) => [x * k, y * k, z * k]) }));
}

/** Every triangle of the chosen parts, placed at their animations' first frame, with what's needed to colour them. */
function sceneTriangles(d, parts, movers = {}, only = null, off = []) {
  // Joints drawn on their own (movers), and joints left off (`off`, [part, joint]), left out here; or (`only`: [part,
  // joint]) just that one.
  const skip = new Set([...Object.values(movers), ...off].map(([p, j]) => `${p}:${j}`));
  const head = d.roots.map_head;
  const list = d.u32(head + 8);
  const count = d.u32(head + 12);
  const out = [];
  for (const i of parts) {
    if (i >= count) continue;
    const g = list + i * 0x34;
    const joint = d.u32(g);
    if (!joint || joint === 0xffffffff) continue;
    const model = readModelAt(d, joint);
    const animList = d.u32(g + 4);
    // PATH tracks become positions along their splines (round 1119, spline.mjs: Randall).
    const tracks = animList && d.u32(animList) ? pathToPositions(d, d.u32(animList), animJointTracks(d, d.u32(animList))) : [];
    const world = worldMatrices(model.joints, (j) => {
      const t = tracks[j];
      if (!t) return null;
      const jt = model.joints[j];
      const v = (type, def) => (t[type] ? valueAt(t[type], 0) : def);
      return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
    });
    // Hidden joints (and everything under them) aren't drawn (jobj.h JOBJ_HIDDEN).
    const hidden = new Set();
    for (const j of model.joints) if (j.flags & 0x10 || (j.parent >= 0 && hidden.has(j.parent))) hidden.add(j.index);
    const mats = intensityAlpha(readMaterials(d, model.dobjs));
    // The parts' material animations at their first frame (round 1048): colours, see-through, and which picture a
    // texture shows (Battlefield's sky gets its colour this way). gobj +8: a list of HSD_MatAnimJoint trees shaped like
    // the joints (aobj.h: child, next, the first MatAnim), each joint's MatAnims (next, AObjDesc, TexAnim, -) in the
    // order of its meshes; a TexAnim (next, texture slot, AObjDesc, pictures, palettes, counts).
    const matList = d.u32(g + 8);
    if (matList && d.u32(matList)) applyMatAnims(d, model, mats, d.u32(matList), 0);
    for (const t of model.tris) {
      const jt = model.dobjs[t.dobj].joint;
      if (hidden.has(jt)) continue;
      if (only ? only[0] !== i || only[1] !== jt : skip.has(`${i}:${jt}`)) continue;
      const p = t.map((v) => place(v, model.joints, world));
      if (!p.every((q) => q.every(Number.isFinite))) continue;
      // How it's drawn: the material's pixel settings (mobj.h HSD_PEDesc: flags, ref0, ref1, dst alpha, type, source
      // factor, destination factor; GX: type 1 blend, factors 1 one, 4 source alpha, 5 one minus source alpha). Added
      // on top (a glow: destination factor one), blended over what's behind, or solid.
      const mobj = d.u32(model.dobjs[t.dobj].ptr + 8);
      const xlu = mobj ? (d.u32(mobj + 4) & (1 << 30)) !== 0 : false;
      const pe = mobj ? d.u32(mobj + 0x14) : 0;
      const add = pe ? d.data[pe + 4] === 1 && d.data[pe + 6] === 1 : false;
      // part, model and tracks: for the live drawing (round 1065), which moves the animated joints itself.
      out.push({ t, p, n: t.map((v) => placeNormal(v, model.joints, world)), mat: mats[t.dobj], xlu: xlu || add, add, srcOne: pe ? d.data[pe + 5] === 1 : false, part: i, model, tracks, peFlags: pe ? d.data[pe] : null });
    }
  }
  return out;
}

/** The scene drawn into the stage's box: opaque surfaces nearest-first, then see-through ones blended back to front. */
export function render(tris, box, eye, fillEdges = true) {
  const [x0, x1, y0, y1] = box;
  const k = PPU * 2; // drawn at twice the size, then halved
  const W = Math.round((x1 - x0) * k);
  const H = Math.round((y1 - y0) * k);
  // Looking down -Z from z = eye, aimed at the box's middle: a point at depth z shrinks toward it by eye / (eye - z).
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  // The game's camera looks down (cm/camera.c: every legal stage's grGroundParam pan, -10 degrees, round 1101): from
  // above, what's further back shows higher, by its depth times tan(10°); the fighters' plane (z = 0) stays put.
  const lift = Number(process.env.STAGE_PITCH ?? PITCH_TAN);
  const project = ([x, y0_, z]) => {
    const y = y0_ - z * lift;
    const s = eye / Math.max(1, eye - z);
    return [(cx + (x - cx) * s - x0) * k, (y1 - (cy + (y - cy) * s)) * k, z];
  };
  const depth = new Float32Array(W * H).fill(-Infinity);
  const img = new Float32Array(W * H * 4);
  const draw = (tri, blend) => {
    const pts = tri.p.map(project);
    if (pts.some((q) => q[2] >= eye - 1)) return; // behind the camera
    const [a, b, c] = pts;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const ys = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const ye = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const xs = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const xe = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const { t, n, mat } = tri;
    for (let y = ys; y <= ye; y++) {
      for (let x = xs; x <= xe; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.005 || w1 < -0.005 || w2 < -0.005) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const i = y * W + x;
        if (z <= depth[i]) continue;
        const uv = [];
        for (let s = 0; s < 8; s++) {
          const [ua, ub, uc] = [t[0].uv[s], t[1].uv[s], t[2].uv[s]];
          if (ua && ub && uc) uv[s] = [ua[0] * w0 + ub[0] * w1 + uc[0] * w2, (ua[1] ?? 0) * w0 + (ub[1] ?? 0) * w1 + (uc[1] ?? 0) * w2];
        }
        const nn = n[0] && n[1] && n[2] ? norm([n[0][0] * w0 + n[1][0] * w1 + n[2][0] * w2, n[0][1] * w0 + n[1][1] * w1 + n[2][1] * w2, n[0][2] * w0 + n[1][2] * w1 + n[2][2] * w2]) : null;
        const col = stageSurface(mat, uv, nn);
        if (t[0].clr && t[1].clr && t[2].clr) {
          for (let ch = 0; ch < 3; ch++) col[ch] = (col[ch] * (t[0].clr[ch] * w0 + t[1].clr[ch] * w1 + t[2].clr[ch] * w2)) / 255;
          col[3] = (col[3] * (t[0].clr[3] * w0 + t[1].clr[3] * w1 + t[2].clr[3] * w2)) / 255;
        }
        const al = Math.max(0, Math.min(1, col[3] / 255));
        if (!blend) {
          if (al < 0.5) continue; // cut-out edges (leaves, fences)
          depth[i] = z;
          img[i * 4] = col[0];
          img[i * 4 + 1] = col[1];
          img[i * 4 + 2] = col[2];
          img[i * 4 + 3] = 1;
        } else if (tri.add) {
          // Light added on top of what's behind.
          const k2 = tri.srcOne ? 1 : al;
          img[i * 4] = Math.min(255, img[i * 4] + col[0] * k2);
          img[i * 4 + 1] = Math.min(255, img[i * 4 + 1] + col[1] * k2);
          img[i * 4 + 2] = Math.min(255, img[i * 4 + 2] + col[2] * k2);
          img[i * 4 + 3] = Math.min(1, img[i * 4 + 3] + al * Math.max(col[0], col[1], col[2]) / 255);
        } else if (al > 0.01) {
          // Blended over what's behind, without hiding what comes later behind it.
          img[i * 4] = img[i * 4] * (1 - al) + col[0] * al;
          img[i * 4 + 1] = img[i * 4 + 1] * (1 - al) + col[1] * al;
          img[i * 4 + 2] = img[i * 4 + 2] * (1 - al) + col[2] * al;
          img[i * 4 + 3] = img[i * 4 + 3] + (1 - img[i * 4 + 3]) * al;
        }
      }
    }
  };
  const solid = tris.filter((x) => !x.xlu);
  const glass = tris.filter((x) => x.xlu).sort((a, b) => Math.min(...a.p.map((q) => q[2])) - Math.min(...b.p.map((q) => q[2])));
  for (const tri of solid) draw(tri, false);
  for (const tri of glass) draw(tri, true);
  // Halve: each final pixel the average of four.
  const w = W / 2;
  const h = H / 2;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let [r, g, bl, al] = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * W + x * 2 + dx) * 4;
        const a = img[i + 3];
        r += img[i] * a;
        g += img[i + 1] * a;
        bl += img[i + 2] * a;
        al += a;
      }
      const o = (y * w + x) * 4;
      if (al > 0) {
        rgba[o] = Math.min(255, r / al);
        rgba[o + 1] = Math.min(255, g / al);
        rgba[o + 2] = Math.min(255, bl / al);
        rgba[o + 3] = Math.min(255, (al / 4) * 255);
      }
    }
  }
  if (!fillEdges) return { w, h, rgba, sky: ["#000000", "#000000"] };
  // Round 1101: where nothing is drawn the game shows its background colour, the stage fog's (gr/ground.c
  // Ground_801C1E94), black on every legal stage. Fountain of Dreams' sky is meant to be that black (its stars are
  // particles): smearing its edges made tall coloured bars.
  if (fillEdges === "black") {
    for (let o = 0; o < rgba.length; o += 4) {
      const a = rgba[o + 3] / 255;
      for (let c = 0; c < 3; c++) rgba[o + c] = Math.round(rgba[o + c] * a);
      rgba[o + 3] = 255;
    }
    return { w, h, rgba, sky: ["#000000", "#000000"] };
  }
  // Where the background stops short of the picture's edge (Dream Land's sky), its edge colour carries on to the edge:
  // each column's first and last solid pixel upward and downward, then each row's sideways.
  const filled = (o) => rgba[o + 3] > 200;
  const copy = (from, to) => {
    rgba[to] = rgba[from];
    rgba[to + 1] = rgba[from + 1];
    rgba[to + 2] = rgba[from + 2];
    rgba[to + 3] = 255;
  };
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h && !filled((y * w + x) * 4)) y++;
    if (y < h) for (let k = 0; k < y; k++) copy((y * w + x) * 4, (k * w + x) * 4);
    y = h - 1;
    while (y >= 0 && !filled((y * w + x) * 4)) y--;
    if (y >= 0) for (let k = h - 1; k > y; k--) copy((y * w + x) * 4, (k * w + x) * 4);
  }
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w && !filled((y * w + x) * 4)) x++;
    if (x < w) for (let k = 0; k < x; k++) copy((y * w + x) * 4, (y * w + k) * 4);
    x = w - 1;
    while (x >= 0 && !filled((y * w + x) * 4)) x--;
    if (x >= 0) for (let k = w - 1; k > x; k--) copy((y * w + x) * 4, (y * w + k) * 4);
  }
  // The colours along its top and bottom edges, for filling past the picture when the camera goes there.
  const edge = (y) => {
    const sum = [0, 0, 0];
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) sum[c] += rgba[(y * w + x) * 4 + c];
    return "#" + sum.map((v) => Math.round(v / w).toString(16).padStart(2, "0")).join("");
  };
  return { w, h, rgba, sky: [edge(0), edge(h - 1)] };
}

// The builder's pieces, for tools/melee-disc/build-live-stages.mjs (round 1060): it draws the same scenes live.
/**
 * Smashy's logo on the everyday screen (round 1126, Matthew's ask; not from the disc). The screen is a 110 x 70 square
 * whose picture is the game's live camera view (its 124 x 80 texture, mapped corner to corner); here it's the
 * SMASHY.gg wordmark on a dark screen. Shown as the game shows a picture there (grStadium_801D21E4: a flat colour,
 * yakumono_param's 150, 180, 180, instead of lighting).
 */
async function screenLogo(tris, s) {
  const sc = s?.screens;
  if (!sc?.logo) return tris;
  const [W, H] = [248, 160];
  const logo = await sharp(sc.logo).resize({ width: Math.round(W * 0.86), height: Math.round(H * 0.6), fit: "inside" }).png().toBuffer();
  const rgba = await sharp({ create: { width: W, height: H, channels: 4, background: "#0a0c12" } }).composite([{ input: logo, gravity: "centre" }]).raw().toBuffer();
  let mat = null;
  return tris.map((t) => {
    if (t.part !== sc.part || t.model.dobjs[t.t.dobj].joint !== sc.base) return t;
    mat ??= { ...t.mat, mode: (t.mat.mode & ~2) | 1, diffuse: [150 / 255, 180 / 255, 180 / 255], anim: undefined, textures: [{ ...t.mat.textures[0], w: W, h: H, rgba: new Uint8Array(rgba) }] };
    return { ...t, mat };
  });
}

/** The big screen's pictures other than the everyday one (round 1125), left out of the still pictures. */
function screensOff(s) {
  return s?.screens ? s.screens.joints.filter((j) => j !== s.screens.base).map((j) => [s.screens.part, j]) : [];
}

export { STAGES, applyMatAnims, sceneTriangles, screenLogo, stageSurface };

// Run directly (not imported): build the pictures.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();

async function main() {
  const iso = process.argv[2];
  if (!iso) throw new Error("Give the path to the Melee v1.02 disc image.");
  const only = process.argv[3]?.split(",");
  const disc = openDisc(iso);
  mkdirSync(OUT, { recursive: true });
  const meta = {};
  for (const [key, s] of Object.entries(STAGES)) {
    if (s.liveOnly && !s.over) continue;
    if (only && !only.includes(key)) continue;
    const d = disc.dat(s.file);
    // A form over its stage (round 1124): the stage's own live parts and the form's, in the stage's scale.
    const base = s.over ? disc.dat(STAGES[s.over].file) : d;
    const tris = s.over
      ? scaledTris([...(await screenLogo(sceneTriangles(base, STAGES[s.over].liveParts, {}, null, screensOff(STAGES[s.over])), STAGES[s.over])), ...sceneTriangles(d, s.parts)], stageScale(base))
      : scaledTris(await screenLogo(sceneTriangles(d, s.parts, s.movers, null, screensOff(s)), s), stageScale(d));
    const { w, h, rgba, sky } = render(tris, s.box, s.eye, s.fill ?? true);
    // The moving pieces, each a small picture of its own in the same camera.
    const movers = {};
    for (const [name, [part, joint, box]] of Object.entries(s.movers ?? {})) {
      const pic = render(scaledTris(sceneTriangles(d, s.parts, {}, [part, joint]), stageScale(d)), box, s.eye, false);
      await sharp(pic.rgba, { raw: { width: pic.w, height: pic.h, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(`${OUT}/${key}-${name}.webp`);
      movers[name] = { url: `/outlines/melee/stages/${key}-${name}.webp`, left: box[0], right: box[1], bottom: box[2], top: box[3] };
    }
    await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${OUT}/${key}.webp`);
    // A form's still is listed under its stage (round 1124), by the form's live key.
    if (s.over) {
      meta[s.over].forms = { ...meta[s.over].forms, [key]: `/outlines/melee/stages/${key}.webp` };
      console.log(key, tris.length, "triangles", `${w}x${h}`);
      continue;
    }
    meta[key] = { url: `/outlines/melee/stages/${key}.webp`, left: s.box[0], right: s.box[1], bottom: s.box[2], top: s.box[3], w, h, sky, scale: +stageScale(base).toFixed(4), ...(Object.keys(movers).length ? { movers } : {}) };
    console.log(key, tris.length, "triangles", `${w}x${h}`);
  }
  if (!only) {
    writeFileSync(
      "src/lib/stageArt.data.ts",
      `// MADE BY tools/melee-disc/build-stages.mjs: don't edit by hand. Each legal stage as the game draws it (round 1044):
// a picture in public/outlines/melee/stages/ (not in the public copy) covering the game units left..right, bottom..top,
// lined up with the fighters' plane; sky: the colours along its top and bottom, for past its edges.
export type StageArt = { url: string; left: number; right: number; bottom: number; top: number; w: number; h: number; sky: [string, string]; scale?: number; movers?: Record<string, StageMover>; forms?: Record<string, string> };
/** A moving piece drawn on its own (round 1051: Fountain's side platforms), its picture covering left..right, bottom..top at rest. */
export type StageMover = { url: string; left: number; right: number; bottom: number; top: number };
export const STAGE_ART: Record<string, StageArt> = ${JSON.stringify(meta, null, 2)};
`,
    );
  }
}
