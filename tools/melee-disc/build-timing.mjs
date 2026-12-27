// The fighters in the power shield trainer and Wobble (round 1664, Matthew: "The art and characters needs to be accurate
// to melee"): only the animations those two games play, painted from the game's own models at the trainers' size
// (paint.mjs, 10 pixels a game unit or more), with their outlines, in small files of their own: the replay player's hold
// every move of a fighter and are 1 to 2.5 MB before any picture.
//
//   node tools/melee-disc/build-timing.mjs "<path to the NTSC 1.02 disc image>" [names...]
//
// Files go to public/outlines/melee/timing/, which tools/public-export leaves out with the rest of public/outlines.
// Besides what every outlines file has (lib/outlines.ts), each keeps under `timing`:
// - `travel`: how far the animation itself moves the fighter forward by each frame (its root joint, in game units), for
//   states where it does (Bowser's and Donkey Kong's forward smashes);
// - `hits`: the move's hitboxes on the first frame it hits: [frame, [[x, y, radius], ...]] from the fighter's position,
//   x the way they face, y up, and `move`, that hit's damage, angle, growth, base and element (`reach`: they're posed that
//   many frames later, when the hit first gets to anyone);
// - `marks`: the effects and color animations the move's own script starts (round 1666): [frame, effect number, x, y], or
//   [frame, -color animation];
// - `muzzle`: where the Blaster's shot leaves on each frame ([x, y, angle]), ftfoxspecialn.c: the right thumb's joint
//   and (0, 1.2325, 4.2636) in its own axes; the angle from there back along the barrel (z 0.2636);
// - `grip`: where a holder's hand joint is on each frame, `body` where a held fighter's XRotN joint is: the game puts
//   the second on the first (ftCo_Capture; ftData +0x08, +0x11). The shield is on that same joint, so shielding states have it too.
//
// The Blaster itself (new here; the replay player leaves it out) is the second article in Fox's and Falco's files. The
// game hangs its second joint on the right thumb (item.c Item_8026AB54, FtPart_RThumbNb) at 0.85 of its size
// (ftfoxspecialn.c), so it's added to the fighter's model there and posed with the hand. When it fires, its slide, its
// glow and its hammer follow the game's own 14-step tables (itfoxblaster.c it_803F6D58, 6D90, 6DC8). It goes away on the
// frame the "gun away" script says (SpecialNEnd: Fox 20, Falco 22).
import fs from "node:fs";
import { actions, boneTables, openDisc } from "./disc.mjs";
import { allTracks, valueAt } from "./figatree.mjs";
import { apply, readModel, readModelAt } from "./model.mjs";
import { DEFAULT_PARTS, ROOT, STORE, clothChains, deltas, frameShapes, hiddenMeshes, partTables, swordTrail } from "./outlineLib.mjs";
import { SpriteSheet, poseWorld } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";

const OUT = "public/outlines/melee/timing";
const cloth = JSON.parse(fs.readFileSync(new URL("./cloth.json", import.meta.url), "utf8"));
const CELLS = 10;
const GUN = ["SpecialNStart", "SpecialNLoop", "SpecialNEnd"];
/** Falco in the air (round 1666): his short hop (its crouch is the landing's own first frames), the shot from it (on the loop's
 *  8th frame) and the landing. */
const HOP = ["JumpF", "SpecialAirNStart", "SpecialAirNLoop", "Landing"];
/** Who (and at how many pixels a unit, if not CELLS: Wobble shows its three bigger), whose model (`model`: another file; Nana plays Popo's animations), what they play. A wait is painted every 2nd frame. `far`: they face left in these games (paint.mjs). */
const FIGHTERS = {
  fox: { code: "Fx", kind: 1, states: ["Wait1", ...GUN], gun: { fires: 5, away: 20 } },
  "fox-held": { code: "Fx", kind: 1, cells: 14, states: ["CaptureWaitLw", "CaptureDamageLw", "CaptureCut", "Wait1"], most: 50, far: true },
  falco: { code: "Fc", kind: 22, states: ["Wait1", ...GUN, "DamageN1", "DamageHi1", ...HOP], gun: { fires: 16, away: 22, airFires: 8 }, most: 60 },
  marth: { code: "Ms", kind: 18, states: ["Wait1", "GuardOn", "GuardOff", "GuardDamage", "DamageN1", "DamageHi1", "DamageLw1", "DamageFlyN"], far: true },
  popo: { code: "Pp", kind: 10, cells: 14, states: ["CatchWait", "CatchAttack", "CatchCut", "Wait"], most: 50 },
  nana: { code: "Pp", kind: 10, cells: 14, model: "PlNnNr.dat", states: ["Wait", "AttackS3S"] },
  "captain-falcon": { code: "Ca", kind: 2, states: ["Wait1", "SpecialN"], reach: 1 },
  ganondorf: { code: "Gn", kind: 25, states: ["Wait1", "AttackS4S"], hidden: [1], simplify: 1.8, reach: 1 },
  bowser: { code: "Kp", kind: 5, states: ["Wait1", "AttackS4"], simplify: 2.4, gap: 1.6 },
  "donkey-kong": { code: "Dk", kind: 3, states: ["Wait", "AttackS4S"], simplify: 2.2, gap: 1.6 },
};
/** Longest wait kept, in frames (their loops run to 240). */
const WAIT_MOST = 120;
const R_THUMB = 49; // ft/forward.h FtPart_RThumbNb
// itfoxblaster.c, by steps since the shot (0: at rest): the slide's place, the glow's size, the hammer's turn.
const SLIDE = [0, -0.51, -1.02, -1.53, -1.39, -1.251, -1.112, -0.973, -0.834, -0.695, -0.556, -0.417, -0.278, -0.139];
const GLOW = [0.5, 0.5, 1.75, 3, 2.375, 1.75, 1.125, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
const HAMMER = [0, -42, -20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const [iso, ...only] = process.argv.slice(2);
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
ROOT.still = true; // the pose about the fighter's position; what the root travels is kept in `travel`
const bones = boneTables(disc);
const r2 = (v) => Math.round(v * 100) / 100;
fs.mkdirSync(OUT, { recursive: true });

/** The fighter's model with the Blaster on the thumb joint: its joints, meshes and materials after the fighter's. */
function withGun(model, mats, pl, root, thumb, scale) {
  const article = pl.u32(pl.u32(root + 0x48) + 4);
  const desc = pl.u32(article + 0x10);
  if (pl.s32(desc + 8) !== 1) throw new Error(`The Blaster hangs by joint ${pl.s32(desc + 8)}, not 1.`);
  const gun = readModelAt(pl, pl.u32(desc));
  const [J, D] = [model.joints.length, model.dobjs.length];
  const size = (0.85 * pl.f32(pl.u32(article) + 0x60)) / scale; // its own size in the game, whatever the fighter's
  const joints = gun.joints.map((j) => ({
    ...j,
    index: j.index + J,
    parent: j.index === 1 ? thumb : j.parent < 0 ? -1 : j.parent + J,
    ...(j.index === 1 ? { pos: [0, 0, 0], rot: [0, 0, 0], scale: [size, size, size] } : {}),
  }));
  const vertex = (v) => ({ ...v, joint: v.joint === undefined ? undefined : v.joint + J, bind: v.bind?.map(([j, w]) => [j + J, w]) });
  const tris = gun.tris.map((t) => Object.assign(t.map(vertex), { dobj: t.dobj + D }));
  const dobjs = gun.dobjs.map((o) => ({ ...o, joint: o.joint + J }));
  return {
    model: { ...model, joints: [...model.joints, ...joints], tris: [...model.tris, ...tris], dobjs: [...model.dobjs, ...dobjs] },
    mats: [...mats, ...readMaterials(pl, gun.dobjs)],
    meshes: dobjs.map((_, i) => i + D),
    glow: dobjs.flatMap((o, i) => (o.joint === J + 6 ? [i + D] : [])),
    slide: J + 5, shine: J + 6, hammer: J + 7,
  };
}
const held = (value) => [{ frame: 0, value, slopeIn: 0, slopeOut: 0, op: 1 }];

for (const [who, f] of Object.entries(FIGHTERS)) {
  if (only.length && !only.includes(who)) continue;
  const pl = disc.dat(`Pl${f.code}.dat`);
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const body = readModel(disc.bytes(f.model ?? `Pl${f.code}Nr.dat`));
  const parts = partTables(pl);
  const chains = clothChains(pl);
  const standing = (await import("./model.mjs")).worldMatrices(body.joints);
  const defaults = DEFAULT_PARTS[who] ?? Object.fromEntries(parts.full.map((_, i) => [i, (f.hidden ?? []).includes(i) ? -1 : 0]));
  const acts = actions(disc, f.code);
  const thumb = bones[f.kind].modelJoint(R_THUMB);
  const bodyMats = readMaterials(body.dat, body.dobjs);
  const gun = f.gun ? withGun(body, bodyMats, pl, root, thumb, parts.scale) : null;
  const model = gun?.model ?? body;
  const hand = pl.data[pl.u32(root + 8) + 0x11];
  const sheet = new SpriteSheet(model, gun?.mats ?? bodyMats, f.cells ?? CELLS, { width: 2048, height: 4096, quality: 78, far: f.far, depth: Boolean(f.cells), behind: new Set(parts.outline?.flat(2) ?? []) });
  const file = { unit: STORE, states: {}, lines: {}, timing: { travel: {}, hits: {}, marks: {}, muzzle: {}, grip: {}, body: {}, near: {} } };
  const trail = who === "marth" ? swordTrail(pl, who) : null;
  if (trail) file.trail = trail;
  // Capes: the game swings them by its own rules, so they're hung as they were in the running game (round 1666). cloth.json:
  // by fighter and state, each frame's turn of each cape joint, in the chains' order (quaternions x 1000, against the fighter).
  const swings = (state, frame, still) => {
    const list = cloth[who]?.[state];
    if (!list) return still;
    const row = list[Math.min(list.length, Math.max(1, Math.round(frame))) - 1];
    return new Map(chains.flatMap(([b, k]) => Array.from({ length: k }, (_, i) => b + i)).map((j, i) => {
      const [w, x, y, z] = row.slice(i * 4, i * 4 + 4).map((v) => v / 1000);
      return [j, [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 0, 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 0, 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y), 0]];
    }));
  };
  for (const state of f.states) {
    const a = acts.get(state);
    if (!a?.anim) throw new Error(`${who} has no ${state}`);
    const tracks = allTracks(a.anim);
    const waiting = /^Wait/.test(state);
    const n = Math.min(waiting ? (f.most ?? WAIT_MOST) : state === "JumpF" ? 20 : 1000, Math.max(1, Math.round(tracks.frames)));
    const still = new Map(chains.filter(([b, k]) => Array.from({ length: k }, (_, i) => tracks.joints[b + i]).every((t) => !t || !Object.keys(t).length)).map(([b]) => [b, standing[b]]));
    const picks = a.events.filter((e) => e.what === "part");
    const [loops, lines, travel, muzzle, grip, middle, near] = [[], [], [], [], [], [], []];
    const z = tracks.joints[1]?.[7];
    for (let i = 0; i < n; i++) {
      const t = Math.min(i + 1, tracks.frames);
      const hang = swings(state, t, still);
      const picked = { ...defaults };
      for (const e of picks) if (e.frame <= i + 1) picked[e.part] = e.variant;
      const hide = hiddenMeshes(parts, picked);
      const at = { ...tracks, joints: [...tracks.joints] };
      if (gun) {
        const out = /^Special(Air)?N/.test(state) && !(state === "SpecialNEnd" && i + 1 >= f.gun.away);
        // The shot leaves on frame `fires` of the loop; the end follows the loop's last frame.
        const since = state === "SpecialAirNLoop" ? i + 1 - f.gun.airFires : state === "SpecialNLoop" ? i + 1 - f.gun.fires : state === "SpecialNEnd" ? Math.round(acts.get("SpecialNLoop").frames) - f.gun.fires + i + 1 : -1;
        const step = since >= 0 && since < 13 ? since + 1 : 0;
        if (!out) for (const m of gun.meshes) hide.add(m);
        if (!step) for (const m of gun.glow) hide.add(m);
        at.joints[gun.slide] = { 7: held(SLIDE[step]) };
        at.joints[gun.shine] = { 9: held(GLOW[step]), 10: held(GLOW[step]) };
        at.joints[gun.hammer] = { 1: held(HAMMER[step]) };
      }
      const shape = frameShapes(model, at, t, new Set([...hide, ...(gun?.glow ?? [])]), parts.scale, hang, -1, f.simplify ?? 1.1, (f.simplify ?? 1.1) * 0.73, f.gap, f.far);
      loops.push(shape.loops.map(deltas));
      lines.push(shape.lines.map(deltas));
      if (!waiting || i % 2 === 0) near.push(r2(sheet.add(state, i, at, t, hide, parts.scale, hang)?.near ?? 0));
      else near.push(near.at(-1));
      const world = poseWorld(model, at, t, hang);
      const side = (j, off = [0, 0, 0]) => {
        const p = apply(world[j], off);
        return [p[2] * parts.scale, p[1] * parts.scale];
      };
      travel.push(z ? r2((valueAt(z, t) - valueAt(z, 0)) * parts.scale) : 0);
      if (gun && /^(Special(Air)?N|Landing)/.test(state)) { // (his hand, as he lands: a shot fired then flashes there)
        const [m, back] = [side(thumb, [0, 1.2325, 4.2636]), side(thumb, [0, 1.2325, 0.2636])];
        muzzle.push([r2(m[0]), r2(m[1]), r2(Math.atan2(m[1] - back[1], m[0] - back[0]))]);
      }
      if (/^(Catch|Guard)/.test(state)) grip.push(side(hand).map(r2));
      if (/^Capture/.test(state)) middle.push(side(2).map(r2));
    }
    file.states[state] = loops;
    file.lines[state] = lines;
    if (travel.some((v) => Math.abs(v) > 0.05)) file.timing.travel[state] = travel;
    if (muzzle.length) file.timing.muzzle[state] = muzzle;
    if (grip.length) file.timing.grip[state] = grip;
    if (f.cells) file.timing.near[state] = near;
    if (middle.length) file.timing.body[state] = middle;
    const marks = a.events.filter((e) => e.what === "gfx" || e.what === "color").map((e) => {
      if (e.what === "color") return [e.frame, -e.id];
      if (!e.bone) return [e.frame, e.id, r2(e.offset[0]), r2(e.offset[1])];
      const p = apply(poseWorld(model, tracks, Math.max(1, e.frame), still)[e.bone], [0, 0, 0]);
      return [e.frame, e.id, r2(p[2] * parts.scale + e.offset[0]), r2(p[1] * parts.scale + e.offset[1])];
    });
    if (marks.length) file.timing.marks[state] = marks;
    const boxes = a.events.filter((e) => e.what === "hitbox" && !e.thrownOnly);
    if (boxes.length) {
      const first = boxes[0].frame;
      const world = poseWorld(model, tracks, first + (f.reach ?? 0), still);
      const mine = boxes.filter((e) => e.frame === first);
      const m = mine[0];
      file.timing.hits[state] = {
        frame: first,
        boxes: mine.map((e) => {
          const p = apply(world[e.bone], e.offset);
          return [p[2] * parts.scale, p[1] * parts.scale, (e.size / 256) * parts.scale].map(r2);
        }),
        move: { damage: m.damage, angle: m.angle, growth: m.growth, base: m.base, element: m.element },
      };
    }
  }
  const painted = await sheet.write(OUT, who);
  file.sprites = painted.sprites;
  if (painted.depth) file.depth = painted.depth;
  for (const k of Object.keys(file.timing)) if (!Object.keys(file.timing[k]).length) delete file.timing[k];
  const text = JSON.stringify(file);
  fs.writeFileSync(`${OUT}/${who}.json`, text);
  console.log(who, Object.entries(file.states).map(([s, l]) => `${s} ${l.length}`).join(", "), "|", Math.round(text.length / 1024), "KB,", painted.sprites.sheets.length, "sheets", Math.round(painted.bytes / 1024), "KB");
}
