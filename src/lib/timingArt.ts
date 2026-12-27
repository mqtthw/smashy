// What the power shield trainer and Wobble draw (round 1664, Matthew: "The art and characters needs to be accurate to
// melee"): the fighters' own animations, the shield bubble, the flash of a power shield, the Blaster's flash, the
// lasers and Final Destination, all from his disc (tools/melee-disc/build-timing.mjs and build-replay-effects.mjs
// --timing write public/outlines/melee/timing/). Where the files aren't (the open-source copy), the figures are left
// out and the shield is a plain ring; the games still play.
import { missed } from "./drawMisses";
import { gameFile, hasGameFile } from "./gameFiles";
import { fighterDetail, loadOutlines, paintFigure, type Outlines } from "./outlines";
import { effectsFor } from "./replayEffects";
import { drawDiscItem, itemPictures } from "./replayItems";
import type { WatchItem } from "./replayWatch";
import { drawStage, drawStageArt } from "./stageDraw";
import { STAGE_SHAPES } from "./stageShapes.data";

export type TimingHit = { frame: number; boxes: [number, number, number][]; move: { damage: number; angle: number; growth: number; base: number; element: number } };
export type TimingFigure = Outlines & {
  timing?: {
    /** How far the animation moves the fighter forward by each frame. */
    travel?: Record<string, number[]>;
    hits?: Record<string, TimingHit>;
    /** Where the Blaster's shot leaves: x, y and the barrel's angle, each frame. */
    muzzle?: Record<string, [number, number, number][]>;
    /** Where a holder's hand is, and a shield's middle. */
    grip?: Record<string, [number, number][]>;
    /** Where a held fighter is held. */
    body?: Record<string, [number, number][]>;
  };
};
export type TimingWho = "fox" | "fox-held" | "falco" | "marth" | "popo" | "nana" | "captain-falcon" | "ganondorf" | "bowser" | "donkey-kong";
export const figures: Partial<Record<TimingWho, TimingFigure | null>> = {};

/** Has these fighters' files here (null for one that isn't), and the hit sparks and lasers they need: asked for now, so the first hit has them. */
export function loadFigures(who: readonly TimingWho[]) {
  if (hasGameFile("timing/effects.json")) {
    effectsFor("hits");
    itemPictures();
    if (who.includes("captain-falcon")) effectsFor("captain-falcon"); // the Falcon Punch's fire
  }
  return Promise.all(who.map((w) => loadOutlines(w, "timing").then((o) => {
    figures[w] = o as TimingFigure | null;
  })));
}

type Fx = { sprites: { sheets: string[] }; states: Record<string, { unit: number; box: [number, number, number, number]; frames: [number, number, number, number, number, number][] }> };
let fx: { file: Fx; img: HTMLImageElement | null } | "loading" | "none" | undefined;
export function loadTimingEffects(): void {
  if (fx !== undefined || typeof window === "undefined") return;
  if (!hasGameFile("timing/effects.json")) {
    fx = "none";
    return;
  }
  fx = "loading";
  const url = gameFile("timing/effects.json");
  fetch(url)
    .then((r) => (r.ok ? (r.json() as Promise<Fx>) : Promise.reject(new Error("effects"))))
    .then((file) => {
      const got = { file, img: null as HTMLImageElement | null };
      fx = got;
      const img = new Image();
      img.onload = () => (got.img = img);
      img.onerror = () => (fx = "none");
      img.src = url.slice(0, url.lastIndexOf("/") + 1) + file.sprites.sheets[0];
    })
    .catch(() => (fx = "none"));
}

/** Draws one of them with its middle at (0, 0), `s` canvas pixels to its unit; false while there's no picture. */
function effect(ctx: CanvasRenderingContext2D, name: "shield" | "block" | "reflect" | "muzzle", frame: number, s: number): boolean {
  if (fx === "loading" || (typeof fx === "object" && !fx.img)) missed();
  if (typeof fx !== "object" || !fx.img) return false;
  const e = fx.file.states[name];
  const at = e.frames[frame];
  if (!at) return true;
  const [x, y, w, h, dx, dy] = at;
  const k = s / e.unit;
  ctx.drawImage(fx.img, x, y, w, h, e.box[0] * s + dx * k, -e.box[3] * s + dy * k, w * k, h * k);
  return true;
}

/**
 * How big a full press's shield is, in units (ftCo_Guard.c: with all 60 of its health, 0.575 of the fighter's shield
 * size; the bubble's own model is 0.98 of a unit across its middle and takes the fighter's scale too). Marth: 11.75, 1.15.
 */
export const shieldSize = (size: number, scale: number) => (0.85 * 0.5 + 0.15) * size * scale;
export const MARTH_SHIELD = shieldSize(11.75, 1.15);
export const BUBBLE = 0.98;

/** The bubble round (x, y): its 10-frame shimmer, a reflected shot's flash or an ordinary block's ripple; `frame` counts from 0. */
export function drawBubble(ctx: CanvasRenderingContext2D, look: "shield" | "block" | "reflect", x: number, y: number, size: number, s: number, frame: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (!effect(ctx, look, Math.max(0, Math.floor(frame)) % 10, size * s)) {
    ctx.beginPath();
    ctx.arc(0, 0, size * s * BUBBLE, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(102,102,255,0.35)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(200,200,255,0.9)";
    ctx.stroke();
  }
  ctx.restore();
}

/** The Blaster's flash at the muzzle, `age` frames after the shot. */
export function drawMuzzle(ctx: CanvasRenderingContext2D, x: number, y: number, facing: 1 | -1, angle: number, s: number, age: number): void {
  if (age < 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  ctx.rotate(-angle);
  ctx.globalCompositeOperation = "lighter";
  effect(ctx, "muzzle", Math.floor(age), s);
  ctx.restore();
}

/** A laser `age` frames out, flying at `vx` units a frame. */
export function drawLaser(ctx: CanvasRenderingContext2D, who: "fox" | "falco", x: number, y: number, vx: number, age: number, s: number): void {
  const it = (k: number): WatchItem => ({ type: who === "fox" ? 54 : 55, x: k * vx, y: 0, vx, vy: 0, charge: 0 });
  const n = Math.min(12, Math.max(0, Math.floor(age)));
  const past = Array.from({ length: n + 1 }, (_, k) => [it(k)]);
  if (drawDiscItem(ctx, past, n, past[n][0], x, y, s)) return;
  ctx.fillStyle = "#ff5a4f";
  ctx.fillRect(vx > 0 ? x - 30 : x, y - 2, 30, 4);
}

/** Final Destination behind everything, a little darker so the fighters stand out. */
export function drawFd(ctx: CanvasRenderingContext2D, w: number, h: number, sx: (x: number) => number, sy: (y: number) => number): void {
  ctx.fillStyle = "#14102e";
  ctx.fillRect(0, 0, w, h);
  if (!drawStageArt(ctx, "fd", sx, sy)) return drawStage(ctx, STAGE_SHAPES.fd, sx, sy, (px) => px);
  ctx.fillStyle = "rgba(10,8,32,0.28)";
  ctx.fillRect(0, 0, w, h);
}

/**
 * A fighter with their feet at (x, y), facing `dir`. Painted, they stand as in the game, with a thin dark edge; on Plain
 * they're filled in `color` like the other trainers' outlines.
 */
export function drawFighter(ctx: CanvasRenderingContext2D, who: TimingWho, state: string, frame: number, x: number, y: number, dir: 1 | -1, s: number, color: string): void {
  const o = figures[who];
  const n = o?.states[state]?.length;
  if (!o || !n) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  paintFigure(ctx, o, `timing/${who}`, state, Math.max(1, Math.min(n, Math.floor(frame))), s / o.unit, fighterDetail() ? "#ffffff" : color);
  ctx.restore();
}

/** Frame `f` (0 is the first) of a loop, as the 1-based frame to draw. */
export const looped = (who: TimingWho, state: string, f: number) => {
  const n = figures[who]?.states[state]?.length ?? 1;
  return (((Math.floor(f) % n) + n) % n) + 1;
};
/** One of a file's per-frame lists at frame `f` (1-based), held at its ends. */
export function onFrame<T>(list: T[] | undefined, f: number): T | undefined {
  return list?.[Math.max(0, Math.min(list.length, Math.floor(f)) - 1)];
}
