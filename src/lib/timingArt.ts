// What the power shield trainer and Wobble draw (round 1664, Matthew: "The art and characters needs to be accurate to
// melee"): the fighters' own animations, the shield bubble, the flash of a power shield, the Blaster's flash, the
// lasers and Final Destination, all from his disc (tools/melee-disc/build-timing.mjs and build-replay-effects.mjs
// --timing write public/outlines/melee/timing/). Where the files aren't (the open-source copy), the figures are left
// out and the shield is a plain ring; the games still play.
import { missed } from "./drawMisses";
import { gameFile, hasGameFile } from "./gameFiles";
import { fighterDetail, loadOutlines, paintFigure, type Outlines } from "./outlines";
import { colourAt, lightAt } from "./replayColour";
import { effectsFor } from "./replayEffects";
import { drawDiscItem, itemPictures } from "./replayItems";
import type { WatchItem } from "./replayWatch";
import { drawStage, drawStageArt } from "./stageDraw";
import { STAGE_SHAPES } from "./stageShapes.data";

export type TimingHit = { frame: number; boxes: [number, number, number][]; move: { damage: number; angle: number; growth: number; base: number; element: number } };
export type TimingFigure = Outlines & {
  /** Wobble's three: a picture laid out as their first sheet at half its size, grey by how near the camera each spot is. */
  depth?: string;
  timing?: {
    /** How far the animation moves the fighter forward by each frame. */
    travel?: Record<string, number[]>;
    hits?: Record<string, TimingHit>;
    /** How near the camera most of them is, each frame (smaller is nearer): Wobble's three. */
    near?: Record<string, number[]>;
    /** What a move's own script starts: [frame, effect number, x, y], or [frame, -color animation] (round 1666). */
    marks?: Record<string, number[][]>;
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

/** Has these fighters' files here (null for one that isn't), and the stronger hits' sparks and the lasers they need: asked for now, so the first hit has them. */
export function loadFigures(who: readonly TimingWho[]) {
  if (hasGameFile("timing/effects.json")) {
    effectsFor("hits");
    itemPictures();
    if (who.includes("captain-falcon")) effectsFor("captain-falcon"); // the Falcon Punch's fire
  }
  return Promise.all(who.map((w) => loadOutlines(w, "timing").then((o) => {
    figures[w] = o as TimingFigure | null;
    depthOf(w);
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

/** What's in the sheet, by the name build-replay-effects.mjs gives it. */
export type TimingEffect =
  | "rise" | "shield" | "block" | "reflect" // the bubble: coming up, up, hit, and reflecting
  | "riseGlow" | "burst" // the light that comes with it, and with a reflected shot
  | "muzzle" | "dustShot" | "dustSmash" | "dustPunch" | "dustFalcon" | "dustPower"
  | "sparkBlock" | "sparkPower" | "hit" | "glint";
/** The ones the game adds as light. */
const LIGHT = new Set<TimingEffect>(["riseGlow", "burst", "muzzle", "sparkBlock", "sparkPower", "hit", "glint"]);

/** Draws one of them with its middle at (0, 0), `s` canvas pixels to its unit; false while there's no picture. */
function effect(ctx: CanvasRenderingContext2D, name: TimingEffect, frame: number, s: number): boolean {
  if (fx === "loading" || (typeof fx === "object" && !fx.img)) missed();
  if (typeof fx !== "object" || !fx.img) return false;
  const e = fx.file.states[name];
  const at = e?.frames[frame];
  if (!at || at[2] <= 1) return true;
  const [x, y, w, h, dx, dy] = at;
  const k = s / e.unit;
  ctx.drawImage(fx.img, x, y, w, h, e.box[0] * s + dx * k, -e.box[3] * s + dy * k, w * k, h * k);
  return true;
}

/** Draws only what's above the floor: the stage hides the rest of a light in the game. */
export function aboveFloor(ctx: CanvasRenderingContext2D, floor: number, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(-1e4, -1e4, 2e4, 1e4 + floor);
  ctx.clip();
  draw();
  ctx.restore();
}

/** One of them round (x, y) on the canvas, `age` frames in; past its last frame there's nothing. */
export function drawEffect(ctx: CanvasRenderingContext2D, name: TimingEffect, age: number, x: number, y: number, s: number, facing: 1 | -1 = 1, angle = 0): void {
  if (age < 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  if (angle) ctx.rotate(-angle);
  if (LIGHT.has(name)) ctx.globalCompositeOperation = "lighter";
  effect(ctx, name, Math.floor(age), s);
  ctx.restore();
}

/** An ordinary hit's spark: the game draws it at 0.04 x its damage + 0.3 (ft/ftcoll.c). */
export function drawHit(ctx: CanvasRenderingContext2D, age: number, x: number, y: number, s: number, damage: number): void {
  drawEffect(ctx, "hit", age, x, y, s * (0.04 * damage + 0.3));
}

/** The numbers a move's script calls its effects by (ef/efasync.c). The screen shakes too (1299): not drawn. */
const BY_NUMBER: Record<number, TimingEffect> = { 1011: "glint", 1015: "dustShot", 1017: "dustPunch", 1021: "dustSmash", 1023: "dustFalcon", 1094: "sparkPower" };
/** The effects a move's own script has started by its frame `at`, for a fighter whose feet were at (x, y) as each began. */
export function drawMarks(ctx: CanvasRenderingContext2D, who: TimingWho, state: string, at: number, x: number, y: number, s: number): void {
  for (const [frame, id, dx, dy] of figures[who]?.timing?.marks?.[state] ?? []) if (id > 0 && BY_NUMBER[id]) drawEffect(ctx, BY_NUMBER[id], at - frame, x + dx * s, y - dy * s, s);
}
type Rgba = readonly [number, number, number, number];
/**
 * The color a move's own script lays over them at its frame `at`, and the colored light it shines on them. In the running
 * game it began a frame after the script asked for it (the Falcon Punch's flashes; round 1666).
 */
export function markColor(who: TimingWho, state: string, at: number): { tint: Rgba | null; light: Rgba | null } | null {
  const on = figures[who]?.timing?.marks?.[state]?.findLast(([frame, id]) => id < 0 && Math.max(1, frame) < at);
  if (!on) return null;
  const age = at - Math.max(1, on[0]) - 1;
  return { tint: colourAt(-on[1], age), light: lightAt(-on[1], age) };
}

/**
 * How big a full press's shield is, in units, by its health (ftCo_Guard.c: 0.15 + 0.85 x half its health's share of 60, of
 * the fighter's shield size; the bubble's own model is 0.98 of a unit across its middle and takes the fighter's scale
 * too). Marth: 11.75, 1.15.
 */
export const shieldSize = (size: number, scale: number, health = 60) => (0.85 * 0.5 * (health / 60) + 0.15) * size * scale;
export const marthShield = (health = 60) => shieldSize(11.75, 1.15, health);
export const MARTH_SHIELD = marthShield();
export const BUBBLE = 0.98;

/** The bubble round (x, y): coming up, up (its 10-frame shimmer), reflecting a shot or rippling from a block; `frame` counts from 0. */
export function drawBubble(ctx: CanvasRenderingContext2D, look: "rise" | "shield" | "block" | "reflect", x: number, y: number, size: number, s: number, frame: number): void {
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

/** How much of a colored light reaches them: it comes from one side, and this is about its mean over the body in the running game. */
const LIT = 0.5;
/**
 * A fighter with their feet at (x, y), facing `dir`. Painted, they stand as in the game, with a thin dark edge; on Plain
 * they're filled in `color` like the other trainers' outlines. `tint`: a color animation's color (lib/replayColour.ts).
 */
export function drawFighter(ctx: CanvasRenderingContext2D, who: TimingWho, state: string, frame: number, x: number, y: number, dir: 1 | -1, s: number, color: string, tint: Rgba | null = null, light: Rgba | null = null): void {
  const o = figures[who];
  const n = o?.states[state]?.length;
  if (!o || !n) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const lit = light && ([light[0], light[1], light[2], light[3] * LIT] as const);
  paintFigure(ctx, o, `timing/${who}`, state, Math.max(1, Math.min(n, Math.floor(frame))), s / o.unit, fighterDetail() ? "#ffffff" : color, color, tint, null, lit);
  ctx.restore();
}

export type Posed = { who: TimingWho; state: string; frame: number; x: number; y: number; dir: 1 | -1; color: string; tint?: readonly [number, number, number, number] | null };
const depths = new Map<string, HTMLImageElement | null>();
/** A fighter's depth picture; null while it isn't here. */
function depthOf(who: TimingWho): HTMLImageElement | null {
  const o = figures[who];
  if (!o?.depth || !o.base) return null;
  const url = o.base + o.depth;
  const had = depths.get(url);
  if (had !== undefined) return had;
  depths.set(url, null);
  const img = new Image();
  img.onload = () => depths.set(url, img);
  img.src = url;
  return null;
}
const layers: CanvasRenderingContext2D[] = [];
const layer = (n: number, w: number, h: number) => {
  layers[n] ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const c = layers[n].canvas;
  if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
  layers[n].setTransform(1, 0, 0, 1, 0, 0);
  layers[n].clearRect(0, 0, w, h);
  return layers[n];
};
/** Round the first one: units behind and ahead of them, over the floor and under it. */
const ROOM = { back: 22, ahead: 32, over: 20, under: 3 };

/**
 * Fighters standing inside each other, as the game's own depth sorts them: pixel by pixel, whichever part is nearer the
 * camera shows (round 1666). In the plain look, or until the depth pictures are here, whoever is nearer on the whole goes
 * in front.
 */
export function drawTogether(ctx: CanvasRenderingContext2D, all: readonly Posed[], s: number): void {
  const pics = all.map((p) => {
    const o = figures[p.who];
    const list = o?.sprites?.frames[p.state];
    const at = list?.length ? list[Math.max(0, Math.min(list.length, Math.floor(p.frame)) - 1)] : null;
    const img = depthOf(p.who);
    return at && img ? { at, img } : null;
  });
  if (!fighterDetail() || pics.some((p) => !p)) {
    const near = (p: Posed) => onFrame(figures[p.who]?.timing?.near?.[p.state], p.frame) ?? 0;
    for (const p of [...all].sort((a, b) => near(b) - near(a))) drawFighter(ctx, p.who, p.state, p.frame, p.x, p.y, p.dir, s, p.color, p.tint);
    return;
  }
  const px = figures[all[0].who]!.sprites!.cells;
  const [w, h] = [(ROOM.back + ROOM.ahead) * px, (ROOM.over + ROOM.under) * px];
  const [x0, y0] = [all[0].x - ROOM.back * s, all[0].y - ROOM.over * s];
  const data = all.map((p, i) => {
    const [x, y] = [((p.x - x0) / s) * px, ((p.y - y0) / s) * px];
    const c = layer(0, w, h);
    drawFighter(c, p.who, p.state, p.frame, x, y, p.dir, px, p.color, p.tint);
    const color = c.getImageData(0, 0, w, h).data;
    const d = layer(1, w, h);
    d.imageSmoothingEnabled = false;
    d.translate(x, y);
    d.scale(p.dir, 1);
    const [, sx, sy, sw, sh, left, top] = pics[i]!.at as number[];
    d.drawImage(pics[i]!.img, sx / 2, sy / 2, sw / 2, sh / 2, left, top, sw, sh); // (at half the size)
    return { color, depth: d.getImageData(0, 0, w, h).data };
  });
  const c = layer(0, w, h);
  const out = c.createImageData(w, h);
  const o = out.data;
  for (let i = 0; i < o.length; i += 4) {
    // Nearest first, each showing through what the ones before it leave.
    let left = 1;
    let done = 0;
    for (let n = 0; n < data.length && left > 0.01; n++) {
      let best = -1;
      let near = 999;
      for (let k = 0; k < data.length; k++) {
        if (done & (1 << k) || !data[k].color[i + 3]) continue;
        const z = data[k].depth[i + 3] ? data[k].depth[i] : 255;
        if (z < near) [best, near] = [k, z];
      }
      if (best < 0) break;
      done |= 1 << best;
      const from = data[best].color;
      const a = (left * from[i + 3]) / 255;
      o[i] += from[i] * a;
      o[i + 1] += from[i + 1] * a;
      o[i + 2] += from[i + 2] * a;
      left -= a;
    }
    const a = 1 - left;
    if (a > 0) {
      o[i] /= a;
      o[i + 1] /= a;
      o[i + 2] /= a;
      o[i + 3] = a * 255;
    }
  }
  c.putImageData(out, 0, 0);
  ctx.drawImage(c.canvas, x0, y0, (w * s) / px, (h * s) / px);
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
