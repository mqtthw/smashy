// Shared by the Project+ builders: which folder each of Smashy's Project+ characters lives in, and how a fighter's
// files are opened. See build-kill.mjs for how the layout was checked.
import { unpack } from "./lz.mjs";

// Project+'s folder for each of Smashy's Project+ characters.
export const FIGHTERS = {
  mario: "mario", luigi: "luigi", peach: "peach", bowser: "koopa", "donkey-kong": "donkey", "diddy-kong": "diddy", yoshi: "yoshi", wario: "wario",
  link: "link", "toon-link": "toonlink", zelda: "zelda", sheik: "sheik", ganondorf: "ganon", samus: "samus", "zero-suit-samus": "szerosuit", pit: "pit",
  ike: "ike", marth: "marth", roy: "roy", fox: "fox", falco: "falco", wolf: "wolf", "captain-falcon": "captain", pikachu: "pikachu", jigglypuff: "purin",
  squirtle: "pokezenigame", ivysaur: "pokefushigisou", charizard: "pokelizardon", lucario: "lucario", mewtwo: "mewtwo", kirby: "kirby",
  "meta-knight": "metaknight", "king-dedede": "dedede", ness: "ness", lucas: "lucas", "ice-climbers": "popo", olimar: "pikmin",
  "mr-game-and-watch": "gamewatch", rob: "robot", snake: "snake", sonic: "sonic", knuckles: "knuckles",
};

export const cstr = (b, o) => { let e = o; while (b[e]) e++; return b.subarray(o, e).toString("latin1"); };

/** The files of an ARC archive (.pac), each unpacked if it was packed. */
export function arcFiles(pac) {
  if (pac.subarray(0, 4).toString("latin1") !== "ARC\0") throw new Error("not an ARC archive");
  let off = 0x40; const files = [];
  for (let i = 0; i < pac.readUInt16BE(6); i++) {
    const type = pac.readUInt16BE(off), index = pac.readUInt16BE(off + 2), size = pac.readUInt32BE(off + 4);
    files.push({ type, index, data: unpack(pac.subarray(off + 0x20, off + 0x20 + size)) });
    off = (off + 0x20 + size + 0x1f) & ~0x1f;
  }
  return files;
}

/**
 * A fighter's moveset (the first file of FitX.pac): `D` is the data block every offset counts from, `attr(i)` its
 * i-th attribute (a float), `subNames` each move's ("subaction's") name and `script(i)` where the i-th one's main
 * script starts. `external` holds the places whose pointer leads outside the file. `parts` is which parts of the
 * model show (the data's second entry): `switches`, each a list of groups of bone numbers (objects hang off those
 * bones; one group of a switch shows at a time), and `defaults`, the group each switch starts on (a switch without
 * one starts with none showing). Checked on Mr. Game & Watch, whose up tilt's script turns switch 5 to group 5, the
 * bone called FlagM, and on Meta Knight, whose defaults show the cape (MantM) and not the wings (WingM).
 * `travels(name)`: whether that move's animation carries the fighter along (bit 4 of the byte after its blend time:
 * set on every dash attack, and on Fox's forward smash, which slides; not on his tilts).
 */
export function openMoveset(card, folder) {
  const names = card.ls(`Project+/pf/fighter/${folder}`) ?? [];
  const file = names.find((n) => n.name.toLowerCase() === `fit${folder}.pac`);
  if (!file) throw new Error(`no moveset file for ${folder}`);
  const m = arcFiles(card.read(`Project+/pf/fighter/${folder}/${file.name}`))[0].data;
  const dataSize = m.readUInt32BE(4), nLookup = m.readUInt32BE(8), nTable = m.readUInt32BE(12), nExt = m.readUInt32BE(16);
  const D = m.subarray(0x20);
  const u32 = (o) => D.readUInt32BE(o);
  const tableAt = dataSize + nLookup * 4, strAt = tableAt + (nTable + nExt) * 8;
  let data = -1;
  for (let i = 0; i < nTable; i++) if (cstr(D, strAt + u32(tableAt + i * 8 + 4)) === "data") data = u32(tableAt + i * 8);
  if (data < 0) throw new Error(`no data section for ${folder}`);
  const head = (i) => u32(data + i * 4);
  const flags = head(0), attrs = head(2), subMain = head(12), subGfx = head(13);
  const attr = (i) => Math.round(D.readFloatBE(attrs + i * 4) * 10000) / 10000;
  const nSub = (subGfx - subMain) / 4;
  const subNames = Array.from({ length: nSub }, (_, i) => { const o = u32(flags + i * 8 + 4); return o ? cstr(D, o) : ""; });
  // References to things outside the file (the routines every fighter shares) are a chain: the table names the first
  // place, and each place holds the offset of the next. Such a place holds no real target.
  const external = new Set();
  for (let i = 0; i < nExt; i++) {
    for (let at = u32(tableAt + (nTable + i) * 8), k = 0; at > 0 && at + 4 <= dataSize && !external.has(at) && k < 5000; k++) { external.add(at); at = u32(at); }
  }
  const list = (at, n, each) => Array.from({ length: at > 0 && at < dataSize && n < 200 ? n : 0 }, (_, i) => each(at + i * 8));
  const vis = head(1), parts = { switches: [], defaults: new Map() };
  if (vis > 0 && vis + 16 <= dataSize) {
    const first = u32(vis) > 0 && u32(vis) < dataSize ? u32(u32(vis)) : 0; // the first of the looks (the ordinary one)
    parts.switches = list(first, u32(vis + 4), (s) => list(u32(s), u32(s + 4), (g) => list(u32(g), u32(g + 4), (b) => b).map((_, k) => D.readInt32BE(u32(g) + k * 4))));
    for (const d of list(u32(vis + 8), u32(vis + 12), (o) => o)) parts.defaults.set(D.readInt32BE(d), D.readInt32BE(d + 4));
  }
  const travels = (name) => { const i = subNames.indexOf(name); return i >= 0 && (D[flags + i * 8 + 1] & 4) !== 0; };
  return { D, dataSize, u32, attr, subNames, external, parts, travels, script: (i) => u32(subMain + i * 4) };
}

/**
 * How many frames each of a fighter's animations has, by name. They sit in FitXMotionEtc.pac (or FitXMotion.pac): an
 * ARC of ARCs holding "bres" resource files, whose animations start with "CHR0" (version 4: the name's offset at
 * 0x14, the frame count at 0x1C). Checked on Fox: AttackS4Start has 4, and his forward smash hits 3 frames later than
 * its own script says, which is Melee's frame 12.
 */
export function animLengths(card, folder) {
  const names = card.ls(`Project+/pf/fighter/${folder}`) ?? [];
  const file = names.find((n) => n.name.toLowerCase() === `fit${folder}motionetc.pac`) ?? names.find((n) => n.name.toLowerCase() === `fit${folder}motion.pac`);
  if (!file) throw new Error(`no animation file for ${folder}`);
  const out = {};
  const scan = (body) => {
    for (let at = 0; (at = body.indexOf("CHR0", at, "latin1")) >= 0; at += 4) {
      if (at + 0x20 > body.length) break;
      const back = body.readInt32BE(at + 12); // every animation points back at the resource file it is in
      if (back >= 0 || at + back < 0 || body.subarray(at + back, at + back + 4).toString("latin1") !== "bres") continue;
      const version = body.readUInt32BE(at + 8);
      if (version !== 4 && version !== 5) continue;
      const nameAt = at + body.readUInt32BE(at + (version === 5 ? 0x18 : 0x14));
      if (nameAt >= body.length) continue;
      out[cstr(body, nameAt)] ??= body.readUInt16BE(at + (version === 5 ? 0x20 : 0x1c));
    }
  };
  for (const f of arcFiles(card.read(`Project+/pf/fighter/${folder}/${file.name}`))) {
    if (f.data.subarray(0, 4).toString("latin1") === "ARC\0") for (const g of arcFiles(f.data)) scan(g.data);
    else scan(f.data);
  }
  return out;
}
