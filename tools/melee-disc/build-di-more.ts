// Makes src/lib/diMoreMoves.data.ts: the DI trainer's extra hits (round 1020, Matthew: "Add more scenarios to DI
// survival"). Nothing new is read from the disc here: the knockback numbers come from src/lib/meleeMoves.data.ts
// (build-moves.mjs, each move's strongest hit) and where each move hits from src/lib/killVisuals.data.ts
// (build-kill.mjs), both read from Matthew's copy of the game (NTSC 1.02). This copies the chosen moves into one small
// file, so the DI page doesn't load the whole of Does it kill?'s data. The attackers' outlines are Does it kill?'s
// (public/outlines/melee/kill/). Run: npx tsx tools/melee-disc/build-di-more.ts
import { writeFileSync } from "node:fs";
import { MELEE_MOVES, type MoveChar, type MoveKey } from "../../src/lib/meleeMoves.data";
import { KILL_LOOKS } from "../../src/lib/killVisuals.data";

const BY: Record<MoveChar, string> = { fox: "Fox", falco: "Falco", marth: "Marth", sheik: "Sheik", "captain-falcon": "Captain Falcon", peach: "Peach", jigglypuff: "Jigglypuff", pikachu: "Pikachu", samus: "Samus", ganondorf: "Ganondorf", luigi: "Luigi", "dr-mario": "Dr. Mario" };
const NAME: Partial<Record<MoveKey, string>> = { dtilt: "down tilt", fsmash: "forward smash", usmash: "up smash", fair: "forward air", bair: "back air", uair: "up air" };

// Kill moves people DI every game, each a single hit where DI decides it across the victims and stages
// (checked with diBand: every one has a band on 100% or nearly of them), and whose hitbox reaches a standing victim
// (Marth's up smash tipper and Sheik's up smash only hit above some, so they're left out). Marth's back air is the tipper.
const PICKS: [MoveChar, MoveKey, string?][] = [
  ["fox", "bair"],
  ["fox", "fsmash"],
  ["falco", "bair"],
  ["falco", "dtilt"],
  ["sheik", "bair"],
  ["captain-falcon", "bair"],
  ["captain-falcon", "uair"],
  ["peach", "fair"],
  ["peach", "usmash"],
  ["jigglypuff", "fsmash"],
  ["jigglypuff", "bair"],
  ["pikachu", "usmash"],
  ["pikachu", "fsmash"],
  ["ganondorf", "bair"],
  ["ganondorf", "uair"],
  ["samus", "bair"],
  ["luigi", "fair"],
  ["dr-mario", "fair"],
  ["dr-mario", "usmash"],
  ["marth", "bair", "back air (tipper)"],
];

const moves: string[] = [];
const looks: string[] = [];
for (const [who, move, name] of PICKS) {
  const key = `${who}-${move}`;
  const data = MELEE_MOVES[who][move];
  const look = KILL_LOOKS[key];
  if (!data?.kill || !look) throw new Error(`no numbers or look for ${key}`);
  const { damage, angle, base, growth } = data.kill;
  moves.push(`  { key: ${JSON.stringify(key)}, by: ${JSON.stringify(BY[who])}, name: ${JSON.stringify(name ?? NAME[move] ?? move)}, damage: ${damage}, angle: ${angle}, base: ${base}, growth: ${growth} },`);
  const rest: Partial<typeof look> = { ...look };
  delete rest.all;
  looks.push(`  ${JSON.stringify(key)}: ${JSON.stringify(rest)},`);
}

const out = `// MADE BY tools/melee-disc/build-di-more.ts: don't edit by hand. The DI trainer's extra hits (round 1020), copied
// from meleeMoves.data.ts (knockback, each move's strongest hit) and killVisuals.data.ts (where it hits), both read
// from the game (NTSC 1.02). Their attackers' outlines are in public/outlines/melee/kill/.
import type { DiMoveLook } from "./diVisuals.data";

export type DiMoreMove = { key: string; by: string; name: string; damage: number; angle: number; base: number; growth: number };
export const DI_MORE_MOVES: DiMoreMove[] = [
${moves.join("\n")}
];

export const DI_MORE_LOOKS: Record<string, DiMoveLook> = {
${looks.join("\n")}
};
`;
writeFileSync("src/lib/diMoreMoves.data.ts", out);
console.log(`${PICKS.length} moves`);
