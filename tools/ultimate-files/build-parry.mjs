// The parry trainer's fighters and numbers (round 1381), from Ultimate's own files via frames.py:
//   node tools/ultimate-files/build-parry.mjs <work folder>
// Traces each posed frame into an outline the way the Melee trainers' are (trace.mjs: filled
// side-on at CELLS cells a unit, the edge traced and simplified, inner lines where one part is in front of another),
// and writes public/outlines/ultimate/parry/<fighter>.json (kept out of the public copy with the rest of
// public/outlines) and src/lib/parry.data.ts: the parry window and the shield drop from common.prc, each move's first
// hitting frame from the approved move data (src/lib/ultimateMoves.data.ts, Ultimate Hitboxes' via the Smash Ultimate
// Calculator), and how far each move reaches on that frame and how far each fighter's shield pose sticks out in front,
// measured on the outlines, so the trainer can stand the two fighters where the move meets the shield.
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";
import { ULT_FRAME_MOVES } from "../../src/lib/ultimateMoves.data.ts";

// The game's internal names, and Smashy's.
const CAST = { mario: "mario", fox: "fox", pikachu: "pikachu", captain: "captain-falcon", donkey: "donkey-kong", wolf: "wolf",
  // Ness since round 1443, with his forward smash only: its bat is drawn as the move's script shows it (frames.py
  // SCRIPT_VIS); his other smashes hit with the yo-yo, not drawn. Steve stays out: his smashes hit with fire and lava,
  // and his forward smash (the craft sword) has no frame data (it depends on the sword's material).
  sonic: "sonic", snake: "snake", jack: "joker", ness: "ness", cloud: "cloud", popo: "ice-climbers", duckhunt: "duck-hunt", pikmin: "olimar", rosetta: "rosalina-and-luma", shizue: "isabelle", murabito: "villager", buddy: "banjo-and-kazooie", brave: "hero", packun: "piranha-plant", koopajr: "bowser-jr", simon: "simon", richter: "richter", rockman: "mega-man", master: "byleth", reflet: "robin", krool: "king-k-rool", dedede: "king-dedede", bayonetta: "bayonetta", kamui: "corrin", wiifit: "wii-fit-trainer", lucas: "lucas", toonlink: "toon-link", mariod: "dr-mario", samusd: "dark-samus", littlemac: "little-mac", purin: "jigglypuff", ridley: "ridley", pitb: "dark-pit", pit: "pit", zelda: "zelda", gaogaen: "incineroar", shulk: "shulk", pichu: "pichu", mewtwo: "mewtwo", edge: "sephiroth", link: "link", lucario: "lucario", ryu: "ryu", ken: "ken", dolly: "terry", younglink: "young-link", daisy: "daisy", chrom: "chrom", gekkouga: "greninja", gamewatch: "mr-game-and-watch", koopa: "bowser", ganon: "ganondorf", metaknight: "meta-knight", kirby: "kirby", falco: "falco", luigi: "luigi", pacman: "pac-man", marth: "marth", yoshi: "yoshi", inkling: "inkling", samus: "samus", ike: "ike", robot: "rob", szerosuit: "zero-suit-samus", diddy: "diddy-kong", wario: "wario", peach: "peach", sheik: "sheik", lucina: "lucina", demon: "kazuya", palutena: "palutena", roy: "roy" };
const MOVES = { Fsmash: "fsmash", Usmash: "usmash", Dsmash: "dsmash" };
// Cloud: his up and down smashes hit before MIN_HIT. Pac-Man's ghost smashes are drawn since round 1483 (build-di.mjs).
// Shulk: no attacks (the Monado beam effect can't be unpacked; see build-di.mjs).
const ONLY = { ness: ["Fsmash"], cloud: ["Fsmash"], shulk: [], kamui: [], bayonetta: [], master: ["Fsmash"], rockman: ["Usmash"], murabito: ["Dsmash"], shizue: [], rosetta: [], pikmin: [], duckhunt: [], popo: [] };
// Round 1414 (Matthew: "The parry trainer is almost unreactable"): the parry window is the last shield_just_frame (5)
// frames up to the hit, so a move hitting on frame 5 to 8 (every tilt here) has to be let go of within 70-130 ms of it
// starting, faster than anyone reacts (about 200 ms). Only moves whose first hit is on frame MIN_HIT or later are kept:
// the window then ends at 200 ms or more.
const MIN_HIT = 13;

const work = process.argv[2];
const outDir = "public/outlines/ultimate/parry";
fs.mkdirSync(outDir, { recursive: true });

const params = JSON.parse(fs.readFileSync(`${work}/params.json`, "utf8"));
// Round 1417: each fighter's shield bubble (shield.py: its radius from fighter_param.prc, centered on the hip bone while
// shielding, Matthew's stand-in for the position the game's code sets).
const shields = fs.existsSync(`${work}/shield.json`) ? JSON.parse(fs.readFileSync(`${work}/shield.json`, "utf8")) : {};
const cast = {};
for (const [game, who] of Object.entries(CAST)) {
  const { states, lines, front } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  const moves = {};
  for (const [state, key] of Object.entries(MOVES)) {
    if (ONLY[game] && !ONLY[game].includes(state)) continue;
    const data = ULT_FRAME_MOVES[who]?.[key];
    if (!data) {  // round 1463: Peach's forward smash is three items (club, pan, racket), none listed alone
      console.log(`  ${who} ${key}: left out (no frame data for it)`);
      continue;
    }
    const hit = data[3][0][0];
    if (hit < MIN_HIT) {
      console.log(`  ${who} ${key}: left out (hits on frame ${hit}, too soon to react to)`);
      continue;
    }
    const f = front[state];
    // The game plays some animations faster or slower than one frame a frame (a rate set in the move's own code,
    // not in the files read here), so a move is only kept when its animation reaches out on its hitting frame: by
    // then at least 70% as far as it gets in the next two frames, and two frames before still short of 80% of it.
    const reach = f[hit - 1];
    const ahead = Math.max(...f.slice(hit - 1, hit + 2));
    if (reach < 0.7 * ahead || (hit > 2 && f[hit - 3] >= 0.8 * reach)) {
      console.log(`  ${who} ${key}: left out (its animation doesn't reach out on frame ${hit})`);
      continue;
    }
    moves[key] = { state, hit, frames: f.length, reach: Math.round(reach * 10) / 10 };
  }
  const guard = Math.round(Math.max(...front.Guard) * 10) / 10;
  cast[who] = { moves, guard, ...(shields[game] ? { shield: shields[game] } : {}), frames: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.length])) };
  console.log(who, JSON.stringify(cast[who]));
}

const ts = `// MADE BY tools/ultimate-files/build-parry.mjs: don't edit by hand. The parry trainer's numbers (round 1381).
// From Ultimate's own files (version 13.0.1, read from Matthew's copy): the parry window (common.prc
// shield_just_frame: a hit on the first frames after letting go of shield is parried) and how long dropping shield takes
// (guard_off_cancel_frame), and each animation's length. Each move's first hitting frame is from the approved move data
// (ultimateMoves.data.ts: Ultimate Hitboxes', via the Smash Ultimate Calculator). \`reach\`: how far in front of the
// attacker's feet the move's outline reaches on that frame; \`guard\`: how far in front the shielding pose sticks out
// (game units), so the trainer stands the fighters where the move meets the shield. A move whose animation doesn't reach
// out on its hitting frame (the game plays some at another speed) is left out.
export const PARRY_WINDOW = ${params.shield_just_frame};
export const SHIELD_DROP = ${params.guard_off_cancel_frame};

export type ParryMoveKey = "fsmash" | "usmash" | "dsmash";
export type ParryMove = { state: string; hit: number; frames: number; reach: number };
/** \`shield\`: the bubble's radius at full shield, and where its middle sits while shielding (across and up from the feet). */
/** \`fx\`, \`fy\` (round 1448): where a parry's flash goes, the Throw bone (lua2cpp_common.nro requests sys_just_shield there). */
export type ParryFighter = { moves: Partial<Record<ParryMoveKey, ParryMove>>; guard: number; shield?: { r: number; x: number; y: number; fx: number; fy: number }; frames: Record<string, number> };

export type ParryWho = ${Object.keys(cast).map((w) => JSON.stringify(w)).join(" | ")};
export const PARRY_CAST: Record<ParryWho, ParryFighter> = ${JSON.stringify(cast, null, 1).replace(/\n\s*/g, " ")};
`;
fs.writeFileSync("src/lib/parry.data.ts", ts);
console.log("wrote src/lib/parry.data.ts and", Object.keys(cast).length, "outline files");
