// Makes the moving pictures on /frame-data (round 1689): every move of all 26 Melee characters as the game plays it,
// painted from the game's own model, textures and lighting (paint.mjs), with its hitboxes and the character's hurtboxes.
//
//   node tools/melee-disc/build-frame-pictures.mjs "<path to the NTSC 1.02 disc image>" [character ...]
//
// One move is two files in public/outlines/melee/framedata/<character>/ (kept out of the public copy like the other
// outlines, tools/public-export/exclude.txt), so a page downloads only what it shows:
// - <move>.webp: every frame, packed;
// - <move>.json: { cells: pixels a game unit, sheets, frames: per frame [sheet, x, y, w, h, left, top] or 0,
//   hits: per frame with any, [frame, [[box number, hit, x, y, radius, where it was swept from]...]], hurt: { r: each
//   hurtbox's radius, at: per frame, both ends of each [x1, y1, x2, y2...] }, view: [left, right, bottom, top] of it all }.
// - cards.webp, one for the whole character: each move on the frame it first hits, for the list of moves.
//   Places are tenths of a game unit from the feet, x across facing right and y up.
// Frame 1 is the first; frames are the move's own, as the numbers count them (frameData.mjs). A part the player holds is
// shown once through, or skipped when it can be let go of at once. The root's travel across is left out (a roll is
// drawn in place), its rise and fall kept. Things thrown out (a laser, a bomb) aren't drawn: they aren't the fighter.
// And src/lib/frameData/pictures/<character>.json: `p`, each move's fingerprint (its address carries it; "=<move>" when it
// looks exactly like another, as most moves do in the air), and `c`, where each is in cards.webp and its hitboxes then.
import crypto from "node:crypto";
import fs from "node:fs";
import sharp from "sharp";
import { actions, openDisc, ownJoint } from "./disc.mjs";
import { allTracks } from "./figatree.mjs";
import { movesOf, specials } from "./frameData.mjs";
import { CHARS } from "./frameDataMoves.mjs";
import { apply, readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, HIDDEN, OUTLINE_ITEM, clothChains, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { SpriteSheet, poseWorld } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";

const [iso, ...only] = process.argv.slice(2);
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const CELLS = 6; // pixels a game unit (round 1689: 9 looked the same at the size it is shown, and weighed twice as much)
const OUT = "public/outlines/melee/framedata";
const PICTURES = "src/lib/frameData/pictures";
fs.mkdirSync(PICTURES, { recursive: true });
const tenth = (v) => Math.round(v * 10);

for (const [who, code] of CHARS) {
  if (only.length && !only.includes(who)) continue;
  const t0 = Date.now();
  const pl = disc.dat(`Pl${code}.dat`);
  const root = Object.entries(pl.roots).find(([n]) => n.startsWith("ftData"))[1];
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  const mats = readMaterials(model.dat, model.dobjs);
  const acts = actions(disc, code);
  const parts = partTables(pl, OUTLINE_ITEM[code] ?? -1);
  const scale = parts.scale;
  const chains = clothChains(pl);
  const standing = worldMatrices(model.joints);
  const defaults = DEFAULT_PARTS[who] ?? Object.fromEntries(parts.full.map((_, i) => [i, (HIDDEN[code] ?? []).includes(i) ? -1 : 0]));
  // The hurtboxes: a capsule on a joint each.
  const table = pl.u32(root + 0x30);
  const joint = ownJoint(disc, code);
  const hurt = Array.from({ length: pl.u32(table) }, (_, i) => {
    const p = pl.u32(table + 4) + i * 0x28;
    const v = (o) => [pl.f32(p + o), pl.f32(p + o + 4), pl.f32(p + o + 8)];
    return { bone: joint(pl.u32(p)), a: v(0x0c), b: v(0x18), r: pl.f32(p + 0x24) * scale };
  });
  const dir = `${OUT}/${who}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const prints = {};
  const looks = new Map(); // what a move looks like, to the move that has it
  const cards = new SpriteSheet(model, mats, CELLS, { width: 1024, height: 4096, quality: 70, alphaQuality: 60, name: () => "cards.webp" });
  const cardHits = {};
  let bytes = 0;
  let count = 0;
  for (const m of movesOf(who, acts, specials(pl))) {
    const list = m.m.chain.list;
    // Which part, and where in its animation, each frame of the move is.
    const total = m.m.chain.end;
    const sheet = new SpriteSheet(model, mats, CELLS, { width: 1024, height: 4096, quality: 60, alphaQuality: 50, behind: new Set(parts.outline.flat(2)), name: (n) => `${m.key}${n ? `-${n}` : ""}.webp` });
    const cache = new Map();
    const pose = new Map(); // a frame's picture to the first frame that looks like it: painted once
    const alias = [];
    const print = crypto.createHash("sha256");
    // The frame its card shows: when it first hits, else when it throws something out or lets go, else part way through.
    const show = m.m.windows[0]?.from ?? m.m.shots[0] ?? m.m.release ?? Math.ceil(total / 3);
    const steps = m.m.events.filter((e) => (e.what === "hitbox" && !e.thrownOnly) || ["clear", "clearOne", "resize"].includes(e.what));
    const active = new Map();
    let next = 0;
    let hit = 0;
    let closed = false;
    let last = new Map();
    const hits = [];
    const ends = [];
    const view = [0, 0, 0, 0];
    const see = (x, y, r) => {
      view[0] = Math.min(view[0], x - r);
      view[1] = Math.max(view[1], x + r);
      view[2] = Math.min(view[2], y - r);
      view[3] = Math.max(view[3], y + r);
    };
    for (let f = 1; f <= total; f++) {
      const part = list.findLast((p) => f >= p.at && p.len) ?? list[0];
      let world = null;
      // Transform ends as the other of the two, who isn't drawn here.
      if (part.gap || (m.name === "Transform" && part !== list[0])) sheet.frames.move = Object.assign(sheet.frames.move ?? [], { [f - 1]: null });
      else {
        if (!cache.has(part)) {
          const tracks = allTracks(part.row.anim);
          const hang = new Map(chains.filter(([b, k]) => Array.from({ length: k }, (_, i) => tracks.joints[b + i]).every((t) => !t || !Object.keys(t).length)).map(([b]) => [b, standing[b]]));
          cache.set(part, { tracks, hang, picks: part.row.events.filter((e) => e.what === "part") });
        }
        const { tracks, hang, picks } = cache.get(part);
        const local = Math.max(0, (f - part.at) * part.speed);
        const t = Math.min(local, tracks.frames);
        const picked = { ...defaults };
        for (const e of picks) if (e.frame <= local) picked[e.part] = e.variant;
        const im = sheet.add("move", f - 1, tracks, t, hiddenMeshes(parts, picked), scale, hang);
        if (im) {
          const key = crypto.createHash("md5").update(im.rgba).update(`${im.left},${im.top},${im.w}`).digest("hex");
          print.update(key);
          if (f === show || !cards.frames[m.key]) cards.frames[m.key] = [im];
          if (pose.has(key)) {
            alias[f - 1] = pose.get(key);
            sheet.frames.move[f - 1] = null;
          } else pose.set(key, f - 1);
          see(im.left / CELLS, -im.top / CELLS, 0);
          see((im.left + im.w) / CELLS, -(im.top + im.h) / CELLS, 0);
        }
        world = poseWorld(model, tracks, t, hang);
      }
      const made = new Set();
      while (next < steps.length && steps[next].at <= f) {
        const e = steps[next++];
        if (e.what === "hitbox") {
          if (closed) hit++;
          closed = false;
          if (!active.has(e.id)) made.add(e.id);
          active.set(e.id, { e, size: e.size });
        } else if (e.what === "clear") {
          if (active.size) closed = true;
          active.clear();
          made.clear();
        } else if (e.what === "clearOne") active.delete(e.id);
        else if (active.has(e.id)) active.get(e.id).size = e.size;
      }
      const side = (bone, p) => {
        const w = apply(world[bone], p);
        return [w[2] * scale, w[1] * scale];
      };
      const now = new Map();
      if (world && active.size) {
        hits.push([
          f,
          [...active.entries()].sort(([x], [y]) => x - y).filter(([, b]) => world[b.e.bone]).map(([id, b]) => {
            const [x, y] = side(b.e.bone, b.e.offset);
            const r = (b.size / 256) * scale;
            see(x, y, r);
            const at = [tenth(x), tenth(y)];
            now.set(id, at);
            // The game sweeps a hitbox from where it was last frame, except on the frame it's made.
            const from = made.has(id) ? undefined : last.get(id);
            return [id, hit, ...at, tenth(r), ...(from && (from[0] !== at[0] || from[1] !== at[1]) ? from : [])];
          }),
        ]);
      }
      last = now;
      ends.push(world ? hurt.flatMap((u) => [...side(u.bone, u.a), ...side(u.bone, u.b)].map(tenth)) : []);
    }
    const first = hits.find(([f]) => f === show);
    if (first) cardHits[m.key] = first[1].map(([, n, x, y, r]) => [n, x, y, r]);
    // Exactly another move's pictures and boxes (an air version, mostly): that one is shown.
    const look = print.update(JSON.stringify([hits, ends, sheet.frames.move.map(Boolean)])).digest("hex");
    if (looks.has(look)) {
      prints[m.key] = `=${looks.get(look)}`;
      continue;
    }
    looks.set(look, m.key);
    const painted = await sheet.write(dir, who);
    alias.forEach((to, i) => (painted.sprites.frames.move[i] = painted.sprites.frames.move[to]));
    const body = JSON.stringify({ cells: CELLS, sheets: painted.sprites.sheets, frames: painted.sprites.frames.move, hits, hurt: { r: hurt.map((u) => tenth(u.r)), at: ends }, view: view.map((v) => Math.round(v * 10) / 10) });
    fs.writeFileSync(`${dir}/${m.key}.json`, body);
    prints[m.key] = crypto.createHash("sha256").update(body).digest("hex").slice(0, 8);
    bytes += body.length + painted.bytes;
    count++;
  }
  const still = await cards.write(dir, who);
  const size = await sharp(`${dir}/cards.webp`).metadata();
  const c = Object.fromEntries(Object.entries(still.sprites.frames).map(([k, [at]]) => [k, at ? [...at.slice(1), ...(cardHits[k] ? [cardHits[k]] : [])] : 0]));
  fs.writeFileSync(`${PICTURES}/${who}.json`, `${JSON.stringify({ cells: CELLS, sheet: still.sprites.sheets[0], size: [size.width, size.height], p: prints, c })}\n`);
  console.log(who, count, "moves", Math.round((bytes + still.bytes) / 1024), "KB", Math.round((Date.now() - t0) / 1000), "s");
}
