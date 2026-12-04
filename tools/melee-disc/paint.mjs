// Coloured figures (round 1041, Matthew: "try harder to make the characters look good in the games, the more accurate
// the better, they don't have to just be outlines"): a frame of a character drawn as the game draws it, small and side
// on: its own textures and material colours, lit by one light, from the same posed model the outlines come from
// (outlineLib.mjs). Each frame becomes a little picture; build-sprites.mjs packs them into one sheet per character.
//
// How a frame is painted: the model is posed (as for the outlines), each triangle is filled into a grid at twice the
// final size keeping the nearest one in each cell (the camera looks along the model's X, nearest = smallest X), and
// each cell takes the colour at that point of the nearest triangle: its texture coordinates and normal blended from
// the triangle's corners, the textures applied as the mesh's material says (replace, modulate or blend; textures made
// for reflections or shine are left out), then lit (an ambient part plus a light from the camera's side, up and in
// front, as the game's stages light fighters from the front). The grid is then halved (each cell the average of four)
// so edges are smooth.
import { ROOT } from "./outlineLib.mjs";
import { valueAt } from "./figatree.mjs";
import { apply, mul, place, worldMatrices } from "./model.mjs";
import { sample } from "./texture.mjs";

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
// Toward the light, in the model's space before it's turned to face right: the camera is at -X (nearest = smallest X),
// up is +Y, and +Z is the way the character faces (to the right on screen). From the front, above, a little ahead.
const LIGHT = norm([-0.75, 0.6, 0.35]);
const AMBIENT = 0.5;
const DIFFUSE = 0.65;

/** A vertex's normal in the world (direction only), posed like `place`. */
export function placeNormal(v, joints, world) {
  if (!v.nrm) return null;
  const rot = (m, n) => [m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[4] * n[0] + m[5] * n[1] + m[6] * n[2], m[8] * n[0] + m[9] * n[1] + m[10] * n[2]];
  if (v.bind) {
    if (v.bind.length === 1) return rot(world[v.bind[0][0]], v.nrm);
    const out = [0, 0, 0];
    for (const [ji, w] of v.bind) {
      const m = joints[ji].invBind ? mul(world[ji], joints[ji].invBind) : world[ji];
      const q = rot(m, v.nrm);
      out[0] += q[0] * w;
      out[1] += q[1] * w;
      out[2] += q[2] * w;
    }
    return out;
  }
  return rot(world[v.joint], v.nrm);
}

/** The pose on frame `f`, as outlineLib.mjs frameShapes makes it (the root's travel across left out). */
export function poseWorld(model, tracks, f, hang) {
  return worldMatrices(model.joints, (j) => {
    const t = tracks.joints[j];
    if (hang.has(j)) return { hang: hang.get(j) };
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    const pos = [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])];
    if (j === 1) pos[2] = jt.pos[2];
    if (j === 1 && ROOT.still) pos.fill(0); // the replay player's pose: the root's translation is in the position
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos, scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
}

/** One mesh's colour at a point: its material and textures at texture coordinates `uv`, before lighting (0-255). */
export function surface(mat, uv) {
  let c = [mat.diffuse[0] * 255, mat.diffuse[1] * 255, mat.diffuse[2] * 255];
  let alpha = 255;
  for (const t of mat.textures) {
    if (t.coord !== 0 || !(t.lightmap & 0x10)) continue; // reflections and shine maps: left out
    const st = uv[t.set];
    if (!st) continue;
    const s = sample(t, st[0] * t.repeat[0] * (t.scale[0] || 1), (st[1] ?? 0) * t.repeat[1] * (t.scale[1] || 1));
    if (t.op === 5 || t.op === 0) c = [s[0], s[1], s[2]];
    else if (t.op === 4) c = [(c[0] * s[0]) / 255, (c[1] * s[1]) / 255, (c[2] * s[2]) / 255];
    else if (t.op === 3) {
      const k = t.blend;
      c = [c[0] + (s[0] - c[0]) * k, c[1] + (s[1] - c[1]) * k, c[2] + (s[2] - c[2]) * k];
    } else if (t.op === 7) c = [Math.min(255, c[0] + s[0]), Math.min(255, c[1] + s[1]), Math.min(255, c[2] + s[2])];
    if (t.alphaOp === 5 || t.alphaOp === 4) alpha = t.alphaOp === 5 ? s[3] : (alpha * s[3]) / 255;
  }
  return [c[0], c[1], c[2], alpha];
}

/**
 * A frame as a picture: `cells` pixels a game unit. Returns { w, h, rgba, left, top }: `left` and `top` are where the
 * picture's top-left corner is, in pixels, from the character's feet (x right as it faces, y down). Null when nothing
 * shows.
 */
export function paintFrame(model, mats, tracks, f, hide, scale, hang, cells = 8, turn = 0, tilt = 0, behind = null) {
  const world = poseWorld(model, tracks, f, hang);
  // Turned `turn` radians about the up axis first (round 1132: -90 degrees faces the camera, for Sheik's select tile).
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const turned = turn ? (q) => (q ? [q[0] * cos + q[2] * sin, q[1], q[2] * cos - q[0] * sin] : q) : (q) => q;
  // Then `tilt` radians about the picture's across axis (round 1135, the replay card): positive looks up from below.
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  const spin = tilt ? (q) => { const r = turned(q); return r ? [r[0] * ct - r[1] * st, r[1] * ct + r[0] * st, r[2]] : r; } : turned;
  const k = cells * 2; // painted at twice the size, then halved
  const tris = [];
  for (const t of model.tris) {
    if (hide.has(t.dobj)) continue;
    const p = t.map((vx) => spin(place(vx, model.joints, world)).map((c) => c * scale));
    tris.push({ t, p });
  }
  if (!tris.length) return null;
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { p } of tris) {
    for (const q of p) {
      minX = Math.min(minX, q[2]);
      maxX = Math.max(maxX, q[2]);
      minY = Math.min(minY, -q[1]);
      maxY = Math.max(maxY, -q[1]);
    }
  }
  // Whole final pixels, with a pixel to spare round the edge.
  const left = Math.floor(minX * cells) - 1;
  const top = Math.floor(minY * cells) - 1;
  const w = Math.ceil(maxX * cells) - left + 2;
  const h = Math.ceil(maxY * cells) - top + 2;
  const W = w * 2;
  const H = h * 2;
  const depth = new Float32Array(W * H).fill(Infinity);
  const owner = new Int32Array(W * H).fill(-1);
  const bary = new Float32Array(W * H * 2);
  tris.forEach(({ p }, ti) => {
    const pts = p.map((q) => [q[2] * k - left * 2, -q[1] * k - top * 2, q[0]]);
    const [a, b, c] = pts;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    // Meshes in `behind` (round 1164, Mr. Game & Watch's outline pieces) show only where nothing else does: the game
    // draws them in a pass of their own before the body, and he is as good as flat, so depth alone can't order them.
    const back = behind?.has(tris[ti].t.dobj) ? 1e4 : 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2] + back;
        const i = y * W + x;
        if (z < depth[i]) {
          depth[i] = z;
          owner[i] = ti;
          bary[i * 2] = w0;
          bary[i * 2 + 1] = w1;
        }
      }
    }
  });
  // Each triangle's corner normals (posed), worked out once.
  const normals = tris.map(({ t }) => t.map((vx) => spin(placeNormal(vx, model.joints, world))));
  const big = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const ti = owner[i];
    if (ti < 0) continue;
    const { t } = tris[ti];
    const w0 = bary[i * 2];
    const w1 = bary[i * 2 + 1];
    const w2 = 1 - w0 - w1;
    const mat = mats[t.dobj];
    const uv = [];
    for (let s = 0; s < 8; s++) {
      const [a, b, c] = [t[0].uv[s], t[1].uv[s], t[2].uv[s]];
      if (a && b && c) uv[s] = [a[0] * w0 + b[0] * w1 + c[0] * w2, (a[1] ?? 0) * w0 + (b[1] ?? 0) * w1 + (c[1] ?? 0) * w2];
    }
    const col = surface(mat, uv);
    if (t[0].clr && t[1].clr && t[2].clr) for (let c = 0; c < 3; c++) col[c] = (col[c] * (t[0].clr[c] * w0 + t[1].clr[c] * w1 + t[2].clr[c] * w2)) / 255;
    const ns = normals[ti];
    let light = 1;
    if (ns[0] && ns[1] && ns[2]) {
      const n = norm([ns[0][0] * w0 + ns[1][0] * w1 + ns[2][0] * w2, ns[0][1] * w0 + ns[1][1] * w1 + ns[2][1] * w2, ns[0][2] * w0 + ns[1][2] * w1 + ns[2][2] * w2]);
      light = AMBIENT + DIFFUSE * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    }
    const a = col[3] / 255;
    big[i * 4] = Math.min(255, col[0] * light) * a;
    big[i * 4 + 1] = Math.min(255, col[1] * light) * a;
    big[i * 4 + 2] = Math.min(255, col[2] * light) * a;
    big[i * 4 + 3] = a;
  }
  // Halve: each final pixel is its four cells averaged (colours stored premultiplied by how solid they are).
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * W + x * 2 + dx) * 4;
        r += big[i];
        g += big[i + 1];
        b += big[i + 2];
        a += big[i + 3];
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        rgba[o] = r / a;
        rgba[o + 1] = g / a;
        rgba[o + 2] = b / a;
        rgba[o + 3] = (a / 4) * 255;
      }
    }
  }
  return { w, h, rgba, left, top };
}

export { apply };

/**
 * Collects a character's painted frames and packs them into sheets (WebP pictures, rows of frames, a new sheet
 * past MAX_H pixels). `write` returns what the outlines file keeps: { cells, sheets: file names, frames: per state,
 * per frame [sheet, x, y, w, h, left, top] (0 for a frame with nothing showing) }.
 */
// Options (round 1042, for the replay player's many small frames): `width` and `height` of a sheet, `quality`, and
// `name(n)`, each sheet's file name.
const SHEET_W = 2048;
const MAX_H = 8192;
export class SpriteSheet {
  constructor(model, mats, cells = 8, opts = {}) {
    this.opts = { width: SHEET_W, height: MAX_H, quality: 82, ...opts };
    this.model = model;
    this.mats = mats;
    this.cells = cells;
    this.frames = {};
  }
  add(state, i, tracks, f, hide, scale, hang) {
    const im = paintFrame(this.model, this.mats, tracks, f, hide, scale, hang, this.cells, 0, 0, this.opts.behind ?? null);
    (this.frames[state] ??= [])[i] = im;
  }
  async write(dir, who) {
    const { createRequire } = await import("node:module");
    const sharp = createRequire(import.meta.url)("sharp");
    const pages = [[]];
    let [x, y, row] = [0, 0, 0];
    const out = {};
    for (const [state, list] of Object.entries(this.frames)) {
      // A frame not painted (round 1042: the replay paints every second one) shows the one before it.
      let last = 0;
      out[state] = Array.from(list, (im) => {
        if (im === undefined) return last;
        if (!im) return (last = 0);
        if (x + im.w > this.opts.width) {
          x = 0;
          y += row + 1;
          row = 0;
        }
        if (y + im.h > this.opts.height) {
          pages.push([]);
          [x, y, row] = [0, 0, 0];
        }
        pages.at(-1).push({ im, x, y });
        const at = [pages.length - 1, x, y, im.w, im.h, im.left, im.top];
        x += im.w + 1;
        row = Math.max(row, im.h);
        return (last = at);
      });
    }
    const sheets = [];
    let bytes = 0;
    for (const [n, page] of pages.entries()) {
      const height = Math.max(1, ...page.map((p) => p.y + p.im.h));
      const name = this.opts.name ? this.opts.name(n) : `${who}.sprites-${n}.webp`;
      const img = await sharp({ create: { width: this.opts.width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(page.map(({ im, x: px, y: py }) => ({ input: Buffer.from(im.rgba.buffer, im.rgba.byteOffset, im.rgba.byteLength), raw: { width: im.w, height: im.h, channels: 4 }, left: px, top: py })))
        .webp({ quality: this.opts.quality, alphaQuality: 90, effort: 5 })
        .toBuffer();
      (await import("node:fs")).writeFileSync(`${dir}/${name}`, img);
      bytes += img.length;
      // The address carries a fingerprint of the picture (round 1143): browsers keep it for good, and a repainted sheet
      // gets a new address, so nobody draws frames from an old one (tests/unit/sheetHashes.test.ts checks them).
      sheets.push(`${name}?h=${(await import("node:crypto")).createHash("sha256").update(img).digest("hex").slice(0, 10)}`);
    }
    return { sprites: { cells: this.cells, sheets, frames: out }, bytes };
  }
}
