// Projectiles in the replay player, painted from Matthew's disc (round 1102; "From the disc only", and he named
// lasers). tools/melee-disc/build-replay-items.mjs paints each projectile's own model from the side into one small
// sheet (public/outlines/melee/replay/items/, kept out of the public copy); this draws them where the replay says they
// are, turned along the way they fly. A laser is a "ray": the game lays its model along its path and stretches it,
// the length growing by speed / 11.25 each frame up to the kind's limit (decomp it/kinds/inlines.h
// Item_UpdateRayAnimation), so it's drawn that long for how many frames it has been out.
// Kinds with no picture yet are left to the older hand-drawn looks in lib/replayDraw.ts.
import type { WatchItem } from "./replayWatch";

export type ItemPicture = {
  name: string;
  /** Points along the way the item flies. */
  turn?: boolean;
  /** [x, y, w, h] in the sheet. */
  at: [number, number, number, number];
  /** The picture's corner from the item's position, in sheet pixels (y down). */
  from: [number, number];
  /** Everything in it is light added to what's behind. */
  light: boolean;
  ray?: { limit: number; divisor: number };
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

/**
 * Draws item `it` from its disc picture at (x, y) on the canvas, `s` pixels a game unit. False when there's no
 * picture for its kind (or the pictures aren't here yet): the caller draws it its old way.
 */
export function drawDiscItem(ctx: CanvasRenderingContext2D, items: WatchItem[][], frame: number, it: WatchItem, x: number, y: number, s: number): boolean {
  const got = itemPictures();
  const pic = got?.file.items[it.type];
  if (!got?.img || !pic) return false;
  const k = s / got.file.unit; // canvas pixels a sheet pixel
  const speed = Math.hypot(it.vx, it.vy);
  const along = pic.ray ? rayScale(itemAge(items, frame, it), speed, pic.ray) : 1;
  ctx.save();
  ctx.translate(x, y);
  // The picture's across is the way it points; the canvas's y runs down.
  if (pic.turn && speed > 0.01) ctx.rotate(Math.atan2(-it.vy, it.vx));
  ctx.scale(k * along, k);
  if (pic.light) ctx.globalCompositeOperation = "lighter";
  const [sx, sy, w, h] = pic.at;
  ctx.drawImage(got.img, sx, sy, w, h, pic.from[0], pic.from[1], w, h);
  ctx.restore();
  return true;
}
