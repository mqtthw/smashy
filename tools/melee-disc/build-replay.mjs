// Makes the replay player's character outlines (round 1040, Matthew: a Slippi replay player that should "look complete
// from day one"): for every character, every animation any of its action states plays, every frame, as flat side-on
// outlines with their inner lines, made the same way as the trainers' (outlineLib.mjs frameShapes; see
// build-outlines.mjs for how and why, and that Matthew OK'd outlines derived from the game's models on 2026-11-27).
// Files go to public/outlines/melee/replay/, which tools/public-export leaves out with the rest of public/outlines.
//
//   node tools/melee-disc/build-replay.mjs "<path to the NTSC 1.02 disc image>" [character codes...]
//
// What a replay records each frame is the character's action state (Slippi's actionStateId) and how far into it they
// are; disc.mjs stateAnims reads which animation each state plays from the game's own tables, so the player can
// look a frame up as map[state] -> animation -> frame.
//
// Kept small, since a replay downloads its two characters' files: each file is binary (see writeFrames), animations
// longer than MAX_FRAMES keep their first MAX_FRAMES (long holds: sleeping, lying down), and the outline is
// simplified a little more than the trainers' (to within 1.4 cells, about a quarter unit).
import fs from "node:fs";
import zlib from "node:zlib";
import { actionRows, actions, openDisc, stateAnims } from "./disc.mjs";
import { allTracks } from "./figatree.mjs";
import { readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, STORE, clothChains, frameShapes, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { SpriteSheet } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";

// Painted frames (round 1042, Matthew: "Do the same for the replay player"): each frame also as a small picture from
// the game's model, textures and lighting (paint.mjs), at PAINT_CELLS pixels a game unit (the replay draws a character
// 40 to 80 pixels tall), in 1024 x 1024 sheets in each character's own folder. Frames are packed in animation order, so
// a replay downloads (and the browser holds) only the sheets of the moves it shows. Every second frame is painted and
// shown for two (30 pictures a second), which halves the files (all 26 characters: about 70 MB rather than 220).
const PAINT_CELLS = 4;
const PAINT_EVERY = 2;

// Internal character number (as Slippi records it), file code, and the name the site uses. Not Nana (11): her own
// table only lists a few states of her own; she plays Popo's, and the player draws her with his file.
export const REPLAY_CHARS = [
  [0, "Mr", "mario"], [1, "Fx", "fox"], [2, "Ca", "captain-falcon"], [3, "Dk", "donkey-kong"], [4, "Kb", "kirby"], [5, "Kp", "bowser"],
  [6, "Lk", "link"], [7, "Sk", "sheik"], [8, "Ns", "ness"], [9, "Pe", "peach"], [10, "Pp", "popo"],
  [12, "Pk", "pikachu"], [13, "Ss", "samus"], [14, "Ys", "yoshi"], [15, "Pr", "jigglypuff"], [16, "Mt", "mewtwo"], [17, "Lg", "luigi"],
  [18, "Ms", "marth"], [19, "Zd", "zelda"], [20, "Cl", "young-link"], [21, "Dr", "dr-mario"], [22, "Fc", "falco"], [23, "Pc", "pichu"],
  [24, "Gw", "game-and-watch"], [25, "Gn", "ganondorf"], [26, "Fe", "roy"],
];
// Parts each character's code starts hidden (-1) for costume 0 (ftParts_80074A4C in the decompilation's
// ft/kinds/*/); every other part shows its first variant. The trainers' characters keep their own list.
const HIDDEN = { Gw: [1, 4, 5, 6, 7, 8, 9, 10], Gn: [1], Pe: [3, 1, 6], Fe: [2], Pc: [1, 2, 3], Zd: [1], Sk: [1] };
const MAX_FRAMES = 240;
const SIMPLIFY = 1.4;
const LINE_SIMPLIFY = 0.8;
// The biggest characters trace into the most points: they are simplified more, to within the same share of their size.
const BIG = { Kp: 2.4, Dk: 2.2, Gn: 1.8 };
// ...and their inner lines need a bigger front-to-back gap (game units; the trainers use 0.6): fur and a shell are
// deep everywhere, so at 0.6 nearly every fold drew a line.
const GAP = { Kp: 1.6, Dk: 1.6, Gn: 1.0 };

const [iso, ...only] = process.argv.slice(2);
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const outDir = "public/outlines/melee/replay";
fs.mkdirSync(outDir, { recursive: true });

/**
 * The binary layout, read by src/lib/replayFigures.ts: a little-endian u32 with the length of a JSON header, the
 * header ({ v, unit, kind, names: animation names, frames: each one's frame count, map: per action state the index in
 * `names` or -1 }), then for each animation in order, each frame: u8 loop count, the loops, u8 line count, the lines.
 * A loop or line is a u16 point count, the first point as two i16, then each step as two i8; a step too big for
 * that is written as -128 followed by the step as two i16.
 */
class Out {
  constructor() {
    this.buf = Buffer.alloc(1 << 20);
    this.n = 0;
  }
  room(k) {
    if (this.n + k > this.buf.length) {
      const b = Buffer.alloc(this.buf.length * 2);
      this.buf.copy(b, 0, 0, this.n);
      this.buf = b;
    }
  }
  u8(v) { this.room(1); this.buf.writeUInt8(v, this.n); this.n += 1; }
  i8(v) { this.room(1); this.buf.writeInt8(v, this.n); this.n += 1; }
  u16(v) { this.room(2); this.buf.writeUInt16LE(v, this.n); this.n += 2; }
  i16(v) { this.room(2); this.buf.writeInt16LE(v, this.n); this.n += 2; }
  run(flat) {
    this.u16(flat.length / 2);
    this.i16(flat[0]);
    this.i16(flat[1]);
    for (let k = 2; k < flat.length; k += 2) {
      const dx = flat[k] - flat[k - 2];
      const dy = flat[k + 1] - flat[k - 1];
      if (dx > -128 && dx < 128 && dy > -128 && dy < 128) {
        this.i8(dx);
        this.i8(dy);
      } else {
        this.i8(-128);
        this.i16(dx);
        this.i16(dy);
      }
    }
  }
}

let total = 0;
for (const [kind, code, name] of REPLAY_CHARS) {
  if (only.length && !only.includes(code)) continue;
  const t0 = Date.now();
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  const acts = actions(disc, code);
  const rows = actionRows(disc, code);
  const pl = disc.dat(`Pl${code}.dat`);
  const parts = partTables(pl);
  const chains = clothChains(pl);
  const standing = worldMatrices(model.joints);
  const defaults = DEFAULT_PARTS[name] ?? Object.fromEntries(parts.full.map((_, i) => [i, (HIDDEN[code] ?? []).includes(i) ? -1 : 0]));
  const states = stateAnims(disc, kind);
  const names = [];
  const map = states.map((row) => {
    const n = row >= 0 ? rows[row] : null;
    if (!n || !acts.get(n)?.anim) return -1;
    if (!names.includes(n)) names.push(n);
    return names.indexOf(n);
  });
  const out = new Out();
  fs.rmSync(`${outDir}/${name}`, { recursive: true, force: true });
  fs.mkdirSync(`${outDir}/${name}`, { recursive: true });
  const sheet = new SpriteSheet(model, readMaterials(model.dat, model.dobjs), PAINT_CELLS, { width: 1024, height: 1024, quality: 75, name: (n) => `${name}/${n}.webp` });
  const counts = [];
  for (const n of names) {
    const a = acts.get(n);
    const tracks = allTracks(a.anim);
    // "Guard" keeps all its frames (round 1053): its frame is the shield's tilt in degrees plus 10 (ftCo_Guard.c), 370 of them.
    const frames = Math.min(n === "Guard" ? 370 : MAX_FRAMES, Math.max(1, Math.round(tracks.frames)));
    counts.push(frames);
    const picks = a.events.filter((e) => e.what === "part");
    const hang = new Map(chains.filter(([b, k]) => Array.from({ length: k }, (_, i) => tracks.joints[b + i]).every((t) => !t || !Object.keys(t).length)).map(([b]) => [b, standing[b]]));
    for (let i = 0; i < frames; i++) {
      const picked = { ...defaults };
      for (const e of picks) if (e.frame <= i + 1) picked[e.part] = e.variant;
      let shape;
      try {
        shape = frameShapes(model, tracks, Math.min(i + 1, tracks.frames), hiddenMeshes(parts, picked), parts.scale, hang, -1, BIG[code] ?? SIMPLIFY, (BIG[code] ?? SIMPLIFY) * (LINE_SIMPLIFY / SIMPLIFY), GAP[code] ?? 0.6);
        if (i % PAINT_EVERY === 0) sheet.add(n, i, tracks, Math.min(i + 1, tracks.frames), hiddenMeshes(parts, picked), parts.scale, hang);
      } catch {
        shape = { loops: [], lines: [] }; // nothing to draw on this frame (every part hidden)
      }
      const loops = shape.loops.slice(0, 255);
      const lines = shape.lines.slice(0, 255);
      out.u8(loops.length);
      for (const l of loops) out.run(l);
      out.u8(lines.length);
      for (const l of lines) out.run(l);
    }
    if (sheet.frames[n]) sheet.frames[n].length = frames; // the unpainted last frame shows the one before
  }
  const painted = await sheet.write(outDir, name);
  const head = Buffer.from(JSON.stringify({ v: 1, unit: STORE, kind, names, frames: counts, map, sprites: painted.sprites }));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  // Gzipped (the browser unpacks it with DecompressionStream): servers don't compress an unknown file type.
  const body = zlib.gzipSync(Buffer.concat([len, head, out.buf.subarray(0, out.n)]), { level: 9 });
  fs.writeFileSync(`${outDir}/${name}.bin`, body);
  total += body.length;
  console.log(name, names.length, "animations,", counts.reduce((s, c) => s + c, 0), "frames,", Math.round(body.length / 1024), "KB,", painted.sprites.sheets.length, "sheets", Math.round(painted.bytes / 1024), "KB,", Math.round((Date.now() - t0) / 1000), "s");
}
console.log("total", Math.round(total / 1024), "KB");
