// Ultimate's stages painted side on as the game draws them (round 1540), from what stage.py wrote: each stage's model,
// textures and materials, by the fighters' painter (paint.mjs: the same lighting, at the same CELLS pixels a game unit,
// so a fighter's painted frame and a stage line up at one scale).
//
//   node tools/ultimate-files/paint-stage.mjs <work folder> [stage...]
//
// Writes public/outlines/ultimate/stages/<stage>.webp and <stage>.json: { cells, left, top, w, h }, the picture's
// pixels a game unit and where the game's origin (the stage's middle, at floor height) falls in it (at -left, -top).
import fs from "node:fs";
import { createRequire } from "node:module";
import { CELLS, materials, paintFrame } from "./paint.mjs";

const sharp = createRequire(import.meta.url)("sharp");
const [work, ...only] = process.argv.slice(2);
const stages = only.length ? only : fs.readdirSync(`${work}/stages`).filter((f) => f.endsWith(".paint.json")).map((f) => f.replace(".paint.json", ""));
const dir = "public/outlines/ultimate/stages";
fs.mkdirSync(dir, { recursive: true });
for (const stage of stages) {
  const head = JSON.parse(fs.readFileSync(`${work}/stages/${stage}.paint.json`, "utf8"));
  const bin = fs.readFileSync(`${work}/stages/${stage}.paint.bin`);
  const floats = new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4);
  const mats = await materials(head, `${work}/tex/stage-${stage}`);
  let at = 0;
  const shown = head.states.Stage[0].map((oi) => {
    const n = head.objects[oi].n * 3;
    const pos = floats.subarray(at, at + n);
    const nrm = floats.subarray(at + n, at + 2 * n);
    at += 2 * n;
    return [oi, pos, nrm];
  });
  const missing = head.objects.filter((o) => !mats[o.mat]?.col).map((o) => o.name);
  const p = paintFrame(head, mats, shown);
  await sharp(Buffer.from(p.rgba.buffer), { raw: { width: p.w, height: p.h, channels: 4 } }).webp({ quality: 88, alphaQuality: 90 }).toFile(`${dir}/${stage}.webp`);
  fs.writeFileSync(`${dir}/${stage}.json`, JSON.stringify({ cells: CELLS, left: p.left, top: p.top, w: p.w, h: p.h }));
  console.log(stage, `${p.w}x${p.h}`, "origin at", -p.left, -p.top, missing.length ? `unpainted: ${missing.join(", ")}` : "");
}
