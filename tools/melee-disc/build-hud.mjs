// Melee's own HUD pieces (round 1045, Matthew OK'd on 2026-11-28 "a Melee-style HUD (damage digits/colour, stock
// icons)" from his disc, kept out of the public copy): the clock's digits (ScInfTim, round 1050), the damage digits and the % sign (IfAll.dat DmgNum and DmgMrk
// scene models: white with a black edge; the game tints them by damage, see lib/meleeHud.ts), and every character's
// stock icon in every costume (IfAll.dat Stc_scemdls: a texture animation whose picture number per frame is a track).
// The game picks a stock icon's frame as decomp gm_80168B34 does: base + 30 x costume, the base being the character's
// external number (one less after Sheik, 25 for Sheik's form of Zelda/Sheik, 18 for Zelda's).
//
//   npx tsx tools/melee-disc/build-hud.mjs "<path to the Melee v1.02 disc image>"
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { openDisc } from "./disc.mjs";
import { aobjTracks, valueAt } from "./figatree.mjs";
import { decodeTexture } from "./texture.mjs";

const OUT = "public/outlines/melee/hud";
const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const d = disc.dat("IfAll.dat");
mkdirSync(OUT, { recursive: true });

/** Every texture animation under a scene model set list: { list: picture pointers, tluts, tracks }. */
function texAnims(rootName) {
  const out = [];
  const walk = (p) => {
    for (; p; p = d.u32(p + 4)) {
      for (let ma = d.u32(p + 8); ma; ma = d.u32(ma)) {
        for (let ta = d.u32(ma + 8); ta; ta = d.u32(ta)) {
          const n = d.data.readUInt16BE(ta + 20);
          const nt = d.data.readUInt16BE(ta + 22);
          out.push({
            images: Array.from({ length: n }, (_, i) => d.u32(d.u32(ta + 12) + i * 4)),
            tluts: Array.from({ length: nt }, (_, i) => d.u32(d.u32(ta + 16) + i * 4)),
            tracks: aobjTracks(d, d.u32(ta + 8)),
          });
        }
      }
      if (d.u32(p)) walk(d.u32(p));
    }
  };
  const root = d.roots[rootName];
  for (let i = 0; d.u32(root + i * 4); i++) {
    const mats = d.u32(d.u32(root + i * 4) + 8);
    for (let k = 0; mats && d.u32(mats + k * 4); k++) walk(d.u32(mats + k * 4));
  }
  return out;
}

/** A picture descriptor (HSD ImageDesc: data, width, height, format) as RGBA. */
function picture(desc, tlut) {
  const w = d.data.readUInt16BE(desc + 4);
  const h = d.data.readUInt16BE(desc + 6);
  const palette = tlut ? { off: d.u32(tlut), format: d.u32(tlut + 4) } : null;
  return { w, h, rgba: Buffer.from(decodeTexture(d.data, d.u32(desc), w, h, d.u32(desc + 8), palette).buffer) };
}

// The digits 0-9 (32 x 36), then the % sign (32 x 24, drawn at the bottom of its cell).
const num = texAnims("DmgNum_scene_models");
const digits = num.find((t) => t.images.length === 10);
const marks = num.find((t) => t.images.length === 2);
const cells = [...digits.images.map((p) => picture(p)), picture(marks.images[0])];
await sharp({ create: { width: 32 * 11, height: 36, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(cells.map((c, i) => ({ input: c.rgba, raw: { width: c.w, height: c.h, channels: 4 }, left: i * 32, top: 36 - c.h })))
  .png()
  .toFile(`${OUT}/digits.png`);

// The clock's digits (round 1050): ScInfTim's first set of 0-9, 24 x 24 each, in a row.
const tim = texAnims("ScInfTim_scene_models").find((t) => t.images.length === 10);
const timCells = tim.images.map((p) => picture(p));
await sharp({ create: { width: 24 * 10, height: 24, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(timCells.map((c, i) => ({ input: c.rgba, raw: { width: c.w, height: c.h, channels: 4 }, left: i * 24, top: 0 })))
  .png()
  .toFile(`${OUT}/timer.png`);

// The stock icons: 26 columns (the game's base numbers 0-25) by 6 costumes, 24 x 24 each.
const stc = texAnims("Stc_scemdls").find((t) => t.images.length > 100);
const COLS = 26;
const ROWS = 6;
const icons = [];
for (let c = 0; c < ROWS; c++) {
  for (let b = 0; b < COLS; b++) {
    const i = Math.round(valueAt(stc.tracks[1], b + 30 * c));
    const tl = stc.tracks[10] ? Math.round(valueAt(stc.tracks[10], b + 30 * c)) : -1;
    const p = picture(stc.images[i], tl >= 0 ? stc.tluts[tl] : stc.tluts[i] ?? 0);
    icons.push({ input: p.rgba, raw: { width: p.w, height: p.h, channels: 4 }, left: b * 24, top: c * 24 });
  }
}
await sharp({ create: { width: 24 * COLS, height: 24 * ROWS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(icons).png().toFile(`${OUT}/stocks.png`);
console.log("digits and", icons.length, "stock icons");
