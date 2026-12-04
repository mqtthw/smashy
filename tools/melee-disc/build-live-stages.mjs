// Stages drawn live in the replay player (round 1060, Matthew 2026-11-28: "Start moving, with a switch"; the plan is
// docs/live-stages-plan.md). The still pictures (build-stages.mjs) can't show what moves: Battlefield's sky slides and
// changes picture over a 400-frame loop. This writes each live stage's meshes and materials, with the material
// animations sampled for every frame of their loop, for src/lib/liveStage.ts to draw with WebGL through the same camera
// and the same colour rules as the pictures (build-stages.mjs stageSurface). Joint animations (Battlefield's light
// shards turning once a minute) aren't played yet: the parts sit where they are on frame 0, as in the picture.
//
// Files go to public/outlines/melee/stages/live/ (made from the disc, so kept out of the public copy with the rest of
// public/outlines): <stage>.json (materials, pictures, draws), <stage>.bin (the vertices, gzipped), <stage>-N.webp.
//
//   npx tsx tools/melee-disc/build-live-stages.mjs "<path to the Melee v1.02 disc image>" [stage keys...]
import { mkdirSync, writeFileSync } from "node:fs";
import zlib from "node:zlib";
import sharp from "sharp";
import { STAGES, sceneTriangles, screenLogo, stageScale } from "./build-stages.mjs";
import { openDisc } from "./disc.mjs";
import { aobjTracks, valueAt } from "./figatree.mjs";
import { decodeTexture, intensityPixels } from "./texture.mjs";

// A texture's own colour stage (tobj.h HSD_TObjTevDesc, tobj.c MakeColorGenTExp; round 1099) for the drawer: its
// inputs as the shader numbers them (0 zero, 1 one, 2 half, 3 texture colour, 4 texture alpha, 5 konst colour, 6-9
// konst r/g/b/a, 10 tev0 colour, 11 tev0 alpha, 12 tev1 colour, 13 tev1 alpha), and its constant colours.
const TEV_C = { 15: 0, 12: 1, 13: 2, 8: 3, 9: 4, 0x80: 5, 0x81: 6, 0x82: 7, 0x83: 8, 0x84: 9, 0x85: 10, 0x86: 11, 0x87: 12, 0x88: 13 };
const TEV_A = { 7: 0, 4: 4, 0x40: 6, 0x41: 7, 0x42: 8, 0x43: 9, 0x44: 11, 0x45: 13 };
function tevOf(tev) {
  if (!tev || !(tev.active >>> 30)) return undefined;
  return { on: tev.active >>> 30, c: tev.color.map((x) => TEV_C[x] ?? 0), a: tev.alpha.map((x) => TEV_A[x] ?? 0), k: tev.konst, t0: tev.tev0, t1: tev.tev1 };
}

const OUT = "public/outlines/melee/stages/live";
// Yoshi's Story isn't here: nothing on it moves by material animation (its clouds move by joint animation, not played
// yet), so the picture shows all there is.
const LIVE = ["battlefield", "fd", "yoshis", "fountain", "dreamland", "stadium", "stadiumNormal", "stadiumFire", "stadiumGrass", "stadiumWater", "stadiumRock"];

const [iso, ...only] = process.argv.slice(2);
if (!iso) throw new Error("Give the path to the Melee v1.02 disc image.");
const disc = openDisc(iso);
mkdirSync(OUT, { recursive: true });

for (const key of LIVE) {
  if (only.length && !only.includes(key)) continue;
  const s = STAGES[key];
  const d = disc.dat(s.file);
  // Smashy's logo on Pokémon Stadium's everyday screen (round 1126).
  const tris = await screenLogo(sceneTriangles(d, s.liveParts ?? s.parts, s.movers), s);

  // Joints that move (round 1065: Yoshi's Story's clouds, Battlefield's light shards): a joint whose own tracks change
  // value, and everything under it. Their vertices are kept in the joint's own space, numbered by a bone the drawing
  // moves each frame; the rest sit where they are on frame 0.
  const partInfo = new Map();
  for (const t of tris) if (!partInfo.has(t.part)) partInfo.set(t.part, { model: t.model, tracks: t.tracks });
  const MOVES = [1, 2, 3, 5, 6, 7, 8, 9, 10];
  const moving = new Map();
  for (const [part, { model, tracks }] of partInfo) {
    const own = new Set();
    tracks.forEach((tr, j) => {
      if (!tr) return;
      for (const [ty, ks] of Object.entries(tr)) if (MOVES.includes(+ty) && ks.length > 1 && ks.some((k) => Math.abs(k.value - ks[0].value) > 1e-4)) own.add(j);
    });
    // Joints the stage's code turns every frame (round 1123: Pokémon Stadium's windmill) move too.
    for (const [p, j] of s.spin ?? []) if (p === part) own.add(j);
    // The big screen's pictures (round 1125) move too: the drawing hides all but the one showing.
    if (s.screens?.part === part) for (const j of s.screens.joints) own.add(j);
    const mv = new Set();
    for (const jt of model.joints) if (own.has(jt.index) || (jt.parent >= 0 && mv.has(jt.parent))) mv.add(jt.index);
    if (mv.size) moving.set(part, mv);
  }
  const MAX_BONES = 48; // bone 0 is "doesn't move"; the shader holds 48
  const bones = [];
  const boneOf = (part, joint) => {
    if (!moving.get(part)?.has(joint)) return 0;
    const k = bones.findIndex(([p, j]) => p === part && j === joint);
    if (k >= 0) return k + 1;
    if (bones.length + 1 >= MAX_BONES) return 0;
    bones.push([part, joint]);
    return bones.length;
  };
  // A vertex on one joint alone (not blended), if that joint moves: its bone and its place in the joint's own space.
  const rigid = (t, v) => {
    const j = v.bind ? (v.bind.length === 1 ? v.bind[0][0] : null) : v.joint;
    if (j === null || j === undefined) return null;
    const b = boneOf(t.part, j);
    return b ? { b, pos: v.pos, nrm: v.nrm ?? [0, 0, 1] } : null;
  };

  // Pictures: each decoded texture once (by its pixels), numbered in order.
  const images = [];
  const byPixels = new Map();
  const imageOf = (w, h, rgba) => {
    const key2 = `${w}x${h}:${zlib.crc32 ? zlib.crc32(Buffer.from(rgba.buffer ?? rgba)) : Buffer.from(rgba.buffer ?? rgba).toString("base64").slice(0, 64)}`;
    if (byPixels.has(key2)) return byPixels.get(key2);
    images.push({ w, h, rgba: Buffer.from(rgba.buffer ?? rgba, rgba.byteOffset ?? 0, w * h * 4) });
    byPixels.set(key2, images.length - 1);
    return images.length - 1;
  };

  // Materials, in the order first met; each with its animation sampled over the loop.
  const materials = [];
  const matIndex = new Map();
  let loop = 1;
  const materialOf = (tri) => {
    const m = tri.mat;
    const k = matIndex.get(m);
    if (k !== undefined) return k;
    const out = {
      diffuse: m.diffuse.map((v) => +v.toFixed(4)),
      alpha: Number.isFinite(m.alpha) ? +Math.max(0, Math.min(1, m.alpha)).toFixed(4) : 1,
      xlu: !!tri.xlu,
      add: !!tri.add,
      srcOne: !!tri.srcOne,
      // Depth (round 1074, state.c HSD_StateSetZMode): the pixel settings' flags 0x10 test it, 0x20 write it; without
      // them, the usual (tested; written by solid meshes only).
      ...(tri.peFlags !== null && tri.peFlags !== undefined ? { zTest: !!(tri.peFlags & 0x10), zWrite: !!(tri.peFlags & 0x20) } : {}),
      textures: m.textures
        .filter((t) => !(!(t.lightmap & 0x10) && t.lightmap & 0x1e0))
        .map((t) => ({ id: t.id, img: imageOf(t.w, t.h, t.rgba), _src: t, ...(tevOf(t.tev) ? { tev: tevOf(t.tev) } : {}), coord: t.coord, set: t.set, op: t.op, alphaOp: t.alphaOp, blend: t.blend, scale: t.scale, translate: t.translate, repeat: t.repeat, wrap: t.wrap })),
    };
    if (m.anim) out.animPtr = m.anim;
    materials.push(out);
    matIndex.set(m, materials.length - 1);
    return materials.length - 1;
  };
  for (const t of tris) t.m = materialOf(t);

  // Each animated material's values on every frame of its loop (build-stages.mjs applyMatAnims, without drawing).
  for (const mat of materials) {
    const ma = mat.animPtr;
    delete mat.animPtr;
    if (!ma) continue;
    const aobj = d.u32(ma + 4);
    const tr = aobjTracks(d, aobj);
    const ends = [aobj ? d.f32(aobj + 4) : 0];
    const texAnims = [];
    for (let ta = d.u32(ma + 8); ta; ta = d.u32(ta)) {
      const ta8 = d.u32(ta + 8);
      texAnims.push({ ta, id: d.u32(ta + 4), tracks: aobjTracks(d, ta8) });
      if (ta8) ends.push(d.f32(ta8 + 4));
    }
    const n = Math.max(1, Math.round(Math.max(...ends)));
    loop = Math.max(loop, n);
    const anim = { frames: n };
    const unit = (x) => (x > 1.5 ? x / 255 : x);
    if (tr[4] || tr[5] || tr[6]) anim.diffuse = Array.from({ length: n }, (_, f) => [4, 5, 6].map((ty, c) => +(tr[ty] ? unit(valueAt(tr[ty], f)) : mat.diffuse[c]).toFixed(4)));
    if (tr[10]) anim.alpha = Array.from({ length: n }, (_, f) => +unit(valueAt(tr[10], f)).toFixed(4));
    anim.tex = mat.textures.map((tex) => {
      const a = texAnims.find((x) => x.id === tex.id);
      if (!a) return null;
      const o = {};
      if (a.tracks[2]) o.u = Array.from({ length: n }, (_, f) => +valueAt(a.tracks[2], f).toFixed(4));
      if (a.tracks[3]) o.v = Array.from({ length: n }, (_, f) => +valueAt(a.tracks[3], f).toFixed(4));
      // Round 1099: the texture's scale (4/5) and blend (9) as they move (tobj.h HSD_A_T_SCAU/SCAV/BLEND).
      if (a.tracks[4]) o.su = Array.from({ length: n }, (_, f) => +valueAt(a.tracks[4], f).toFixed(4));
      if (a.tracks[5]) o.sv = Array.from({ length: n }, (_, f) => +valueAt(a.tracks[5], f).toFixed(4));
      if (a.tracks[9]) o.blend = Array.from({ length: n }, (_, f) => +valueAt(a.tracks[9], f).toFixed(4));
      // Its colour stage's konst, tev0 and tev1 as they move (12-23, 0-1 in the tracks, kept 0-255): FD's background
      // colour cycle.
      const tevTracks = [...Array(12).keys()].filter((k) => a.tracks[12 + k]);
      if (tevTracks.length && tex.tev) {
        for (const [g, name] of [[0, "k"], [1, "t0"], [2, "t1"]]) {
          const mine = tevTracks.filter((k) => Math.floor(k / 4) === g);
          if (!mine.length) continue;
          o[name] = Array.from({ length: n }, (_, f) => tex.tev[name].map((v, c) => (mine.includes(g * 4 + c) ? Math.round(255 * Math.max(0, Math.min(1, valueAt(a.tracks[12 + g * 4 + c], f)))) : v)));
        }
      }
      if (a.tracks[1]) {
        const nt = d.data.readUInt16BE(a.ta + 22);
        o.img = Array.from({ length: n }, (_, f) => {
          const i = Math.round(valueAt(a.tracks[1], f));
          const desc = d.u32(d.u32(a.ta + 12) + i * 4);
          const tl = a.tracks[10] ? Math.round(valueAt(a.tracks[10], f)) : i;
          const tlut = nt ? d.u32(d.u32(a.ta + 16) + Math.max(0, Math.min(nt - 1, tl)) * 4) : 0;
          if (!desc) return tex.img;
          const w = d.data.readUInt16BE(desc + 4);
          const h = d.data.readUInt16BE(desc + 6);
          try {
            return imageOf(w, h, (intensityPixels(d.u32(desc + 8), decodeTexture(d.data, d.u32(desc), w, h, d.u32(desc + 8), tlut ? { off: d.u32(tlut), format: d.u32(tlut + 4) } : null))));
          } catch {
            return tex.img;
          }
        });
        if (o.img.every((x) => x === o.img[0])) delete o.img;
      }
      return Object.keys(o).length ? o : null;
    });
    if (anim.tex.every((x) => !x)) delete anim.tex;
    if (anim.diffuse || anim.alpha || anim.tex) mat.anim = anim;
  }

  for (const mat of materials) for (const tex of mat.textures) delete tex._src;
  // Vertices (shared where identical) and the draw order: solid meshes by material, then the see-through ones back to
  // front (as the picture draws them), runs of one material drawn together.
  const verts = [];
  const vIndex = new Map();
  const indices = [];
  const vertexOf = (p, v, nrm, bone = 0) => {
    const uv0 = v.uv[0] ?? [0, 0];
    const uv1 = v.uv[1] ?? uv0;
    const c = v.clr ?? [255, 255, 255, 255];
    const nn = nrm ?? [0, 0, 1];
    const row = [p[0], p[1], p[2], uv0[0], uv0[1] ?? 0, uv1[0], uv1[1] ?? 0, nn[0], nn[1], nn[2], c[0], c[1], c[2], c[3], bone];
    const k = row.map((x) => Math.round(x * 1000)).join(",");
    let i = vIndex.get(k);
    if (i === undefined) {
      i = verts.length;
      verts.push(row);
      vIndex.set(k, i);
    }
    return i;
  };
  const draws = [];
  const emit = (list) => {
    for (const t of list) {
      const first = indices.length;
      for (let c = 0; c < 3; c++) {
        const r = rigid(t, t.t[c]);
        indices.push(r ? vertexOf(r.pos, t.t[c], r.nrm, r.b) : vertexOf(t.p[c], t.t[c], t.n[c]));
      }
      const last = draws[draws.length - 1];
      if (last && last.mat === t.m && last.first + last.count === first && last.glass === !!t.xlu) last.count += 3;
      else draws.push({ mat: t.m, first, count: 3, glass: !!t.xlu });
    }
  };
  emit(tris.filter((t) => !t.xlu).sort((a, b) => a.m - b.m));
  emit(tris.filter((t) => t.xlu).sort((a, b) => Math.min(...a.p.map((q) => q[2])) - Math.min(...b.p.map((q) => q[2]))));

  // Binary: vertex count, index count, then per vertex x y z (float), u0 v0 u1 v1 (float), normal (3 bytes, -127..127),
  // the bone (1 byte, 0 = doesn't move), colour (4 bytes); then the indices (32-bit).
  const VSIZE = 12 + 16 + 4 + 4;
  const buf = Buffer.alloc(8 + verts.length * VSIZE + indices.length * 4);
  buf.writeUInt32LE(verts.length, 0);
  buf.writeUInt32LE(indices.length, 4);
  verts.forEach((r, i) => {
    const o = 8 + i * VSIZE;
    for (let k = 0; k < 7; k++) buf.writeFloatLE(r[k], o + k * 4);
    for (let k = 0; k < 3; k++) buf.writeInt8(Math.max(-127, Math.min(127, Math.round(r[7 + k] * 127))), o + 28 + k);
    buf.writeUInt8(r[14], o + 31);
    for (let k = 0; k < 4; k++) buf.writeUInt8(Math.max(0, Math.min(255, Math.round(r[10 + k]))), o + 32 + k);
  });
  const io = 8 + verts.length * VSIZE;
  indices.forEach((x, i) => buf.writeUInt32LE(x, io + i * 4));
  const gz = zlib.gzipSync(buf, { level: 9 });
  writeFileSync(`${OUT}/${key}.bin`, gz);

  let imgBytes = 0;
  for (const [i, im] of images.entries()) {
    const png = await sharp(im.rgba, { raw: { width: im.w, height: im.h, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
    writeFileSync(`${OUT}/${key}-${i}.webp`, png);
    imgBytes += png.length;
  }
  const meta = {
    v: 1,
    box: s.box,
    eye: s.eye,
    // The game camera's settings (gr/types.h GroundParam, read by gr/ground.c Ground_801C0800; round 1101): its fixed
    // pan in degrees (+0x14), and how much it pitches and turns with where the fighters are (+0x18, +0x1C).
    // The stage's own scale (round 1119, gr/ground.c get_jobj_inline): the drawer scales everything by it last.
    scale: +stageScale(d).toFixed(4),
    // How many frames the stage's animations run behind the replay's count (round 1119: Yoshi's Story's Randall).
    ...(s.liveStart ? { start: s.liveStart } : {}),
    ...(s.hold ? { hold: true } : {}),
    ...(s.screens ? { screen: s.screens } : {}),
    cam: (() => {
      const r = d.roots.grGroundParam;
      if (!r) return undefined; // a form's file: the stadium's camera is used
      return { pan: d.data.readInt32BE(r + 0x14), pitchK: +d.f32(r + 0x18).toFixed(4), yawK: +d.f32(r + 0x1c).toFixed(4) };
    })(),
    loop,
    images: images.map((im, i) => ({ url: `/outlines/melee/stages/live/${key}-${i}.webp`, w: im.w, h: im.h })),
    // The texture slot (id) only matched animations to textures here.
    materials: materials.map(({ textures, ...m }) => ({ ...m, textures: textures.map((t) => Object.fromEntries(Object.entries(t).filter(([k]) => k !== "id"))) })),
    // The moving parts' joints (parent, rotation, position, scale) and their keyframes by track type ([frame, value,
    // slope in, slope out, how to blend]: figatree.mjs keys), looping every `loop` frames; bones name [part, joint].
    parts: Object.fromEntries(
      [...moving.keys()].map((part) => {
        const { model, tracks } = partInfo.get(part);
        const r4 = (x) => +x.toFixed(4);
        let loop = 1;
        const joints = model.joints.map((jt) => {
          const tr = tracks[jt.index];
          const k = {};
          for (const [ty, ks] of Object.entries(tr ?? {})) {
            if (!MOVES.includes(+ty) || !ks.length) continue;
            k[ty] = ks.map((x) => [x.frame, r4(x.value), r4(x.slopeIn), r4(x.slopeOut), x.op]);
            loop = Math.max(loop, ks[ks.length - 1].frame);
          }
          // b: billboard flags (jobj.h 0x200-0xE00, 0x2000; round 1074): the joint turns to face the camera.
          const b = jt.flags & 0x2e00;
          // z: radians the code turns it about Z each frame (round 1123).
          const z = (s.spin ?? []).find(([p, j]) => p === part && j === jt.index)?.[2];
          return { p: jt.parent, r: jt.rot.map(r4), t: jt.pos.map(r4), s: jt.scale.map(r4), ...(Object.keys(k).length ? { k } : {}), ...(b ? { b } : {}), ...(z ? { z: +z.toFixed(6) } : {}) };
        });
        return [part, { loop, joints }];
      }),
    ),
    bones,
    draws: draws.map(({ mat, first, count, glass }) => [mat, first, count, glass ? 1 : 0]),
  };
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify(meta));
  console.log(key, tris.length, "triangles,", verts.length, "vertices,", materials.length, "materials,", images.length, "pictures; loop", loop, "frames;", bones.length, "moving bones;", Math.round(gz.length / 1024), "KB mesh,", Math.round(imgBytes / 1024), "KB pictures,", Math.round(JSON.stringify(meta).length / 1024), "KB json");
}
