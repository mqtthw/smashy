// Reads numbers out of a Super Smash Bros. Melee disc image (round 954). Matthew pointed at his own copy
// (NTSC 1.02) as a source for the Arcade's trainers: "it is the game itself". Read-only: the tools here open
// the image, read a few data files into memory and print or save NUMBERS (frame counts, speeds). Nothing from
// the disc (no file, model, texture, sound or text) is copied into the repo or written anywhere.
//
// The layouts used (worked out with the decompilation, github.com/doldecomp/melee):
// - the disc's file table is at the offset stored at 0x424 (12 bytes an entry, names after the entries);
// - a .dat is a 0x20 header, a data block, a relocation table, then named roots;
// - Pl??.dat's "ftData..." root: +0x04 the character's special attributes, +0x0C the action table (0x18 a row:
//   name, the animation's offset and size in Pl??AJ.dat, the script);
// - an animation's length in frames is the float at +8 of its figatree;
// - a script is a list of commands, 4 bytes each except effects and hitboxes (20), sounds (12) and jumps (8);
//   "08 NN" waits until frame NN, "04 NN" waits NN frames, "68 ...02" / "68 ...00" turns intangibility on / off,
//   "0C NN" starts a loop of NN turns and "10" ends it, "14"/"18"/"1C" call, return and jump (round 1689: call and
//   jump were read the other way round, so a script that called another stopped there: Mr. Game & Watch's Judge);
//   "2C" makes a hitbox and "40" clears them, "5C" lets the character act again (the move can be interrupted),
//   "7C" shows one variant of a switchable model part (Marth's sword in his hand or in its sheath).
// - a hitbox command's five words (lb/types.h, spawn_hitbox_0..4): word 0 ends with the damage (10 bits); word 3
//   starts with the angle, knockback growth and weight-set knockback (9 bits each); word 4 starts with the base
//   knockback (9 bits).
import fs from "node:fs";

export function openDisc(path) {
  const fd = fs.openSync(path, "r");
  const read = (off, len) => {
    const b = Buffer.alloc(len);
    fs.readSync(fd, b, 0, len, off);
    return b;
  };
  const head = read(0, 0x440);
  const id = head.toString("latin1", 0, 6);
  const fst = read(head.readUInt32BE(0x424), head.readUInt32BE(0x428));
  const count = fst.readUInt32BE(8);
  const files = new Map();
  for (let i = 1; i < count; i++) {
    const e = i * 12;
    if (fst[e] === 1) continue; // a folder
    let end = count * 12 + (fst.readUInt32BE(e) & 0xffffff);
    const start = end;
    while (fst[end]) end++;
    files.set(fst.toString("latin1", start, end), { off: fst.readUInt32BE(e + 4), len: fst.readUInt32BE(e + 8) });
  }
  const bytes = (name) => {
    const f = files.get(name);
    if (!f) throw new Error(`${name} is not on the disc`);
    return read(f.off, f.len);
  };
  // The game's program (main.dol, at the offset stored at 0x420; round 1040): `mem(address, length)` reads its
  // loaded memory by address, for the tables that live in the program rather than in files.
  const dolAt = head.readUInt32BE(0x420);
  const dolHead = read(dolAt, 0x100);
  const sections = Array.from({ length: 18 }, (_, i) => ({ off: dolHead.readUInt32BE(i * 4), addr: dolHead.readUInt32BE(0x48 + i * 4), size: dolHead.readUInt32BE(0x90 + i * 4) })).filter((s) => s.size);
  const mem = (addr, len) => {
    const s = sections.find((x) => addr >= x.addr && addr + len <= x.addr + x.size);
    if (!s) throw new Error(`0x${addr.toString(16)} is not in the program`);
    return read(dolAt + s.off + (addr - s.addr), len);
  };
  return { id, version: head[7], files, bytes, mem, dat: (name) => parseDat(bytes(name)) };
}

/**
 * Each action state's animation (round 1040, for the replay player): the number Slippi records for what a character
 * is doing (its action state) mapped to the row of the character's animation table (Pl??.dat ftData +0x0C) that the
 * state plays, or -1 for none. States 0-340 are shared (ftData_MotionStateList, 0x803C2800 in NTSC 1.02); 341 on are
 * the character's own (its table in ftData_CharacterStateTables, 0x803C12E0, by internal character number). Each row
 * is 0x20 bytes and starts with the animation number (decomp: ft/types.h MotionState.anim_id).
 */
export function stateAnims(disc, kind, ownCount = 120) {
  const common = disc.mem(0x803c2800, 341 * 0x20);
  const out = Array.from({ length: 341 }, (_, i) => common.readInt32BE(i * 0x20));
  const tablePtr = disc.mem(0x803c12e0 + kind * 4, 4).readUInt32BE(0);
  if (tablePtr) {
    for (let i = 0; i < ownCount; i++) {
      let row;
      try {
        row = disc.mem(tablePtr + i * 0x20, 0x20);
      } catch {
        break;
      }
      // The table ends where the rows stop pointing into the program (their code pointers at +0x0C...).
      const anim = row.readInt32BE(0);
      const code = row.readUInt32BE(0x0c);
      if (anim < -1 || anim > 400 || (code && (code < 0x80000000 || code > 0x80500000))) break;
      out.push(anim);
    }
  }
  return out;
}

/** A character's animation table row by row (round 1040): the action's name, or null where a row has none. */
export function actionRows(disc, code) {
  const d = disc.dat(`Pl${code}.dat`);
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const table = d.u32(root + 0x0c);
  const rows = [];
  for (let i = 0; i < 400; i++) {
    const e = table + i * 0x18;
    if (e + 0x18 > d.data.length) break;
    const namePtr = d.u32(e);
    if (!namePtr || namePtr >= d.data.length) {
      rows.push(null);
      continue;
    }
    let end = namePtr;
    while (d.data[end]) end++;
    const m = d.data.toString("latin1", namePtr, end).match(/_ACTION_(\w+?)_figatree$/);
    rows.push(m ? m[1] : null);
  }
  return rows;
}

export function parseDat(b) {
  const dataSize = b.readUInt32BE(4);
  const rootsAt = 0x20 + dataSize + b.readUInt32BE(8) * 4;
  const rootCount = b.readUInt32BE(12);
  const strAt = rootsAt + (rootCount + b.readUInt32BE(16)) * 8;
  const data = b.subarray(0x20, 0x20 + dataSize);
  const roots = {};
  for (let i = 0; i < rootCount; i++) {
    let end = strAt + b.readUInt32BE(rootsAt + i * 8 + 4);
    const start = end;
    while (b[end]) end++;
    roots[b.toString("latin1", start, end)] = b.readUInt32BE(rootsAt + i * 8);
  }
  return { data, roots, u32: (o) => data.readUInt32BE(o), s32: (o) => data.readInt32BE(o), f32: (o) => data.readFloatBE(o) };
}

/** How many words each script command from 0x0a on is long (ftaction.c ftAction_803C0870); 0x00-0x09 are the shared ones. */
const COMMAND_WORDS = [5, 5, 1, 1, 1, 1, 1, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 1, 1, 7, 4, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 3, 2, 1, 4];

/**
 * A character's own joint numbers as joints of its model (round 1689). Kirby's, Link's and Young Link's lists count a few
 * joints their models don't have (PlCo.dat ftLoadCommonData +0x14; ftparts.c ftParts_SetupParts steps over them), so the
 * numbers their scripts and hurtboxes use run ahead of the model's: Kirby's hand, 38, is joint 25. -1: not in the model.
 */
export function ownJoint(disc, code) {
  const kind = { Kb: 4, Lk: 6, Cl: 20 }[code];
  if (kind === undefined) return (j) => j;
  const d = disc.dat("PlCo.dat");
  const o = d.u32(d.u32(d.roots.ftLoadCommonData + 0x14) + kind * 4);
  const skip = Array.from({ length: d.u32(o + 4) }, (_, i) => d.data[d.u32(o) + i * 4]);
  return (j) => (skip.includes(j) ? -1 : j - skip.filter((x) => x < j).length);
}

/**
 * A character's actions by name ("DownStandU", "Passive", ...): the animation's length and what its script does when.
 * Several rows can share a name (the first is the one the map has); `rows` (round 1689) has every one, by row number,
 * with its name.
 */
export function actions(disc, code) {
  const joint = ownJoint(disc, code);
  const d = disc.dat(`Pl${code}.dat`);
  const aj = disc.bytes(`Pl${code}AJ.dat`);
  const root = Object.entries(d.roots).find(([n]) => n.startsWith("ftData"))[1];
  const table = d.u32(root + 0x0c);
  const out = new Map();
  out.rows = [];
  for (let i = 0; i < 420; i++) {
    const e = table + i * 0x18;
    if (e + 0x18 > d.data.length) break;
    const namePtr = d.u32(e);
    if (!namePtr || namePtr >= d.data.length) continue;
    let end = namePtr;
    while (d.data[end]) end++;
    const m = d.data.toString("latin1", namePtr, end).match(/_ACTION_(\w+?)_figatree$/);
    if (!m) continue;
    const animOff = d.u32(e + 4);
    const animSize = d.u32(e + 8);
    let frames = null;
    if (animSize) {
      try {
        const a = aj.subarray(animOff, animOff + animSize);
        const rootOff = a.readUInt32BE(0x20 + a.readUInt32BE(4) + a.readUInt32BE(8) * 4);
        frames = a.readFloatBE(0x20 + rootOff + 8);
      } catch {
        frames = null; // not an animation laid out this way
      }
    }
    // Walk the script, keeping the frame it has reached.
    const events = [];
    // `clock` is what the script counts, `frame` the frame it is really on: told to wait for a frame that has passed
    // ("wait until 13" on frame 14), the game carries on at once and counts later waits from the 13 (round 1689:
    // Captain Falcon's up air makes hitboxes on 14 and clears them on the same frame, so nobody is ever hit by them).
    let frame = 0;
    let clock = 0;
    // Loops ("0C NN" ... "10": repeat NN times) and subroutines are followed, so a drill's every hit is seen
    // (round 962: Jigglypuff's down air read as one hit, and Samus's forward air as two, because the loop wasn't run).
    const loops = [];
    const calls = [];
    for (let p = d.u32(e + 12), n = 0; p && n < 4000; n++) {
      if (p + 20 > d.data.length) break; // a jump out of the file: not a script this reader understands
      const w = d.u32(p);
      const cmd = w >>> 26;
      if (cmd === 0) break;
      if (cmd === 0x03) loops.push({ at: p + 4, left: w & 0xffffff });
      else if (cmd === 0x04) {
        const loop = loops.at(-1);
        if (loop && --loop.left > 0) {
          p = loop.at;
          continue;
        }
        loops.pop();
      } else if (cmd === 0x07) {
        p = d.u32(p + 4);
        continue;
      } else if (cmd === 0x05) {
        calls.push(p + 8);
        p = d.u32(p + 4);
        continue;
      } else if (cmd === 0x06) {
        if (!calls.length) break;
        p = calls.pop();
        continue;
      } else if (cmd === 0x02 || cmd === 0x01) {
        clock = (cmd === 0x01 ? clock : 0) + (w & 0xffffff);
        frame = Math.max(frame, clock);
      }
      else if (cmd === 0x1a) events.push({ frame, what: (w & 3) === 0 ? "vulnerable" : "intangible", state: w & 3 });
      // Round 1689: every hurtbox at once ("6C") or one bone's ("70"): 0 can be hit, 1 invincible, 2 intangible.
      else if (cmd === 0x1b) events.push({ frame, what: "hurtAll", state: w & 3 });
      else if (cmd === 0x1c) events.push({ frame, what: "hurtOne", bone: joint((w >>> 18) & 0xff), state: w & 3 });
      // Round 1689: a number the character's own code reads ("4C": which of its four, and what it's set to), the
      // flags it reads ("50" the throw's release, "54"-"60"), and a throw's own hit ("88", lb/types.h: 0 the throw).
      else if (cmd === 0x13) events.push({ frame, what: "var", id: (w >>> 24) & 3, value: w & 0xffffff });
      else if (cmd === 0x14) events.push({ frame, what: "release", id: w & 0x3ffffff });
      else if (cmd === 0x16 || cmd === 0x18) events.push({ frame, what: "flag2", id: cmd });
      else if (cmd === 0x22) {
        const w1 = d.u32(p + 4);
        const w2 = d.u32(p + 8);
        events.push({ frame, what: "throw", id: (w >>> 23) & 7, damage: w & 0x7fffff, angle: w1 >>> 23, growth: (w1 >>> 14) & 0x1ff, set: (w1 >>> 5) & 0x1ff, base: w2 >>> 23, element: (w2 >>> 19) & 0xf });
      }
      else if (cmd === 0x0b) {
        const w3 = d.u32(p + 12);
        // Also the bone it is on (8 bits from bit 11) and its size (word 1's top 16 bits, in 1/256 units), round 975.
        // Its number (3 bits after the command, lb/types.h spawn_hitbox_0.id), round 1005: lower numbers win a tie.
        // `element` (round 1122, lb/types.h spawn_hitbox_4.element: 0 normal, 1 fire, 2 electric, 3 slash, ...).
        // `thrownOnly` (round 1102, lb/types.h spawn_hitbox_3.ignore_thrown_fighters): the game skips it unless the
        // fighter is being thrown (ftaction.c ftAction_8007121C): the launched states' body hitbox.
        // Its offset from the bone, in the bone's own x, y, z (round 1005, ftaction.c ftAction_8007121C: x is word 1's low
        // half, at +6, and z is at +10; until round 1005 this read them the other way round).
        events.push({ frame, what: "hitbox", id: (w >>> 23) & 7, bone: joint((w >>> 11) & 0xff), size: d.u32(p + 4) >>> 16, offset: [d.data.readInt16BE(p + 6) / 256, d.data.readInt16BE(p + 8) / 256, d.data.readInt16BE(p + 10) / 256], damage: w & 0x3ff, angle: w3 >>> 23, growth: (w3 >>> 14) & 0x1ff, set: (w3 >>> 5) & 0x1ff, base: d.u32(p + 16) >>> 23, element: (d.u32(p + 16) >>> 18) & 0x1f, ground: (d.u32(p + 16) >>> 1) & 1, air: d.u32(p + 16) & 1, thrownOnly: (w3 >>> 3) & 1 });
      } else if (cmd === 0x17) events.push({ frame, what: "free" });
      else if (cmd === 0x10) events.push({ frame, what: "clear" });
      // Round 1005 (lb/types.h): "3C" switches off one hitbox by its number; "30" / "34" change one's damage / size.
      else if (cmd === 0x0f) events.push({ frame, what: "clearOne", id: w & 0x3ffffff });
      else if (cmd === 0x0c) events.push({ frame, what: "redamage", id: (w >>> 23) & 7, damage: w & 0x7fffff });
      else if (cmd === 0x0d) events.push({ frame, what: "resize", id: (w >>> 23) & 7, size: w & 0x7fffff });
      // "7C": show one variant of a model part (lb/types.h set_dobj_flags: a 7-bit part, a 19-bit variant), round 973.
      else if (cmd === 0x1f) events.push({ frame, what: "part", part: (w << 6) >> 25, variant: (w << 13) >> 13 });
      // The sword trail (round 1032; ftaction.c ftAction_80072B3C, lb/types.h unk16; "C4" in the scripts, found in
      // Marth's: on at his forward smash's frame 5, off at 14): a signed 25-bit value the trail counts from (-1 switches
      // it off), and a bit for a held item's sword instead of the character's own.
      else if (cmd === 0x31) events.push({ frame, what: "trail", on: (w << 7) >> 7, item: (w >>> 25) & 1 });
      // "54": the script's flag for the fighter's own code (ftaction.c ftAction_80071908 sets throw_flags_b1), which
      // Captain Falcon's and Ganondorf's punch read to spawn its effect (round 1096).
      else if (cmd === 0x15) events.push({ frame, what: "flag" });
      // "28": an effect (round 1666; ftaction.c ftAction_80071028, lb/types.h spawn_gfx): its number, the bone it starts
      // on (`common`: a common bone number), its offset from it and how far it may land from there at random, in x, y, z.
      else if (cmd === 0x0a) {
        const h = (o) => d.data.readInt16BE(p + o) / 256;
        events.push({ frame, what: "gfx", id: d.u32(p + 4) >>> 16, bone: (w >>> 18) & 0xff, common: (w >>> 17) & 1, stays: !((w >>> 16) & 1), offset: [h(12), h(10), h(8)], range: [h(18), h(16), h(14)] });
      }
      // "B8": a color animation laid over the fighter (ftAction_80072CB0: replayColour.ts has what they are).
      else if (cmd === 0x2e) events.push({ frame, what: "color", id: (w << 6) >>> 24 });
      p += 4 * (cmd >= 0x0a ? (COMMAND_WORDS[cmd - 0x0a] ?? 1) : 1);
    }
    // The animation's own bytes, for figatree.mjs to read movement from (round 973); kept in memory only.
    const action = { name: m[1], frames, events, anim: animSize ? aj.subarray(animOff, animOff + animSize) : null };
    out.rows[i] = action;
    if (!out.has(m[1])) out.set(m[1], action); // the first row of a name is the fighter's own
  }
  return out;
}

/** The frames an action is intangible on and the frames it hits on, as its script has them (script frames). */
export function windows(action) {
  let on = null;
  let intangible = null;
  const hits = [];
  let hitOn = null;
  for (const e of action.events) {
    if (e.what === "intangible" && on === null) on = e.frame;
    else if (e.what === "vulnerable" && on !== null) {
      intangible = [on, e.frame];
      on = null;
    } else if (e.what === "hitbox" && hitOn === null) hitOn = e.frame;
    else if (e.what === "clear" && hitOn !== null) {
      hits.push([hitOn, e.frame]);
      hitOn = null;
    }
  }
  if (on !== null) intangible = [on, action.frames];
  return { intangible, hits };
}

/**
 * Each character's bones against the game's common list (round 1140; PlCo.dat ftLoadCommonData +0x10 and +0x14,
 * ftparts.c ftPartsRemap and ftParts_8007506C): per internal character number (33: the common list itself, which
 * the "T..." thrown animations are made for), `modelJoint(part)`: the model joint that common part moves, or -1. A
 * character's own part list also counts a few parts its model file doesn't have (Kirby's 13, Link's and Young
 * Link's one: the +0x14 list), which the game leaves empty while it walks the model, so they're stepped over here.
 */
export function boneTables(disc) {
  const d = disc.dat("PlCo.dat");
  const list = d.u32(d.roots.ftLoadCommonData + 0x10);
  const optional = d.u32(d.roots.ftLoadCommonData + 0x14);
  const out = [];
  for (let k = 0; k <= 33; k++) {
    const t = d.u32(list + k * 4);
    if (!t || t >= d.data.length) {
      out.push(null);
      continue;
    }
    const p2j = d.u32(t + 4);
    const o = d.u32(optional + k * 4);
    const skip = o ? Array.from({ length: d.u32(o + 4) }, (_, i) => d.data[d.u32(o) + i * 4]) : [];
    out.push({
      modelJoint: (part) => {
        const j = d.data[p2j + part];
        if (j === 0xff || skip.includes(j)) return -1;
        return j - skip.filter((x) => x < j).length;
      },
    });
  }
  return out;
}
