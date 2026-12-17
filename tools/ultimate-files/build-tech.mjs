// The tech trainers' fighters and numbers (round 1385), from Ultimate's own files via frames.py's tech set:
//   python tools/ultimate-files/frames.py <files> <work>/tech set=tech mario fox pikachu captain donkey wolf
//   npx tsx tools/ultimate-files/build-tech.mjs <work>/tech
// Traces each posed frame (trace.mjs) into public/outlines/ultimate/tech/<fighter>.json (kept out of the public copy
// with the rest of public/outlines) and writes src/lib/tech.data.ts: the tech window (common.prc
// passive_trigger_frame), each fighter's top fall speed (fighter_param.prc air_speed_y_stable, which the tumble falls
// at), each animation's length, and how far the techs reach either side, so the trainer can fit them in its picture.
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";

// The game's internal names, and Smashy's.
const CAST = { mario: "mario", fox: "fox", pikachu: "pikachu", captain: "captain-falcon", donkey: "donkey-kong", wolf: "wolf",
  sonic: "sonic", snake: "snake", ness: "ness", pickel: "steve", jack: "joker", cloud: "cloud", popo: "ice-climbers", duckhunt: "duck-hunt", pikmin: "olimar", rosetta: "rosalina-and-luma", shizue: "isabelle", murabito: "villager", buddy: "banjo-and-kazooie", brave: "hero", packun: "piranha-plant", koopajr: "bowser-jr", simon: "simon", richter: "richter", rockman: "mega-man", master: "byleth", reflet: "robin", krool: "king-k-rool", dedede: "king-dedede", bayonetta: "bayonetta", kamui: "corrin", wiifit: "wii-fit-trainer", lucas: "lucas", toonlink: "toon-link", mariod: "dr-mario", samusd: "dark-samus", littlemac: "little-mac", purin: "jigglypuff", ridley: "ridley", pitb: "dark-pit", pit: "pit", zelda: "zelda", gaogaen: "incineroar", shulk: "shulk", pichu: "pichu", mewtwo: "mewtwo", edge: "sephiroth", link: "link", lucario: "lucario", ryu: "ryu", ken: "ken", dolly: "terry", younglink: "young-link", daisy: "daisy", chrom: "chrom", gekkouga: "greninja", gamewatch: "mr-game-and-watch", koopa: "bowser", ganon: "ganondorf", metaknight: "meta-knight", kirby: "kirby", falco: "falco", luigi: "luigi", pacman: "pac-man", marth: "marth", yoshi: "yoshi", inkling: "inkling", samus: "samus", ike: "ike", robot: "rob", szerosuit: "zero-suit-samus", diddy: "diddy-kong", wario: "wario", peach: "peach", sheik: "sheik", lucina: "lucina", demon: "kazuya", tantan: "min-min", palutena: "palutena", roy: "roy",
  eflame: "pyra", elight: "mythra" };

const work = process.argv[2];
const outDir = "public/outlines/ultimate/tech";
fs.mkdirSync(outDir, { recursive: true });

const params = JSON.parse(fs.readFileSync(`${work}/params.json`, "utf8"));
const r1 = (v) => Math.round(v * 10) / 10;
const cast = {};
for (const [game, who] of Object.entries(CAST)) {
  const { states, lines, front, back } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  const techs = ["Tech", "TechF", "TechB", "Bounce", "Lie"];
  cast[who] = {
    fall: params.fall[game],
    frames: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.length])),
    // How far any tech or the missed tech reaches in front of and behind where the fighter landed (game units).
    front: r1(Math.max(...techs.flatMap((s) => front[s]))),
    back: r1(-Math.min(...techs.flatMap((s) => back[s]))),
  };
  console.log(who, JSON.stringify(cast[who]));
}

const ts = `// MADE BY tools/ultimate-files/build-tech.mjs: don't edit by hand. The tech trainers' numbers (round 1385).
// From Ultimate's own files (version 13.0.1, read from Matthew's copy): the tech window (common.prc
// passive_trigger_frame: a shield press this many frames before landing, or on it, techs), each fighter's top fall speed
// (fighter_param.prc air_speed_y_stable, game units a frame; the tumble falls at it), each animation's length, and how
// far the techs reach in front of and behind the landing spot (game units, measured on the outlines).
export const TECH_WINDOW = ${params.passive_trigger_frame};

export type TechFighter = { fall: number; frames: Record<string, number>; front: number; back: number };

export type TechWho = ${Object.keys(cast).map((w) => JSON.stringify(w)).join(" | ")};
export const TECH_CAST: Record<TechWho, TechFighter> = ${JSON.stringify(cast, null, 1).replace(/\n\s*/g, " ")};
`;
fs.writeFileSync("src/lib/tech.data.ts", ts);
console.log("wrote src/lib/tech.data.ts and", Object.keys(cast).length, "outline files");
