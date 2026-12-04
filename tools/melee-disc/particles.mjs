// HAL's sysdolphin particle engine (the game's sparks, glows and smoke), ported from the Melee decompilation
// (github.com/doldecomp/melee, src/sysdolphin/baselib: particle.c, generator.c, psappsrt.c, psdisp.c, psdisptev.c,
// random.c, psstructs.h) for offline baking in Node. Read-only like the rest of these tools: it reads an effect file's
// program bank and texture bank and runs the same per-frame programs the game runs; nothing is drawn here.
//
// Faithful to the C in what it computes and in what order: the bytecode interpreter (hsd_8039930C), the generators'
// emission (hsd_8039DAD4), the per-frame update order (efLib_particles_proc_main / _aux: hsd_8039CEAC, then
// hsd_8039EE24), the linked lists and where new particles and generators are put in them (which decides the update
// order and so which random number each one gets), the display sort that reorders the lists each frame
// (particleSort), and HSD_Randf. Where it can't be bit-exact: the GameCube's own sinf/cosf/atan2f and its
// reciprocal-square-root estimate are replaced by JavaScript's Math (stored float fields are rounded to f32 with
// Math.fround, as the game stores them).
//
// Layouts (psstructs.h, particle.c psInitDataBankLocate/Load):
// - an effect DAT's effXxxDataTable root: +0 the program bank (cmdBank), +4 the texture bank (texBank), both offsets
//   into the DAT's data section;
// - the program bank, versions 0x40-0x43: u16 version, +4 `num` (the first program's id: bank × 1000), +8 `count`,
//   then `count` u32 offsets from the bank's start. Program id `idx` is the offset at index idx - num. (Version 0:
//   +4 count, offsets from +8, ids from 0.) On loading, the game forces bits 25-27 of every program's kind to 4.
// - a program (HSD_PSCmdList): u16 type, u16 texGroup, u16 genLife, u16 life, u32 kind, f32 grav, fric, vx, vy, vz,
//   radius, angle, random, size, param1, param2, param3, then bytecode at +0x3C;
// - the texture bank: u32 group count, then offsets (from the bank) to HSD_PSTexGroup: u32 num, fmt, tlutfmt,
//   width, height, u16 palnum, u16 palflag, then `num` texture offsets and, for colour-index formats (8, 9, 10), the
//   palette offsets: one if palflag & 1, else palnum of them, else one per texture.
import { decodeTexture, intensityPixels } from "./texture.mjs";

const f = Math.fround;
const FLT_MIN = 1.1754944e-38;
const FLT_EPSILON = 1.1920929e-7;
const PI = Math.PI;
const PI_2 = Math.PI / 2;

/** HSD_ParticleKind (psstructs.h): bits of a particle's `kind`. Bits 0 and 1 switch gravity and friction on. */
export const KIND = {
  Gravity: 1 << 0,
  Friction: 1 << 1,
  Tornado: 1 << 2,
  TexEdge: 1 << 3,
  ComTLUT: 1 << 4,
  MirrorS: 1 << 5,
  MirrorT: 1 << 6,
  PrimEnv: 1 << 7,
  TexInterpNear: 1 << 9,
  DispTexture: 1 << 10,
  Paused: 1 << 11,
  PointJObj: 1 << 15,
  TexFlipS: 1 << 18,
  TexFlipT: 1 << 19,
  Trail: 1 << 20,
  DirVec: 1 << 21,
  Additive: 1 << 22,
  DispFog: 1 << 24,
  NoZComp: 1 << 28,
  DispPoint: 1 << 30,
  DispLighting: 2 ** 31,
};

// ---------------------------------------------------------------------------------------------------------------
// random.c

/** HSD's random numbers (random.c): a 32-bit LCG, seed 1 at power-on. `randf` is HSD_Randf, `rand` HSD_Rand. */
export function createRandom(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (Math.imul(s, 214013) + 2531011) >>> 0;
    return s >>> 16;
  };
  return {
    rand: next,
    randf: () => next() / 65536,
    randi: (max) => Math.trunc((max * next()) / 65536),
    get seed() {
      return s;
    },
    set seed(v) {
      s = v >>> 0;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Reading a bank (psInitDataBankLocate + psInitDataBankLoad)

/** Bytes a texel for the GX formats, to size a texture. */
const TEX_BITS = { 0: 4, 1: 8, 2: 8, 3: 16, 4: 16, 5: 16, 6: 32, 8: 4, 9: 8, 10: 16, 14: 4 };

/**
 * An effect file's particle bank: `{ version, num, programs, texGroups, ref }`. `programs[i]` is program id num + i
 * (null where the offset is 0), with its header fields, `kind` as the game has it after loading (bits 25-27 set to 4;
 * the file's own value is `rawKind`) and `bytes` (its bytecode, up to the next program). Each texture group has its
 * header, `textures` (RGBA, width × height × 4; intensity formats carry intensity as alpha, as the GX does) decoded
 * with the palette the game uses by default, `palettes` ({ off, format }) and `texture(pose, palNum, kind)` for any
 * other choice.
 * @param {{ data: Buffer, u32: (o: number) => number, f32: (o: number) => number }} d a DAT (disc.mjs `dat()`)
 * @param {number} tableRoot the effXxxDataTable root's offset
 * @returns {any}
 */
export function readParticleBank(d, tableRoot) {
  const data = d.data;
  const cmdBank = d.u32(tableRoot);
  const texBank = d.u32(tableRoot + 4);
  const version = data.readUInt16BE(cmdBank);
  let num;
  let count;
  let table;
  if (version === 0) {
    num = 0;
    count = d.u32(cmdBank + 4);
    table = cmdBank + 8;
  } else if (version >= 0x40 && version <= 0x43) {
    num = d.u32(cmdBank + 4);
    count = d.u32(cmdBank + 8);
    table = cmdBank + 12;
  } else {
    throw new Error(`psInitDataBanks: unknown version 0x${version.toString(16)}`);
  }
  const offsets = Array.from({ length: count }, (_, i) => d.u32(table + i * 4));
  // A program's bytecode runs to the next program in the file (or the texture bank, or the data's end).
  const starts = [...offsets.filter((o) => o).map((o) => cmdBank + o), texBank > cmdBank ? texBank : data.length, data.length].sort((a, b) => a - b);
  const programs = offsets.map((o, i) => {
    if (!o) return null;
    const p = cmdBank + o;
    const end = starts.find((s) => s > p) ?? data.length;
    const rawKind = d.u32(p + 8);
    return {
      id: num + i,
      offset: p,
      type: data.readUInt16BE(p),
      texGroup: data.readUInt16BE(p + 2),
      genLife: data.readUInt16BE(p + 4),
      life: data.readUInt16BE(p + 6),
      // psInitDataBankLocate phase 2: kind & 0xF1FFFFFF | 0x08000000 on every program.
      kind: ((rawKind & 0xf1ffffff) | 0x08000000) >>> 0,
      rawKind,
      grav: d.f32(p + 0x0c),
      fric: d.f32(p + 0x10),
      vx: d.f32(p + 0x14),
      vy: d.f32(p + 0x18),
      vz: d.f32(p + 0x1c),
      radius: d.f32(p + 0x20),
      angle: d.f32(p + 0x24),
      random: d.f32(p + 0x28),
      size: d.f32(p + 0x2c),
      param1: d.f32(p + 0x30),
      param2: d.f32(p + 0x34),
      param3: d.f32(p + 0x38),
      bytes: new Uint8Array(data.subarray(p + 0x3c, Math.max(p + 0x3c, end))),
      // What the interpreter reads: everything from the bytecode on, as a pointer into the file would.
      code: new Uint8Array(data.buffer, data.byteOffset + p + 0x3c, data.length - (p + 0x3c)),
    };
  });

  const groupCount = d.u32(texBank);
  const texGroups = Array.from({ length: groupCount }, (_, g) => {
    const go = d.u32(texBank + 4 + g * 4);
    if (!go) return null;
    const p = texBank + go;
    const n = d.u32(p);
    const fmt = d.u32(p + 4);
    const tlutfmt = d.u32(p + 8);
    const w = d.u32(p + 0x0c);
    const h = d.u32(p + 0x10);
    const palnum = data.readUInt16BE(p + 0x14);
    const palflag = data.readUInt16BE(p + 0x16);
    const entry = (i) => d.u32(p + 0x18 + i * 4);
    const texTable = Array.from({ length: n }, (_, i) => entry(i));
    let palettes = [];
    if (fmt === 8 || fmt === 9 || fmt === 10) {
      const palCount = palflag & 1 ? 1 : palnum !== 0 ? palnum : n;
      // The tlut format is read as a u8 (psDispParticles: (GXTlutFmt)(u8)tlutfmt).
      palettes = Array.from({ length: palCount }, (_, i) => entry(n + i)).map((o) => (o ? { off: texBank + o, format: tlutfmt & 0xff } : null));
    }
    const cache = new Map();
    // psDispParticles: palNum if set (not 0xFF), else the pose's own palette, else (ComTLUT) the first.
    const texture = (pose, palNum = 0xff, kind = palflag ? KIND.ComTLUT : 0) => {
      const off = texTable[pose];
      if (!off) return null;
      const pal = palettes.length ? (palNum !== 0xff ? palettes[palNum] : !(kind & KIND.ComTLUT) ? palettes[pose] : palettes[0]) : null;
      const key = `${pose}/${pal?.off ?? -1}`;
      if (!cache.has(key)) {
        let rgba = null;
        try {
          rgba = decodeTexture(data, texBank + off, w, h, fmt, pal ?? undefined);
        } catch {
          rgba = null;
        }
        cache.set(key, rgba ? intensityPixels(fmt, rgba) : null);
      }
      return cache.get(key);
    };
    return {
      num: n,
      fmt,
      tlutfmt,
      w,
      h,
      palnum,
      palflag,
      texTable,
      palettes,
      bytesPerTexture: Math.ceil((w * h * (TEX_BITS[fmt] ?? 0)) / 8),
      textures: texTable.map((_, i) => texture(i)),
      texture,
    };
  });
  return { version, num, count, programs, texGroups, ref: null };
}

/** ptclref_804D0E5C[bank][idx]: a bank's program by id, or null (psNumCmdList bounds; ids below `num` too). */
function cmdListOf(bank, idx) {
  if (!bank) return null;
  const i = idx - (bank.num ?? 0);
  if (i < 0 || i >= bank.programs.length) return null;
  return bank.programs[i] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// Small matrix helpers (Mtx is 3 rows of 4: rotation and translation).

const identity = () => [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
];
const multVec = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2] + m[0][3], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2] + m[1][3], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2] + m[2][3]];
const concat = (a, b) => [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c] + (c === 3 ? a[r][3] : 0)));
const normalize = (v) => {
  const m = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return [v[0] / m, v[1] / m, v[2] / m];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const col = (m, c) => [m[0][c], m[1][c], m[2][c]];
/** A transform as the game's 3 × 4 Mtx: from 3 rows of 4, 4 rows of 4, or 12/16 numbers in rows. */
function toMtx(t) {
  if (!t) return null;
  const flat = Array.isArray(t[0]) ? t.flat() : [...t];
  return [flat.slice(0, 4), flat.slice(4, 8), flat.slice(8, 12)];
}
/** atan2f with the C's guard: a near-zero x gives ±π/2 by the sign of y. */
const atan2g = (y, x) => (Math.abs(x) < FLT_MIN ? (y >= 0 ? 1.5707964 : -1.5707964) : Math.atan2(y, x));

/** HSD_MtxSRT (mtx.c) without the parent-scale argument: scale, Euler rotation (x, y, z), translation. */
export function mtxSRT(scale, rot, tr) {
  const [sX, cX, sY, cY, sZ, cZ] = [Math.sin(rot.x), Math.cos(rot.x), Math.sin(rot.y), Math.cos(rot.y), Math.sin(rot.z), Math.cos(rot.z)];
  return [
    [cZ * (scale.x * cY), scale.y * (cZ * (sX * sY) - cX * sZ), scale.z * (cZ * (cX * sY) + sX * sZ), tr.x],
    [sZ * (scale.x * cY), scale.y * (sZ * (sX * sY) + cX * cZ), scale.z * (sZ * (cX * sY) - sX * cZ), tr.y],
    [-scale.x * sY, cY * (scale.y * sX), cY * (scale.z * cX), tr.z],
  ];
}

/** HSD_MtxGetScale (mtx.c): the scale in a matrix, by Gram-Schmidt on its columns. */
function mtxGetScale(m) {
  let v1 = col(m, 0);
  const x = Math.hypot(...v1);
  v1 = normalize(v1);
  let v2 = col(m, 1);
  const d12 = dot(v1, v2);
  v2 = [v2[0] - v1[0] * d12, v2[1] - v1[1] * d12, v2[2] - v1[2] * d12];
  const y = Math.hypot(...v2);
  v2 = normalize(v2);
  let v3 = col(m, 2);
  const d23 = dot(v2, v3);
  v3 = [v3[0] - v2[0] * d23, v3[1] - v2[1] * d23, v3[2] - v2[2] * d23];
  const d13 = dot(v1, v3);
  v3 = [v3[0] - v1[0] * d13, v3[1] - v1[1] * d13, v3[2] - v1[2] * d13];
  const z = Math.hypot(...v3);
  v3 = normalize(v3);
  const s = dot(v1, cross(v2, v3)) < 0 ? -1 : 1;
  return { x: f(x * s), y: f(y * s), z: f(z * s) };
}

/** psdisp.c billboard_tex0_u8: each corner's (s, t), in four sets picked by TexFlipS/TexFlipT ((kind >> 16) & 0xC). */
const BILLBOARD_TEX0 = [0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0];

// ---------------------------------------------------------------------------------------------------------------
// The system

/**
 * A particle system: the game's globals (the particle lists hsd_804D0908, the generator list hsd_804D78FC and its
 * cursor hsd_804D78F8, the id counter, the point JObjs) and the functions that use them.
 * @param {{ banks: any, seed?: number, camera?: { eye: number[], up: number[] }, callbacks?: any[], view?: number[][] }} options
 *   `banks`: bank number → readParticleBank's result (an array or an object). `camera`: the eye and up vector, for
 *   generators with kind bit 16 (they face the camera). `callbacks`: psCallback, for opcode 0xE1. `view`: the camera's
 *   view matrix (3 × 4), only for where it changes world positions (AppSRT with xA2); identity if left out.
 */
export function createSystem({ banks, seed = 1, camera = undefined, callbacks = [], view = undefined }) {
  const rng = createRandom(seed);
  const HSD_Randf = rng.randf;
  /** hsd_804D0908: the particle lists, one per link. */
  const lists = new Array(16).fill(null);
  let genHead = null; // hsd_804D78FC
  let genCursor = null; // hsd_804D78F8
  let idCounter = 0x100; // lbl_804D6368
  const pointJObj = new Array(8).fill(null); // psPointJObj
  let frame = 0;
  let psFrameNum = 123;
  const counts = { particles: 0, peakParticles: 0, generators: 0, peakGenerators: 0, appsrt: 0 };
  const bankOf = (b) => (b < 65 ? banks?.[b] : undefined);
  const viewMtx = toMtx(view) ?? identity();

  // generator.c psGetNewIDNum
  const psGetNewIDNum = () => {
    idCounter = (idCounter + 1) & 0xffff;
    if (idCounter < 256) idCounter = 256;
    return idCounter;
  };

  // ---- psappsrt.c
  const psAddGeneratorAppSRT = (status, idnum) => {
    counts.appsrt++;
    return { gp: null, translate: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, status, frameNum: 0, usedCount: 1, mmtx: identity(), xA2: 0, idnum };
  };
  const psAttachParticleAppSRT = (pp, srt) => {
    if (!srt || !pp || pp.appsrt) return -1;
    pp.appsrt = srt;
    return ++srt.usedCount;
  };
  const psAttachGeneratorAppSRT = (gp, srt) => {
    if (!srt || !gp || gp.appsrt) return -1;
    gp.appsrt = srt;
    return ++srt.usedCount;
  };
  const psRemoveParticleAppSRT = (pp) => {
    const srt = pp.appsrt;
    if (!srt) return -1;
    const c = --srt.usedCount;
    if (c === 0) counts.appsrt--;
    pp.appsrt = null;
    return c;
  };
  const psRemoveGeneratorSRT = (gp) => {
    const srt = gp.appsrt;
    if (!srt) return -1;
    if (srt.gp === gp) srt.gp = null;
    const c = --srt.usedCount;
    if (c === 0) counts.appsrt--;
    gp.appsrt = null;
    return c;
  };

  // ---- particle.c psClearPointJObj / the JObj a particle drags (kind 0x8000)
  const psClearPointJObj = (pp) => {
    if (pp.kind & 0x8000) pointJObj[(pp.kind >>> 12) & 7] = null;
  };

  // hsd_803983A4 / hsd_8039D214: a generator follows its JObj (type 0x100): position (0x200), the AppSRT's
  // translation (0x800) and scale (0x1000).
  const followJObj = (gen, checkPaused) => {
    if (!gen) return;
    if (checkPaused && gen.kind & 0x800) return;
    if (!(gen.type & 0x100)) return;
    const jobj = gen.jobj;
    if (!jobj) return;
    const m = jobj.mtx;
    if (gen.type & 0x200) {
      gen.pos.x = f(m[0][3]);
      gen.pos.y = f(m[1][3]);
      gen.pos.z = f(m[2][3]);
    }
    if (gen.type & 0x800 && gen.appsrt && gen.appsrt.gp === gen) {
      gen.appsrt.translate.x = f(m[0][3]);
      gen.appsrt.translate.y = f(m[1][3]);
      gen.appsrt.translate.z = f(m[2][3]);
    }
    if (gen.type & 0x1000 && gen.appsrt && gen.appsrt.gp === gen) gen.appsrt.scale = mtxGetScale(m);
  };

  // ---- particle.c psGenerateParticle0
  function psGenerateParticle0(head, linkNo, bank, kind, texGroup, list, life, palflag, x, y, z, vx, vy, vz, size, grav, fric, gp, flgInterpret) {
    counts.particles++;
    counts.peakParticles = Math.max(counts.peakParticles, counts.particles);
    /** @type {any} */
    const pp = {
      next: null,
      kind: kind >>> 0,
      bank,
      texGroup: texGroup & 0xff,
      poseNum: 0,
      palNum: 0xff,
      sizeCount: 0,
      primColCount: 0,
      envColCount: 0,
      primCol: [255, 255, 255, 255],
      envCol: [0, 0, 0, 0],
      cmdWait: list ? 1 : 0,
      loopCount: 0,
      linkNo,
      idnum: gp ? gp.idnum : psGetNewIDNum(),
      cmdList: list,
      cmdPtr: 0,
      cmdMarkPtr: 0,
      cmdLoopPtr: 0,
      life: (life + 1) & 0xffff,
      vel: { x: f(vx), y: f(vy), z: f(vz) },
      grav: f(grav),
      fric: f(fric),
      pos: { x: f(x), y: f(y), z: f(z) },
      size: f(size),
      rotate: 0,
      aCmpCount: 0,
      aCmpMode: 0x33,
      aCmpParam1: 1,
      aCmpParam2: 0xff,
      pJObjOfs: 0,
      matColCount: 0,
      ambColCount: 0,
      rotateCount: 0,
      sizeTarget: 0,
      rotateTarget: 0,
      primColRemain: 0,
      envColRemain: 0,
      primColTarget: [0, 0, 0, 0],
      envColTarget: [0, 0, 0, 0],
      matColRemain: 0,
      ambColRemain: 0,
      aCmpRemain: 0,
      aCmpParam1Target: 0,
      aCmpParam2Target: 0,
      matRGB: 0xff,
      matA: 0xff,
      ambRGB: 0xff,
      ambA: 0xff,
      matRGBTarget: 0,
      matATarget: 0,
      ambRGBTarget: 0,
      ambATarget: 0,
      trail: 1,
      gen: gp,
      appsrt: null,
      userdata: null,
      callback: null,
    };
    if (gp && gp.appsrt) psAttachParticleAppSRT(pp, gp.appsrt);
    if (head === null) {
      pp.next = lists[linkNo];
      lists[linkNo] = pp;
    } else {
      // `head` is the parent particle: the child goes right after it (&pp->next).
      pp.next = head.next;
      head.next = pp;
    }
    if (palflag !== 0) pp.kind = (pp.kind | 0x10) >>> 0;
    if (gp) gp.numChild++;
    gp?.userfunc?.hookCreate?.(pp);
    if (flgInterpret) hsd_8039930C(pp, null);
    return pp;
  }

  // particle.c psSpawnChild (and the same code inlined in 0xF1, 0xAA, 0xB9, 0xF2): a program's particle at 0, 0, 0
  // right after its parent, not yet interpreted.
  function psSpawnChild(parent, linkNo, bankNo, idx) {
    if (linkNo >= 8 || bankNo >= 65) return null;
    const bank = bankOf(bankNo);
    const cl = cmdListOf(bank, idx);
    if (!cl) return null;
    const tg = bank.texGroups?.[cl.texGroup];
    const palflag = tg ? tg.palflag : 0;
    return psGenerateParticle0(parent, linkNo, bankNo, cl.kind, cl.texGroup, cl.code ?? cl.bytes, cl.life, palflag, 0, 0, 0, cl.vx, cl.vy, cl.vz, cl.size, cl.grav, cl.fric, null, 0);
  }

  const remap = (bankNo, idx) => {
    const ref = bankOf(bankNo)?.ref; // hsd_804D0948[bank]: NULL for the effect files (efAsync loads them with ref NULL)
    return ref ? ref[idx] : idx;
  };

  // The children spawned by 0xA4 / 0xF1 (position) and 0xB9 / 0xF2 / 0xAA (position, and velocity for B9/F2).
  function childFrom(pp, child, withVel, attachIfAny) {
    if (!child) return;
    child.idnum = pp.idnum;
    child.gen = pp.gen;
    if (pp.gen) pp.gen.numChild++;
    if (!attachIfAny || pp.appsrt) psAttachParticleAppSRT(child, pp.appsrt);
    child.pos.x = pp.pos.x;
    child.pos.y = pp.pos.y;
    child.pos.z = pp.pos.z;
    if (withVel) {
      child.vel.x = pp.vel.x;
      child.vel.y = pp.vel.y;
      child.vel.z = pp.vel.z;
    }
    hsd_8039930C(child, pp);
  }

  // The generators spawned by 0xA5 / 0xEF / 0xF0.
  function genChildFrom(pp, gchild, flags) {
    if (!gchild) return;
    gchild.idnum = pp.idnum;
    if (pp.gen) gchild.jobj = pp.gen.jobj;
    gchild.type |= 0x100;
    if (pp.gen) {
      gchild.type |= pp.gen.type & 0x1e00;
      if (gchild.kind & (1 << 17)) gchild.type &= ~(1 << 9);
    }
    if (pp.appsrt) psAttachGeneratorAppSRT(gchild, pp.appsrt);
    if (flags !== undefined) gchild.kind = ((gchild.kind & 0xf1ffffff) | ((flags & 7) << 25)) >>> 0;
    if (pp.appsrt) {
      if (!gchild.appsrt) return;
      if (gchild.appsrt === pp.appsrt) {
        gchild.pos.x = pp.pos.x;
        gchild.pos.y = pp.pos.y;
        gchild.pos.z = pp.pos.z;
      } else {
        gchild.appsrt.translate = { ...pp.appsrt.translate };
      }
    } else if (gchild.appsrt) {
      gchild.appsrt.translate = { x: pp.pos.x, y: pp.pos.y, z: pp.pos.z };
    } else {
      gchild.pos.x = pp.pos.x;
      gchild.pos.y = pp.pos.y;
      gchild.pos.z = pp.pos.z;
    }
  }

  // particle.c hsd_80398F8C (opcode 0xA9): turn the velocity by `angle` off its own direction, round a random azimuth.
  function hsd_80398F8C(pp, angle) {
    let vx = pp.vel.x;
    const vy = pp.vel.y;
    const vz = pp.vel.z;
    const az = atan2g(vy, vz);
    const sA = Math.sin(az);
    const cA = Math.cos(az);
    const el = atan2g(vx, vy * sA + vz * cA);
    const sE = Math.sin(el);
    const cE = Math.cos(el);
    vx = f(vx * vx + vy * vy + vz * vz);
    if (vx > 0) vx = f(Math.sqrt(vx));
    const rand = f(PI * HSD_Randf() * 2);
    const sinAngle = vx * Math.sin(angle);
    const cosRand = sinAngle * Math.cos(rand);
    const sinRand = sinAngle * Math.sin(rand);
    const cosAngle = vx * Math.cos(angle);
    pp.vel.x = f(cosRand * cE + cosAngle * sE);
    pp.vel.y = f(cE * (cosAngle * sA) + (sE * (-cosRand * sA) + sinRand * cA));
    pp.vel.z = f(cE * (cosAngle * cA) + (sE * (-cosRand * cA) - sinRand * sA));
  }

  // A colour tween in progress, frozen where it is (the opcodes do this before starting a new one): current =
  // target + (current - target) × remain / count, in 16.16 fixed point.
  function freezeCol(cur, target, remain, count) {
    const step = Math.trunc((remain << 16) / count);
    for (let k = 0; k < 4; k++) cur[k] = (((target[k] << 16) + step * (cur[k] - target[k])) >> 16) & 0xff;
  }
  const clamp255 = (v) => {
    if (v < 0) v = 0;
    if (v > 255) v = 255;
    return Math.trunc(v) & 0xff;
  };

  // ---- particle.c hsd_8039930C: one frame of one particle. Returns the next particle in its list.
  function hsd_8039930C(pp, prev) {
    if (pp.kind & 0x800) return pp.next;

    // Tweens in progress.
    if (pp.sizeCount !== 0) {
      pp.size = f(pp.size + f(f(pp.sizeTarget - pp.size) / pp.sizeCount));
      pp.sizeCount = (pp.sizeCount - 1) & 0xffff;
    }
    if (pp.primColCount !== 0) {
      pp.primColRemain = (pp.primColRemain - 1) & 0xffff;
      if (pp.primColRemain === 0) {
        pp.primColCount = 0;
        pp.primCol = pp.primColTarget.slice();
      }
    }
    if (pp.envColCount !== 0) {
      pp.envColRemain = (pp.envColRemain - 1) & 0xffff;
      if (pp.envColRemain === 0) {
        pp.envColCount = 0;
        pp.envCol = pp.envColTarget.slice();
      }
    }
    if (pp.matColCount !== 0) {
      pp.matColRemain = (pp.matColRemain - 1) & 0xffff;
      if (pp.matColRemain === 0) {
        pp.matColCount = 0;
        pp.matRGB = pp.matRGBTarget;
        pp.matA = pp.matATarget;
      }
    }
    if (pp.ambColCount !== 0) {
      pp.ambColRemain = (pp.ambColRemain - 1) & 0xffff;
      if (pp.ambColRemain === 0) {
        pp.ambColCount = 0;
        pp.ambRGB = pp.ambRGBTarget;
        pp.ambA = pp.ambATarget;
      }
    }
    if (pp.aCmpCount !== 0) {
      pp.aCmpRemain = (pp.aCmpRemain - 1) & 0xffff;
      if (pp.aCmpRemain === 0) {
        pp.aCmpCount = 0;
        pp.aCmpParam1 = pp.aCmpParam1Target;
        pp.aCmpParam2 = pp.aCmpParam2Target;
      }
    }
    if (pp.rotateCount !== 0) {
      pp.rotate = f(pp.rotate + f(f(pp.rotateTarget - pp.rotate) / pp.rotateCount));
      pp.rotateCount = (pp.rotateCount - 1) & 0xffff;
    }

    // The bytecode, when its wait runs out.
    if (pp.cmdWait !== 0 && (pp.cmdWait = (pp.cmdWait - 1) & 0xffff) === 0) {
      const code = pp.cmdList;
      let pc = pp.cmdPtr;
      let operand = 0;
      const u8 = () => code[pc++] | 0;
      const s8 = () => (code[pc++] << 24) >> 24;
      const u16 = () => {
        const v = ((code[pc] | 0) << 8) + (code[pc + 1] | 0);
        pc += 2;
        return v;
      };
      const readF = () => {
        const v = new DataView(new Uint8Array([code[pc] | 0, code[pc + 1] | 0, code[pc + 2] | 0, code[pc + 3] | 0]).buffer).getFloat32(0, false);
        pc += 4;
        return v;
      };
      // An 8-bit count, or 15-bit when its top bit is set.
      const count = () => {
        let c = u8();
        if (c & 0x80) c = ((c & 0x7f) << 8) + u8();
        return c;
      };
      const texGroupOf = () => bankOf(pp.bank)?.texGroups?.[pp.texGroup];
      // psEnableTexture
      const enableTexture = () => {
        const tg = texGroupOf();
        if (!tg) return;
        const table = tg.texTable ?? tg.textures;
        if (table && table[pp.poseNum]) pp.kind = (pp.kind | KIND.DispTexture) >>> 0;
      };
      const setKind = (k) => (pp.kind = k >>> 0);

      exit: for (;;) {
        const opcode = u8();
        if (opcode < 0x80) {
          operand = opcode & 0x1f;
          if (opcode & 0x20) operand = (operand << 8) + u8();
          if ((opcode & 0xc0) === 0x40) {
            // texture: pose
            pp.poseNum = u8();
            enableTexture();
          }
        } else {
          operand = 0;
          let cls = opcode & 0xf8;
          if (cls > 0x98) {
            cls = opcode & 0xf0;
            if (cls !== 0xc0 && cls !== 0xd0) cls = opcode;
          }
          switch (cls) {
            case 0x80: // set position
              if (opcode & 1) pp.pos.x = readF();
              if (opcode & 2) pp.pos.y = readF();
              if (opcode & 4) pp.pos.z = readF();
              break;
            case 0x88: // add to position
              if (opcode & 1) pp.pos.x = f(pp.pos.x + readF());
              if (opcode & 2) pp.pos.y = f(pp.pos.y + readF());
              if (opcode & 4) pp.pos.z = f(pp.pos.z + readF());
              break;
            case 0x90: // set velocity
              if (opcode & 1) pp.vel.x = readF();
              if (opcode & 2) pp.vel.y = readF();
              if (opcode & 4) pp.vel.z = readF();
              break;
            case 0x98: // add to velocity
              if (opcode & 1) pp.vel.x = f(pp.vel.x + readF());
              if (opcode & 2) pp.vel.y = f(pp.vel.y + readF());
              if (opcode & 4) pp.vel.z = f(pp.vel.z + readF());
              break;
            case 0xa0: // size tween: count, target
              pp.sizeCount = count();
              pp.sizeTarget = readF();
              if (pp.sizeCount === 0) pp.size = pp.sizeTarget;
              break;
            case 0xa1:
              setKind(pp.kind & ~KIND.DispTexture);
              break;
            case 0xa2: // gravity
              pp.grav = readF();
              setKind(pp.grav === 0 ? pp.kind & ~1 : pp.kind | 1);
              break;
            case 0xa3: // friction
              pp.fric = readF();
              setKind(pp.fric === 1 ? pp.kind & ~2 : pp.kind | 2);
              break;
            case 0xa4: {
              // child particle
              const idx = u16();
              childFrom(pp, psSpawnChild(pp, pp.linkNo, pp.bank, idx), false, false);
              break;
            }
            case 0xf1: {
              // child particle, id through the bank's ref table
              const idx = remap(pp.bank, u16());
              childFrom(pp, psSpawnChild(pp, pp.linkNo, pp.bank, idx), false, false);
              break;
            }
            case 0xa5: {
              // child generator
              const idx = u16();
              genChildFrom(pp, hsd_8039F05C(pp.linkNo, pp.bank, idx), undefined);
              break;
            }
            case 0xef: {
              // child generator, with its sort bucket (kind bits 25-27)
              const idx = u16();
              const flags = u8();
              genChildFrom(pp, hsd_8039F05C(pp.linkNo, pp.bank, idx), flags);
              break;
            }
            case 0xf0: {
              const idx0 = u16();
              const flags = u8();
              genChildFrom(pp, hsd_8039F05C(pp.linkNo, pp.bank, remap(pp.bank, idx0)), flags);
              break;
            }
            case 0xa6: {
              // life: base + random up to range
              const base = u16();
              const range = u16();
              pp.life = (base + Math.trunc(f(range * HSD_Randf()))) & 0xffff;
              break;
            }
            case 0xa7: {
              // die with a chance in 100
              const threshold = u8();
              if (threshold >= Math.trunc(f(100 * HSD_Randf()))) {
                pp.life = 1;
                operand = 0;
                break exit;
              }
              break;
            }
            case 0xa8: {
              // position: random offset ±v on each axis
              let v = readF();
              pp.pos.x = f(pp.pos.x + (f(f(2 * v) * HSD_Randf()) - v));
              v = readF();
              pp.pos.y = f(pp.pos.y + (f(f(2 * v) * HSD_Randf()) - v));
              v = readF();
              pp.pos.z = f(pp.pos.z + (f(f(2 * v) * HSD_Randf()) - v));
              break;
            }
            case 0xa9:
              hsd_80398F8C(pp, readF());
              break;
            case 0xaa: {
              // child particle, a random one of a range of ids
              let idx = u16();
              const range = u16();
              idx += Math.trunc(f(range * HSD_Randf()));
              idx = remap(pp.bank, idx);
              childFrom(pp, psSpawnChild(pp, pp.linkNo, pp.bank, idx), false, true);
              break;
            }
            case 0xab: {
              const s = readF();
              pp.vel.x = f(pp.vel.x * s);
              pp.vel.y = f(pp.vel.y * s);
              pp.vel.z = f(pp.vel.z * s);
              break;
            }
            case 0xac: // size tween with a random extra on the target
              pp.sizeCount = count();
              pp.sizeTarget = readF();
              {
                const range = readF();
                pp.sizeTarget = f(pp.sizeTarget + f(range * HSD_Randf()));
              }
              if (pp.sizeCount === 0) pp.size = pp.sizeTarget;
              break;
            case 0xad:
              setKind(pp.kind | KIND.PrimEnv);
              break;
            case 0xae:
              setKind(pp.kind & ~(KIND.MirrorS | KIND.MirrorT));
              break;
            case 0xaf:
              setKind((pp.kind & ~KIND.MirrorT) | KIND.MirrorS);
              break;
            case 0xb0:
              setKind((pp.kind & ~KIND.MirrorS) | KIND.MirrorT);
              break;
            case 0xb1:
              setKind(pp.kind | KIND.MirrorS | KIND.MirrorT);
              break;
            case 0xb2: {
              // leave the AppSRT: bake its transform into the position (each row uses the rows already updated, as
              // the C does)
              const srt = pp.appsrt;
              if (!srt || srt.xA2 !== 0) break;
              followJObj(srt.gp, true);
              srt.mmtx = mtxSRT(srt.scale, srt.rot, srt.translate);
              const m = srt.mmtx;
              pp.pos.x = f(m[0][0] * pp.pos.x + m[0][1] * pp.pos.y + m[0][2] * pp.pos.z + m[0][3]);
              pp.pos.y = f(m[1][0] * pp.pos.x + m[1][1] * pp.pos.y + m[1][2] * pp.pos.z + m[1][3]);
              pp.pos.z = f(m[2][0] * pp.pos.x + m[2][1] * pp.pos.y + m[2][2] * pp.pos.z + m[2][3]);
              psRemoveParticleAppSRT(pp);
              break;
            }
            case 0xb3: {
              // alpha-compare tween
              if (pp.aCmpCount !== 0) {
                const step = Math.trunc((pp.aCmpRemain << 16) / pp.aCmpCount);
                pp.aCmpParam1 = (((pp.aCmpParam1Target << 16) + step * (pp.aCmpParam1 - pp.aCmpParam1Target)) >> 16) & 0xff;
                pp.aCmpParam2 = (((pp.aCmpParam2Target << 16) + step * (pp.aCmpParam2 - pp.aCmpParam2Target)) >> 16) & 0xff;
              }
              pp.aCmpCount = count();
              pp.aCmpMode = u8();
              pp.aCmpParam1Target = u8();
              pp.aCmpParam2Target = u8();
              if (pp.aCmpCount === 0) {
                pp.aCmpParam1 = pp.aCmpParam1Target;
                pp.aCmpParam2 = pp.aCmpParam2Target;
                pp.aCmpRemain = 0;
              } else {
                pp.aCmpRemain = pp.aCmpCount;
              }
              break;
            }
            case 0xb4:
              setKind(pp.kind | KIND.TexInterpNear);
              break;
            case 0xb5:
              setKind(pp.kind & ~KIND.TexInterpNear);
              break;
            case 0xb6: // rotation tween: count, added to the target
              pp.rotateCount = count();
              pp.rotateTarget = f(pp.rotateTarget + readF());
              if (pp.rotateCount === 0) pp.rotate = pp.rotateTarget;
              break;
            case 0xb7: {
              // aim the velocity at a point JObj, keeping its speed
              const jobj = pointJObj[(u8() + pp.pJObjOfs) & 0xff];
              if (!jobj) break;
              const m = jobj.mtx;
              let speed = f(pp.vel.z * pp.vel.z + f(pp.vel.x * pp.vel.x + pp.vel.y * pp.vel.y));
              const dx = f(m[0][3] - pp.pos.x);
              const dy = f(m[1][3] - pp.pos.y);
              const dz = f(m[2][3] - pp.pos.z);
              if (speed > 0) speed = f(Math.sqrt(speed));
              let dist = f(dz * dz + f(dx * dx + dy * dy));
              if (dist === 0) break;
              if (dist > 0) dist = f(Math.sqrt(dist));
              const s = f(speed / dist);
              pp.vel.x = f(dx * s);
              pp.vel.y = f(dy * s);
              pp.vel.z = f(dz * s);
              break;
            }
            case 0xb8: {
              // pulled toward a point JObj; dies within `range` of it. (The C passes the particle to applyForceJObj
              // as a generator: its fric/size/radius are this particle's pos, its pos.z/vel.x/vel.y our vel.)
              const idx = u8() + pp.pJObjOfs;
              const force = readF();
              const range = readF();
              const jobj = pointJObj[idx];
              if (jobj && !(range < 0)) {
                const m = jobj.mtx;
                const dx = f(m[0][3] - pp.pos.x);
                const dy = f(m[1][3] - pp.pos.y);
                const dz = f(m[2][3] - pp.pos.z);
                const d2 = f(dx * dx + dy * dy + dz * dz);
                if (d2 <= range * range) {
                  pp.life = 1;
                  operand = 0;
                  break exit;
                }
                if (d2 !== 0) {
                  const s = f(force / d2);
                  pp.vel.x = f(pp.vel.x + s * dx);
                  pp.vel.y = f(pp.vel.y + s * dy);
                  pp.vel.z = f(pp.vel.z + s * dz);
                }
              }
              break;
            }
            case 0xb9: {
              // child particle with this one's position and velocity
              const idx = u16();
              childFrom(pp, psSpawnChild(pp, pp.linkNo, pp.bank, idx), true, true);
              break;
            }
            case 0xf2: {
              const idx = remap(pp.bank, u16());
              childFrom(pp, psSpawnChild(pp, pp.linkNo, pp.bank, idx), true, true);
              break;
            }
            case 0xba: // prim colour target ± random (one random number a channel)
            case 0xbb: {
              // env colour
              const prim = cls === 0xba;
              const cur = prim ? pp.primCol : pp.envCol;
              const target = prim ? pp.primColTarget : pp.envColTarget;
              const cnt = prim ? pp.primColCount : pp.envColCount;
              if (cnt !== 0) freezeCol(cur, target, prim ? pp.primColRemain : pp.envColRemain, cnt);
              for (let k = 0; k < 4; k++) {
                let r = HSD_Randf();
                r = f(f(s8() * 2) * r);
                target[k] = clamp255(f(target[k] + r));
              }
              if (cnt === 0) {
                if (prim) pp.primCol = target.slice();
                else pp.envCol = target.slice();
              } else if (prim) pp.primColRemain = cnt;
              else pp.envColRemain = cnt;
              break;
            }
            case 0xbc: {
              // pose: base + random up to range
              const base = u8();
              const range = u8();
              pp.poseNum = Math.trunc(f(f(range * HSD_Randf()) + base)) & 0xff;
              enableTexture();
              break;
            }
            case 0xbd: {
              // speed: base + random up to range, same direction
              let speed = readF();
              const range = readF();
              speed = f(speed + f(range * HSD_Randf()));
              let mag = f(pp.vel.x * pp.vel.x + pp.vel.y * pp.vel.y + pp.vel.z * pp.vel.z);
              if (mag > 0) mag = f(Math.sqrt(mag));
              if (mag > 1e-10) {
                speed = f(speed / mag);
                pp.vel.x = f(pp.vel.x * speed);
                pp.vel.y = f(pp.vel.y * speed);
                pp.vel.z = f(pp.vel.z * speed);
              }
              break;
            }
            case 0xbe: // velocity × (x, y, z)
              pp.vel.x = f(pp.vel.x * readF());
              pp.vel.y = f(pp.vel.y * readF());
              pp.vel.z = f(pp.vel.z * readF());
              break;
            case 0xbf: {
              // drag point JObj number n
              const idx = u8();
              setKind(pp.kind | (((idx + pp.pJObjOfs) & 7) << 12) | 0x8000);
              break;
            }
            case 0xc0: // prim colour tween: count, then the channels in the opcode's low bits (r 1, g 2, b 4, a 8)
            case 0xd0: {
              // env colour tween
              const prim = cls === 0xc0;
              const cur = prim ? pp.primCol : pp.envCol;
              const cnt0 = prim ? pp.primColCount : pp.envColCount;
              if (cnt0 !== 0) freezeCol(cur, prim ? pp.primColTarget : pp.envColTarget, prim ? pp.primColRemain : pp.envColRemain, cnt0);
              const cnt = count();
              const target = cur.slice();
              for (let k = 0; k < 4; k++) if (opcode & (1 << k)) target[k] = u8();
              if (prim) {
                pp.primColCount = cnt;
                pp.primColTarget = target;
                if (cnt === 0) {
                  pp.primCol = target.slice();
                  pp.primColRemain = 0;
                } else pp.primColRemain = cnt;
              } else {
                pp.envColCount = cnt;
                pp.envColTarget = target;
                if (cnt === 0) {
                  pp.envCol = target.slice();
                  pp.envColRemain = 0;
                } else pp.envColRemain = cnt;
              }
              break;
            }
            case 0xe0: {
              // prim and env targets ± the same random a channel
              if (pp.primColCount !== 0) freezeCol(pp.primCol, pp.primColTarget, pp.primColRemain, pp.primColCount);
              if (pp.envColCount !== 0) freezeCol(pp.envCol, pp.envColTarget, pp.envColRemain, pp.envColCount);
              for (let k = 0; k < 4; k++) {
                let r = HSD_Randf();
                r = f(f(s8() * 2) * r);
                pp.primColTarget[k] = clamp255(f(pp.primColTarget[k] + r));
                pp.envColTarget[k] = clamp255(f(pp.envColTarget[k] + r));
              }
              if (pp.primColCount === 0) pp.primCol = pp.primColTarget.slice();
              pp.primColRemain = pp.primColCount;
              if (pp.envColCount === 0) pp.envCol = pp.envColTarget.slice();
              pp.envColRemain = pp.envColCount;
              break;
            }
            case 0xe9: {
              // prim and/or env targets ± a random in `timing` steps, on the chosen channels
              if (pp.primColCount !== 0) freezeCol(pp.primCol, pp.primColTarget, pp.primColRemain, pp.primColCount);
              if (pp.envColCount !== 0) freezeCol(pp.envCol, pp.envColTarget, pp.envColRemain, pp.envColCount);
              const flags = u8();
              const timing = u8();
              const scale = timing !== 0 ? f(Math.trunc(f((timing + 1) * HSD_Randf())) / timing) : HSD_Randf();
              const apply = (k, delta) => {
                if (flags & 0x10) pp.primColTarget[k] = clamp255(f(pp.primColTarget[k] + delta));
                if (flags & 0x20) pp.envColTarget[k] = clamp255(f(pp.envColTarget[k] + delta));
              };
              for (let k = 0; k < 3; k++) if (flags & (1 << k)) apply(k, f(scale * f(s8() * 2)));
              if (flags & 0x08) {
                let a = HSD_Randf();
                const delta = s8();
                a = f(Math.trunc(f((timing + 1) * a)));
                apply(3, f(f(f(delta * 2) * a) / timing));
              }
              if (pp.primColCount === 0) pp.primCol = pp.primColTarget.slice();
              pp.primColRemain = pp.primColCount;
              if (pp.envColCount === 0) pp.envCol = pp.envColTarget.slice();
              pp.envColRemain = pp.envColCount;
              break;
            }
            case 0xe1: {
              // callback (psCallback, the game's own functions)
              const idx = u8();
              pp.callback = idx === 0 ? null : (callbacks[idx - 1] ?? null);
              break;
            }
            case 0xec: {
              // user data
              const idx = u8();
              const v = readF();
              if (pp.gen?.userfunc?.setUserData) pp.gen.userfunc.setUserData(pp, idx, v);
              else if (pp.userdata) pp.userdata[idx] = v;
              break;
            }
            case 0xe2:
              setKind(pp.kind | KIND.TexEdge);
              break;
            case 0xe3:
              pp.palNum = u8();
              break;
            case 0xe4: // TexFlipS: off, on, toggle, random
            case 0xe5: {
              const bit = cls === 0xe4 ? KIND.TexFlipS : KIND.TexFlipT;
              const mode = u8() & 3;
              if (mode === 0) setKind(pp.kind & ~bit);
              else if (mode === 1) setKind(pp.kind | bit);
              else if (mode === 2) setKind(pp.kind ^ bit);
              else setKind(HSD_Randf() < 0.5 ? pp.kind & ~bit : pp.kind | bit);
              break;
            }
            case 0xe6:
              setKind(pp.kind | KIND.DirVec);
              break;
            case 0xe7:
              setKind(pp.kind & ~KIND.DirVec);
              break;
            case 0xe8: {
              // trail: negative switches it off
              const t = readF();
              if (t < 0) setKind(pp.kind & ~KIND.Trail);
              else {
                setKind(pp.kind | KIND.Trail);
                pp.trail = t;
              }
              break;
            }
            case 0xea: // material colour tween (lighting): count, flags (1 rgb, 8 alpha), values
            case 0xeb: {
              // ambient colour tween
              const mat = cls === 0xea;
              const [RGB, A, RGBT, AT, CNT, REM] = mat ? ["matRGB", "matA", "matRGBTarget", "matATarget", "matColCount", "matColRemain"] : ["ambRGB", "ambA", "ambRGBTarget", "ambATarget", "ambColCount", "ambColRemain"];
              if (pp[CNT] !== 0) {
                const step = Math.trunc((pp[REM] << 16) / pp[CNT]);
                pp[RGB] = (((pp[RGBT] << 16) + step * (pp[RGB] - pp[RGBT])) >> 16) & 0xff;
                pp[A] = (((pp[AT] << 16) + step * (pp[A] - pp[AT])) >> 16) & 0xff;
              }
              pp[CNT] = count();
              const flags = u8();
              pp[RGBT] = pp[RGB];
              if (flags & 1) pp[RGBT] = u8();
              if (flags & 8) pp[AT] = u8();
              if (pp[CNT] === 0) {
                pp[RGB] = pp[RGBT];
                pp[REM] = 0;
              } else pp[REM] = pp[CNT];
              break;
            }
            case 0xed: {
              // rotate now by base + random (in `timing` steps)
              let base = readF();
              const range = readF();
              const timing = u8();
              if (timing !== 0) base = f(base + f(f(range * Math.trunc(f((timing + 1) * HSD_Randf()))) / timing));
              else base = f(base + f(range * HSD_Randf()));
              pp.rotateTarget = f(pp.rotateTarget + base);
              pp.rotate = f(pp.rotate + base);
              break;
            }
            case 0xfa: // loop start: count
              pp.loopCount = u8();
              pp.cmdLoopPtr = pc & 0xffff;
              break;
            case 0xfb: // loop end
              pp.loopCount = (pp.loopCount - 1) & 0xff;
              if (pp.loopCount !== 0) pc = pp.cmdLoopPtr;
              break;
            case 0xfc: // mark
              pp.cmdMarkPtr = pc & 0xffff;
              break;
            case 0xfd: // jump to the mark
              pc = pp.cmdMarkPtr;
              break;
            case 0xfe:
            case 0xff: // end: dies this frame
              pp.life = 1;
              operand = 0;
              break exit;
            default:
              break;
          }
        }
        if (operand !== 0) break;
      }
      pp.cmdPtr = pc & 0xffff;
      pp.cmdWait = operand;
    }

    // Life.
    pp.life = (pp.life - 1) & 0xffff;
    if (pp.life === 0) return deleteParticle(pp, prev);

    // Physics.
    if (pp.kind & KIND.Tornado) {
      // round the generator's axis: vel.x the angle, vel.y the radius factor, vel.z the height
      const gp = pp.gen;
      if (gp) {
        const sinA = Math.sin(pp.grav);
        const sinB = Math.sin(pp.fric);
        const cosA = Math.cos(pp.grav);
        const cosB = Math.cos(pp.fric);
        pp.vel.z = f(pp.vel.z + gp.aux[0]);
        let R = Math.abs(gp.radius);
        R = f(R + pp.vel.z * Math.tan(Math.abs(gp.angle)));
        R = f(R * pp.vel.y);
        pp.vel.x = f(pp.vel.x + gp.grav);
        const dd = R * Math.cos(pp.vel.x);
        const e = R * Math.sin(pp.vel.x);
        const vz = pp.vel.z;
        pp.pos.x = f(gp.pos.x + (dd * cosB + vz * sinB));
        pp.pos.y = f(gp.pos.y + (cosB * (vz * sinA) + (sinB * (-dd * sinA) + e * cosA)));
        pp.pos.z = f(gp.pos.z + (cosB * (vz * cosA) + (sinB * (-dd * cosA) - e * sinA)));
      }
    } else {
      if (pp.kind & 1) pp.vel.y = f(pp.vel.y - pp.grav);
      if (pp.kind & 2) {
        pp.vel.x = f(pp.vel.x * pp.fric);
        pp.vel.y = f(pp.vel.y * pp.fric);
        pp.vel.z = f(pp.vel.z * pp.fric);
      }
      pp.pos.x = f(pp.pos.x + pp.vel.x);
      pp.pos.y = f(pp.pos.y + pp.vel.y);
      pp.pos.z = f(pp.pos.z + pp.vel.z);
    }

    // A point JObj that follows this particle.
    if (pp.kind & 0x8000) {
      const j = (pp.kind & 0x7000) >> 12;
      if (!pointJObj[j]) pointJObj[j] = { mtx: identity() };
      const m = pointJObj[j].mtx;
      m[0][3] = pp.pos.x;
      m[1][3] = pp.pos.y;
      m[2][3] = pp.pos.z;
    }

    if (pp.callback && pp.callback(pp) === -1) return deleteParticle(pp, prev);
    return pp.next;
  }

  // The end of hsd_8039930C (delete_particle).
  function deleteParticle(pp, prev) {
    pp.gen?.userfunc?.hookDelete?.(pp);
    if (prev === null) lists[pp.linkNo] = pp.next;
    else prev.next = pp.next;
    const next = pp.next;
    if (pp.gen) pp.gen.numChild--;
    if (pp.appsrt) psRemoveParticleAppSRT(pp);
    psClearPointJObj(pp);
    counts.particles--;
    pp.dead = true;
    return next;
  }

  // ---- particle.c hsd_8039CEAC: every particle of the links not masked out (bit 16 + link skips it).
  function hsd_8039CEAC(mask) {
    let bits = mask;
    for (let i = 0; i < 16; i++) {
      if (!(bits & 0x10000)) {
        let cur = lists[i];
        let prev = null;
        while (cur) {
          const next = hsd_8039930C(cur, prev);
          if (prev === null) {
            if (lists[i] !== next) prev = cur;
          } else if (next !== prev.next) prev = cur;
          cur = next;
        }
      }
      bits >>>= 1;
    }
  }

  // ---- particle.c hsd_8039D0A0: delete a generator's particles at once.
  function hsd_8039D0A0(gen) {
    let prev = null;
    let prt = lists[gen.linkNo];
    while (prt) {
      const next = prt.next;
      if (prt.idnum === gen.idnum && prt.gen === gen) {
        prt.gen?.userfunc?.hookDelete?.(prt);
        if (prev === null) lists[gen.linkNo] = prt.next;
        else prev.next = prt.next;
        gen.numChild--;
        if (prt.appsrt) psRemoveParticleAppSRT(prt);
        psClearPointJObj(prt);
        counts.particles--;
        prt.dead = true;
      } else prev = prt;
      prt = next;
    }
  }

  // ---- generator.c hsd_8039D9C8: a new generator, put in the list after the one being updated.
  function hsd_8039D9C8() {
    counts.generators++;
    counts.peakGenerators = Math.max(counts.peakGenerators, counts.generators);
    /** @type {any} */
    const gen = {
      next: null,
      kind: 0,
      random: 0,
      count: 0,
      jobj: null,
      genLife: 0,
      type: 0,
      bank: 0,
      linkNo: 0,
      texGroup: 0,
      idnum: 0,
      life: 0,
      cmdList: null,
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      grav: 0,
      fric: 0,
      size: 0,
      radius: 0,
      angle: 0,
      numChild: 0,
      appsrt: null,
      userfunc: null,
      // The aux union (0x60): disc {min, max}, line {x2, y2, z2}, tornado {vel}, rect {x, y, z, xx, xy, xz, yx, yy,
      // yz, zx, zy, zz}, cone {min, max, height}, sphere {speed, latMid, latRange, lonMid, lonRange}, by slot.
      aux: new Array(12).fill(0),
      rectFlag: 0,
    };
    if (genCursor === null || genCursor.next === null) {
      if (genHead === null) genHead = gen;
      else {
        gen.next = genHead.next;
        genHead.next = gen;
      }
    } else {
      gen.next = genCursor.next.next;
      genCursor.next.next = gen;
    }
    gen.idnum = psGetNewIDNum();
    return gen;
  }

  // ---- generator.c hsd_8039F05C: a generator from a program.
  function hsd_8039F05C(linkNo, bankNo, idx) {
    if (bankNo >= 0x41 || linkNo >= 8) return null;
    const bank = bankOf(bankNo);
    const c = cmdListOf(bank, idx);
    if (!c) return null;
    const gen = hsd_8039D9C8();
    gen.type = c.type;
    gen.bank = bankNo;
    gen.linkNo = linkNo;
    gen.kind = c.kind >>> 0;
    gen.texGroup = c.texGroup & 0xff;
    gen.life = c.life;
    gen.genLife = c.genLife;
    gen.vel = { x: f(c.vx), y: f(c.vy), z: f(c.vz) };
    gen.grav = f(c.grav);
    gen.fric = f(c.fric);
    gen.size = f(c.size);
    gen.cmdList = c.code ?? c.bytes;
    gen.radius = f(c.radius);
    gen.angle = f(c.angle);
    gen.random = f(c.random);
    if (gen.kind & 0x100) {
      if (gen.random < 0) gen.count = f(1 + gen.random) > FLT_EPSILON ? 1 : 0;
      else gen.count = f(0.9999999);
    } else if (gen.random < 0) gen.count = 0;
    else gen.count = HSD_Randf();
    const tg = bank.texGroups?.[gen.texGroup];
    if (tg && tg.palflag !== 0) gen.kind = (gen.kind | 0x10) >>> 0;
    gen.jobj = null;
    gen.numChild = 0;
    const a = gen.aux;
    switch (gen.type & 0xf) {
      case 0:
      case 3:
      case 4:
        if (c.param1 === 0 && c.param2 === 0) {
          a[0] = 0;
          a[1] = f(6.2831855);
        } else {
          a[0] = f(c.param1);
          a[1] = f(c.param2);
        }
        break;
      case 1:
        a[0] = f(c.param1);
        a[1] = f(c.param2);
        a[2] = f(c.param3);
        break;
      case 2:
        break;
      case 6:
      case 7:
        if (c.param1 === 0 && c.param2 === 0) {
          a[0] = 0;
          a[1] = f(6.2831855);
        } else {
          a[0] = f(c.param1);
          a[1] = f(c.param2);
        }
        a[2] = f(c.param3);
        break;
      case 5:
        a[3] = a[0] = f(c.param1);
        a[7] = a[1] = f(c.param2);
        a[11] = a[2] = f(c.param3);
        a[10] = a[9] = a[8] = a[6] = a[5] = a[4] = 0;
        gen.rectFlag = (c.param1 < 0 ? 1 : 0) | (c.param2 < 0 ? 2 : 0) | (c.param3 < 0 ? 4 : 0);
        break;
      case 8: {
        const v = gen.vel;
        a[0] = f(Math.sqrt(v.z * v.z + (v.x * v.x + v.y * v.y)));
        const mag = f(Math.sqrt(v.x * v.x + v.z * v.z));
        a[1] = mag < FLT_MIN ? (v.y >= 0 ? f(1.5707964) : f(-1.5707964)) : f(Math.atan2(v.y, mag));
        a[3] = f(atan2g(v.z, v.x));
        a[2] = f(c.param1);
        if (a[2] < 0) {
          a[2] = -a[2];
          a[0] = -a[0];
        }
        a[4] = f(c.param2);
        break;
      }
      default:
        break; // hsd_804D78EC: no hook for other shapes in Melee
    }
    if (gen.kind & 0x20000) {
      gen.type |= 0x800;
      gen.appsrt = psAddGeneratorAppSRT(0, gen.idnum);
      gen.appsrt.xA2 = 1;
      gen.appsrt.gp = gen;
    }
    // hsd_804D7900 (efLib_Cb_PtclAppSRTHook) only gives a few bank-0 programs the game's own callbacks.
    return gen;
  }

  // ---- generator.c hsd_8039D3AC: remove a generator, unless it still has particles (then it waits, emitting none).
  function hsd_8039D3AC(gen, prev) {
    if (gen.type & 0x80) hsd_8039D0A0(gen);
    if (gen.numChild !== 0) {
      gen.random = 0;
      gen.genLife = 1;
      return gen;
    }
    if (gen.type & 0x100 && gen.jobj && gen.type & 0x1800) {
      const srt = gen.appsrt;
      if (srt && srt.gp === gen && srt.usedCount !== 1) {
        gen.random = 0;
        gen.genLife = 1;
        return gen;
      }
    }
    if (prev === null) genHead = gen.next;
    else prev.next = gen.next;
    if (gen.appsrt) psRemoveGeneratorSRT(gen);
    gen.jobj = null;
    counts.generators--;
    gen.dead = true;
    return prev;
  }

  // ---- generator.c hsd_8039DAD4: emit the generator's whole count (one particle a unit) by its shape.
  function hsd_8039DAD4(gen) {
    if (gen.count < 1) return gen.count;
    const a = gen.aux;
    const velCopy = [gen.vel.x, gen.vel.y, gen.vel.z];
    const speed = f(Math.sqrt(velCopy[2] * velCopy[2] + (velCopy[0] * velCopy[0] + velCopy[1] * velCopy[1])));
    let rot = identity();
    const shape = gen.type & 0xf;
    let angle1 = 0;
    let angle3 = 0;

    // The JObj's rotation (type 0x400), unless the generator faces the camera or has an AppSRT.
    if (gen.type & 0x100 && gen.jobj && gen.type & 0x400 && !(gen.kind & 0x30000)) {
      const m = gen.jobj.mtx;
      const c0 = normalize(col(m, 0));
      const c1 = normalize(col(m, 1));
      const c2 = normalize(col(m, 2));
      rot = [
        [c0[0], c1[0], c2[0], 0],
        [c0[1], c1[1], c2[1], 0],
        [c0[2], c1[2], c2[2], 0],
      ];
    }
    // Facing the camera (kind 0x10000).
    if (gen.kind & 0x10000 && camera) {
      let look = normalize([camera.eye[0] - gen.pos.x, camera.eye[1] - gen.pos.y, camera.eye[2] - gen.pos.z]);
      let up = normalize(camera.up);
      const c1 = cross(up, look);
      up = cross(look, c1);
      rot = [
        [c1[0], up[0], look[0], rot[0][3]],
        [c1[1], up[1], look[1], rot[1][3]],
        [c1[2], up[2], look[2], rot[2][3]],
      ];
    }
    // Along the velocity (all shapes but the line).
    if (shape !== 1 && speed > 1.1920929e-7) {
      const vn = normalize([gen.vel.x, gen.vel.y, gen.vel.z]);
      const az = atan2g(vn[1], vn[2]);
      const sA = Math.sin(az);
      const cA = Math.cos(az);
      const el = atan2g(vn[0], vn[1] * sA + vn[2] * cA);
      const sE = Math.sin(el);
      const cE = Math.cos(el);
      const trig = [
        [cE, 0, sE, 0],
        [-sA * sE, cA, sA * cE, 0],
        [-cA * sE, -sA, cA * cE, 0],
      ];
      rot = concat(rot, trig);
    }
    // Tornado: the rotation as two angles.
    if (shape === 2) {
      angle1 = atan2g(rot[1][2], rot[2][2]);
      const comb = rot[2][2] * Math.cos(angle1) + rot[1][2] * Math.sin(angle1);
      angle3 = atan2g(rot[0][2], comb);
    }
    // Evenly spaced angles (a negative `angle`), from a random start.
    let angleStep = 0;
    let curAngle = 0;
    if (gen.angle < 0) {
      const n = Math.trunc(gen.count);
      if (shape === 0 || shape === 3 || shape === 4 || shape === 6 || shape === 7) {
        const rnd = HSD_Randf();
        angleStep = f((a[1] - a[0]) / n);
        curAngle = f(angleStep * rnd + a[0]);
      } else {
        const rnd = HSD_Randf();
        curAngle = f(PI * rnd * 2);
        angleStep = f((2 * PI) / n);
      }
    }

    const emit = (p, v, kind = gen.kind, size = gen.size, grav = gen.grav, fric = gen.fric) =>
      // hsd_80398F0C
      psGenerateParticle0(null, gen.linkNo, gen.bank, kind, gen.texGroup, gen.cmdList, gen.life, 0, p[0], p[1], p[2], v[0], v[1], v[2], size, grav, fric, gen, 1);

    while (gen.count >= 1) {
      switch (shape) {
        case 0: // point / disc
        case 3: // disc, area-even, speed by radius
        case 4: // disc, area-even
        case 6: // cone
        case 7: {
          // cylinder
          let dist;
          let radius;
          if (gen.radius < 0) {
            dist = -gen.radius;
            radius = 1;
          } else {
            radius = HSD_Randf();
            if (shape === 3 || shape === 4) radius = f(Math.sqrt(radius));
            dist = f(radius * gen.radius);
          }
          let cone;
          if (shape === 6) {
            if (gen.angle < 0) {
              curAngle = f(curAngle + angleStep);
              if (Math.abs(dist) < FLT_MIN) cone = a[2] >= 0 ? -gen.angle : f(PI - gen.angle);
              else cone = f(PI_2 - Math.atan2(a[2], dist) - gen.angle);
            } else {
              curAngle = a[0];
              const rnd = HSD_Randf();
              cone = f(a[1] - curAngle);
              curAngle = f(cone * rnd + curAngle);
              if (Math.abs(dist) < FLT_MIN) cone = a[2] >= 0 ? gen.angle : f(PI + gen.angle);
              else cone = f(gen.angle + (PI_2 - Math.atan2(a[2], dist)));
            }
          } else if (shape === 7) {
            if (gen.angle < 0) {
              cone = f(PI_2 - gen.angle);
              curAngle = f(curAngle + angleStep);
            } else {
              curAngle = a[0];
              const rnd = HSD_Randf();
              cone = f(a[1] - curAngle);
              curAngle = f(cone * rnd + curAngle);
              cone = f(PI_2 + gen.angle);
            }
          } else if (gen.angle < 0) {
            curAngle = f(curAngle + angleStep);
            cone = f(radius * -gen.angle);
          } else {
            curAngle = a[0];
            const rnd = HSD_Randf();
            cone = f(radius * gen.angle);
            curAngle = f(f(a[1] - curAngle) * rnd + curAngle);
          }
          let p = [dist * Math.cos(curAngle), dist * Math.sin(curAngle), 0];
          if (shape === 6 || shape === 7) {
            p[2] = HSD_Randf();
            if (shape === 6) {
              p[0] *= 1 - p[2];
              p[1] *= 1 - p[2];
            }
            p[2] *= a[2];
          }
          const sinC = speed * Math.sin(cone);
          let v = [sinC * Math.cos(curAngle), sinC * Math.sin(curAngle), speed * Math.cos(cone)];
          if (shape === 3) v = v.map((x) => x * radius);
          p = multVec(rot, p);
          p = [p[0] + gen.pos.x, p[1] + gen.pos.y, p[2] + gen.pos.z];
          v = multVec(rot, v);
          emit(p, v);
          break;
        }
        case 1: {
          // line from the generator to (x2, y2, z2)
          const rnd = HSD_Randf();
          let p = multVec(rot, [rnd * a[0], rnd * a[1], rnd * a[2]]);
          p = [p[0] + gen.pos.x, p[1] + gen.pos.y, p[2] + gen.pos.z];
          emit(p, multVec(rot, velCopy));
          break;
        }
        case 2: {
          // tornado: the particle keeps (angle, radius factor, height) in its velocity
          const r = gen.radius < 0 ? 1 : HSD_Randf();
          if (gen.angle < 0) curAngle = f(curAngle + angleStep);
          else curAngle = f(2 * (PI * HSD_Randf()));
          a[0] = speed;
          emit([0, 0, 0], [curAngle, r, 0], (gen.kind | 4) >>> 0, gen.size, angle1, angle3);
          break;
        }
        case 5: {
          // box (on its faces, by rectFlag)
          let p = [HSD_Randf(), HSD_Randf(), HSD_Randf()];
          const edge = (x) => (x > 0.5 ? 1 : 0);
          switch (gen.rectFlag) {
            case 1:
              p[0] = edge(p[0]);
              break;
            case 2:
              p[1] = edge(p[1]);
              break;
            case 3: {
              const rnd = HSD_Randf();
              if (rnd > a[0] / (a[0] + a[1])) p[1] = edge(p[1]);
              else p[0] = edge(p[0]);
              break;
            }
            case 4:
              p[2] = edge(p[2]);
              break;
            case 5: {
              const rnd = HSD_Randf();
              if (rnd > a[0] / (a[0] + a[2])) p[2] = edge(p[2]);
              else p[0] = edge(p[0]);
              break;
            }
            case 6: {
              const rnd = HSD_Randf();
              if (rnd > a[1] / (a[1] + a[2])) p[2] = edge(p[2]);
              else p[1] = edge(p[1]);
              break;
            }
            case 7: {
              const rnd = HSD_Randf();
              const [c2, b2, a2] = [a[0], a[1], a[2]];
              const r0 = 1 / (c2 * (b2 + a2) + b2 * a2);
              if (rnd < r0 * (c2 * b2)) p[2] = edge(p[2]);
              else if (rnd > 1 - r0 * (c2 * a2)) p[1] = edge(p[1]);
              else p[0] = edge(p[0]);
              break;
            }
            default:
              break;
          }
          p = p.map((x) => x - 0.5);
          // rect xx xy xz yx yy yz zx zy zz = aux 3..11
          const t = [a[3] * p[0] + a[6] * p[1] + a[9] * p[2], a[4] * p[0] + a[7] * p[1] + a[10] * p[2], a[5] * p[0] + a[8] * p[1] + a[11] * p[2]];
          p = multVec(rot, t);
          p = [p[0] + gen.pos.x, p[1] + gen.pos.y, p[2] + gen.pos.z];
          const mag = Math.sqrt(a[9] * a[9] + a[10] * a[10] + a[11] * a[11]);
          const s = speed / mag;
          emit(p, multVec(rot, [a[9] * s, a[10] * s, a[11] * s]));
          break;
        }
        case 8: {
          // sphere
          const r0 = a[2];
          let lat;
          if (r0 === 0 || Math.abs(r0 - PI) < 0.001) {
            lat = f(PI_2 * f(Math.sqrt(HSD_Randf())));
            if (HSD_Randf() < 0.5) lat = f(PI - lat);
          } else {
            lat = f(a[2] * f(Math.sqrt(HSD_Randf())));
          }
          const lon = f(2 * (PI * HSD_Randf()));
          let dist;
          if (gen.radius < 0) dist = -gen.radius;
          else dist = f(gen.radius * f(Math.sqrt(HSD_Randf())));
          const dir = [Math.sin(lat) * Math.cos(lon), Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
          const e = multVec(rot, dir);
          let v = [e[0] * a[0], e[1] * a[0], e[2] * a[0]];
          if (gen.radius >= 0 && a[0] < 0) {
            const s = dist / gen.radius;
            v = v.map((x) => x * s);
          }
          emit([dist * e[0] + gen.pos.x, dist * e[1] + gen.pos.y, dist * e[2] + gen.pos.z], v);
          break;
        }
        default:
          break; // hsd_804D78E8: no hook in Melee
      }
      gen.count = f(gen.count - 1);
    }
    return gen.count;
  }

  // ---- generator.c hsd_8039EE24: every generator of the links not masked out.
  function hsd_8039EE24(mask) {
    // (hsd_804D78F4, the generators made by hsd_8039F6CC, is left out: the effects use hsd_8039EFAC.)
    let gen = genHead;
    genCursor = null;
    while (gen) {
      if (mask & (1 << (gen.linkNo + 16)) || gen.kind & 0x800) {
        genCursor = gen;
        gen = gen.next;
        continue;
      }
      followJObj(gen, false);
      if (gen.random < 0) gen.count = f(gen.count - gen.random);
      else gen.count = f(gen.count + f(gen.random * HSD_Randf()));
      if (gen.count >= 1) gen.count = hsd_8039DAD4(gen);
      if (gen.genLife !== 0) {
        gen.genLife = (gen.genLife - 1) & 0xffff;
        if (gen.genLife === 0) {
          genCursor = hsd_8039D3AC(gen, genCursor);
          gen = genCursor !== null ? genCursor.next : genHead;
          continue;
        }
      }
      genCursor = gen;
      gen = gen.next;
    }
  }

  // ---- psdisp.c particleSort: the display pass regroups each list by (TexEdge, kind bits 25-27), edges first,
  // and writes the new order back into the list (which is the order the next frame updates them in).
  function particleSort(linkNo) {
    let cur = lists[linkNo];
    if (!cur) return;
    const heads = new Array(16).fill(null);
    const tails = new Array(16).fill(null);
    const bucketOf = (k) => ((k >>> 25) & 7) + (k & 8 ? 0 : 8);
    let b = bucketOf(cur.kind);
    heads[b] = cur;
    let nx = cur.next;
    while (nx) {
      if ((cur.kind ^ nx.kind) & 0x0e000008) {
        tails[b] = cur;
        b = bucketOf(nx.kind);
        if (heads[b] === null) heads[b] = nx;
        else tails[b].next = nx;
      }
      cur = nx;
      nx = nx.next;
    }
    tails[b] = cur;
    let edgeHead = null;
    let edgeTail = null;
    let xluHead = null;
    let xluTail = null;
    for (let i = 0; i < 8; i++) {
      if (!heads[i]) continue;
      if (!edgeHead) edgeHead = heads[i];
      else edgeTail.next = heads[i];
      edgeTail = tails[i];
    }
    for (let i = 8; i < 16; i++) {
      if (!heads[i]) continue;
      if (!xluHead) xluHead = heads[i];
      else xluTail.next = heads[i];
      xluTail = tails[i];
    }
    let head = null;
    if (edgeTail) {
      head = edgeHead;
      edgeTail.next = xluHead;
    }
    if (xluTail) {
      if (!head) head = xluHead;
      xluTail.next = null;
    }
    lists[linkNo] = head;
  }

  // ---- The AppSRT's matrix for the frame (psDispSubAppSRT's head): HSD_MtxSRT unless STILL; ONCE turns STILL.
  function appsrtFrame(srt) {
    if (srt.frameNum === psFrameNum) return;
    if (srt.status !== 2) srt.mmtx = mtxSRT(srt.scale, srt.rot, srt.translate);
    if (srt.status === 1) srt.status = 2;
    srt.frameNum = psFrameNum;
  }
  /** Where a particle-space point is in the world, and the AppSRT's scale of the quad (x94, x98). */
  function toWorld(pp, p) {
    const srt = pp.appsrt;
    if (!srt) return { p, scale: [1, 1] };
    appsrtFrame(srt);
    if (srt.xA2) {
      // The view-space position of the AppSRT's translation, plus the particle's position in view axes (scaled by
      // the view's own scale): with the identity view, translation + position.
      const t = multVec(viewMtx, [srt.translate.x, srt.translate.y, srt.translate.z]);
      const vs = mtxGetScale(viewMtx);
      const vp = [t[0] + vs.x * p[0], t[1] + vs.y * p[1], t[2] + vs.z * p[2]];
      return { p: invView(vp), scale: [vs.x, vs.y] };
    }
    const vm = concat(viewMtx, srt.mmtx);
    return { p: multVec(srt.mmtx, p), scale: [Math.hypot(...col(vm, 0)), Math.hypot(...col(vm, 1))] };
  }
  function invView(vp) {
    // the inverse of a rigid view matrix (rotation transposed)
    const m = viewMtx;
    const d = [vp[0] - m[0][3], vp[1] - m[1][3], vp[2] - m[2][3]];
    return [m[0][0] * d[0] + m[1][0] * d[1] + m[2][0] * d[2], m[0][1] * d[0] + m[1][1] * d[1] + m[2][1] * d[2], m[0][2] * d[0] + m[1][2] * d[1] + m[2][2] * d[2]];
  }

  // psdisp.c calcTornadoLastPos: a tornado particle's position a frame ago.
  function calcTornadoLastPos(pp) {
    const gp = pp.gen;
    if (!gp) return [pp.pos.x, pp.pos.y, pp.pos.z];
    const sina = Math.sin(pp.grav);
    const sinb = Math.sin(pp.fric);
    const cosa = Math.cos(pp.grav);
    const cosb = Math.cos(pp.fric);
    const vz0 = pp.vel.z - gp.aux[0];
    const vx0 = pp.vel.x - gp.grav;
    let r = Math.abs(gp.radius);
    r += vz0 * Math.tan(Math.abs(gp.angle));
    r *= pp.vel.y;
    const px = r * Math.cos(vx0);
    const py = r * Math.sin(vx0);
    const pz = vz0;
    return [px * cosb + pz * sinb + gp.pos.x, -px * sina * sinb + py * cosa + pz * sina * cosb + gp.pos.y, -px * cosa * sinb - py * sina + pz * cosa * cosb + gp.pos.z];
  }

  // psdisp.c getColorPrimEnv: the colour a tween has reached.
  const tweenCol = (cur, target, remain, cnt) => {
    if (!cnt) return cur.slice();
    const scale = Math.trunc((65536 * remain) / cnt);
    return cur.map((c, k) => (((target[k] << 16) + (c - target[k]) * scale) >> 16) & 0xff);
  };

  /** One particle's draw state (see the header of `billboardQuad` for how psdisp.c draws it). */
  function drawState(pp) {
    const local = [pp.pos.x, pp.pos.y, pp.pos.z];
    const prevLocal = pp.kind & KIND.Tornado ? calcTornadoLastPos(pp) : [pp.pos.x - pp.vel.x, pp.pos.y - pp.vel.y, pp.pos.z - pp.vel.z];
    const w = toWorld(pp, local);
    const prev = toWorld(pp, prevLocal).p;
    let a0 = pp.aCmpParam1;
    let a1 = pp.aCmpParam2;
    if (pp.aCmpCount !== 0) {
      const s = Math.trunc((65536 * pp.aCmpRemain) / pp.aCmpCount);
      a0 = (((pp.aCmpParam1Target << 16) + s * (pp.aCmpParam1 - pp.aCmpParam1Target)) >> 16) & 0xff;
      a1 = (((pp.aCmpParam2Target << 16) + s * (pp.aCmpParam2 - pp.aCmpParam2Target)) >> 16) & 0xff;
    }
    const k = pp.kind;
    return {
      pos: { x: w.p[0], y: w.p[1], z: w.p[2] },
      prevPos: { x: prev[0], y: prev[1], z: prev[2] },
      localPos: { ...pp.pos },
      vel: { ...pp.vel },
      size: pp.size,
      // psdisp: the quad's half-extents along the camera's right and up (AppSRT scale × size)
      extent: [w.scale[0] * pp.size, w.scale[1] * pp.size],
      visible: !(pp.size < FLT_EPSILON),
      rotate: pp.rotate,
      primCol: tweenCol(pp.primCol, pp.primColTarget, pp.primColRemain, pp.primColCount),
      envCol: tweenCol(pp.envCol, pp.envColTarget, pp.envColRemain, pp.envColCount),
      texGroup: pp.texGroup,
      poseNum: pp.poseNum,
      palNum: pp.palNum,
      textured: !!(k & KIND.DispTexture),
      kind: k >>> 0,
      blend: (k >>> 22) & 3, // 0: src·a + dst·(1-a); 1: additive (src·a + dst)
      bucket: (k >>> 25) & 7,
      texEdge: !!(k & KIND.TexEdge),
      alphaCompare: { comp0: (pp.aCmpMode >> 3) & 7, ref0: a0, op: (pp.aCmpMode >> 6) & 3, comp1: pp.aCmpMode & 7, ref1: a1 },
      bank: pp.bank,
      linkNo: pp.linkNo,
      trail: pp.trail,
      life: pp.life,
      idnum: pp.idnum,
      appsrt: !!pp.appsrt,
    };
  }

  // ---- The public face

  /**
   * hsd_8039EFAC(linkNo, bank, id, jobj): a generator from program `id` (the C's index: the bank's `num` + the
   * program's place), attached to a JObj made from `transform` (3 × 4 or 4 × 4 rows) or `pos`. Move it later by
   * changing `gen.jobj.mtx`. `appSRT: true` does what efLib_CreateGenerator_Attach_AddAppSRT adds (an AppSRT that
   * follows the JObj; particles in its space).
   * @param {number} bankIndex
   * @param {number} id
   * @param {{ pos?: number[] | { x: number, y: number, z: number }, transform?: any, linkNo?: number, appSRT?: boolean }} [opts]
   * @returns {any}
   */
  function spawnGenerator(bankIndex, id, opts = {}) {
    const { pos, transform, linkNo = 0, appSRT = false } = opts;
    let mtx = toMtx(transform);
    if (!mtx) {
      mtx = identity();
      if (pos) {
        const p = Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z];
        mtx[0][3] = p[0];
        mtx[1][3] = p[1];
        mtx[2][3] = p[2];
      }
    }
    const gen = hsd_8039F05C(linkNo, bankIndex, id);
    if (!gen) return null;
    gen.jobj = { mtx };
    gen.type |= gen.kind & 0x20000 ? 0x500 : 0x700;
    if (appSRT) {
      if (!gen.appsrt) gen.appsrt = psAddGeneratorAppSRT(0, gen.idnum);
      gen.appsrt.gp = gen;
      gen.type &= 0xfffff9ff;
      gen.type |= 0x800;
    }
    return gen;
  }

  /**
   * A generator placed once, not on a joint (round 1108): eflib.c efLib_CreateGenerator_AddAppSRT (hsd_8039F05C, then
   * an AppSRT with status 1) and ef/inlines.h Effect_SetGeneratorPos / Effect_SetGeneratorScale, as Sheik's Vanish
   * (efsync.c 0x504, 0x505) starts its puffs at her hip, sized as she is.
   */
  function spawnGeneratorAppSRT(bankIndex, id, { translate = [0, 0, 0], scale = 1, status = 1 } = {}) {
    const gen = hsd_8039F05C(0, bankIndex, id);
    if (!gen) return null;
    if (!gen.appsrt) gen.appsrt = psAddGeneratorAppSRT(status, gen.idnum);
    gen.appsrt.gp = gen;
    gen.appsrt.translate = { x: f(translate[0]), y: f(translate[1]), z: f(translate[2]) };
    gen.appsrt.scale = { x: f(scale), y: f(scale), z: f(scale) };
    return gen;
  }

  /**
   * One game frame: efLib_particles_proc_main (particles, then generators, of every link but 1 and 2), then
   * efLib_particles_proc_aux (every link but 0), then the display pass's sort of links 0-2.
   */
  function step() {
    hsd_8039CEAC(0x20000 | 0x40000);
    hsd_8039EE24(0x20000 | 0x40000);
    hsd_8039CEAC(0x10000);
    hsd_8039EE24(0x10000);
    // psDispParticles: sw 0 moves psFrameNum on (once for each of the two effect GObjs), then each link is sorted.
    for (let n = 0; n < 2; n++) psFrameNum = psFrameNum < 0xff ? psFrameNum + 1 : 1;
    for (let l = 0; l < 3; l++) particleSort(l);
    frame++;
  }

  /** Every live particle's draw state, in list (draw) order, links 0-15. */
  function particles() {
    const out = [];
    for (let l = 0; l < 16; l++) for (let pp = lists[l]; pp; pp = pp.next) out.push(drawState(pp));
    return out;
  }

  /** The live generators, in list order. */
  function generators() {
    const out = [];
    for (let g = genHead; g; g = g.next) out.push(g);
    return out;
  }

  return {
    spawnGenerator,
    spawnGeneratorAppSRT,
    step,
    particles,
    generators,
    /** The raw particle objects (HSD_Particle's fields), in list order. */
    rawParticles: () => {
      const out = [];
      for (let l = 0; l < 16; l++) for (let pp = lists[l]; pp; pp = pp.next) out.push(pp);
      return out;
    },
    rng,
    counts,
    pointJObj,
    get frame() {
      return frame;
    },
    // The C functions, for tests and for driving it by hand.
    hsd_8039F05C,
    hsd_8039CEAC,
    hsd_8039EE24,
    psGenerateParticle0,
    particleSort,
  };
}

/**
 * The quad psdisp.c (psDispSub, psDispSubAppSRT, psDispSubMakePolygon) draws for a particle's draw state, given the
 * camera's world right and up axes (unit vectors).
 * - Billboard axes (psUpdateBillboardAxes): A = (R + U) × extent, B = (R − U) × extent; corners pos − A, pos − B,
 *   pos + A, pos + B: a square 2 × size across (× the AppSRT's scale).
 * - Rotation: by `rotate`; with Trail or DirVec, by the angle of the particle's screen motion (atan2(x, y) of
 *   pos − prevPos on R and U, measured from up toward right), plus `rotate` for DirVec; turned round the axis A × B
 *   (into the screen), when |angle| > 0.01.
 * - Trail: the two corners pos − A and pos + B move to prevPos, and their alpha is × trail.
 * - Texture coordinates: billboard_tex0_u8 by TexFlipS/T; MirrorS/MirrorT double s/t with mirrored wrap (and t + 1
 *   for MirrorT), clamped otherwise.
 * Screen direction here is the orthographic one (R·d, U·d); the game projects both ends for a perspective camera.
 * @param {any} p a draw state from particles()
 * @param {{ right?: number[], up?: number[] }} [axes]
 */
export function billboardQuad(p, axes = {}) {
  const R = axes.right ?? [1, 0, 0];
  const U = axes.up ?? [0, 1, 0];
  const [ex, ey] = p.extent;
  let A = [0, 1, 2].map((i) => R[i] * ex + U[i] * ey);
  let B = [0, 1, 2].map((i) => R[i] * ex - U[i] * ey);
  const pos = [p.pos.x, p.pos.y, p.pos.z];
  const prev = [p.prevPos.x, p.prevPos.y, p.prevPos.z];
  let angle = p.rotate;
  if (p.kind & (KIND.Trail | KIND.DirVec)) {
    const d = [pos[0] - prev[0], pos[1] - prev[1], pos[2] - prev[2]];
    const x = dot(R, d);
    const y = dot(U, d);
    angle = Math.abs(y) < FLT_MIN ? (x >= 0 ? 1.5707964 : -1.5707964) : Math.atan2(x, y);
    if (p.kind & KIND.DirVec) angle += p.rotate;
  }
  if (Math.abs(angle) > 0.01) {
    // PSMTXRotAxisRad round A × B
    const k = normalize(cross(A, B));
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const rotV = (v) => {
      const kv = cross(k, v);
      const kd = dot(k, v) * (1 - c);
      return [0, 1, 2].map((i) => v[i] * c + kv[i] * s + k[i] * kd);
    };
    A = rotV(A);
    B = rotV(B);
  }
  const trail = !!(p.kind & KIND.Trail);
  const base = trail ? prev : pos;
  const corners = [
    [base[0] - A[0], base[1] - A[1], base[2] - A[2]],
    [pos[0] - B[0], pos[1] - B[1], pos[2] - B[2]],
    [pos[0] + A[0], pos[1] + A[1], pos[2] + A[2]],
    [base[0] + B[0], base[1] + B[1], base[2] + B[2]],
  ];
  const set = (p.kind >>> 16) & 0xc;
  const ms = p.kind & KIND.MirrorS ? 2 : 1;
  const mt = p.kind & KIND.MirrorT ? 2 : 1;
  const uv = [0, 1, 2, 3].map((i) => [BILLBOARD_TEX0[(set + i) * 2] * ms, BILLBOARD_TEX0[(set + i) * 2 + 1] * mt + (p.kind & KIND.MirrorT ? 1 : 0)]);
  const alpha = trail ? [p.trail, 1, 1, p.trail] : [1, 1, 1, 1];
  return { corners, uv, alpha, wrap: [p.kind & KIND.MirrorS ? "mirror" : "clamp", p.kind & KIND.MirrorT ? "mirror" : "clamp"] };
}
