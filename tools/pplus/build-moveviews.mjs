// Makes what Guess the move and Which is faster? show for Project+ once you've answered (round 1194, Matthew, asked
// which Project+ piece next: "Move pictures"): for every fighter, each move those quizzes ask about
// (lib/pplusMoves.data.ts), as Project+ plays it.
//
//   node tools/pplus/build-moveviews.mjs <path to sd.raw> [fighter ...]
//
// Writes public/outlines/pplus/moves/<who>.json, in the shape Melee's have (tools/melee-disc/build-moveviews.mjs;
// kept out of the public copy with the rest of public/outlines): `states`, the fighter's flat side-on outline on
// every frame of each move, and `hits`, every hitbox out on each frame ([frame, [[x, y, radius, hit]...]]: x across
// facing right, y up from the feet, game units; `hit` numbers the move's separate hits from 0 as the quiz's frame
// strip does). Melee's files also give each box's place the frame before, as that game sweeps a hitbox between
// frames (its decomp says so); nothing read here says how this one does, so these don't, and a box is drawn as a ball.
//
// From Matthew's own copy of Project+ 3.2.1, read where it is: the model is the lowest-numbered costume the card has
// for the fighter (the first six of most fighters are Brawl's own and live on the Brawl disc, which isn't opened), so
// the outline is that costume's; the skeleton and the animations are the fighter's own. model.mjs reads both.
// - A frame is a real frame: which animation frame shows on it comes from the move's script (script.mjs), so a speed
//   change and a smash attack's start animation are in the picture as they are in the frames.
// - The model is scaled by the fighter's size (attribute 45, the float after weight). Checked against Smashy's Melee
//   pictures for the shared characters: without it Samus comes out 18% bigger than Melee's and Fox 4% smaller, with it
//   4% and 0%.
// - A hitbox sits at its bone's place on that frame, moved by the script's offset turned the way the bone is turned
//   but not stretched with it or scaled by the fighter's size. Two checks: grabs, which ride the root, then land
//   exactly where Melee's do (Fox's 8.25 / 6.75), and Fox's down tilt, whose tail the animation stretches, keeps its
//   boxes on the tail rather than twice as far out. A hitbox's size is the script's number as written: the same
//   number Melee's files hold before Melee scales it by its own model scale, and whether Project+ scales it by
//   anything isn't known (for Fox the difference is 4%).
// - Wario's and Kirby's scripts number their bones from 400 (every hitbox bone of theirs is 400 to 458, on models of
//   79 and 61 bones), so 400 is taken off; checked by eye that their boxes then sit on the hands and feet.
// - Which parts show: the moveset's own list (fighter.mjs `parts`: Mr. Game & Watch's props, Peach's club and pan,
//   Meta Knight's wings, a blaster) with each switch on the group it starts on, then turned as the move's script
//   turns it (his up tilt's flag). A switch with no starting group is put on its first: that is Pikachu's tail
//   (TailM first, then the Iron Tail and the two other-costume tails; without this he had none), and otherwise only
//   the yellow Final Smash eyes, which sit inside the head and change no outline. Parts not in that list (faces, which the animations' own visibility tracks blink)
//   show when the model file's flag says so.
// - As in the Melee pictures, the root's travel across is left out: a dash attack is drawn in place. Not when the
//   animation only leans the fighter out and back, though: when it isn't marked as carrying the fighter along, or
//   ends where it began (Captain Falcon's down tilt, Falco's forward tilt: 7 units out and back, a lean Melee's
//   animations make without the root; left out, both stood 7 units behind Melee's picture).
// - Things a move brings out (round 1199, Matthew: "Draw the hookshot chains for p+"): Samus's grapple beam, Lucas's
//   Rope Snake, Zero Suit Samus's plasma whip (forward smash, up smash, neutral air, both grabs) and Snake's up-smash
//   mortar each have an animation of their own named after the move (WpnSamusGBeamE00CatchDash for Samus's dash grab),
//   next to their model in FitXMotionEtc.pac. Drawn with the fighter, as one outline: posed on the fighter's frame of
//   that move, from the fighter's root, from the frame the script brings it out (10-00) until it puts it away (10-03),
//   and not while the script hides it (10-05: Samus's beam until frame 7). Checked by eye: Lucas's rope leaves his
//   hand and its far end passes his last grab box; Samus's beam reaches past her grab boxes and whips back. Link's
//   and Toon Link's hookshots have no such animation: the game's own code throws the head and strings the chain
//   behind it, so there is nothing here to draw them from, and they aren't drawn (Link's hookshot model isn't even
//   on the card: it is in his Brawl files, on the Brawl disc).
import fs from "node:fs";
import { openCard } from "./fat.mjs";
import { animLengths, FIGHTERS, openMoveset } from "./fighter.mjs";
import { mul, pose, readAnims, readArticleModels, readModel, skin } from "./model.mjs";
import { MOVES, readMove } from "./script.mjs";
import { fillDepth } from "../melee-disc/raster.mjs";
import { area, simplify, trace } from "../melee-disc/outline.mjs";

const [cardPath, ...only] = process.argv.slice(2);
if (!cardPath) throw new Error("Usage: node tools/pplus/build-moveviews.mjs <path to sd.raw> [fighter ...]");
const card = openCard(cardPath);

// The state names the picture player asks for (components/arcade/MoveReplay.tsx MOVE_STATES).
const STATES = { jab: "Attack11", dashAttack: "AttackDash", ftilt: "AttackS3S", utilt: "AttackHi3", dtilt: "AttackLw3", fsmash: "AttackS4", usmash: "AttackHi4", dsmash: "AttackLw4", nair: "AttackAirN", fair: "AttackAirF", bair: "AttackAirB", uair: "AttackAirHi", dair: "AttackAirLw", grab: "Catch", dashGrab: "CatchDash" };
const CELLS = 6; // grid cells a game unit
const STORE = 4; // stored points a game unit
const r2 = (v) => Math.round(v * 100) / 100;
const deltas = (flat) => flat.map((v, i) => (i < 2 ? v : v - flat[i - 2]));

/** A pose's outline loops, in stored units: x across, y down from the floor (as outlineLib.mjs frameShapes). */
function outline(tris) {
  if (!tris.length) return [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of tris) for (const p of t) { minX = Math.min(minX, p[2]); maxX = Math.max(maxX, p[2]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  minX = Math.floor(minX * CELLS) - 2; maxX = Math.ceil(maxX * CELLS) + 2; minY = Math.floor(minY * CELLS) - 2; maxY = Math.ceil(maxY * CELLS) + 2;
  const w = maxX - minX, h = maxY - minY;
  if (w > 2000 || h > 2000) throw new Error("a pose far too big to be right");
  const depth = fillDepth(w, h, tris.map((t) => t.map((p) => [p[2] * CELLS - minX, maxY - p[1] * CELLS, p[0]])));
  const grid = depth.map((d) => (d === Infinity ? 0 : 1));
  return trace(grid, w, h)
    .map((loop) => simplify(loop, 1.1))
    .filter((loop) => loop.length >= 3 && Math.abs(area(loop)) >= 6)
    .map((loop) => deltas(loop.flatMap(([gx, gy]) => [Math.round(((gx + minX) / CELLS) * STORE), Math.round(((gy - maxY) / CELLS) * STORE)])));
}

/** Where a hitbox is: the bone's own place scaled by the fighter's size, plus the offset turned as the bone is. */
function place(w, off, size) {
  const o = [w[3] * size, w[7] * size, w[11] * size];
  for (let c = 0; c < 3; c++) {
    const len = Math.hypot(w[c], w[4 + c], w[8 + c]) || 1;
    for (let r = 0; r < 3; r++) o[r] += (w[r * 4 + c] / len) * off[c];
  }
  return o;
}

const outDir = "public/outlines/pplus/moves";
fs.mkdirSync(outDir, { recursive: true });
let bytes = 0, files = 0; const left = {};
for (const [who, folder] of Object.entries(FIGHTERS)) {
  if (only.length && !only.includes(who)) continue;
  const dir = card.ls(`Project+/pf/fighter/${folder}`);
  const costume = dir.map((n) => n.name).filter((n) => n.toLowerCase().startsWith(`fit${folder}`) && /^[0-9][0-9][.]pac$/i.test(n.slice(3 + folder.length))).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))[0];
  const motion = dir.find((n) => n.name.toLowerCase() === `fit${folder}motionetc.pac`) ?? dir.find((n) => n.name.toLowerCase() === `fit${folder}motion.pac`);
  if (!costume || !motion) { left[who] = "no model or animations on the card"; continue; }
  const model = readModel(card.read(`Project+/pf/fighter/${folder}/${costume}`));
  const motionBytes = card.read(`Project+/pf/fighter/${folder}/${motion.name}`);
  const anims = readAnims(motionBytes);
  // Articles' animations named after a move: "<model><letter><two digits><move>", the model's name in any case.
  const articles = readArticleModels(motionBytes);
  const articleFor = (sub) => {
    for (const name of anims.keys()) {
      const hit = name.match(/^(Wpn.*?)[A-Z][0-9][0-9]([A-Za-z0-9]+)$/);
      if (!hit || hit[2] !== sub) continue;
      const art = [...articles.values()].find((a) => a.name.toLowerCase() === hit[1].toLowerCase());
      if (art) return { art, anim: anims.get(name) };
    }
    return null;
  };
  const ms = openMoveset(card, folder), lengths = animLengths(card, folder);
  const size = ms.attr(45);
  if (!(size > 0.5 && size < 2)) throw new Error(`${who}: a size of ${size}`);
  const states = {}, hits = {};
  for (const [move, subs] of Object.entries(MOVES)) {
    const m = readMove(ms, lengths, subs);
    if (typeof m === "string") continue; // not in the quiz either
    const boneOf = (b) => (b.bone >= 400 ? b.bone - 400 : b.bone);
    if (m.boxes.some((b) => b.vague || boneOf(b) >= model.bones.length) || subs.some((s) => !anims.has(s))) { (left[who] ??= []).push(move); continue; }
    const last = Math.max(m.total, Math.min(m.end, m.total + 30));
    const lean = Object.fromEntries(subs.map((s) => { const a = anims.get(s), z = a.bones.TransN?.pos?.[2]; return [s, !ms.travels(s) || !z || Math.abs(z(a.frames - 1)) < 0.5]; }));
    const worlds = [];
    // The move's article: drawn only when the script brings out exactly one (so which one it is can't be mistaken).
    const made = [...new Set(m.arts.filter(([, what]) => what === "on").map(([, , n]) => n))];
    const artOf = Object.fromEntries(subs.map((s) => [s, made.length === 1 ? articleFor(s) : null]));
    const artOut = (frame) => {
      let out = false, shown = true;
      for (const [from, what, n] of m.arts) {
        if (n !== made[0] || from > frame) continue;
        if (what === "on") { out = true; shown = true; } else if (what === "off") out = false; else shown = what === "show";
      }
      return out && shown;
    };
    const shownOn = (frame) => {
      const on = new Map(ms.parts.defaults);
      for (const [from, sw, g] of m.looks) if (from <= frame) on.set(sw, g);
      const shown = new Map();
      const bone = (b) => (b >= 400 ? b - 400 : b);
      ms.parts.switches.forEach((groups) => { for (const g of groups) for (const b of g) shown.set(bone(b), false); });
      ms.parts.switches.forEach((groups, sw) => { for (const b of groups[on.get(sw) ?? 0] ?? []) shown.set(bone(b), true); });
      return shown;
    };
    states[STATES[move]] = Array.from({ length: last }, (_, i) => {
      const { sub, frame } = m.shows(i + 1);
      const world = pose(model, anims.get(sub), frame, lean[sub]);
      worlds.push(world);
      const tris = skin(model, world, shownOn(i + 1));
      const a = artOf[sub];
      if (a && artOut(i + 1)) tris.push(...skin(a.art, pose(a.art, a.anim, frame, true).map((w) => mul(world[0], w))));
      return outline(tris.map((t) => t.map((p) => [p[0] * size, p[1] * size, p[2] * size])));
    });
    const list = [];
    for (let f = 1; f <= last; f++) {
      const now = new Map();
      m.boxes.forEach((b, k) => {
        if (f < b.from || f > b.to) return;
        const p = place(worlds[f - 1][boneOf(b)], b.off, size);
        const hit = Math.max(0, m.hits.findIndex(([from, to]) => f >= from && f <= to));
        now.set(k, [r2(p[2]), r2(p[1]), r2(b.size), hit]);
      });
      if (now.size) list.push([f, [...now.values()]]);
    }
    hits[move] = list;
  }
  if (!Object.keys(states).length) { left[who] = "no move could be drawn"; continue; }
  const text = JSON.stringify({ unit: STORE, costume: costume.slice(3, -4), states, hits });
  fs.writeFileSync(`${outDir}/${who}.json`, text);
  bytes += text.length; files++;
  console.log(who, costume, Object.keys(states).length, "moves", Math.round(text.length / 1024), "KB");
}
console.log(files, "files,", Math.round(bytes / 1024), "KB; left out:", JSON.stringify(left));
