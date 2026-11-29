// Makes what Guess the move and Which is faster? show for Melee once you've answered (round 1027, Matthew: "for guess
// the move and which is faster, for melee, include an accurate visual from the game after selection"): for each of
// the twelve characters, every move those quizzes ask about (lib/meleeMoves.data.ts), as the game plays it.
//
//   node tools/melee-disc/build-moveviews.mjs "<path to the NTSC 1.02 disc image>"
//
// Writes public/outlines/melee/moves/<who>.json (kept out of the public copy like the other outlines,
// tools/public-export/exclude.txt): `states`, every frame of each move's animation as a flat side-on outline, made
// exactly as build-outlines.mjs and build-kill.mjs make theirs (outlineLib.mjs); and `hits`, for each move, every
// hitbox out on each frame ([frame, [[x, y, radius, hit]...]]: x across facing right and y up from the feet, in game
// units; `hit` numbers the move's separate hits from 0, counted as build-moves.mjs counts them, so the picture's
// colours match the quiz's frame strip). As in the other builders: a hitbox made on script frame N is out from frame N,
// "clear" on N takes them all away from N, "3C" one; a grab's boxes are out one frame after the script makes them, for
// two frames (build-moves.mjs). A box's place on a frame is its joint's world matrix on that frame applied to its
// offset, scaled by the model scaling. The root's travel across is left out of the outline and the boxes (a dash
// attack is drawn in place), as everywhere else.
import fs from "node:fs";
import { actions, openDisc } from "./disc.mjs";
import { allTracks, valueAt } from "./figatree.mjs";
import { apply, readModel, worldMatrices } from "./model.mjs";
import { SpriteSheet } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";
import { DEFAULT_PARTS, STORE, clothChains, deltas, frameShapes, hiddenMeshes, partTables, swordTrail, trailFrames } from "./outlineLib.mjs";

const iso = process.argv[2];
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);

const CODES = { fox: "Fx", falco: "Fc", marth: "Ms", sheik: "Sk", "captain-falcon": "Ca", peach: "Pe", jigglypuff: "Pr", pikachu: "Pk", samus: "Ss", ganondorf: "Gn", luigi: "Lg", "dr-mario": "Dr" };
// Smashy's move names to the game's states (as build-moves.mjs reads them).
const STATES = { jab: "Attack11", dashAttack: "AttackDash", ftilt: "AttackS3S", utilt: "AttackHi3", dtilt: "AttackLw3", fsmash: "AttackS4", usmash: "AttackHi4", dsmash: "AttackLw4", nair: "AttackAirN", fair: "AttackAirF", bair: "AttackAirB", uair: "AttackAirHi", dair: "AttackAirLw", grab: "Catch", dashGrab: "CatchDash" };

const r2 = (v) => Math.round(v * 100) / 100;
/** Every joint's world matrix on frame `f` of an animation (the root's travel across left out, as in the outlines). */
function posed(model, anim, f) {
  const tracks = allTracks(anim);
  return worldMatrices(model.joints, (j) => {
    const t = tracks.joints[j];
    if (!t) return null;
    const jt = model.joints[j];
    const v = (type, def) => (t[type] ? valueAt(t[type], f) : def);
    const pos = [v(5, jt.pos[0]), v(6, jt.pos[1]), v(7, jt.pos[2])];
    if (j === 1) pos[2] = jt.pos[2];
    return { rot: [v(1, jt.rot[0]), v(2, jt.rot[1]), v(3, jt.rot[2])], pos, scale: [v(8, jt.scale[0]), v(9, jt.scale[1]), v(10, jt.scale[2])] };
  });
}
const side = (m, p, scale) => {
  const w = apply(m, p);
  return [r2(w[2] * scale), r2(w[1] * scale)];
};

const outDir = "public/outlines/melee/moves";
fs.mkdirSync(outDir, { recursive: true });
let bytes = 0;
for (const [who, code] of Object.entries(CODES)) {
  const pl = disc.dat(`Pl${code}.dat`);
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const scale = pl.f32(pl.u32(root) + 0x8c);
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  // Round 1041: the coloured figures, painted from the same pose as each outline (paint.mjs).
  const sheet = new SpriteSheet(model, readMaterials(model.dat, model.dobjs));
  const acts = actions(disc, code);
  const parts = partTables(pl);
  const chains = clothChains(pl);
  const standing = worldMatrices(model.joints);
  const states = {};
  const lines = {}; // the inner lines on each frame (round 1032, outlineLib.mjs frameShapes)
  // Marth's sword trail (round 1032): its settings, and the sword on each frame it records ([x, y, depth, dx, dy, ddepth], or 0).
  const trail = swordTrail(pl, who);
  const swords = {};
  const hits = {};
  for (const [move, state] of Object.entries(STATES)) {
    const a = acts.get(state);
    if (!a?.anim || !a.events.some((e) => e.what === "hitbox")) continue; // as build-moves.mjs: no data, no picture
    const tracks = allTracks(a.anim);
    const n = Math.max(1, Math.round(tracks.frames));
    // The outline on every frame.
    const picks = a.events.filter((e) => e.what === "part");
    const hang = new Map(chains.filter(([b, c]) => Array.from({ length: c }, (_, i) => tracks.joints[b + i]).every((t) => !t || !Object.keys(t).length)).map(([b]) => [b, standing[b]]));
    const trailOn = trail ? trailFrames(a.events, n) : null;
    states[state] = Array.from({ length: n }, (_, i) => {
      const picked = { ...DEFAULT_PARTS[who] };
      for (const e of picks) if (e.frame <= i + 1) picked[e.part] = e.variant;
      const shape = frameShapes(model, tracks, Math.min(i + 1, tracks.frames), hiddenMeshes(parts, picked), parts.scale, hang, trail ? trail.joint : -1);
      sheet.add(state, i, tracks, Math.min(i + 1, tracks.frames), hiddenMeshes(parts, picked), parts.scale, hang);
      if (trailOn?.has(i + 1)) (swords[state] ??= Array(n).fill(0))[i] = shape.sword;
      (lines[state] ??= [])[i] = shape.lines.map(deltas);
      return shape.loops.map(deltas);
    });
    // The hitboxes on every frame they're out.
    const grab = move === "grab" || move === "dashGrab";
    const steps = a.events.filter((e) => ["hitbox", "clear", "clearOne", "resize"].includes(e.what));
    const active = new Map();
    const list = [];
    let next = 0;
    // A new hit starts with the first hitbox made after a "clear", as build-moves.mjs splits them.
    let hit = 0;
    let closed = false;
    const firstGrab = grab ? steps.find((e) => e.what === "hitbox").frame : 0;
    // Each hitbox's place last frame (round 1035): the game sweeps a hitbox from there to where it is now
    // (ftcoll.c ftColl_8007AD18: on the frame it is made both ends are its place, after that the first end is last
    // frame's), so on every frame but its first it covers a capsule.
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
        }
        else if (e.what === "clearOne") active.delete(e.id);
        else if (e.what === "resize" && active.has(e.id)) active.get(e.id).size = e.size;
      }
      // A grab: its boxes on the two frames it is out (build-moves.mjs), placed on those frames.
      const shown = grab ? (f === firstGrab + 1 || f === firstGrab + 2 ? [...steps.filter((e) => e.what === "hitbox" && e.frame === firstGrab).map((e) => [e.id, { e, size: e.size }])] : []) : [...active.entries()];
      if (!shown.length) {
        last = new Map();
        continue;
      }
      const world = posed(model, a.anim, f);
      const now = new Map();
      list.push([
        f,
        shown.sort(([x], [y]) => x - y).map(([id, b]) => {
          const at = side(world[b.e.bone], b.e.offset, scale);
          now.set(id, at);
          // [x, y, radius, hit, and where it was last frame when it's swept from there]
          const from = !made.has(id) || (grab && f === firstGrab + 2) ? last.get(id) : undefined;
          return [...at, r2((b.size / 256) * scale), grab ? 0 : hit, ...(from && (from[0] !== at[0] || from[1] !== at[1]) ? from : [])];
        }),
      ]);
      last = now;
      continue;
    }
    hits[move] = list;
  }
  const painted = await sheet.write(outDir, who);
  const body = JSON.stringify({ v: 1, unit: STORE, states, lines, ...(trail ? { trail, swords } : {}), sprites: painted.sprites, hits });
  fs.writeFileSync(`${outDir}/${who}.json`, body);
  bytes += body.length;
  console.log(who, Object.keys(states).length, "moves,", Object.values(states).reduce((s, f) => s + f.length, 0), "frames,", Math.round(body.length / 1024), "KB");
}
console.log("total", Math.round(bytes / 1024), "KB");
