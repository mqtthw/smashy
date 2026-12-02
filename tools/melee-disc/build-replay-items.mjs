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
// - The model is painted as it stands on its first frame; articles' own animations (a spinning needle) aren't played.
import fs from "node:fs";
import sharp from "sharp";
import { stageSurface } from "./build-stages.mjs";
import { openDisc } from "./disc.mjs";
import { place, readModelAt, worldMatrices } from "./model.mjs";
import { readMaterials } from "./texture.mjs";

/** Pixels a game unit: twice the characters' (projectiles are small). */
const PX = 8;
const OUT = "public/outlines/melee/replay/items";

/**
 * The projectiles painted: Slippi's item number (decomp it/forward.h, as src/lib/replayDraw.ts ITEM lists them), the
 * character file and which of its articles. `ray`: stretched along its path (see the header), with where the kind
 * keeps its length limit among its own numbers (itFoxLaserAttributes: lifetime, then scale).
 */
const ITEMS = [
  { type: 54, name: "fox-laser", code: "Fx", article: 0, ray: { limitAt: 4, divisor: 11.25 } },
  { type: 55, name: "falco-laser", code: "Fc", article: 0, ray: { limitAt: 4, divisor: 11.25 } },
  { type: 79, name: "sheik-needle", code: "Sk", article: 0 },
];

const args = process.argv.slice(2);
const iso = args[0];
if (!iso) throw new Error("Give the path to the disc image.");
const sheetOut = args.includes("--sheet") ? args[args.indexOf("--sheet") + 1] : null;
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);

/** An article's model as triangles in its own space, each with its colour rule. */
function articleTriangles(d, art) {
  const md = d.u32(art + 0x10);
  if (!md) return [];
  const model = readModelAt(d, d.u32(md));
  const world = worldMatrices(model.joints);
  const mats = readMaterials(d, model.dobjs);
  const hidden = (j) => {
    for (let k = j; k >= 0; k = model.joints[k].parent) if (model.joints[k].flags & (1 << 4)) return true; // JOBJ_HIDDEN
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
    out.push({ p: t.map((v) => place(v, model.joints, world)), t, mat: mats[t.dobj], add, srcOne: pe ? d.data[pe + 5] === 1 : false });
  }
  return out;
}

/**
 * Triangles painted from the side: across is the model's Z (the way a ray points before the game turns it along its
 * path), up is Y. Returns { w, h, rgba, left, top, light } with left/top the picture's corner in pixels from the
 * model's origin (y down), `light` true when everything in it is added light; null when nothing shows.
 */
function paint(tris) {
  const k = PX * 2; // painted at twice the size, then halved
  const pts = tris.map((tri) => tri.p.map(([x, y, z]) => [z * k, -y * k, x]));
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

const pictures = [];
for (const it of ITEMS) {
  const d = disc.dat(`Pl${it.code}.dat`);
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const art = d.u32(d.u32(root + 0x48) + it.article * 4);
  if (!art) throw new Error(`${it.name}: Pl${it.code}.dat has no article ${it.article}`);
  const tris = articleTriangles(d, art);
  const pic = paint(tris);
  if (!pic) throw new Error(`${it.name}: nothing to paint`);
  const own = d.u32(art + 4);
  const ray = it.ray ? { limit: Math.round(d.f32(own + it.ray.limitAt) * 1000) / 1000, divisor: it.ray.divisor } : null;
  if (ray && !(ray.limit > 0 && ray.limit < 100)) throw new Error(`${it.name}: a length limit of ${ray.limit} can't be right`);
  pictures.push({ ...it, pic, rayOut: ray, tris: tris.length });
  console.log(it.name, "triangles", tris.length, `${pic.w}x${pic.h}`, "at", pic.left, pic.top, pic.light ? "added light" : "blended", ray ? `ray limit ${ray.limit}` : "");
}

// One sheet, the pictures in a row with a clear pixel between them.
const width = pictures.reduce((s, p) => s + p.pic.w + 1, 1);
const height = Math.max(...pictures.map((p) => p.pic.h)) + 2;
const sheet = Buffer.alloc(width * height * 4);
const items = {};
let at = 1;
for (const p of pictures) {
  for (let y = 0; y < p.pic.h; y++) for (let x = 0; x < p.pic.w; x++) {
    const s = (y * p.pic.w + x) * 4;
    const o = ((y + 1) * width + at + x) * 4;
    sheet[o] = p.pic.rgba[s];
    sheet[o + 1] = p.pic.rgba[s + 1];
    sheet[o + 2] = p.pic.rgba[s + 2];
    sheet[o + 3] = p.pic.rgba[s + 3];
  }
  // [x, y, w, h] in the sheet; [left, top] the picture's corner from the item's position, in sheet pixels (y down);
  // `turn`: the picture points along the way the item flies (all three so far do).
  items[p.type] = { name: p.name, turn: true, at: [at, 1, p.pic.w, p.pic.h], from: [p.pic.left, p.pic.top], light: p.pic.light, ...(p.rayOut ? { ray: p.rayOut } : {}) };
  at += p.pic.w + 1;
}
fs.mkdirSync(OUT, { recursive: true });
await sharp(sheet, { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toFile(`${OUT}/items.webp`);
fs.writeFileSync(`${OUT}/items.json`, JSON.stringify({ v: 1, unit: PX, sheet: "/outlines/melee/replay/items/items.webp", items }));
if (sheetOut) {
  // To look at: the sheet six times bigger on the replay's dark blue.
  await sharp({ create: { width, height, channels: 4, background: { r: 13, g: 11, b: 42, alpha: 1 } } })
    .composite([{ input: sheet, raw: { width, height, channels: 4 } }])
    .resize(width * 6, height * 6, { kernel: "nearest" })
    .png()
    .toFile(sheetOut);
}
console.log("items", pictures.length, "sheet", `${width}x${height}`, fs.statSync(`${OUT}/items.webp`).size, "bytes");
