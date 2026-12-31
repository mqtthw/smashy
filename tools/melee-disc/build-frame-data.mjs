// Makes the numbers behind /frame-data (round 1689, Matthew: "We need everything that fightcore.gg has"): every move of
// all 26 Melee characters, read from Matthew's own NTSC 1.02 disc and counted the way players count frames
// (frameData.mjs has the rules, frameDataMoves.mjs which of the game's actions make up each move).
//
//   node tools/melee-disc/build-frame-data.mjs "<path to the NTSC 1.02 disc image>"
//
// Writes src/lib/frameData/<character>.json (numbers only; src/lib/frameData.ts has what each letter means) and
// src/lib/frameData/stats.json (everyone's weight, speeds, jumps and wavedash). Nothing from the disc is copied.
// Checked against fightcore.gg's published frame data, which this never reads.
import fs from "node:fs";
import { actions, openDisc } from "./disc.mjs";
import { movesOf, rowOf, specials } from "./frameData.mjs";
import { CHARS } from "./frameDataMoves.mjs";

const iso = process.argv[2];
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const OUT = "src/lib/frameData";
fs.mkdirSync(OUT, { recursive: true });
const n2 = (v) => Math.round(v * 1000) / 1000;

const plco = disc.dat("PlCo.dat");
const common = plco.u32(Object.values(plco.roots)[0]);
const rule = (o) => plco.f32(common + o);
/** Everyone whose walls jump (ftCo_WallJump's list: the attribute that allows it). */
const WALL_JUMP = new Set(["captain-falcon", "young-link", "falco", "fox", "mario", "pichu", "samus", "sheik"]);

/** How far a perfect wavedash slides before it stops: an air dodge as flat as the stick allows, landing at once. */
function wavedash(traction, walk) {
  let v = rule(0x338) * Math.cos(Math.asin(0.2875)) * rule(0x33c);
  let far = 0;
  while (v > 0) {
    v = Math.max(0, v - traction * (v > walk ? 2 : 1));
    far += v;
  }
  return n2(far);
}

/** What an item's state hits with, from its own script: the boxes it makes first. */
function itemBoxes(pl, slot, state) {
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const states = pl.u32(pl.u32(pl.u32(root + 0x48) + slot * 4) + 12);
  const boxes = [];
  let made = null;
  let frame = 0;
  for (let p = pl.u32(states + state * 16 + 12), n = 0; n < 60; n++) {
    const w = pl.u32(p);
    const op = w >>> 26;
    if (op === 0) break;
    if (op === 2) frame = w & 0xffffff;
    else if (op === 1) frame += w & 0xffffff;
    if (op === 0x0b) {
      if (made !== null && frame !== made) break;
      made = frame;
      const w3 = pl.u32(p + 12);
      const w4 = pl.u32(p + 16);
      boxes.push([(w >>> 23) & 7, w & 0x1fff, w3 >>> 23, (w3 >>> 14) & 511, (w3 >>> 5) & 511, w4 >>> 23, (w4 >>> 18) & 31]);
    }
    p += op === 0x0b ? 24 : op === 0x0a ? 20 : op === 0x11 ? 12 : 4;
  }
  if (!boxes.length) throw new Error(`Item ${slot} state ${state} has no hitbox`);
  // Boxes that hit alike are one line.
  return boxes.filter((b, i) => boxes.findIndex((o) => o.slice(1).join() === b.slice(1).join()) === i);
}

const stats = {};
for (const [who, code] of CHARS) {
  const pl = disc.dat(`Pl${code}.dat`);
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const at = pl.u32(root);
  const f = (o) => n2(pl.f32(at + o));
  const acts = actions(disc, code);
  const special = specials(pl);
  stats[who] = {
    weight: f(0x88), fall: f(0x60), fast: f(0x74), gravity: f(0x5c), air: f(0x6c), walk: f(0x08), run: f(0x28), dash: f(0x1c),
    dashFrames: rowOf(acts, "Dash").events.find((e) => e.what === "var" && e.id === 0 && e.value === 1).frame - 1,
    squat: pl.f32(at + 0x38), jumps: pl.u32(at + 0x58) < 20 ? pl.u32(at + 0x58) : pl.f32(at + 0x58), traction: f(0x18), landing: f(0xe4),
    wavedash: wavedash(pl.f32(at + 0x18), pl.f32(at + 0x08)), wallJump: WALL_JUMP.has(who),
  };
  const moves = [];
  for (const m of movesOf(who, acts, special)) {
    const x = m.m;
    const out = { k: m.key, s: m.section };
    if (m.name) out.n = m.name;
    if (m.note) out.o = m.note;
    if (m.where && m.where !== "both") out.w = m.where;
    if (x.total) out.t = x.total;
    if (x.iasa) out.f = x.iasa;
    if (x.held) out.held = 1;
    if (x.quickest) out.q = 1;
    if (x.windows.length)
      out.h = x.windows.map((w) => {
        // Boxes that share everything but their number (a sword's hilt and middle) stay apart: the table lists each.
        const h = { a: w.from, b: w.to, x0: w.boxes.map((b) => [b.id, b.damage, b.angle, b.growth, b.set, b.base, b.element, b.ground && b.air ? 0 : b.ground ? 1 : 2]) };
        if (w.hit) h.x = w.hit;
        if (w.part) h.p = [w.part, w.since];
        return h;
      });
    if (x.throwHit) {
      const t = x.throwHit;
      // A back throw's angle is from the way the thrower ends up facing: turned round to the way they started.
      const angle = m.key === "bthrow" && t.angle < 90 ? 180 - t.angle : t.angle;
      out.th = [t.damage, angle, t.growth, t.set, t.base, t.element, x.release ?? 0];
    }
    if (x.safe.length) out.v = x.safe.map(([a, b, kind, part, since]) => [a, b, kind === "intangible" ? 1 : 0, ...(part ? [part, since] : [])]);
    const lag = m.opts.lag ? pl.f32(at + m.opts.lag) : m.spec?.lag ? (m.spec.lag[1] ? special.int(m.spec.lag[0]) : special.float(m.spec.lag[0])) : 0;
    if (lag) out.l = lag;
    if (m.opts.lag) {
      // Auto-cancel: landing is an ordinary landing while the script's variable 0 is off.
      const v = x.events.filter((e) => e.what === "var" && e.id === 0);
      const on = v.find((e) => e.value)?.at;
      const off = v.filter((e) => !e.value && e.at > (on ?? 0)).at(-1)?.at;
      out.ac = [on ?? 0, off ?? 0];
    }
    if (x.chain.list.length > 1) out.ph = x.chain.list.map((p) => [p.len, p.gap ? "gap" : p.hold ? "hold" : p.min !== undefined ? "min" : ""]);
    if (m.items) {
      const shot = x.shots.length ? x.shots : null;
      out.pr = m.items.map(([slot, state, name, varies]) => ({ n: name, b: itemBoxes(pl, slot, state), ...(varies ? { v: 1 } : {}) }));
      if (shot) out.pa = shot;
    }
    moves.push(out);
  }
  fs.writeFileSync(`${OUT}/${who}.json`, `${JSON.stringify(moves).replaceAll('},{"k"', '},\n{"k"')}\n`);
}
fs.writeFileSync(`${OUT}/stats.json`, `${JSON.stringify(stats).replaceAll("},", "},\n")}\n`);
// Every move by name, for the search box: [key, name, note, ground or air], as far as each has one.
const index = CHARS.map(([who]) => `${JSON.stringify(who)}:${JSON.stringify(JSON.parse(fs.readFileSync(`${OUT}/${who}.json`, "utf8")).map((m) => (m.n ? [m.k, m.n, m.o ?? "", m.w ?? ""] : m.k)))}`);
fs.writeFileSync(`${OUT}/index.json`, `{${index.join(",\n")}}\n`);
if (process.argv.includes("--show")) console.log(Object.entries(stats).sort((a, b) => b[1].wavedash - a[1].wavedash).map(([w, s]) => `${w} ${s.wavedash}`).join(", "));
console.log(`${Object.keys(stats).length} characters`);
