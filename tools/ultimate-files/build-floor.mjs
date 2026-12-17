// The getup and dodge trainers' fighters (round 1387), from Ultimate's own files via frames.py's floor set:
//   python tools/ultimate-files/frames.py <files> <work>/floor set=floor mario fox pikachu captain donkey wolf
//   npx tsx tools/ultimate-files/build-floor.mjs <work>/floor
// Traces each posed frame (trace.mjs) into public/outlines/ultimate/floor/<fighter>.json (kept out of the public copy
// with the rest of public/outlines) and writes src/lib/floor.data.ts: each animation's length, and how far the getups and
// dodges reach in front and behind (the rolls travel in the animations themselves), so the trainers can fit them.
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";

// The game's internal names, and Smashy's.
const CAST = { mario: "mario", fox: "fox", pikachu: "pikachu", captain: "captain-falcon", donkey: "donkey-kong", wolf: "wolf",
  sonic: "sonic", snake: "snake", ness: "ness", pickel: "steve", jack: "joker", cloud: "cloud", popo: "ice-climbers", duckhunt: "duck-hunt", pikmin: "olimar", rosetta: "rosalina-and-luma", shizue: "isabelle", murabito: "villager", buddy: "banjo-and-kazooie", brave: "hero", packun: "piranha-plant", koopajr: "bowser-jr", simon: "simon", richter: "richter", rockman: "mega-man", master: "byleth", reflet: "robin", krool: "king-k-rool", dedede: "king-dedede", bayonetta: "bayonetta", kamui: "corrin", wiifit: "wii-fit-trainer", lucas: "lucas", toonlink: "toon-link", mariod: "dr-mario", samusd: "dark-samus", littlemac: "little-mac", purin: "jigglypuff", ridley: "ridley", pitb: "dark-pit", pit: "pit", zelda: "zelda", gaogaen: "incineroar", shulk: "shulk", pichu: "pichu", mewtwo: "mewtwo", edge: "sephiroth", link: "link", lucario: "lucario", ryu: "ryu", ken: "ken", dolly: "terry", younglink: "young-link", daisy: "daisy", chrom: "chrom", gekkouga: "greninja", gamewatch: "mr-game-and-watch", koopa: "bowser", ganon: "ganondorf", metaknight: "meta-knight", kirby: "kirby", falco: "falco", luigi: "luigi", pacman: "pac-man", marth: "marth", yoshi: "yoshi", inkling: "inkling", samus: "samus", ike: "ike", robot: "rob", szerosuit: "zero-suit-samus", diddy: "diddy-kong", wario: "wario", peach: "peach", sheik: "sheik", lucina: "lucina", demon: "kazuya", tantan: "min-min", palutena: "palutena", roy: "roy",
  eflame: "pyra", elight: "mythra" };

const work = process.argv[2];
const outDir = "public/outlines/ultimate/floor";
fs.mkdirSync(outDir, { recursive: true });

const r1 = (v) => Math.round(v * 10) / 10;
const cast = {};
for (const [game, who] of Object.entries(CAST)) {
  const { states, lines, front, back } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  const moves = Object.keys(states);
  cast[who] = {
    frames: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.length])),
    front: r1(Math.max(...moves.flatMap((s) => front[s]))),
    back: r1(-Math.min(...moves.flatMap((s) => back[s]))),
  };
  console.log(who, JSON.stringify(cast[who]));
}

const ts = `// MADE BY tools/ultimate-files/build-floor.mjs: don't edit by hand. The getup and dodge trainers' numbers (round 1387).
// From Ultimate's own files (version 13.0.1, read from Matthew's copy): each animation's length, and how far the
// fighter reaches in front of and behind where they started across all of them (game units, measured on the outlines).
export type FloorFighter = { frames: Record<string, number>; front: number; back: number };

export type FloorWho = ${Object.keys(cast).map((w) => JSON.stringify(w)).join(" | ")};
export const FLOOR_CAST: Record<FloorWho, FloorFighter> = ${JSON.stringify(cast, null, 1).replace(/\n\s*/g, " ")};
`;
fs.writeFileSync("src/lib/floor.data.ts", ts);
console.log("wrote src/lib/floor.data.ts and", Object.keys(cast).length, "outline files");
