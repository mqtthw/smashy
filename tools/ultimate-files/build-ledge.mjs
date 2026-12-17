// The ledge trainer's fighters and numbers (round 1386), from Ultimate's own files via frames.py's ledge set:
//   python tools/ultimate-files/frames.py <files> <work>/ledge set=ledge mario fox pikachu captain donkey wolf
//   npx tsx tools/ultimate-files/build-ledge.mjs <work>/ledge
// Traces each posed frame (trace.mjs) into public/outlines/ultimate/ledge/<fighter>.json (kept out of the public copy
// with the rest of public/outlines) and writes src/lib/ledge.data.ts. While a fighter hangs, the ledge's corner is where
// the animation puts the fighter's origin, and each way up carries them onto the stage from there, so the trainer draws
// the stage's edge at the origin. The ledge jump's rise and letting go are the game moving the fighter, not the
// animation, so those use fighter_param.prc's numbers: cliff_jump_y (how high the ledge jump goes), cliff_jump_x_speed
// (how fast it goes over the stage), air_accel_y (gravity) and air_speed_y_stable (top fall speed).
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";

// The game's internal names, and Smashy's.
const CAST = { mario: "mario", fox: "fox", pikachu: "pikachu", captain: "captain-falcon", donkey: "donkey-kong", wolf: "wolf",
  // Steve since round 1444: his "fall" animation's name isn't in the archive's file list, so it is found by the hash of
  // its name (0xf9c2fe7ce, from his motion_list.bin) among the folder's entries and kept as z00fallf9c2fe7ce.nuanmb in
  // the work folder (tools/ultimate-files/extract.py's note).
  sonic: "sonic", snake: "snake", ness: "ness", jack: "joker", pickel: "steve", cloud: "cloud", popo: "ice-climbers", duckhunt: "duck-hunt", pikmin: "olimar", rosetta: "rosalina-and-luma", shizue: "isabelle", murabito: "villager", buddy: "banjo-and-kazooie", brave: "hero", packun: "piranha-plant", koopajr: "bowser-jr", simon: "simon", richter: "richter", rockman: "mega-man", master: "byleth", reflet: "robin", krool: "king-k-rool", dedede: "king-dedede", bayonetta: "bayonetta", kamui: "corrin", wiifit: "wii-fit-trainer", lucas: "lucas", toonlink: "toon-link", mariod: "dr-mario", samusd: "dark-samus", littlemac: "little-mac", purin: "jigglypuff", ridley: "ridley", pitb: "dark-pit", pit: "pit", zelda: "zelda", gaogaen: "incineroar", shulk: "shulk", pichu: "pichu", mewtwo: "mewtwo", edge: "sephiroth", link: "link", lucario: "lucario", ryu: "ryu", ken: "ken", dolly: "terry", younglink: "young-link", daisy: "daisy", chrom: "chrom", gekkouga: "greninja", gamewatch: "mr-game-and-watch", koopa: "bowser", ganon: "ganondorf", metaknight: "meta-knight", kirby: "kirby", falco: "falco", luigi: "luigi", pacman: "pac-man", marth: "marth", yoshi: "yoshi", inkling: "inkling", samus: "samus", ike: "ike", robot: "rob", szerosuit: "zero-suit-samus", diddy: "diddy-kong", wario: "wario", peach: "peach", sheik: "sheik", lucina: "lucina", demon: "kazuya", tantan: "min-min", palutena: "palutena", roy: "roy",
  eflame: "pyra", elight: "mythra" };

const work = process.argv[2];
const outDir = "public/outlines/ultimate/ledge";
fs.mkdirSync(outDir, { recursive: true });

const params = JSON.parse(fs.readFileSync(`${work}/params.json`, "utf8"));
const r2 = (v) => Math.round(v * 100) / 100;
const cast = {};
for (const [game, who] of Object.entries(CAST)) {
  const { states, lines, front, back, bottom } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  cast[who] = {
    frames: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.length])),
    jumpY: params.cliff_jump_y[game],
    jumpX: params.cliff_jump_x_speed[game],
    gravity: params.air_accel_y[game],
    fall: params.fall[game],
    // Where the hanging body is (game units from the ledge's corner): its middle across, and its lowest point.
    hangX: r2((Math.min(...back.Hang) + Math.max(...front.Hang)) / 2),
    hangBottom: r2(Math.min(...bottom.Hang)),
    // How far over the stage the ways up reach (the roll goes furthest).
    reach: r2(Math.max(...["Climb", "Roll", "Attack"].flatMap((s) => front[s]))),
  };
  console.log(who, JSON.stringify(cast[who]));
}

const ts = `// MADE BY tools/ultimate-files/build-ledge.mjs: don't edit by hand. The ledge trainer's numbers (round 1386).
// From Ultimate's own files (version 13.0.1, read from Matthew's copy), fighter_param.prc: jumpY, how high the ledge jump
// goes (cliff_jump_y), jumpX, how fast it moves over the stage (cliff_jump_x_speed, units a frame), gravity (air_accel_y)
// and the top fall speed (air_speed_y_stable). From the outlines (game units from the ledge's corner, which is where the
// hanging animation puts the fighter's origin): the hanging body's middle and lowest point, how far over the stage the
// ways up reach, and each animation's length.
export type LedgeFighter = { frames: Record<string, number>; jumpY: number; jumpX: number; gravity: number; fall: number; hangX: number; hangBottom: number; reach: number };

export type LedgeWho = ${Object.keys(cast).map((w) => JSON.stringify(w)).join(" | ")};
export const LEDGE_CAST: Record<LedgeWho, LedgeFighter> = ${JSON.stringify(cast, null, 1).replace(/\n\s*/g, " ")};
`;
fs.writeFileSync("src/lib/ledge.data.ts", ts);
console.log("wrote src/lib/ledge.data.ts and", Object.keys(cast).length, "outline files");
