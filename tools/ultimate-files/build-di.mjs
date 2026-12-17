// Ultimate DI survival's fighters and numbers (round 1394), from Ultimate's own files via frames.py (set=di) and hitpos.py:
//   node tools/ultimate-files/build-di.mjs <work folder>        (the folder holds frames.py's output and hits.json)
// Traces each posed frame into an outline (trace.mjs, as the other Ultimate trainers) and writes
// public/outlines/ultimate/di/<fighter>.json (kept out of the public copy with the rest of public/outlines) and
// src/lib/ultDi.data.ts: each animation's length, and for each smash attack the frame its kill hit comes out and where
// that hit is (hitpos.py: the hitbox Does it kill? uses, on its bone as the game's animation poses it), so the trainer
// stands the victim where the hit lands. Afterwards run paint.mjs for the painted look (this file drops it).
// As in build-parry.mjs, a forward smash is only kept when its animation reaches out on its hitting frame (the game
// plays some animations at another speed, set in the move's own code, which isn't read here).
import fs from "node:fs";
import { STORE, traceFighter } from "./trace.mjs";

const CAST = { mario: "mario", fox: "fox", pikachu: "pikachu", captain: "captain-falcon", donkey: "donkey-kong", wolf: "wolf",
  // Steve (round 1437) was left out: his smashes' kill hits come from objects of their own. Round 1518: a target. Round
  // 1520: his up smash (the hit is his own, on the magma block his effect makes, movefx.py WEAPONS) and down smash (the
  // lava, frames.py ARTICLES and SCRIPT_VIS) attack. Round 1521: his forward smash, once per craft sword (MATERIAL). Ness
  // since round 1442: his forward smash's bat is shown as his move's script shows it (frames.py SCRIPT_VIS); since round
  // 1445 his down smash too, with the yo-yo drawn where the game pins it (his Throw bone; hitpos.py PINNED), its kill hit
  // behind him. His up smash has no hit frames in Ultimate Hitboxes' data, so it stays out.
  sonic: "sonic", snake: "snake", jack: "joker", ness: "ness", cloud: "cloud", popo: "ice-climbers", duckhunt: "duck-hunt", pikmin: "olimar", rosetta: "rosalina-and-luma", shizue: "isabelle", murabito: "villager", buddy: "banjo-and-kazooie", brave: "hero", packun: "piranha-plant", koopajr: "bowser-jr", simon: "simon", richter: "richter", rockman: "mega-man", master: "byleth", reflet: "robin", krool: "king-k-rool", dedede: "king-dedede", bayonetta: "bayonetta", kamui: "corrin", wiifit: "wii-fit-trainer", lucas: "lucas", toonlink: "toon-link", mariod: "dr-mario", samusd: "dark-samus", littlemac: "little-mac", purin: "jigglypuff", ridley: "ridley", pitb: "dark-pit", pit: "pit", zelda: "zelda", gaogaen: "incineroar", shulk: "shulk", pichu: "pichu", mewtwo: "mewtwo", edge: "sephiroth", link: "link", lucario: "lucario", ryu: "ryu", ken: "ken", dolly: "terry", younglink: "young-link", daisy: "daisy", chrom: "chrom", gekkouga: "greninja", gamewatch: "mr-game-and-watch", koopa: "bowser", ganon: "ganondorf", metaknight: "meta-knight", kirby: "kirby", falco: "falco", luigi: "luigi", pacman: "pac-man", marth: "marth", yoshi: "yoshi", inkling: "inkling", samus: "samus", ike: "ike", robot: "rob", szerosuit: "zero-suit-samus", diddy: "diddy-kong", wario: "wario", peach: "peach", sheik: "sheik", lucina: "lucina", demon: "kazuya", tantan: "min-min", roy: "roy", palutena: "palutena" , eflame: "pyra", elight: "mythra" , pickel: "steve" };
const MOVES = { Fsmash: "fsmash", Usmash: "usmash", Dsmash: "dsmash" };
// Round 1521: Steve's forward smash with each craft sword, states of their own (frames.py STATE_VIS), with the kill numbers
// his move script gives that material (steve-tools.py writes them into hits.json); his punch (no tool) stays out.
const MATERIAL = Object.fromEntries(["Wood", "Stone", "Iron", "Gold", "Diamond"].map((m) => [`Fsmash${m}`, `fsmash${m}`]));
const EXTRA = { steve: MATERIAL };
const DROP = { steve: ["Fsmash"] };
// Round 1456: smashes whose scripts speed the animation up or slow it down are posed on the game's frames (rates.py), so
// Kazuya's up and down smash, left out in round 1455, are in. No fighter needs moves left out by hand now.
// Pac-Man: his smashes hit with his ghosts, left out in round 1475 and drawn since round 1483 (frames.py SCRIPT_VIS).
// Shulk (round 1495): his smashes hit with the Monado's beam, an effect in ef_shulk.eff, which the PC's copy of the game
// can't unpack (damaged), so only the handle would be drawn: he's a target here, not an attacker.
// Corrin and Bayonetta (round 1498): their smashes hit with separate models (Corrin's spear arm and legs, Bayonetta's
// Wicked Weave limbs) not drawn here, so they're targets too.
// Byleth (round 1499): up and down smash use the bow and axe, separate models; Mega Man's forward and down smash hit with
// a shot and fire pillars, effects: only the moves the body draws.
// Pyra and Mythra (round 1517): targets only; their smashes hit with the Aegis, a separate model, and the calculator has
// no numbers for them (their weight and falls come from the game, lib/ultScale.data.ts ULT_BODY).
const ONLY = { pyra: [], mythra: [], shulk: [], corrin: [], bayonetta: [], byleth: ["Fsmash"], "mega-man": ["Usmash"], villager: ["Dsmash"], isabelle: [], "rosalina-and-luma": [], olimar: [], "duck-hunt": [] };

const work = process.argv[2];
const outDir = "public/outlines/ultimate/di";
fs.mkdirSync(outDir, { recursive: true });
const hits = JSON.parse(fs.readFileSync(`${work}/hits.json`, "utf8"));
const cast = {};
for (const [game, who] of Object.entries(CAST)) {
  const { states, lines, front } = traceFighter(work, game);
  fs.writeFileSync(`${outDir}/${who}.json`, JSON.stringify({ v: 1, unit: STORE, states, lines }));
  const moves = {};
  for (const [state, key] of Object.entries({ ...MOVES, ...EXTRA[who] })) {
    const h = hits[who]?.[state];
    if (!h || (ONLY[who] && !ONLY[who].includes(state)) || DROP[who]?.includes(state)) continue;
    if (state === "Fsmash") {
      const f = front[state];
      const reach = f[h.hit - 1];
      const ahead = Math.max(...f.slice(h.hit - 1, h.hit + 2));
      if (reach < 0.7 * ahead || (h.hit > 2 && f[h.hit - 3] >= 0.8 * reach)) {
        console.log(`  ${who} ${key}: left out (its animation doesn't reach out on frame ${h.hit})`);
        continue;
      }
    }
    moves[key] = { state, hit: h.hit, x: h.x, y: h.y, ...(h.kill ? { kill: h.kill } : {}) };
  }
  cast[who] = { moves, frames: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, v.length])) };
  console.log(who, JSON.stringify(cast[who]));
}

const ts = `// MADE BY tools/ultimate-files/build-di.mjs: don't edit by hand. Ultimate DI survival's numbers (round 1394).
// From Ultimate's own files (version 13.0.1, read from Matthew's copy): each animation's length, and for each smash
// attack the frame its kill hit (the one Does it kill? uses, ultimateKill.data.ts) comes out and where that hit is on
// that frame, across and up from the attacker's feet facing right (game units; negative across: behind), found by
// posing the hitbox's bone (Ultimate Hitboxes' hitbox data via the Smash Ultimate Calculator, tools/ultimate-files/hitpos.py).
// kill: the hit's numbers read from the game's own move script, where Does it kill?'s calculator has none (Steve's
// forward smash with each craft sword, round 1521: [damage, angle, base knockback, knockback growth]).
export type UltDiMoveKey = "fsmash" | "usmash" | "dsmash" | ${Object.values(MATERIAL).map((k) => JSON.stringify(k)).join(" | ")};
export type UltDiMove = { state: string; hit: number; x: number; y: number; kill?: [number, number, number, number] };
export type UltDiFighter = { moves: Partial<Record<UltDiMoveKey, UltDiMove>>; frames: Record<string, number> };

export type UltDiWho = ${Object.keys(cast).map((w) => JSON.stringify(w)).join(" | ")};
export const ULT_DI_CAST: Record<UltDiWho, UltDiFighter> = ${JSON.stringify(cast, null, 1).replace(/\n\s*/g, " ")};
`;
fs.writeFileSync("src/lib/ultDi.data.ts", ts);
console.log("wrote src/lib/ultDi.data.ts and", Object.keys(cast).length, "outline files");
