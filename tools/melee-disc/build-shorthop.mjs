// The short hop trainer's numbers (round 1380), read from the disc: node tools/melee-disc/build-shorthop.mjs "<disc image>"
// writes src/lib/shortHop.data.ts (numbers only). The rule is ftCo_KneeBend.c in the decompilation (doldecomp/melee):
// a jump starts with the jump squat ("KneeBend"), which lasts the character's jump_startup_time frames; on each of
// those frames the game looks at the jump button, and if it isn't held the jump becomes a short hop, leaving the
// ground at hop_v_initial_velocity and not jump_v_initial_velocity. Attributes (Pl??.dat ftData, types.h
// ftCo_DatAttrs): jump squat +0x38, jump speed +0x40, hop speed +0x4C, gravity +0x5C, falling speed +0x60, and the
// plain landing's length +0xE4.
import fs from "node:fs";
import { openDisc } from "./disc.mjs";

const CHARS = { fox: "Fx", falco: "Fc", marth: "Ms", sheik: "Sk", "captain-falcon": "Ca", peach: "Pe", jigglypuff: "Pr", pikachu: "Pk", samus: "Ss", ganondorf: "Gn", luigi: "Lg", "dr-mario": "Dr" };
const disc = openDisc(process.argv[2]);
const r = (n) => Math.round(n * 10000) / 10000;
const rows = Object.entries(CHARS).map(([who, code]) => {
  const d = disc.dat(`Pl${code}.dat`);
  const a = d.u32(Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1]);
  return `  "${who}": { squat: ${Math.round(d.f32(a + 0x38))}, jump: ${r(d.f32(a + 0x40))}, hop: ${r(d.f32(a + 0x4c))}, gravity: ${r(d.f32(a + 0x5c))}, fall: ${r(d.f32(a + 0x60))}, landing: ${Math.round(d.f32(a + 0xe4))} },`;
});
fs.writeFileSync(
  "src/lib/shortHop.data.ts",
  `// MADE BY tools/melee-disc/build-shorthop.mjs from the game (NTSC 1.02): don't edit by hand.
/** squat: frames of jump squat; jump / hop: the speed up when leaving the ground; landing: frames of a plain landing. */
export type HopChar = { squat: number; jump: number; hop: number; gravity: number; fall: number; landing: number };
export const HOP_CHARS = {
${rows.join("\n")}
} satisfies Record<string, HopChar>;
`,
);
console.log("wrote src/lib/shortHop.data.ts");
