// What the plain stage look needs that a stage's shape (build-kill.mjs, stageShapes.data.ts) leaves out because it
// moves (round 1151, Matthew: "Yoshi's Story's cloud and Pokémon Stadium's transformations need their own minimalist
// animations"), read from the disc for src/lib/stagePlain.data.ts:
//
// - Yoshi's Story's cloud (Randall): GrSt.dat's part 2 rides a path round the stage every 1,200 frames (its joint 1;
//   build-stages.mjs has the story). Its place every 4th frame, times the stage's scale, and its one collision line
//   (collision joint 0) from that joint.
// - Pokémon Stadium's forms: GrPs.dat's collision joints as the game switches them (gr/grpstadium.c: each form's
//   set-up adds its own with mpJointListAdd: fire 1 and 2, grass 3, normal 4, rock 5, water 7). Each line with whether
//   it's a platform you can drop through. The normal form's floor is already in the stage's shape, so only its two
//   platforms are kept.
//
//   node tools/melee-disc/build-plain-stages.mjs "<path to the Melee v1.02 disc image>"
import { writeFileSync } from "node:fs";
import { openDisc } from "./disc.mjs";
import { animJointTracks, valueAt } from "./figatree.mjs";
import { readModelAt, worldMatrices } from "./model.mjs";
import { pathToPositions } from "./spline.mjs";

const iso = process.argv[2];
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const r2 = (v) => Math.round(v * 100) / 100;

/** A file's collision lines by joint: [x1, y1, x2, y2, 1 if a platform], times the stage's scale. */
function collisionLines(d, joint) {
  const D = d.data;
  const c = d.roots.coll_data;
  const [vp, lp, jp] = [d.u32(c), d.u32(c + 8), d.u32(c + 0x24)];
  const k = d.f32(d.roots.grGroundParam);
  const vert = (i) => [r2(d.f32(vp + i * 8) * k), r2(d.f32(vp + i * 8 + 4) * k)];
  const out = [];
  const o = jp + joint * 0x28;
  for (let g = 0; g < 4; g++) {
    const start = D.readInt16BE(o + g * 4);
    const count = D.readInt16BE(o + g * 4 + 2);
    for (let i = start; i < start + count; i++) {
      const l = lp + i * 16;
      out.push([...vert(D.readUInt16BE(l)), ...vert(D.readUInt16BE(l + 2)), D.readUInt16BE(l + 14) & 0x100 ? 1 : 0]);
    }
  }
  return out;
}

// ---------- Randall ----------
const st = disc.dat("GrSt.dat");
const scale = st.f32(st.roots.grGroundParam);
const g = st.u32(st.roots.map_head + 8) + 2 * 0x34;
const model = readModelAt(st, st.u32(g));
const animRoot = st.u32(st.u32(g + 4));
const tracks = pathToPositions(st, animRoot, animJointTracks(st, animRoot));
const LOOP = 1200;
const STEP = 4;
const path = [];
for (let f = 0; f < LOOP; f += STEP) {
  const world = worldMatrices(model.joints, (j) => {
    const t = tracks[j];
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos: [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])], scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
  path.push(r2(world[1][3] * scale), r2(world[1][7] * scale));
}
const [cloud] = collisionLines(st, 0);
console.log("Randall:", path.length / 2, "points; line", cloud.join(", "));

// ---------- Pokémon Stadium ----------
const ps = disc.dat("GrPs.dat");
const FORMS = { stadiumFire: [1, 2], stadiumGrass: [3], stadiumNormal: [4], stadiumRock: [5], stadiumWater: [7] };
const forms = {};
for (const [key, joints] of Object.entries(FORMS)) {
  forms[key] = joints.flatMap((j) => collisionLines(ps, j)).filter((l) => key !== "stadiumNormal" || l[4]);
  console.log(key, forms[key].length, "lines");
}

writeFileSync(
  "src/lib/stagePlain.data.ts",
  `// MADE BY tools/melee-disc/build-plain-stages.mjs: don't edit by hand. The parts of two stages that move, for the plain
// stage look (lib/stageDraw.ts), read from the game (NTSC 1.02), in game units (x across, y up).
/** Yoshi's Story's cloud: its joint's place every \`step\` frames of its \`loop\` ([x, y, x, y, ...]), and its standing line from there. */
export const RANDALL = { loop: ${LOOP}, step: ${STEP}, line: ${JSON.stringify([cloud[0], cloud[2], cloud[1]])} as [left: number, right: number, up: number], path: ${JSON.stringify(path)} };
/** Pokémon Stadium's forms: each one's collision lines, [x1, y1, x2, y2, 1 if a platform you can drop through]. */
export const STADIUM_LINES: Record<string, number[][]> = ${JSON.stringify(forms).replace(/\],"/g, '],\n  "').replace(/^\{/, "{\n  ").replace(/\}$/, ",\n}")};
`,
);
