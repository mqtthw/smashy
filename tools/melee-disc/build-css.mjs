// Melee's character select tiles (round 1046, Matthew OK'd "the select screen's real character portraits" from his
// disc on 2026-11-28, kept out of the public copy): the 25 tiles of the select screen's grid, from MnSlChr.usd (the
// MnSelectChrDataTable's menu model, decomp mn/mncharsel.h: each tile joint has two meshes, the tile's grey back and the
// character's picture with their name written under it). The written name is cut off (the trainers show the name
// translated, under the tile), leaving 64 x 33. A 26th cell is the tile's empty back, for Sheik: the game has no Sheik
// tile (you pick Zelda and hold A as the match starts), so build-sheik-tile.mjs (run after this one) adds a 27th cell, Sheik painted from her model (round 1132).
//
//   npx tsx tools/melee-disc/build-css.mjs "<path to the Melee v1.02 disc image>"
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { openDisc } from "./disc.mjs";
import { readModelAt } from "./model.mjs";
import { readMaterials } from "./texture.mjs";

// The tile joints in order, and who's on each (checked by eye against the pictures).
const TILES = [
  [4, "dr-mario"], [6, "ganondorf"], [8, "falco"], [10, "young-link"], [12, "pichu"], [14, "roy"], [16, "mario"], [17, "luigi"],
  [18, "bowser"], [19, "peach"], [20, "yoshi"], [21, "donkey-kong"], [22, "captain-falcon"], [23, "fox"], [24, "ness"],
  [25, "ice-climbers"], [26, "kirby"], [27, "samus"], [28, "zelda"], [29, "link"], [30, "pikachu"], [31, "jigglypuff"],
  [32, "mewtwo"], [33, "mr-game-and-watch"], [34, "marth"],
];
const W = 64;
const H = 33; // of 56: below this is the written name (two lines for Jigglypuff and Mr. Game & Watch)

const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const d = disc.dat("MnSlChr.usd");
const menu = d.u32(d.roots.MnSelectChrDataTable + 0x40);
const model = readModelAt(d, menu);
const mats = readMaterials(d, model.dobjs);
/** A joint's 64 x 56 pictures: [back, face] (the face is the one with more colour). */
function tilePictures(joint) {
  const pics = [];
  model.dobjs.forEach((o, i) => {
    if (o.joint !== joint) return;
    for (const t of mats[i].textures) if (t.w === 64 && t.h === 56) pics.push(t);
  });
  const spread = (t) => {
    let s = 0;
    for (let k = 0; k < t.rgba.length; k += 16) s += Math.abs(t.rgba[k] - t.rgba[k + 1]) + Math.abs(t.rgba[k + 1] - t.rgba[k + 2]);
    return s;
  };
  return pics.sort((a, b) => spread(a) - spread(b));
}
const crop = async (t) => sharp(Buffer.from(t.rgba.buffer), { raw: { width: 64, height: 56, channels: 4 } }).extract({ left: 0, top: 0, width: W, height: H }).png().toBuffer();
const cells = [];
let back = null;
for (const [i, [joint]] of TILES.entries()) {
  const [b, face] = tilePictures(joint);
  if (!face) throw new Error(`no tile picture on joint ${joint}`);
  back ??= b;
  cells.push({ input: await crop(face), left: i * W, top: 0 });
}
cells.push({ input: await crop(back), left: TILES.length * W, top: 0 });
mkdirSync("public/outlines/melee/css", { recursive: true });
await sharp({ create: { width: W * cells.length, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(cells).png().toFile("public/outlines/melee/css/tiles.png");
writeFileSync(
  "src/lib/cssTiles.data.ts",
  `// MADE BY tools/melee-disc/build-css.mjs: don't edit by hand. Melee's character select tiles (round 1046), in
// public/outlines/melee/css/tiles.png (not in the public copy): ${W} x ${H} each, in this order, then the empty tile back.
export const CSS_TILE = { url: "/outlines/melee/css/tiles.png", w: ${W}, h: ${H} };
export const CSS_TILE_KEYS = ${JSON.stringify(TILES.map(([, k]) => k))} as const;
`,
);
console.log(cells.length, "tiles");
