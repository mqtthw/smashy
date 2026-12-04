// Sheik's character select tile (round 1132, Matthew: "make sheik's portrait match the rest"). The game has no Sheik
// tile or select portrait (you pick Zelda and hold A; MnSlChr.usd's 118 portraits have no Sheik either), so the
// trainers showed her stock icon on the tile's empty back. This paints her own model from the disc (PlSkNr.dat, her
// first costume, on Wait's first frame) turned toward the camera, framed as the other tiles frame a face, inside their
// grey frame, and adds it to public/outlines/melee/css/tiles.png after the empty back (run this after build-css.mjs).
// TURN (degrees) and CROP ([left, top, width] of the painting) can be set to try other framings; PREVIEW=<file.png>
// writes a big copy of the tile there instead of changing the sheet.
//
//   npx tsx tools/melee-disc/build-sheik-tile.mjs "<path to the Melee v1.02 disc image>"
import sharp from "sharp";
import { actions, openDisc } from "./disc.mjs";
import { allTracks } from "./figatree.mjs";
import { readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, clothChains, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { paintFrame } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";
import { CSS_TILE, CSS_TILE_KEYS } from "../../src/lib/cssTiles.data.ts";

const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const TURN = Number(process.env.TURN ?? -70) * (Math.PI / 180);
const model = readModel(disc.bytes("PlSkNr.dat"));
const mats = readMaterials(model.dat, model.dobjs);
const pl = disc.dat("PlSk.dat");
const parts = partTables(pl);
const picked = DEFAULT_PARTS.sheik ?? Object.fromEntries(parts.full.map((_, i) => [i, i === 1 ? -1 : 0]));
const standing = worldMatrices(model.joints);
const hang = new Map(clothChains(pl).map(([b]) => [b, standing[b]]));
const tracks = allTracks(actions(disc, "Sk").get("Wait").anim);
const CELLS = 60;
const pic = paintFrame(model, mats, tracks, 1, hiddenMeshes(parts, picked), parts.scale, hang, CELLS, TURN);
const whole = await sharp(Buffer.from(pic.rgba.buffer), { raw: { width: pic.w, height: pic.h, channels: 4 } }).png().toBuffer();
if (process.env.WHOLE) await sharp(whole).toFile(process.env.WHOLE);
console.log(pic.w, pic.h);

// Her head and shoulders, framed as the other tiles frame a face (hair at the top, chin a little above the bottom).
const [cw, ch] = [CSS_TILE.w, CSS_TILE.h];
const CROP = JSON.parse(process.env.CROP ?? "[45, 70, 290]"); // left, top, width in the painting's pixels
const cropH = Math.round((CROP[2] * ch) / cw);
const face = await sharp(whole).extract({ left: CROP[0], top: CROP[1], width: CROP[2], height: Math.min(cropH, pic.h - CROP[1]) }).resize(cw, ch, { fit: "cover", position: "top", kernel: "lanczos3" }).png().toBuffer();
const sheet = "public/outlines/melee/css/tiles.png";
// The frame: Zelda's tile with its inside cleared (the tiles' pictures are see-through inside a two-pixel grey frame
// along the top and sides; the trainers show their own backdrop through it).
const zeldaAt = CSS_TILE_KEYS.indexOf("zelda") * cw;
const { data: frame } = await sharp(sheet).extract({ left: zeldaAt, top: 0, width: cw, height: ch }).raw().toBuffer({ resolveWithObject: true });
const inside = (x, y) => x >= 2 && x < cw - 2 && y >= 2;
for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (inside(x, y)) frame.fill(0, (y * cw + x) * 4, (y * cw + x) * 4 + 4);
const { data: facePx } = await sharp(face).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (!inside(x, y)) facePx.fill(0, (y * cw + x) * 4, (y * cw + x) * 4 + 4);
const raw = { raw: { width: cw, height: ch, channels: 4 } };
const tile = await sharp(facePx, raw).composite([{ input: frame, ...raw }]).png().toBuffer();
if (process.env.PREVIEW) await sharp(tile).flatten({ background: "#2a2450" }).resize(cw * 4, ch * 4, { kernel: "nearest" }).toFile(process.env.PREVIEW);
if (!process.env.PREVIEW) {
  // Added after the empty back (the sheet's cells: the 25 tiles, the back, then Sheik).
  const meta = await sharp(sheet).metadata();
  const cells = (CSS_TILE_KEYS.length + 1) * cw;
  const base = await sharp(sheet).extract({ left: 0, top: 0, width: cells, height: ch }).png().toBuffer();
  const out = await sharp({ create: { width: cells + cw, height: ch, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: base, left: 0, top: 0 }, { input: tile, left: cells, top: 0 }]).png().toBuffer();
  await sharp(out).toFile(sheet);
  console.log("Sheik's tile added:", meta.width, "->", cells + cw);
}
