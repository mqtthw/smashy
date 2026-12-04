// Projectiles in the replay player, painted from Matthew's disc (round 1102; "From the disc only", and he named
// lasers). tools/melee-disc/build-replay-items.mjs paints each projectile's own model from the side into one small
// sheet (public/outlines/melee/replay/items/, kept out of the public copy); this draws them where the replay says they
// are, turned along the way they fly. A laser is a "ray": the game lays its model along its path and stretches it,
// the length growing by speed / 11.25 each frame up to the kind's limit (decomp it/kinds/inlines.h
// Item_UpdateRayAnimation), so it's drawn that long for how many frames it has been out.
// Round 1114: kinds that are a flat picture facing the camera in the game (fireballs, PK Flash, Thunder, the Charge
// Shot, Shadow Ball) have their own animation's frames in the sheet, stepped by the replay's frame; the two charged
// shots are sized by their charge as the game sizes them; PK Thunder's tail pieces are turned toward the next piece.
// Round 1115: kinds that are only particles (Thunder Jolt, Din's Fire and its blast, Bowser's flame) have frames run
// from the game's own particle programs; a blast or a flame plays once, by how long the item has been out.
// Round 1120: what a Thunder Jolt hops along (a splash where it lands and an arc of sparks it rides) is the game's own
// model, shown by how long it has been at that spot and turned by where the jolt goes (hopTurn).
// Kinds with no picture yet are left to the older hand-drawn looks in lib/replayDraw.ts.
import { missed } from "./drawMisses";
import type { WatchItem } from "./replayWatch";

export type ItemPicture = {
  name: string;
  /** Points along the way the item flies. */
  turn?: boolean;
  /** Turned this many radians each frame (a boomerang; the amount is Smashy's, not the game's). */
  spin?: number;
  /** [x, y, w, h] in the sheet. */
  at: [number, number, number, number];
  /** The picture's corner from the item's position, in sheet pixels (y down). */
  from: [number, number];
  /** Everything in it is light added to what's behind. */
  light: boolean;
  ray?: { limit: number; divisor: number };
  /** An animated kind's every frame: [x, y, w, h, left, top] (as `at` and `from`), shown one a replay frame, round and round. */
  frames?: [number, number, number, number, number, number][];
  /** Its size at no charge and at full charge (Samus's Charge Shot, Mewtwo's Shadow Ball). */
  grow?: [number, number];
  /** Turned toward the nearest other item of these kinds (PK Thunder's tail: Smashy's way of joining the pieces up). */
  toward?: number[];
  /**
   * What a Thunder Jolt hops along: its frames are shown by how long it has stayed at this spot, and it's turned so
   * the nearest item of these kinds (the jolt) sits on the end of its arc (see hopTurn).
   */
  hop?: number[];
  /** Mirrored when it flies left (not turned along its path). */
  flip?: boolean;
  /** Its frames play once, by how long the item has been out, holding the last (a blast, a puff of flame). */
  once?: boolean;
  /** Its pixels are this many times bigger than the sheet's `unit` says (big soft kinds are painted smaller). */
  zoom?: number;
};
export type ItemFile = { v: number; unit: number; sheet: string; items: Record<string, ItemPicture> };

type Loaded = { file: ItemFile; img: HTMLImageElement | null };
let loaded: Loaded | "loading" | "failed" | undefined;
const listeners = new Set<() => void>();
/** Call `f` when the pictures arrive (to draw again). */
export function onReplayItems(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** The projectile pictures, loading them the first time; null until they're here (and in the public copy, always). */
export function itemPictures(): Loaded | null {
  if (typeof window === "undefined") return null;
  if (loaded === undefined) {
    loaded = "loading";
    fetch("/outlines/melee/replay/items/items.json")
      .then((r) => (r.ok ? (r.json() as Promise<ItemFile>) : Promise.reject(new Error("no item pictures"))))
      .then((file) => {
        const entry: Loaded = { file, img: null };
        loaded = entry;
        const img = new Image();
        img.onload = () => {
          entry.img = img;
          listeners.forEach((f) => f());
        };
        img.src = file.sheet;
      })
      .catch(() => {
        loaded = "failed";
      });
    return null;
  }
  return typeof loaded === "string" ? null : loaded;
}

/**
 * How many frames an item has been out, counting this one (1 on its first frame), up to `most`: the replay's items
 * carry no number of their own here, so it's followed back along its own path (same kind, one step of its speed back
 * each frame).
 */
export function itemAge(items: WatchItem[][], frame: number, it: WatchItem, most = 12): number {
  let age = 1;
  let [x, y] = [it.x, it.y];
  for (let f = frame - 1; f >= 0 && age < most; f--) {
    x -= it.vx;
    y -= it.vy;
    const tol = 0.75 + Math.hypot(it.vx, it.vy) * 0.15;
    if (!(items[f] ?? []).some((o) => o.type === it.type && Math.abs(o.x - x) <= tol && Math.abs(o.y - y) <= tol)) break;
    age++;
  }
  return age;
}

/** A ray's length scale after `age` frames at `speed` units a frame (the game adds speed / divisor a frame, up to the limit). */
export function rayScale(age: number, speed: number, ray: { limit: number; divisor: number }): number {
  return Math.max(0.001, Math.min(ray.limit, (age * Math.abs(speed)) / ray.divisor));
}

/** Which of an animated kind's `count` frames shows on replay frame `frame` (the replay's first frames are below 0). */
export function itemFrame(frame: number, count: number): number {
  return count > 0 ? ((Math.floor(frame) % count) + count) % count : 0;
}

/** Which of a play-once kind's `count` frames shows when the item has been out `age` frames (1 on its first). */
export function onceFrame(age: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(age) - 1));
}

/** A charged shot's size: between its size at no charge and at full, by `charge` (0 to 1), as the game sets it. */
export function grownSize(grow: [number, number], charge: number): number {
  return grow[0] + (grow[1] - grow[0]) * Math.max(0, Math.min(1, charge));
}

/**
 * The angle (canvas radians, y down) from `it` to the nearest other item on this frame whose kind is in `kinds`; null
 * when there's none.
 */
export function angleToNearest(now: WatchItem[], it: WatchItem, kinds: number[]): number | null {
  let best: WatchItem | null = null;
  let d = Infinity;
  for (const o of now) {
    if (o === it || !kinds.includes(o.type)) continue;
    const q = Math.hypot(o.x - it.x, o.y - it.y);
    if (q > 0.01 && q < d) [best, d] = [o, q];
  }
  return best ? Math.atan2(-(best.y - it.y), best.x - it.x) : null;
}

/** Frames a Thunder Jolt's arc takes to swing all the way round (its model's animation: a full turn by frame 24). */
const HOP_TURN = 24;

/**
 * How to draw what a Thunder Jolt hops along (round 1120). The game leaves this model where the jolt touched down,
 * turned to the ground there, and swings its arc round while the jolt rides the arc's end. A replay carries neither
 * the turn nor which way it faces, so both are read from the jolt: `age` is how many frames the model has been at
 * this spot (0 on the first), and on the frame it had been there six (or the latest before that, or the earliest
 * after) the jolt is where the arc's end is, which fixes the turn. `mirror`: it heads left. `turn`: radians,
 * anticlockwise, from lying along flat ground. No jolt found: flat ground, heading right.
 */
export function hopTurn(items: WatchItem[][], frame: number, it: WatchItem, balls: number[]): { age: number; mirror: boolean; turn: number } {
  const here = (f: number) => (items[f] ?? []).some((o) => o.type === it.type && Math.abs(o.x - it.x) < 0.01 && Math.abs(o.y - it.y) < 0.01);
  let age = 0;
  while (age < HOP_TURN && here(frame - age - 1)) age++;
  const start = frame - age;
  for (const k of [6, 5, 4, 3, 2, 1, 7, 8, 9, 10, 11]) {
    if (!here(start + k)) continue;
    let best: WatchItem | null = null;
    let d = 30; // a jolt further off than this is another jolt
    for (const o of items[start + k] ?? []) {
      const q = Math.hypot(o.x - it.x, o.y - it.y);
      if (balls.includes(o.type) && q > 0.01 && q < d) [best, d] = [o, q];
    }
    if (!best) continue;
    const [bx, by] = [best.x - it.x, best.y - it.y];
    const mirror = bx < 0;
    const a = (2 * Math.PI * k) / HOP_TURN;
    return { age, mirror, turn: Math.atan2(by, Math.abs(bx)) - Math.atan2(Math.sin(a), 1 - Math.cos(a)) };
  }
  return { age, mirror: false, turn: 0 };
}

/** How strongly a picture that's all added light is laid over what's behind before it's added (see drawDiscItem). */
const LIGHT_UNDER = 0.7;

/**
 * Draws item `it` from its disc picture at (x, y) on the canvas, `s` pixels a game unit. False when there's no
 * picture for its kind (or the pictures aren't here yet): the caller draws it its old way.
 */
export function drawDiscItem(ctx: CanvasRenderingContext2D, items: WatchItem[][], frame: number, it: WatchItem, x: number, y: number, s: number): boolean {
  const got = itemPictures();
  const pic = got?.file.items[it.type];
  if (loaded === "loading" || (got && !got.img)) missed(); // the pictures are on their way
  if (!got?.img || !pic) return false;
  const size = pic.grow ? grownSize(pic.grow, it.charge) : 1;
  const k = (s / got.file.unit) * (pic.zoom ?? 1) * size; // canvas pixels a sheet pixel
  const speed = Math.hypot(it.vx, it.vy);
  const along = pic.ray ? rayScale(itemAge(items, frame, it), speed, pic.ray) : 1;
  const hop = pic.hop ? hopTurn(items, frame, it, pic.hop) : null;
  ctx.save();
  ctx.translate(x, y);
  // The picture's across is the way it points; the canvas's y runs down. Flying left it's mirrored, not turned over
  // (round 1108: Kirby's cutter and a missile have a top and a bottom).
  if (pic.turn && speed > 0.01) {
    if (it.vx < 0) {
      ctx.scale(-1, 1);
      ctx.rotate(Math.atan2(-it.vy, -it.vx));
    } else ctx.rotate(Math.atan2(-it.vy, it.vx));
  } else if (hop) {
    if (hop.mirror) ctx.scale(-1, 1);
    ctx.rotate(-hop.turn);
  } else if (pic.spin) ctx.rotate(frame * pic.spin * (it.vx < 0 ? -1 : 1));
  else if (pic.toward) ctx.rotate(angleToNearest(items[frame] ?? [], it, pic.toward) ?? 0);
  else if (pic.flip && it.vx < 0) ctx.scale(-1, 1);
  ctx.scale(k * along, k);
  const [sx, sy, w, h, left, top] = pic.frames?.length
    ? pic.frames[hop ? Math.min(hop.age, pic.frames.length - 1) : pic.once ? onceFrame(itemAge(items, frame, it, pic.frames.length), pic.frames.length) : itemFrame(frame, pic.frames.length)]
    : [...pic.at, ...pic.from];
  if (pic.light) {
    // Added light vanishes over a bright stage or a fighter (round 1117: Din's Fire over Zelda on Fountain of Dreams
    // couldn't be seen), so it's laid over at part strength first, then added.
    ctx.globalAlpha = LIGHT_UNDER;
    ctx.drawImage(got.img, sx, sy, w, h, left, top, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
  }
  ctx.drawImage(got.img, sx, sy, w, h, left, top, w, h);
  ctx.restore();
  return true;
}
