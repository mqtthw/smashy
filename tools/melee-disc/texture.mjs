// A model's materials and textures (round 1041, Matthew: "try harder to make the characters look good in the games,
// the more accurate the better, they don't have to just be outlines"), for the coloured figures: each mesh's material
// colours and its textures, decoded from the GameCube's formats into plain RGBA. Read-only, like the rest of these
// tools; the figures made from them stay out of the public copy (public/outlines).
//
// Layouts (decompilation: sysdolphin/baselib mobj.h, tobj.h; the GX texture formats in libs/dolphin/gx):
// - a mesh (DObj) +0x08: its material object (MObj): +0x04 render mode, +0x08 first texture (TObj), +0x0C the
//   material: ambient, diffuse, specular colours (RGBA bytes each), alpha (f32), shininess;
// - a TObj: +0x04 next, +0x0C coordinate source (GX_TG_TEX0 = 4 ...), +0x1C scale (3 f32), +0x28 translation,
//   +0x34 wrap s, +0x38 wrap t (0 clamp, 1 repeat, 2 mirror), +0x3C repeat s, +0x3D repeat t (u8), +0x40 flags (bits
//   0-3 how coordinates are made: 0 from the model's UVs; 0x10 "diffuse" light map; bits 16-19 how it combines: 1
//   alpha mask, 2 RGB mask, 3 blend, 4 modulate, 5 replace, 6 pass, 7 add, 8 subtract), +0x44 blending (f32),
//   +0x4C image (data, width u16, height u16, format u32), +0x50 palette (data, format u32, name, count u16).

/** The 8 x 8 ... texel blocks of each GX format: [block width, block height, bits a texel]. */
const BLOCK = { 0: [8, 8, 4], 1: [8, 4, 8], 2: [8, 4, 8], 3: [4, 4, 16], 4: [4, 4, 16], 5: [4, 4, 16], 6: [4, 4, 32], 8: [8, 8, 4], 9: [8, 4, 8], 10: [4, 4, 16], 14: [8, 8, 4] };

const c565 = (v) => [((v >> 11) & 31) * 8.2258, ((v >> 5) & 63) * 4.0476, (v & 31) * 8.2258, 255];
const c5a3 = (v) => (v & 0x8000 ? [((v >> 10) & 31) * 8.2258, ((v >> 5) & 31) * 8.2258, (v & 31) * 8.2258, 255] : [((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, ((v >> 12) & 7) * 36.43]);
const cIA8 = (v) => [v & 255, v & 255, v & 255, v >> 8];

/** A GX texture decoded to RGBA bytes (width x height x 4). */
export function decodeTexture(b, off, w, h, format, palette) {
  const out = new Uint8ClampedArray(w * h * 4);
  const [bw, bh, bits] = BLOCK[format] ?? [0, 0, 0];
  if (!bw) return null;
  const set = (x, y, c) => {
    if (x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    out[i] = c[0];
    out[i + 1] = c[1];
    out[i + 2] = c[2];
    out[i + 3] = c[3];
  };
  const pal = (i) => {
    if (!palette) return [255, 0, 255, 255];
    const v = b.readUInt16BE(palette.off + i * 2);
    return palette.format === 0 ? cIA8(v) : palette.format === 1 ? c565(v) : c5a3(v);
  };
  let p = off;
  const blocksX = Math.ceil(w / bw);
  const blocksY = Math.ceil(h / bh);
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      const x0 = bx * bw;
      const y0 = by * bh;
      if (format === 14) {
        // CMPR: four 4 x 4 DXT1 blocks.
        for (let sb = 0; sb < 4; sb++) {
          const c0 = b.readUInt16BE(p);
          const c1 = b.readUInt16BE(p + 2);
          const a = c565(c0);
          const z = c565(c1);
          const cols = c0 > c1 ? [a, z, a.map((v, k) => (k < 3 ? (2 * v + z[k]) / 3 : 255)), a.map((v, k) => (k < 3 ? (v + 2 * z[k]) / 3 : 255))] : [a, z, a.map((v, k) => (k < 3 ? (v + z[k]) / 2 : 255)), [0, 0, 0, 0]];
          for (let y = 0; y < 4; y++) {
            const row = b[p + 4 + y];
            for (let x = 0; x < 4; x++) set(x0 + (sb & 1) * 4 + x, y0 + (sb >> 1) * 4 + y, cols[(row >> (6 - x * 2)) & 3]);
          }
          p += 8;
        }
        continue;
      }
      if (format === 6) {
        // RGBA8: a block of AR pairs, then one of GB pairs.
        for (let k = 0; k < 16; k++) set(x0 + (k & 3), y0 + (k >> 2), [b[p + k * 2 + 1], b[p + 32 + k * 2], b[p + 32 + k * 2 + 1], b[p + k * 2]]);
        p += 64;
        continue;
      }
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          let c;
          if (bits === 4) {
            const v = (b[p] >> (x & 1 ? 0 : 4)) & 15;
            if (x & 1) p++;
            c = format === 0 ? [v * 17, v * 17, v * 17, 255] : pal(v);
          } else if (bits === 8) {
            const v = b[p++];
            c = format === 1 ? [v, v, v, 255] : format === 2 ? [(v & 15) * 17, (v & 15) * 17, (v & 15) * 17, (v >> 4) * 17] : pal(v);
          } else {
            const v = b.readUInt16BE(p);
            p += 2;
            c = format === 3 ? cIA8(v) : format === 4 ? c565(v) : format === 5 ? c5a3(v) : pal(v & 0x3fff);
          }
          set(x0 + x, y0 + y, c);
        }
      }
    }
  }
  return out;
}

/**
 * Each mesh's look: `diffuse` and `ambient` colours (0-1 RGB), `alpha`, and its textures that read the model's UVs
 * ({ set, op, blend, scale, wrap, w, h, rgba }), in order. Textures a mesh shares are decoded once.
 */
export function readMaterials(d, dobjs) {
  const cache = new Map();
  const col = (o) => [d.data[o] / 255, d.data[o + 1] / 255, d.data[o + 2] / 255];
  return dobjs.map(({ ptr }) => {
    const mobj = d.u32(ptr + 8);
    if (!mobj) return { diffuse: [0.8, 0.8, 0.8], ambient: [0.5, 0.5, 0.5], alpha: 1, textures: [], mode: 0 };
    const mat = d.u32(mobj + 0x0c);
    const look = {
      mode: d.u32(mobj + 4),
      diffuse: mat ? col(mat + 4) : [0.8, 0.8, 0.8],
      ambient: mat ? col(mat) : [0.5, 0.5, 0.5],
      alpha: mat ? d.f32(mat + 0x0c) : 1,
      textures: [],
    };
    for (let t = d.u32(mobj + 8), n = 0; t && n < 8; t = d.u32(t + 4), n++) {
      const flags = d.u32(t + 0x40);
      const src = d.u32(t + 0x0c);
      const image = d.u32(t + 0x4c);
      if (!image) continue;
      const key = image;
      let tex = cache.get(key);
      if (!tex) {
        const w = d.data.readUInt16BE(image + 4);
        const h = d.data.readUInt16BE(image + 6);
        const format = d.u32(image + 8);
        const tl = d.u32(t + 0x50);
        const palette = tl ? { off: d.u32(tl), format: d.u32(tl + 4) } : null;
        let rgba = null;
        try {
          rgba = decodeTexture(d.data, d.u32(image), w, h, format, palette);
        } catch {
          rgba = null;
        }
        tex = { w, h, format, rgba };
        cache.set(key, tex);
      }
      if (!tex.rgba) continue;
      look.textures.push({
        id: d.u32(t + 0x08), // the texture slot (GXTexMapID), which a material animation's texture animations name (round 1048)
        coord: flags & 15,
        set: Math.max(0, src - 4),
        lightmap: flags & 0x1f0,
        op: (flags >> 16) & 15,
        alphaOp: (flags >> 20) & 15,
        blend: d.f32(t + 0x44),
        scale: [d.f32(t + 0x1c), d.f32(t + 0x20)],
        translate: [d.f32(t + 0x28), d.f32(t + 0x2c)],
        repeat: [d.data[t + 0x3c] || 1, d.data[t + 0x3d] || 1],
        wrap: [d.u32(t + 0x34), d.u32(t + 0x38)],
        ...tex,
      });
    }
    return look;
  });
}

/** A texture's colour at (u, v), sampled between its four nearest texels, with its wrap modes. */
export function sample(tex, u, v) {
  const wrap = (x, n, mode) => {
    if (mode === 1) return ((x % n) + n) % n;
    if (mode === 2) {
      const m = ((x % (2 * n)) + 2 * n) % (2 * n);
      return m < n ? m : 2 * n - 1 - m;
    }
    return Math.max(0, Math.min(n - 1, x));
  };
  const x = u * tex.w - 0.5;
  const y = v * tex.h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const out = [0, 0, 0, 0];
  for (const [dx, dy, wt] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const i = (wrap(y0 + dy, tex.h, tex.wrap[1]) * tex.w + wrap(x0 + dx, tex.w, tex.wrap[0])) * 4;
    for (let k = 0; k < 4; k++) out[k] += tex.rgba[i + k] * wt;
  }
  return out;
}
