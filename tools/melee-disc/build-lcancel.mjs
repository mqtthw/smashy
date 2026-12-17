// The L-cancel trainer's numbers (round 1371), read from the disc: node tools/melee-disc/build-lcancel.mjs "<disc image>"
// writes src/lib/lcancel.data.ts (numbers only). The rule is ftCo_LandingAir_EnterWithLag in the decompilation
// (doldecomp/melee, ftCo_LandingAir.c): landing during an aerial, when a trigger was pressed fewer than `window` frames
// ago (PlCo.dat common data +0xE4, a whole number), the aerial's landing lag is divided by `divide` (+0xE8) and rounded
// down, never below 1. Each character's own numbers are in its attributes (Pl??.dat ftData, types.h ftCo_DatAttrs):
// gravity +0x5C, falling speed +0x60, fast-fall speed +0x74, and the landing lag of each aerial +0xE8..+0xF8.
import fs from "node:fs";
import { openDisc } from "./disc.mjs";

const CHARS = { fox: "Fx", falco: "Fc", marth: "Ms", sheik: "Sk", "captain-falcon": "Ca", peach: "Pe", jigglypuff: "Pr", pikachu: "Pk", samus: "Ss", ganondorf: "Gn", luigi: "Lg", "dr-mario": "Dr" };
const disc = openDisc(process.argv[2]);
const co = disc.dat("PlCo.dat");
const common = co.u32(co.roots[Object.keys(co.roots).find((n) => n.startsWith("ftLoadCommonData"))]);
const r = (n) => Math.round(n * 10000) / 10000;
const rows = Object.entries(CHARS).map(([who, code]) => {
  const d = disc.dat(`Pl${code}.dat`);
  const a = d.u32(Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1]);
  const lag = (o) => Math.round(d.f32(a + o));
  return `  "${who}": { gravity: ${r(d.f32(a + 0x5c))}, fall: ${r(d.f32(a + 0x60))}, fastFall: ${r(d.f32(a + 0x74))}, lag: { nair: ${lag(0xe8)}, fair: ${lag(0xec)}, bair: ${lag(0xf0)}, uair: ${lag(0xf4)}, dair: ${lag(0xf8)} } },`;
});
fs.writeFileSync(
  "src/lib/lcancel.data.ts",
  `// MADE BY tools/melee-disc/build-lcancel.mjs from the game (NTSC 1.02): don't edit by hand.
/** A trigger press counts when it came fewer than this many frames before landing; the landing lag is then divided by \`LCANCEL_DIVIDE\`. */
export const LCANCEL_WINDOW = ${co.s32(common + 0xe4)};
export const LCANCEL_DIVIDE = ${r(co.f32(common + 0xe8))};
export type Aerial = "nair" | "fair" | "bair" | "uair" | "dair";
export type LcancelChar = { gravity: number; fall: number; fastFall: number; lag: Record<Aerial, number> };
export const LCANCEL_CHARS = {
${rows.join("\n")}
} satisfies Record<string, LcancelChar>;
`,
);
console.log("wrote src/lib/lcancel.data.ts");
