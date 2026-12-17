// Makes src/lib/pplusKill.data.ts: Project+'s fighters, kill moves and stages for the Arcade's "Does it kill?"
// (round 1191, Matthew: "Could we get game trainers for p+", then "Does it kill?").
//
//   node tools/pplus/build-kill.mjs <path to sd.raw>
//
// The source is Matthew's own copy of Project+ 3.2.1: the SD card image (user/Wii/sd.raw) inside the Dolphin download
// from projectplusgame.com. It is read where it is and only numbers come out; no game file is copied.
//
// What is read, and how the layout was checked:
// - A fighter's FitX.pac is an ARC archive whose first file is its moveset: a 0x20 header, a data block every
//   offset counts from, then the offset list, the section table ("data" is the one used) and its names.
// - "data" starts with offsets to the tables. The attributes (floats) are the first block: gravity is float 25,
//   falling speed 26 and weight 44. Weight's place is the one Project+'s own code reads (Source/ProjectM/Grab.asm:
//   "lfs f1, 0xB8(r4) # Weight of grabbed", 8 bytes of header before float 0); all three were checked on Fox (75,
//   0.23 and 2.8, Melee's).
// - Each move ("subaction", named in the file: AttackHi4, AttackAirN...) has a script of 8-byte commands. Hitboxes are
//   the "offensive collision" commands (06 00, and 06 15 for the special kind): damage, angle, a word holding the
//   set-knockback and knockback growth, a word holding shield damage and base knockback. Checked on Fox's neutral air
//   (12%, 361, growth 100, base 10, out on frame 4: Melee's).
// - A stage's STGX.pac is an ARC of packed ARCs (Nintendo's LZ77). Model data 100 holds the stage-position model (its name varies) whose
//   bones Dead0N and Dead1N are the blast lines' corners; the collision file lists the floor's lines. Checked on
//   Final Destination: 246 / 188 / -140 and a floor ending at 85.561, Melee's numbers.
import fs from "node:fs";
import { openCard } from "./fat.mjs";
import { arcFiles, cstr, FIGHTERS, openMoveset } from "./fighter.mjs";

const cardPath = process.argv[2];
if (!cardPath) throw new Error("Usage: node tools/pplus/build-kill.mjs <path to sd.raw>");
const card = openCard(cardPath);

const MOVES = { fsmash: "AttackS4S", usmash: "AttackHi4", dsmash: "AttackLw4", ftilt: "AttackS3S", utilt: "AttackHi3", dtilt: "AttackLw3", dashAttack: "AttackDash", nair: "AttackAirN", fair: "AttackAirF", bair: "AttackAirB", uair: "AttackAirHi", dair: "AttackAirLw" };
// Stages by Project+'s file names: the ones whose main floor is a plain fixed line through the middle at height 0.
// Left out because theirs is not (it is tied to a moving part, or sits elsewhere): Pokémon Stadium 2, Green Hill Zone,
// Delfino's Secret, Wario Land.
const STAGES = { STGBATTLEFIELD: "Battlefield", STGFINALDESTINATION: "Final Destination", STGFOUNTAINOFDREAMS: "Fountain of Dreams", STGDREAMLAND: "Dream Land", STGYOSHISTORY: "Yoshi's Story" };

// ---------- Fighters ----------
function readFighter(folder) {
  const { D, dataSize, u32, attr, subNames, script } = openMoveset(card, folder);
  const stats = { weight: attr(44), gravity: attr(25), fallSpeed: attr(26) };
  // Every hitbox a script can make, following its subroutine calls and gotos (each place once).
  const hitboxes = (start) => {
    const out = []; const seen = new Set();
    const run = (p) => {
      for (let k = 0; k < 400 && p > 0 && p + 8 <= dataSize && !seen.has(p); k++, p += 8) {
        seen.add(p);
        const mod = D[p], id = D[p + 1], n = D[p + 2], po = u32(p + 4);
        if (mod === 0 && id === 0) break;
        const type = (j) => u32(po + j * 8), val = (j) => D.readInt32BE(po + j * 8 + 4);
        if (mod === 0 && (id === 7 || id === 9) && n >= 1 && type(0) === 2) run(u32(po + 4)); // subroutine / goto
        if (mod === 6 && ((id === 0 && n === 13) || (id === 0x15 && n === 15))) {
          if ([1, 2, 3, 4].some((j) => type(j) !== 0)) continue; // a number worked out while playing (a charge): not a plain hit
          out.push({ damage: val(1), angle: val(2), set: (val(3) >> 16) & 0xffff, growth: val(3) & 0xffff, base: val(4) & 0xffff });
        }
      }
    };
    run(start);
    return out;
  };
  // Knockback at 100% on a 100-weight target: which of a move's hits is its strongest.
  const strength = (h) => ((((100 + h.damage) / 10 + ((100 + h.damage) * h.damage) / 20) * 1.4 + 18) * h.growth) / 100 + h.base;
  const moves = {};
  for (const [key, sub] of Object.entries(MOVES)) {
    const hits = subNames.flatMap((n, i) => (n === sub ? hitboxes(script(i)) : []))
      // A plain hit that sends by percent: no set knockback, real growth, a normal angle (361 is the Sakurai angle).
      .filter((h) => h.set === 0 && h.growth > 0 && h.damage > 0 && h.angle >= 0 && h.angle <= 361);
    if (!hits.length) continue;
    const best = hits.sort((a, b) => strength(b) - strength(a))[0];
    moves[key] = [best.damage, best.angle, best.base, best.growth];
  }
  return { stats, moves };
}

// ---------- Stages ----------
const group = (b, g) => Array.from({ length: b.readUInt32BE(g + 4) }, (_, i) => { const e = g + 8 + (i + 1) * 16; return { name: cstr(b, g + b.readUInt32BE(e + 8)), at: g + b.readUInt32BE(e + 12) }; });
function readStage(file, name) {
  const pac = card.read(`Project+/pf/stage/melee/${file}.pac`);
  if (!pac) throw new Error(`no stage file ${file}`);
  const inner = arcFiles(pac).filter((f) => f.data.subarray(0, 4).toString("latin1") === "ARC\0").flatMap((f) => arcFiles(f.data));
  let dead = null;
  for (const f of inner) {
    if (f.type !== 2 || f.index !== 100 || f.data.subarray(0, 4).toString("latin1") !== "bres") continue; // model data 100: the stage's positions
    for (const folder of group(f.data, f.data.readUInt16BE(12) + 8)) {
      if (!/Models/.test(folder.name)) continue;
      for (const mdl of group(f.data, folder.at)) {
        const bones = Object.fromEntries(group(f.data, mdl.at + f.data.readInt32BE(mdl.at + 0x14)).map((b) => [b.name, [f.data.readFloatBE(b.at + 0x38), f.data.readFloatBE(b.at + 0x3c)]]));
        if (bones.Dead0N && bones.Dead1N) dead = [bones.Dead0N, bones.Dead1N];
      }
    }
  }
  if (!dead) throw new Error(`no blast lines in ${file}`);
  // The collision file: type 1, index 2. Lines are 16 bytes (two point numbers, two links, a marker, a type whose
  // low bit says floor). The main floor is the run of joined floor lines under x 0 nearest height 0.
  const coll = inner.find((f) => f.type === 1 && f.index === 2 && f.data.length > 0x28 && f.data.readUInt32BE(8) === 0x28);
  if (!coll) throw new Error(`no collision in ${file}`);
  const d = coll.data; const nObj = d.readUInt16BE(4), po = d.readUInt32BE(8), pl = d.readUInt32BE(12), ob = d.readUInt32BE(16);
  const pt = (i) => [d.readFloatBE(po + i * 8), d.readFloatBE(po + i * 8 + 4)];
  const floors = [];
  // Lines belong to objects (0x6C bytes: first line, line count, ..., a bone's name at 0x4C). An object tied to a
  // bone moves with it (a floating platform) and its points count from the bone, so only the fixed ones are read.
  // Fixed: no bone named, or the bone number at 0x2A is 0xFFFF (Yoshi's Story names a model but ties to nothing).
  const fixed = [];
  for (let k = 0; k < nObj; k++) { const o = ob + k * 0x6c; if (!d[o + 0x4c] || d.readUInt16BE(o + 0x2a) === 0xffff) for (let i = 0; i < d.readUInt16BE(o + 2); i++) fixed.push(d.readUInt16BE(o) + i); }
  for (const i of fixed) {
    const o = pl + i * 16;
    if (!(d.readUInt16BE(o + 12) & 1)) continue;
    const [a, b] = [pt(d.readUInt16BE(o)), pt(d.readUInt16BE(o + 2))];
    floors.push(a[0] <= b[0] ? [a, b] : [b, a]);
  }
  const under = floors.filter(([a, b]) => a[0] <= 0 && b[0] >= 0).sort((p, q) => Math.abs(p[0][1]) - Math.abs(q[0][1]))[0];
  if (!under || Math.abs(under[0][1]) > 1) throw new Error(`no floor at the middle of ${file}`);
  let [left, right] = [under[0], under[1]];
  const near = (p, q) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  for (let grew = true; grew; ) {
    grew = false;
    for (const [a, b] of floors) {
      if (near(b, left) && a[0] < left[0]) { left = a; grew = true; }
      if (near(a, right) && b[0] > right[0]) { right = b; grew = true; }
    }
  }
  const r = (v) => Math.round(v * 1000) / 1000;
  if (Math.abs(left[0] + right[0]) > 0.5) console.warn(`${name}: the floor isn't the same each side (${r(left[0])}, ${r(right[0])}); the shorter side is used`);
  return { name, left: r(dead[0][0]), right: r(dead[1][0]), top: r(dead[0][1]), bottom: r(dead[1][1]), edge: r(Math.min(-left[0], right[0])) };
}

const fighters = {}; const moves = {};
for (const [key, folder] of Object.entries(FIGHTERS)) {
  const f = readFighter(folder);
  fighters[key] = f.stats;
  moves[key] = f.moves;
}
const stages = Object.entries(STAGES).map(([file, name]) => readStage(file, name));

const line = (v) => JSON.stringify(v).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ");
fs.writeFileSync(
  "src/lib/pplusKill.data.ts",
  `// MADE BY tools/pplus/build-kill.mjs: don't edit by hand. Project+'s fighters, kill moves and stages for the Arcade's
// "Does it kill?", read from Matthew's copy of Project+ 3.2.1 (the fighters' moveset files and the stage files on its
// SD card image; see the tool for where each number sits and how the reading was checked).
// A move is [damage, angle, base knockback, knockback growth] of its strongest hit that sends by percent (361 is
// the Sakurai angle), uncharged. A stage: its blast lines and where its main floor ends.
export type PplusFighter = { weight: number; gravity: number; fallSpeed: number };
export type PplusMove = [damage: number, angle: number, base: number, growth: number];
export type PplusMoveKey = ${Object.keys(MOVES).map((m) => JSON.stringify(m)).join(" | ")};
export type PplusStage = { name: string; left: number; right: number; top: number; bottom: number; edge: number };

export const PPLUS_FIGHTERS: Record<string, PplusFighter> = {
${Object.entries(fighters).map(([k, f]) => `  ${JSON.stringify(k)}: ${line(f)},`).join("\n")}
};

export const PPLUS_MOVES: Record<string, Partial<Record<PplusMoveKey, PplusMove>>> = {
${Object.entries(moves).map(([k, m]) => `  ${JSON.stringify(k)}: ${line(m)},`).join("\n")}
};

export const PPLUS_STAGES: PplusStage[] = [
${stages.map((s) => `  ${line(s)},`).join("\n")}
];
`,
);
console.log(Object.keys(fighters).length, "fighters,", Object.values(moves).reduce((n, m) => n + Object.keys(m).length, 0), "moves,", stages.length, "stages");
