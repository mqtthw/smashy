// Painted frames for the Ultimate trainers (round 1390, Matthew: "We want accurate visuals from Ultimate, add detailed
// graphics"): each frame of a fighter drawn as the game draws it, small and side on, from its own model, textures and
// materials, like the Melee games' painted look (tools/melee-disc/paint.mjs, whose sheet packer this uses).
//
//   python tools/ultimate-files/textures.py <files> <work>/tex <fighter>...          (the textures, as pictures)
//   python tools/ultimate-files/frames.py <files> <work>/<set> set=<set> paint <fighter>...
//   node tools/ultimate-files/paint.mjs <work> <set> <fighter>...
//
// Adds `sprites` (lib/outlines.ts) to public/outlines/ultimate/<set>/<who>.json and writes its sheets beside it. Run it
// after build-<set>.mjs, which rewrites that file without them; then the build-*-card.py scripts, which draw from them.
// <set> is parry, tech, ledge, floor or di (frames.py takes no set= for parry). The
// game's textures stay in the work folder; only the small painted frames go into the repo (kept out of the public copy
// with the rest of public/outlines).
//
// How a frame is painted: the posed triangles (frames.py's paint option) are filled into a grid at twice the final size
// keeping the nearest in each cell (the camera looks along the depth axis; nearest = smallest depth), and each cell
// takes the color at that point of the nearest triangle: its texture position and facing blended from the corners;
// the material's base color texture (Texture0), with its second color layer (Texture1, the eyes' irises) over it by
// that layer's alpha (each texture repeating, mirrored or stopping at its edge as its sampler says: Fox's face is
// half a picture, mirrored), times the material's color multiplier (CustomVector13); darkened by the shading texture's
// ambient occlusion (Texture6's blue); skin warmed where it's in shadow by the material's skin color (CustomVector11,
// as much as CustomVector30's first number says; kept within reason, as a stand-in for the game's skin shading); then
// lit in linear color, as the game does (the textures are sRGB): an ambient
// part plus a light from the camera's side, up and in front, bright enough that front-lit parts come out as vivid as
// the game shows them, then back to sRGB. Fur and hair cards are cut out where the base texture's alpha is under half;
// the pieces the game blends over the rest (its blend state isn't One/Zero: fur fringes, glare) are laid over the
// solid picture by their alpha, nearest such piece only, where nothing solid is in front. The grid is then halved
// (each cell the average of four) so edges are smooth.
import fs from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { SpriteSheet } from "../melee-disc/paint.mjs";

const sharp = createRequire(import.meta.url)("sharp");
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
// Toward the light, [across, up, depth]: from the camera's side (smaller depth), above, a little ahead.
const LIGHT = norm([0.5, 0.6, -0.6]);
const AMBIENT = 1.05;
const DIFFUSE = 1.0;
// Round 1396: the shading texture's other channels (Texture6: red metalness, green roughness, alpha specular) give a
// highlight from the light (a Blinn-Phong lobe, tighter the smoother the surface); metal takes its highlight in its own
// color and little of the plain light (with no room around it to reflect, the ambient part stands in for that); and a
// soft rim light, as the game's fighters have, lifts the edges facing away from the camera.
const VIEW = [0, 0, -1]; // toward the camera
const HALF = norm([LIGHT[0] + VIEW[0], LIGHT[1] + VIEW[1], LIGHT[2] + VIEW[2]]);
const SPEC = 1.0;
const RIM = 0.18;
const LIN = new Float32Array(256).map((_, i) => (i / 255) ** 2.2); // sRGB to linear (near enough)
const SRGB = (x) => 255 * Math.min(1, Math.max(0, x)) ** (1 / 2.2);
// Textures are sampled at full size: a shrunken copy blurred the fur cards' edges into a dark mud (Fox's head).
export const CELLS = Number(process.env.CELLS) || 6; // final pixels per game unit (CELLS=24: tools/social-clips/parry-art.mjs, for a video)

const WRAP = { Repeat: 0, MirroredRepeat: 1, ClampToEdge: 2, ClampToBorder: 2 };
const wrapOne = (u, mode) => {
  if (mode === 1) {
    const f = ((u % 2) + 2) % 2;
    return f > 1 ? 2 - f : f;
  }
  if (mode === 2) return Math.min(0.9999, Math.max(0, u));
  return ((u % 1) + 1) % 1;
};

async function loadTexture(dir, name, wrap = ["Repeat", "Repeat"]) {
  // The game's built-in plain white (round 1408: the respawn platform's countdown ring wears it, colored by its
  // material), which isn't one of a model's own files: one white pixel.
  if (name?.endsWith("/default_White")) return { w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]), ws: 0, wt: 0 };
  const path = `${dir}/${name}.png`;
  if (!name || name.startsWith("#") || !fs.existsSync(path)) return null;
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [w, h] = [info.width, info.height];
  // A texture see-through almost everywhere (Little Mac's skin: under 2% of it at half or more) keeps something else in
  // its alpha, not a cut-out; it's drawn solid (round 1404: his arms, legs and face were cut away).
  let solid = 0;
  for (let i = 3; i < data.length; i += 4 * 7) if (data[i] >= 128) solid++;
  if (solid < 0.02 * (data.length / 28)) for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { w, h, data, ws: WRAP[wrap[0]] ?? 0, wt: WRAP[wrap[1]] ?? 0 };
}

/** The texture's color at (u, v), wrapping, blended from the four nearest pixels. */
function sample(t, u, v, out) {
  const x = wrapOne(u, t.ws) * t.w - 0.5;
  const y = wrapOne(v, t.wt) * t.h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (xx, yy) => ((((yy % t.h) + t.h) % t.h) * t.w + (((xx % t.w) + t.w) % t.w)) * 4;
  const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
  for (let k = 0; k < 4; k++) out[k] = (t.data[a + k] * (1 - fx) + t.data[b + k] * fx) * (1 - fy) + (t.data[c + k] * (1 - fx) + t.data[d + k] * fx) * fy;
  return out;
}

// Round 1520: materials whose glow texture (Texture5, "_emi") is added, unlit, over the lit color, as the game's shader
// adds emission. Only Steve's down-smash lava for now (it is light itself: its color texture alone is a dull brown);
// other fighters' glow maps (eyes, Aegis) would change how they look when next painted, so they're left as they were.
const GLOWS = new Set(["anm_def_melt_001", "anm_def_melt_002", "def_melt_003"]);

/** Each material's textures and settings, ready to paint with. */
export async function materials(head, texDir) {
  const out = {};
  for (const [label, m] of Object.entries(head.materials)) {
    const cv13 = m.vectors.CustomVector13 ?? [1, 1, 1, 1];
    out[label] = {
      col: await loadTexture(texDir, m.textures.Texture0 ?? m.textures.Texture5, m.wrap?.[m.textures.Texture0 ? "Texture0" : "Texture5"]),
      col2: await loadTexture(texDir, m.textures.Texture1, m.wrap?.Texture1),
      prm: await loadTexture(texDir, m.textures.Texture6, m.wrap?.Texture6),
      emi: GLOWS.has(label) && m.textures.Texture0 ? await loadTexture(texDir, m.textures.Texture5, m.wrap?.Texture5) : null,
      tint: cv13.slice(0, 3),
      warm: [0, 1, 2].map((c) => {
        const sss = m.vectors.CustomVector30?.[0] ?? 0;
        const tint = m.vectors.CustomVector11?.[c] ?? 0.25;
        return Math.min(1.2, Math.max(0.75, 1 - sss + sss * (0.6 + 1.6 * tint)));
      }),
      blended: !!m.blend && !(m.blend[0] === "One" && m.blend[1] === "Zero"),
      // Round 1413: a material the game adds as light (blend One, One: the respawn platform's glow) isn't laid over by
      // its alpha; its color times its alpha times its brightness (CustomVector8) is added, unlit (see addLight below).
      additive: !!m.blend && m.blend[0] === "One" && m.blend[1] === "One",
      glow: (m.vectors.CustomVector8 ?? [1, 1, 1]).slice(0, 3),
      // Its texture position moved and stretched as the game's CustomVector6 says (scale u, v, then move u, v): the
      // glow's scrolling, which the game animates.
      uvt: m.vectors.CustomVector6 ?? null,
    };
  }
  return out;
}

/** One frame: `shown` is [object index, corners Float32Array (n*3), facings Float32Array (n*3)]. */
export function paintFrame(head, mats, shown) {
  const k = CELLS * 2;
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [, pos] of shown) {
    for (let i = 0; i < pos.length; i += 3) {
      minX = Math.min(minX, pos[i]);
      maxX = Math.max(maxX, pos[i]);
      minY = Math.min(minY, -pos[i + 1]);
      maxY = Math.max(maxY, -pos[i + 1]);
    }
  }
  if (!Number.isFinite(minX)) return null;
  const left = Math.floor(minX * CELLS) - 1;
  const top = Math.floor(minY * CELLS) - 1;
  const w = Math.ceil(maxX * CELLS) - left + 2;
  const h = Math.ceil(maxY * CELLS) - top + 2;
  const W = w * 2;
  const H = h * 2;
  const depth = new Float32Array(W * H).fill(Infinity);
  const ownerObj = new Int32Array(W * H).fill(-1);
  const ownerTri = new Int32Array(W * H);
  const bary = new Float32Array(W * H * 2);
  // The nearest blended piece in each cell (drawn over the solid picture afterwards).
  const glassDepth = new Float32Array(W * H).fill(Infinity);
  const glassObj = new Int32Array(W * H).fill(-1);
  const glassTri = new Int32Array(W * H);
  const glassBary = new Float32Array(W * H * 2);
  const col = [0, 0, 0, 0];
  const col2 = [0, 0, 0, 0];
  const prm = [0, 0, 0, 0];
  const fill = ([oi, pos], si, glass) => {
    const o = head.objects[oi];
    const m = mats[o.mat];
    if (!m || !m.col || m.additive || m.blended !== glass) return; // nothing to paint it with, or not in this pass
    const tri = o.tri;
    for (let ti = 0; ti < tri.length; ti += 3) {
      const ia = tri[ti] * 3, ib = tri[ti + 1] * 3, ic = tri[ti + 2] * 3;
      const ax = pos[ia] * k - left * 2, ay = -pos[ia + 1] * k - top * 2;
      const bx = pos[ib] * k - left * 2, by = -pos[ib + 1] * k - top * 2;
      const cx = pos[ic] * k - left * 2, cy = -pos[ic + 1] * k - top * 2;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
          const z = w0 * pos[ia + 2] + w1 * pos[ib + 2] + w2 * pos[ic + 2];
          const i = y * W + x;
          if (z >= depth[i] || (glass && z >= glassDepth[i])) continue;
          if (o.uv) {
            const u = o.uv[tri[ti] * 2] * w0 + o.uv[tri[ti + 1] * 2] * w1 + o.uv[tri[ti + 2] * 2] * w2;
            const v = o.uv[tri[ti] * 2 + 1] * w0 + o.uv[tri[ti + 1] * 2 + 1] * w1 + o.uv[tri[ti + 2] * 2 + 1] * w2;
            if (sample(m.col, u, v, col)[3] < (glass ? 8 : 128)) continue;
          }
          if (glass) {
            glassDepth[i] = z;
            glassObj[i] = si;
            glassTri[i] = ti;
            glassBary[i * 2] = w0;
            glassBary[i * 2 + 1] = w1;
          } else {
            depth[i] = z;
            ownerObj[i] = si;
            ownerTri[i] = ti;
            bary[i * 2] = w0;
            bary[i * 2 + 1] = w1;
          }
        }
      }
    }
  };
  shown.forEach((sh, si) => fill(sh, si, false));
  shown.forEach((sh, si) => fill(sh, si, true));
  // Added light (round 1413): every additive surface in front of the solid picture adds to the cell, in any order, as
  // the game's One, One blend does: linear color x alpha x brightness x the material's color multiplier.
  const light = new Float32Array(W * H * 3);
  let anyLight = false;
  for (const [oi, pos, nrm] of shown) {
    const o = head.objects[oi];
    const m = mats[o.mat];
    if (!m?.additive || !m.col || !o.uv) continue;
    const tri = o.tri;
    for (let ti = 0; ti < tri.length; ti += 3) {
      const ia = tri[ti] * 3, ib = tri[ti + 1] * 3, ic = tri[ti + 2] * 3;
      // Only faces turned toward the camera, as the game draws them (the platform's glow keeps a separate inside-out
      // copy, its _ura mesh, for the far side): facing away is a facing toward larger depth.
      if (nrm[ia + 2] + nrm[ib + 2] + nrm[ic + 2] > 0) continue;
      const ax = pos[ia] * k - left * 2, ay = -pos[ia + 1] * k - top * 2;
      const bx = pos[ib] * k - left * 2, by = -pos[ib + 1] * k - top * 2;
      const cx = pos[ic] * k - left * 2, cy = -pos[ic + 1] * k - top * 2;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue; // edges shared by two triangles counted once
          const z = w0 * pos[ia + 2] + w1 * pos[ib + 2] + w2 * pos[ic + 2];
          const i = y * W + x;
          if (z >= depth[i]) continue; // behind something solid
          let u = o.uv[tri[ti] * 2] * w0 + o.uv[tri[ti + 1] * 2] * w1 + o.uv[tri[ti + 2] * 2] * w2;
          let v = o.uv[tri[ti] * 2 + 1] * w0 + o.uv[tri[ti + 1] * 2 + 1] * w1 + o.uv[tri[ti + 2] * 2 + 1] * w2;
          if (m.uvt) [u, v] = [u * m.uvt[0] + m.uvt[2], v * m.uvt[1] + m.uvt[3]];
          sample(m.col, u, v, col);
          const a = col[3] / 255;
          for (let q = 0; q < 3; q++) light[i * 3 + q] += LIN[Math.round(col[q])] * a * m.glow[q] * m.tint[q];
          anyLight = true;
        }
      }
    }
  }
  // The lit color (linear, 0-1) at a point of a triangle, and its alpha.
  const shade = (si, ti, w0, w1, out) => {
    const [oi, , nrm] = shown[si];
    const o = head.objects[oi];
    const m = mats[o.mat];
    const w2 = 1 - w0 - w1;
    const [a, b, c] = [o.tri[ti], o.tri[ti + 1], o.tri[ti + 2]];
    let r = 255, g = 255, bl = 255, alpha = 255;
    let metal = 0, rough = 1, specular = 0;
    const glowAdd = [0, 0, 0];
    if (o.uv) {
      const u = o.uv[a * 2] * w0 + o.uv[b * 2] * w1 + o.uv[c * 2] * w2;
      const v = o.uv[a * 2 + 1] * w0 + o.uv[b * 2 + 1] * w1 + o.uv[c * 2 + 1] * w2;
      sample(m.col, u, v, col);
      [r, g, bl, alpha] = col;
      if (m.emi) {
        sample(m.emi, u, v, col2);
        for (let q = 0; q < 3; q++) glowAdd[q] = LIN[Math.max(0, Math.min(255, Math.round(col2[q])))];
      }
      if (m.col2) {
        sample(m.col2, u, v, col2);
        const t = col2[3] / 255;
        r = r * (1 - t) + col2[0] * t;
        g = g * (1 - t) + col2[1] * t;
        bl = bl * (1 - t) + col2[2] * t;
      }
      if (m.prm) {
        sample(m.prm, u, v, prm);
        metal = prm[0] / 255;
        rough = Math.max(0.08, prm[1] / 255);
        specular = prm[3] / 255;
        const ao = prm[2] / 255;
        const dim = 0.35 + 0.65 * ao;
        r *= dim;
        g *= dim;
        bl *= dim;
      }
    }
    const n = norm([0, 1, 2].map((q) => nrm[a * 3 + q] * w0 + nrm[b * 3 + q] * w1 + nrm[c * 3 + q] * w2));
    const nl = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const direct = DIFFUSE * nl * (1 - 0.7 * metal);
    const lin = (x) => LIN[Math.max(0, Math.min(255, Math.round(x)))];
    const nh = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]);
    const shine = Math.min(512, Math.max(2, 2 / rough ** 4 - 2));
    const lobe = nl > 0 ? (SPEC * ((shine + 8) / (8 * Math.PI)) * nh ** shine * nl) : 0;
    const rim = RIM * (1 - Math.max(0, -n[2])) ** 3;
    const base = [lin(r) * m.tint[0], lin(g) * m.tint[1], lin(bl) * m.tint[2]];
    for (let q = 0; q < 3; q++) {
      const f0 = 0.08 * specular * (1 - metal) + base[q] * metal;
      out[q] = base[q] * (AMBIENT * m.warm[q] + direct) + Math.min(1.5, lobe * f0) + rim * (0.35 + base[q]) + glowAdd[q];
    }
    out[3] = alpha / 255;
    return out;
  };
  const big = new Float32Array(W * H * 4);
  const lit = [0, 0, 0, 0];
  const over = [0, 0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    const si = ownerObj[i];
    const gi = glassObj[i];
    const lr = anyLight ? light[i * 3] : 0, lg = anyLight ? light[i * 3 + 1] : 0, lb = anyLight ? light[i * 3 + 2] : 0;
    if (si < 0 && gi < 0 && !(lr || lg || lb)) continue;
    let [r, g, b, a] = [0, 0, 0, 0];
    if (si >= 0) {
      shade(si, ownerTri[i], bary[i * 2], bary[i * 2 + 1], lit);
      [r, g, b, a] = [lit[0], lit[1], lit[2], 1];
    }
    if (gi >= 0) {
      shade(gi, glassTri[i], glassBary[i * 2], glassBary[i * 2 + 1], over);
      const t = over[3];
      [r, g, b] = [r * (1 - t) + over[0] * t, g * (1 - t) + over[1] * t, b * (1 - t) + over[2] * t];
      a = a + t * (1 - a);
      if (a > 0 && si < 0) [r, g, b] = [over[0], over[1], over[2]];
    }
    if (lr || lg || lb) {
      if (a >= 1) [r, g, b] = [r + lr, g + lg, b + lb];
      else {
        // Over nothing (or over glass): a picture can't add light to what's behind it, so the light is stored as its
        // own color at the strength of its brightest part; over a dark background that shows as the same added light.
        const sl = [SRGB(lr) / 255, SRGB(lg) / 255, SRGB(lb) / 255]; // 0-1, sRGB
        const t = Math.min(1, Math.max(...sl));
        const keep = a * (1 - t);
        const lin = (x) => LIN[Math.max(0, Math.min(255, Math.round(x * 255)))];
        const mix = (base, add) => (keep * (SRGB(base) / 255) + add) / Math.max(1e-6, keep + t);
        [r, g, b] = [lin(mix(r, sl[0])), lin(mix(g, sl[1])), lin(mix(b, sl[2]))];
        a = keep + t;
      }
    }
    big[i * 4] = SRGB(r) * a;
    big[i * 4 + 1] = SRGB(g) * a;
    big[i * 4 + 2] = SRGB(b) * a;
    big[i * 4 + 3] = a;
  }
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let [r, g, b, al] = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * W + x * 2 + dx) * 4;
        r += big[i];
        g += big[i + 1];
        b += big[i + 2];
        al += big[i + 3];
      }
      const p = (y * w + x) * 4;
      if (al > 0) {
        rgba[p] = r / al;
        rgba[p + 1] = g / al;
        rgba[p + 2] = b / al;
        rgba[p + 3] = (al / 4) * 255;
      }
    }
  }
  return { w, h, rgba, left, top };
}

// Run as a command, not when paint-stage.mjs borrows materials() and paintFrame() (round 1540).
const run = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
const [work, set, ...fighters] = run ? process.argv.slice(2) : [];
// The game's internal names, and Smashy's file names (kill-cast.json has every fighter's, round 1401).
const NAMES = JSON.parse(fs.readFileSync(new URL("./kill-cast.json", import.meta.url), "utf8"));
// Round 1439: Pyra and Mythra, drawn as two fighters (kill-cast.json has neither: the kill trainer leaves them out).
const SPLIT = { eflame: "pyra", elight: "mythra" };
// Round 1674: the parry trainer starts on the painted look, so its pictures are sharper (CELLS=12) but fewer: only the
// smashes the trainer uses, on sheets by what's shown together (standing; shielding and being hit; each smash), so an
// attack downloads one fighter's stand and smash and the other's stand and shield. The slow loops keep every second or
// third picture, and a smash every second one once it's well past its hit.
const parry = set === "parry" ? (await import("../../src/lib/parry.data.ts")).PARRY_CAST : null;
const parryGroup = (state) => (/^Wait/.test(state) ? "stand" : /^(Guard|Damage)/.test(state) ? "shield" : state.split("#")[0]);
const parryKeeps = (moves, state, i) => {
  const name = state.split("#")[0];
  if (name === "Wait") return i % 2 === 0;
  if (name === "Guard") return i % 3 === 0;
  if (/^(Guard|Damage)/.test(name)) return true;
  const move = Object.values(moves).find((m) => m.state === name);
  return !!move && (i < move.hit + 8 || i % 2 === 0);
};
// `height`: short enough that lib/decodedImage.ts never cuts a sheet into strips, which big fighters would not fit.
const OUT = process.env.OUT; // a folder to try settings in, leaving the site's files alone
for (const game of fighters) {
  const who = NAMES[game] ?? SPLIT[game] ?? game;
  if (parry && !parry[who]) continue; // posed, but not in the trainer
  const head = JSON.parse(fs.readFileSync(`${work}/${process.env.FROM ?? set}/${game}.paint.json`, "utf8"));
  const bin = fs.readFileSync(`${work}/${process.env.FROM ?? set}/${game}.paint.bin`);
  const floats = new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4);
  const mats = await materials(head, `${work}/tex/${game}`);
  const sheet = new SpriteSheet(null, null, CELLS, parry ? { group: parryGroup, height: 1344, quality: Number(process.env.QUALITY) || 76 } : {});
  let at = 0;
  for (const [state, frames] of Object.entries(head.states)) {
    const used = !parry || frames.some((_, i) => parryKeeps(parry[who].moves, state, i));
    const painted = frames.map((ids, i) => {
      const shown = ids.map((oi) => {
        const n = head.objects[oi].n * 3;
        const pos = floats.subarray(at, at + n);
        const nrm = floats.subarray(at + n, at + 2 * n);
        at += 2 * n;
        return [oi, pos, nrm];
      });
      return !parry || parryKeeps(parry[who].moves, state, i) ? paintFrame(head, mats, shown) : undefined;
    });
    if (used) sheet.frames[state] = painted;
  }
  if (at !== floats.length) throw new Error(`${game}: read ${at} of ${floats.length} numbers`);
  const from = `public/outlines/ultimate/${set}/${who}.json`;
  const dir = OUT ?? `public/outlines/ultimate/${set}`;
  const file = `${dir}/${who}.json`;
  for (const old of fs.readdirSync(dir).filter((f) => f.startsWith(`${who}.sprites-`))) fs.unlinkSync(`${dir}/${old}`);
  const { sprites, bytes } = await sheet.write(dir, who);
  const o = JSON.parse(fs.readFileSync(from, "utf8"));
  o.sprites = sprites;
  if (parry) for (const state of Object.keys(o.states)) if (!sprites.frames[state]) for (const part of [o.states, o.lines]) delete part?.[state];
  fs.writeFileSync(file, JSON.stringify(o));
  console.log(who, set, Object.values(sprites.frames).reduce((n, l) => n + l.length, 0), "frames,", sprites.sheets.length, "sheets,", Math.round(bytes / 1024), "KB");
}
