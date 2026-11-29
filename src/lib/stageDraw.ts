// How the Arcade draws a stage (round 1034, Matthew: outlines "more distinct to be accurate to the game"): the real shape
// from the stage's collision (stageShapes.data.ts, read from the game by tools/melee-disc/build-kill.mjs, at the stage's
// own scale), shared by Does it kill?, DI Survival and their cards. The body filled with a crisp edge, its standing
// surface brighter, the platforms you can drop through as solid lines, and a small mark at each ledge you can grab.
import { drawLiveStage } from "./liveStage";
import { STAGE_ART } from "./stageArt.data";
import type { StageShape } from "./stageShapes.data";
import { drawWhole, imageStore, type Decoded } from "./decodedImage";

export type StageInk = { fill: string; edge: string; top: string; ledge: string };
export const STAGE_INK: StageInk = { fill: "rgba(190,200,255,0.18)", edge: "rgba(190,200,255,0.7)", top: "rgba(220,228,255,0.95)", ledge: "#ffd447" };

/**
 * Draws `shape` with `sx` / `sy` turning game units into canvas units, and `w(px)` a line width of `px` screen pixels
 * in the canvas's current transform.
 */
export function drawStage(ctx: CanvasRenderingContext2D, shape: StageShape, sx: (x: number) => number, sy: (y: number) => number, w: (px: number) => number, ink: StageInk = STAGE_INK) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // The body.
  ctx.beginPath();
  shape.body.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
  ctx.closePath();
  ctx.fillStyle = ink.fill;
  ctx.fill();
  ctx.strokeStyle = ink.edge;
  ctx.lineWidth = w(1.5);
  ctx.stroke();
  // The standing surface: the body's edges between the two ledges, along the top.
  // (No more than a unit below the lower ledge: Yoshi's Story slopes down to its ledges, Fountain's ledges sit a little
  // above its middle, and the side walls start further down.)
  const floor = shape.ledges.length ? Math.min(...shape.ledges.map(([, y]) => y)) : 0;
  const [left, right] = shape.ledges.length >= 2 ? [Math.min(...shape.ledges.map(([x]) => x)), Math.max(...shape.ledges.map(([x]) => x))] : [-Infinity, Infinity];
  ctx.strokeStyle = ink.top;
  ctx.lineWidth = w(3);
  ctx.beginPath();
  const n = shape.body.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [shape.body[i], shape.body[(i + 1) % n]];
    const onTop = (p: [number, number]) => p[1] >= floor - 1 && p[0] >= left - 0.5 && p[0] <= right + 0.5;
    if (onTop(a) && onTop(b)) {
      ctx.moveTo(sx(a[0]), sy(a[1]));
      ctx.lineTo(sx(b[0]), sy(b[1]));
    }
  }
  ctx.stroke();
  // The platforms.
  ctx.lineWidth = w(3);
  for (const p of shape.platforms) {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
    ctx.stroke();
  }
  // The ledges.
  ctx.fillStyle = ink.ledge;
  for (const [x, y] of shape.ledges) {
    ctx.beginPath();
    ctx.arc(sx(x), sy(y), w(2.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- The stages as the game draws them (round 1044) ----------

/** Where the moving pieces stand when a match starts (Fountain's side platforms: left 20, right 28 units up). */
const MOVER_START: Record<string, number> = { fodLeft: 20, fodRight: 28 };
const artListeners = new Set<() => void>();
// Unpacked before they're drawn (round 1060, lib/decodedImage.ts), so a stage's first frame doesn't stand the game still.
const artImages = imageStore({ onReady: () => artListeners.forEach((f) => f()) });

/** A picture by its address, loading it the first time; null until it's unpacked (or when it can't be loaded). */
function artImage(url: string): Decoded | null {
  return artImages.get(url);
}

/** A stage's picture (lib/stageArt.data.ts) and its moving pieces, loading them the first time; null until loaded. */
export function stageArtImage(key: string | null | undefined): Decoded | null {
  const art = key ? STAGE_ART[key] : undefined;
  if (!art) return null;
  for (const m of Object.values(art.movers ?? {})) artImage(m.url);
  return artImage(art.url);
}

/** Calls `f` whenever a stage picture finishes loading (to draw again); returns how to stop. */
export function onStageArt(f: () => void): () => void {
  artListeners.add(f);
  return () => artListeners.delete(f);
}

/**
 * Draws stage `key` as the game draws it (its own models, textures and background, rendered from Matthew's disc by
 * tools/melee-disc/build-stages.mjs) with `sx` / `sy` turning game units into canvas units, and its sky colours past
 * the picture's edges. False when there's no picture (yet): draw the outline (drawStage) instead.
 */
export function drawStageArt(ctx: CanvasRenderingContext2D, key: string | null | undefined, sx: (x: number) => number, sy: (y: number) => number, heights?: Record<string, number>, frame?: number): boolean {
  const img = stageArtImage(key);
  const art = key ? STAGE_ART[key] : undefined;
  if (!img || !art) return false;
  ctx.save();
  const top = sy(art.top);
  const bottom = sy(art.bottom);
  const sky = ctx.createLinearGradient(0, top, 0, bottom);
  sky.addColorStop(0, art.sky[0]);
  sky.addColorStop(1, art.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
  ctx.imageSmoothingQuality = "high";
  // Drawn live where the switch is on and its files have come (round 1060, lib/liveStage.ts: the parts that move,
  // moving), else the picture.
  if (frame === undefined || !drawLiveStage(ctx, key, sx, sy, frame)) drawWhole(ctx, img, sx(art.left), top, sx(art.right) - sx(art.left), bottom - top);
  // Moving pieces (round 1051: Fountain's side platforms) at their heights: the replay's, else where a match starts.
  for (const [name, m] of Object.entries(art.movers ?? {})) {
    const piece = artImage(m.url);
    if (!piece) continue;
    const dy = heights?.[name] ?? MOVER_START[name] ?? 0;
    drawWhole(ctx, piece, sx(m.left), sy(m.top + dy), sx(m.right) - sx(m.left), sy(m.bottom) - sy(m.top));
  }
  ctx.restore();
  return true;
}
