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
import { actionRows, actions, boneTables, openDisc, stateAnims } from "./disc.mjs";
import { allTracks, valueAt } from "./figatree.mjs";
import { apply, readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, ROOT, STORE, clothChains, frameShapes, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { SpriteSheet } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";

// Painted frames (round 1042, Matthew: "Do the same for the replay player"): each frame also as a small picture from
// the game's model, textures and lighting (paint.mjs), at PAINT_CELLS pixels a game unit (the replay draws a character
// 40 to 80 pixels tall), in 1024 x 1024 sheets in each character's own folder. Frames are packed in animation order, so
// a replay downloads (and the browser holds) only the sheets of the moves it shows. Every second frame is painted and
// shown for two (30 pictures a second), which halves the files (all 26 characters: about 70 MB rather than 220).
// Round 1093 (Matthew: "Instead of every second frame we should have every frame"): every frame, 60 a second.
const PAINT_CELLS = 4;
const PAINT_EVERY = 1;
// Round 1667: each pose is painted as it looks facing left too (the game turns a fighter round, it doesn't mirror them),
// twice the pictures. A replay shows about a sixth of them, so they're packed in small sheets, the animations most replays
// show first: it then downloads and holds about what it did with one side in 1024 x 1024 sheets in animation order
// (Fox, 8 replays: 105 MB unpacked, from 104). anim-use.json: in how many of 1,000 games each fighter's animation shows,
// counted over 2,891 replays (totals only).
const SHEET = 512;
const USE = JSON.parse(fs.readFileSync(new URL("./anim-use.json", import.meta.url), "utf8"));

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
// Where a character keeps its table of outline pieces (round 1164, outlineLib.mjs partTables): the item slot.
const OUTLINE_ITEM = { Gw: 10 };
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
ROOT.still = true; // the pose without the root's translation, as the game draws a fighter (round 1086, outlineLib.mjs ROOT)
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const outDir = "public/outlines/melee/replay";
// Round 1140: the "being thrown" animations (T<thrower>Throw... and the like, made on the common bone list), the
// animations the game plays at uneven speeds (the replay's counter shows it, measured on tournament replays), and
// what a state shows where the game draws something no animation row names.
const THROWN_ANIM = /^T[A-Z]/;
const HALVES = /^(Landing\w*|Run\w*|Walk\w*|Throw\w*|GuardDamage|Rebound\w*)$/;
// ...and per character, moves of their own the game plays the same way (Ganondorf's down-B landing).
const HALVES_OF = { Gn: /^Special(Air)?LwEnd$/ };
// Yoshi's shield (ftyoshiguard.c): GuardHold and GuardDamage keep GuardOn's last pose and swap his body (part 0)
// for its second look, the egg (ftParts_80074B0C(gobj, 0, 1)).
const EXTRA = { Ys: [{ name: "GuardEgg", from: "GuardOn", frame: "last", parts: { 0: 1 }, states: [342, 344] }] };
const bones = boneTables(disc);
const actsCache = new Map();
const rowsCache = new Map();
const actsOf = (c) => actsCache.get(c) ?? actsCache.set(c, actions(disc, c)).get(c);
const rowsOf = (c) => rowsCache.get(c) ?? rowsCache.set(c, actionRows(disc, c)).get(c);
/** An animation made on the common bone list (character 33), moved onto a character's model joints. */
function onBones(tracks, b) {
  const joints = [];
  tracks.joints.forEach((t, part) => {
    const j = b.modelJoint(part);
    if (j >= 0) joints[j] = t;
  });
  return { frames: tracks.frames, joints };
}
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

/**
 * Every hitbox out on each frame of an action (round 1093, Matthew: "we should at least have hitbox visuals"), as
 * build-moveviews.mjs works them out for the Arcade: a box made on script frame N is out from N; "clear" takes all away,
 * "3C" one, "resize" changes one's size; a grab's boxes are out the two frames after it makes them. Each placed by its
 * joint on that frame (the root still, as the replay's pictures are, round 1092) and its offset, in game units: x across
 * facing right, y up from the position. [frame (1 = the first), [[x, y, radius, hit, and where it was last frame when
 * it's swept from there]...]]; `hit` numbers the action's separate hits from 0.
 */
function actionHits(model, a, scale, grab) {
  const tracks = allTracks(a.anim);
  const n = Math.min(MAX_FRAMES, Math.max(1, Math.round(tracks.frames)));
  const pose = (f) =>
    worldMatrices(model.joints, (j) => {
      const t = tracks.joints[j];
      if (!t) return null;
      const jt = model.joints[j];
      const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
      const pos = j === 1 ? [0, 0, 0] : [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])];
      return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos, scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
    });
  const r2 = (x) => Math.round(x * 100) / 100;
  const side = (m, p) => {
    const w = apply(m, p);
    return [r2(w[2] * scale), r2(w[1] * scale)];
  };
  // A hitbox only for a thrown fighter (DamageFly's body box: thrownOnly) never comes out in a launch: left out
  // (round 1102; seen on Fox's "Launched" frames with Hitboxes on).
  const steps = a.events.filter((e) => ["hitbox", "clear", "clearOne", "resize"].includes(e.what) && !(e.what === "hitbox" && e.thrownOnly));
  if (!steps.some((e) => e.what === "hitbox")) return null;
  const active = new Map();
  const list = [];
  let next = 0;
  let hit = 0;
  let closed = false;
  const firstGrab = grab ? steps.find((e) => e.what === "hitbox").frame : 0;
  let last = new Map();
  for (let f = 1; f <= n; f++) {
    const made = new Set();
    while (next < steps.length && steps[next].frame <= f) {
      const e = steps[next++];
      if (e.what === "hitbox") {
        if (closed) hit++;
        closed = false;
        active.set(e.id, { e, size: e.size });
        made.add(e.id);
      } else if (e.what === "clear") {
        if (active.size) closed = true;
        active.clear();
      } else if (e.what === "clearOne") active.delete(e.id);
      else if (e.what === "resize" && active.has(e.id)) active.get(e.id).size = e.size;
    }
    const shown = grab ? (f === firstGrab + 1 || f === firstGrab + 2 ? steps.filter((e) => e.what === "hitbox" && e.frame === firstGrab).map((e) => [e.id, { e, size: e.size }]) : []) : [...active.entries()];
    if (!shown.length) {
      last = new Map();
      continue;
    }
    const world = pose(Math.min(f, tracks.frames));
    const now = new Map();
    list.push([
      f,
      shown
        .sort(([x], [y]) => x - y)
        .filter(([, b]) => world[b.e.bone])
        .map(([id, b]) => {
          const at = side(world[b.e.bone], b.e.offset);
          now.set(id, at);
          const from = !made.has(id) || (grab && f === firstGrab + 2) ? last.get(id) : undefined;
          // The hit number, plus 1000 x the hitbox's element (round 1122: the player picks the game's spark by it).
          return [...at, r2((b.size / 256) * scale), (grab ? 0 : hit) + 1000 * (b.e.element ?? 0), ...(from && (from[0] !== at[0] || from[1] !== at[1]) ? from : [])];
        }),
    ]);
    last = now;
  }
  return list.length ? list : null;
}

let total = 0;
for (const [kind, code, name] of REPLAY_CHARS) {
  if (only.length && !only.includes(code)) continue;
  const t0 = Date.now();
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  const acts = actsOf(code);
  const rows = rowsOf(code);
  const pl = disc.dat(`Pl${code}.dat`);
  const parts = partTables(pl, OUTLINE_ITEM[code] ?? -1);
  const chains = clothChains(pl);
  const standing = worldMatrices(model.joints);
  const defaults = DEFAULT_PARTS[name] ?? Object.fromEntries(parts.full.map((_, i) => [i, (HIDDEN[code] ?? []).includes(i) ? -1 : 0]));
  const states = stateAnims(disc, kind);
  // What to draw, in order (the sheets pack in this order, so a replay downloads only what it shows): the character's
  // own animations, then (round 1140) what the game shows in states no animation of its own covers, then each
  // thrower's "being thrown" animations played on this character's bones.
  const jobs = [];
  const job = (n, tracks, opts = {}) => {
    jobs.push({ name: n, tracks, frames: opts.frames ?? Math.min(n === "Guard" ? 370 : MAX_FRAMES, Math.max(1, Math.round(tracks.frames))), picks: opts.picks ?? [], at: opts.at, parts: opts.parts, group: opts.group ?? "own" });
    return jobs.length - 1;
  };
  const byName = new Map();
  const map = states.map((row) => {
    const n = row >= 0 ? rows[row] : null;
    // "T..." rows are what this character's throws play on whoever it throws (round 1140): see thrown below.
    if (!n || THROWN_ANIM.test(n) || !acts.get(n)?.anim) return -1;
    if (!byName.has(n)) {
      const a = acts.get(n);
      byName.set(n, job(n, allTracks(a.anim), { picks: a.events.filter((e) => e.what === "part") }));
    }
    return byName.get(n);
  });
  for (const x of EXTRA[code] ?? []) {
    const t = allTracks(acts.get(x.from).anim);
    const i = job(x.name, t, { frames: 1, at: () => (x.frame === "last" ? t.frames : x.frame), parts: x.parts });
    for (const st of x.states) map[st] = i;
  }
  // Thrown (round 1140, Matthew: "we need everything"): a thrown character plays the thrower's animation for that
  // throw (fighter.c Fighter_ChangeMotionState with the thrower, ftdata.c ftData_80085CD8), made on the game's common
  // bone list and moved onto this character's bones (ftanim.c ftPartsRemap). Without it Yoshi, whose own table has
  // no such rows (nobody plays his: he swallows), vanished whenever he was thrown.
  const thrown = {};
  const seen = new Map();
  for (const [tk, tcode] of REPLAY_CHARS) {
    const tacts = actsOf(tcode);
    const trows = rowsOf(tcode);
    for (let st = 0; st < 341; st++) {
      const r = states[st];
      const n = r >= 0 ? trows[r] : null;
      if (!n || !THROWN_ANIM.test(n) || !tacts.get(n)?.anim) continue;
      const key = tacts.get(n).anim.toString("base64");
      if (!seen.has(key)) seen.set(key, job(`${n}@${tcode}`, onBones(allTracks(tacts.get(n).anim), bones[kind]), { group: tcode }));
      (thrown[tk] ??= {})[st] = seen.get(key);
    }
  }
  const names = jobs.map((j) => j.name);
  const out = new Out();
  fs.rmSync(`${outDir}/${name}`, { recursive: true, force: true });
  fs.mkdirSync(`${outDir}/${name}`, { recursive: true });
  const sheet = new SpriteSheet(model, readMaterials(model.dat, model.dobjs), PAINT_CELLS, { width: SHEET, height: SHEET, quality: 75, rank: (state) => USE[name]?.[state] ?? 0.2 * (USE["*"][state] ?? 0), name: (n) => `${name}/${n}.webp`, behind: new Set(parts.outline.flat(2)), both: true });
  const counts = jobs.map((j) => j.frames);
  const hangOf = (tracks) => new Map(chains.filter(([b, k]) => Array.from({ length: k }, (_, i) => tracks.joints[b + i]).every((t) => !t || !Object.keys(t).length)).map(([b]) => [b, standing[b]]));
  const hideAt = (j, i) => {
    const picked = { ...defaults, ...j.parts };
    for (const e of j.picks) if (e.frame <= i + 1) picked[e.part] = e.variant;
    return hiddenMeshes(parts, picked);
  };
  // Outlines (shown until the pictures load) and the painted frames, a group at a time: its frames, then the
  // in-between frames of its animations the game plays at uneven speeds, so those sit in sheets of their own.
  const shapes = new Map();
  for (const group of [...new Set(jobs.map((j) => j.group))]) {
    const mine = jobs.filter((j) => j.group === group);
    for (const j of mine) {
      const hang = hangOf(j.tracks);
      const list = [];
      for (let i = 0; i < j.frames; i++) {
        const t = j.at ? j.at(i) : Math.min(i + 1, j.tracks.frames);
        try {
          list.push(frameShapes(model, j.tracks, t, hideAt(j, i), parts.scale, hang, -1, BIG[code] ?? SIMPLIFY, (BIG[code] ?? SIMPLIFY) * (LINE_SIMPLIFY / SIMPLIFY), GAP[code] ?? 0.6));
          if (i % PAINT_EVERY === 0) sheet.add(j.name, i, j.tracks, t, hideAt(j, i), parts.scale, hang);
        } catch {
          list.push({ loops: [], lines: [] }); // nothing to draw on this frame (every part hidden)
        }
      }
      shapes.set(j.name, list);
      for (const n of [j.name, `${j.name}<`]) if (sheet.frames[n]) sheet.frames[n].length = j.frames; // the unpainted last frame shows the one before
    }
    // In-between frames (round 1140, Matthew: "it feels like some frames are skipped"): where the game plays an
    // animation slower or faster than a frame a frame (a landing cut short, a throw by weight, walking by the stick),
    // the replay's counter lands between frames and the game draws the pose in between. Painted half way, as
    // "<name>~": picture i is the pose at i + 1.5. The player draws the nearest, whole or half.
    for (const j of mine) {
      if (j.at || !(HALVES.test(j.name) || HALVES_OF[code]?.test(j.name) || THROWN_ANIM.test(j.name)) || j.frames < 2) continue;
      const hang = hangOf(j.tracks);
      for (let i = 0; i < j.frames - 1; i++) {
        try {
          sheet.add(`${j.name}~`, i, j.tracks, Math.min(i + 1.5, j.tracks.frames), hideAt(j, i), parts.scale, hang);
        } catch {
          for (const n of [`${j.name}~`, `${j.name}~<`]) (sheet.frames[n] ??= [])[i] = null;
        }
      }
    }
  }
  for (const j of jobs) {
    for (const shape of shapes.get(j.name)) {
      const loops = shape.loops.slice(0, 255);
      const lines = shape.lines.slice(0, 255);
      out.u8(loops.length);
      for (const l of loops) out.run(l);
      out.u8(lines.length);
      for (const l of lines) out.run(l);
    }
  }
  const painted = await sheet.write(outDir, name);
  // Each action's hitboxes (round 1093), by animation name.
  const hits = {};
  for (const n of names) {
    const a = byName.has(n) ? acts.get(n) : null; // own animations only: the thrown ones hit nobody
    if (!a?.anim) continue;
    try {
      const h = actionHits(model, a, parts.scale, n === "Catch" || n === "CatchDash");
      if (h) hits[n] = h;
    } catch {
      /* an action whose script this reader can't follow: no boxes */
    }
  }
  const head = Buffer.from(JSON.stringify({ v: 1, unit: STORE, kind, names, frames: counts, map, thrown, sprites: painted.sprites, hits }));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  // Gzipped (the browser unpacks it with DecompressionStream): servers don't compress an unknown file type.
  const body = zlib.gzipSync(Buffer.concat([len, head, out.buf.subarray(0, out.n)]), { level: 9 });
  fs.writeFileSync(`${outDir}/${name}.bin`, body);
  total += body.length;
  console.log(name, names.length, "animations,", counts.reduce((s, c) => s + c, 0), "frames,", Math.round(body.length / 1024), "KB,", painted.sprites.sheets.length, "sheets", Math.round(painted.bytes / 1024), "KB,", Math.round((Date.now() - t0) / 1000), "s");
}
console.log("total", Math.round(total / 1024), "KB");
