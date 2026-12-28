// The parry video's art (round 1673), painted from the game's files as the trainer's is but at 24 pixels a game unit
// and not 6, so a fighter can fill a phone's screen without going soft. Too big for the site, so it stays in <art>.
//
//   python (3.13) tools/ultimate-files/frames.py <files> <work>/clip paint captain ...
//   CELLS=24 node tools/social-clips/parry-art.mjs <work> <art> captain:Wait,Fsmash mario:Wait,GuardOn,Guard,GuardOff ...
//   CELLS=12 node tools/social-clips/parry-art.mjs <work> <art> stage:battlefield
//   python (3.13) tools/ultimate-files/movefx.py common <work> <art>/fx 16 sys_just_shield=common.parry
//
// Writes <art>/<game name>/<State>-<frame>.webp and <art>/<game name>.json: { cells, frames: { State: [[w, h, left, top], ...] } }.
import fs from "node:fs";
import { createRequire } from "node:module";
import { CELLS, materials, paintFrame } from "../ultimate-files/paint.mjs";

const sharp = createRequire(import.meta.url)("sharp");
const [work, art, ...jobs] = process.argv.slice(2);
for (const job of jobs) {
  const [a, b] = job.split(":");
  const stage = a === "stage";
  const name = stage ? b : a;
  const from = stage ? `${work}/stages/${b}` : `${work}/clip/${a}`;
  const head = JSON.parse(fs.readFileSync(`${from}.paint.json`, "utf8"));
  const bin = fs.openSync(`${from}.paint.bin`);
  const mats = await materials(head, `${work}/tex/${stage ? `stage-${b}` : a}`);
  const want = new Set(stage ? ["Stage"] : b.split(","));
  fs.mkdirSync(`${art}/${name}`, { recursive: true });
  const out = { cells: CELLS, frames: {} };
  let at = 0;
  for (const [state, frames] of Object.entries(head.states)) {
    for (const [i, ids] of frames.entries()) {
      const size = ids.reduce((n, oi) => n + head.objects[oi].n * 6 * 4, 0);
      if (want.has(state)) {
        const buf = Buffer.alloc(size);
        fs.readSync(bin, buf, 0, size, at);
        const floats = new Float32Array(buf.buffer, buf.byteOffset, size / 4);
        let p = 0;
        const f = paintFrame(head, mats, ids.map((oi) => {
          const n = head.objects[oi].n * 3;
          p += 2 * n;
          return [oi, floats.subarray(p - 2 * n, p - n), floats.subarray(p - n, p)];
        }));
        await sharp(Buffer.from(f.rgba.buffer), { raw: { width: f.w, height: f.h, channels: 4 } }).webp({ quality: 95 }).toFile(`${art}/${name}/${state}-${i + 1}.webp`);
        (out.frames[state] ??= []).push([f.w, f.h, f.left, f.top]);
      }
      at += size;
    }
  }
  fs.writeFileSync(`${art}/${name}.json`, JSON.stringify(out));
  console.log(name, Object.entries(out.frames).map(([s, l]) => `${s} ${l.length}`).join(", "));
}
