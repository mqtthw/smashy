// How the Arcade draws a stage (round 1034, Matthew: outlines "more distinct to be accurate to the game"): the real shape
// from the stage's collision (stageShapes.data.ts, read from the game by tools/melee-disc/build-kill.mjs, at the stage's
// own scale), shared by Does it kill?, DI Survival and their cards. The body filled with a crisp edge, its standing
// surface brighter, the platforms you can drop through as solid lines, and a small mark at each ledge you can grab.
import { drawLiveStage , type LiveExtra } from "./liveStage";
import { STAGE_ART } from "./stageArt.data";
import type { StageShape } from "./stageShapes.data";
import { RANDALL, STADIUM_LINES } from "./stagePlain.data";
import { drawWhole, imageStore, type Decoded } from "./decodedImage";
import { missed } from "./drawMisses";

export type StageInk = { fill: string; edge: string; top: string; ledge: string };
export const STAGE_INK: StageInk = { fill: "rgba(190,200,255,0.18)", edge: "rgba(190,200,255,0.7)", top: "rgba(220,228,255,0.95)", ledge: "#ffd447" };

/**
 * Draws `shape` with `sx` / `sy` turning game units into canvas units, and `w(px)` a line width of `px` screen pixels
 * in the canvas's current transform.
 */
export function drawStage(ctx: CanvasRenderingContext2D, shape: StageShape, sx: (x: number) => number, sy: (y: number) => number, w: (px: number) => number, ink: StageInk = STAGE_INK, moving: [number, number][][] = [], floor = true) {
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
  const low = shape.ledges.length ? Math.min(...shape.ledges.map(([, y]) => y)) : 0;
  const [left, right] = shape.ledges.length >= 2 ? [Math.min(...shape.ledges.map(([x]) => x)), Math.max(...shape.ledges.map(([x]) => x))] : [-Infinity, Infinity];
  ctx.strokeStyle = ink.top;
  ctx.lineWidth = w(3);
  ctx.beginPath();
  const n = shape.body.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [shape.body[i], shape.body[(i + 1) % n]];
    const onTop = (p: [number, number]) => p[1] >= low - 1 && p[0] >= left - 0.5 && p[0] <= right + 0.5;
    // `floor` off (round 1151: Pokémon Stadium in another form): only the two ends by the ledges; the form draws the rest.
    if (onTop(a) && onTop(b) && (floor || Math.max(Math.abs(a[0]), Math.abs(b[0])) > 70.5)) {
      ctx.moveTo(sx(a[0]), sy(a[1]));
      ctx.lineTo(sx(b[0]), sy(b[1]));
    }
  }
  ctx.stroke();
  // The platforms.
  ctx.lineWidth = w(3);
  for (const p of [...shape.platforms, ...moving]) {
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

// ---------- Plain or detailed (round 1150) ----------
// Matthew: "By default lets have a minimalist version of every stage with the option to enable the details, so that
// everything can be available for low performance devices". A stage's picture is about 2000 x 1400 pixels (11 MB
// unpacked, more with its moving pieces and the live stage's files); the plain look above is a few lines. So the
// plain look is what's drawn unless this browser has switched "Stage details" on (kept in localStorage; the switch is
// components/arcade/DetailSwitch.tsx). Off, the pictures aren't downloaded at all.
export const STAGE_DETAIL_KEY = "smashy.stageDetail";
let detail: boolean | undefined;
/** Whether stages are drawn as the game draws them (this browser switched the details on). */
export function stageDetail(): boolean {
  if (typeof window === "undefined") return false;
  if (detail === undefined) {
    try {
      detail = window.localStorage.getItem(STAGE_DETAIL_KEY) === "1";
    } catch {
      detail = false;
    }
  }
  return detail;
}
/** Sets it for this page (the switch saves it), and has everything that draws a stage draw again. */
export function setStageDetail(on: boolean): void {
  if (detail === on) return;
  detail = on;
  artListeners.forEach((f) => f());
}

/**
 * The platforms the stage moves itself, which its shape leaves out, as lines for the plain look (round 1150): Fountain
 * of Dreams' three. From the disc (GrIz.dat's collision: each is one line 14.25 units either side of its joint, 1.125
 * above it, the stage's 0.75 scale applied) and where fighters stand on them in a replay (the side ones centred 35.25
 * out, the top one fixed at 42.75). `heights`: the side platforms' own heights from a replay (before the stage's
 * scale), else where a match starts. A side platform sunk into the stage isn't drawn.
 */
export function movingPlatforms(key: string | null | undefined, heights?: Record<string, number>, frame?: number): [number, number][][] {
  if (key === "yoshis" && frame !== undefined) return [randallAt(frame)];
  if (key !== "fountain") return [];
  const out: [number, number][][] = [[[-14.25, 42.75], [14.25, 42.75]]];
  for (const [name, x] of [["fodLeft", -35.25], ["fodRight", 35.25]] as const) {
    const y = (heights?.[name] ?? MOVER_START[name]) * 0.75 + 1.125;
    if (y > 3) out.push([[x - 14.25, y], [x + 14.25, y]]);
  }
  return out;
}

/**
 * How many frames the cloud's ride runs behind the stage's frame count: one ahead. Fitted on a Lunar replay (round
 * 1151): over 181 frames of a fighter standing on the cloud, this puts the line within 0.12 units of their feet on
 * every one (a frame either way is 0.35 off on the cloud's climb).
 */
const RANDALL_START = -1;
/**
 * Where Yoshi's Story's cloud is standing-wise on stage frame `frame` (0 when the stage loads, 123 before "GO!"), as a
 * line (round 1151): it rides a fixed path round the stage every 1,200 frames (lib/stagePlain.data.ts, from the disc).
 */
export function randallAt(frame: number): [number, number][] {
  const { loop, step, path, line } = RANDALL;
  const n = path.length / 2;
  const f = ((((frame - RANDALL_START) % loop) + loop) % loop) / step;
  const i = Math.floor(f) % n;
  const j = (i + 1) % n;
  const t = f - Math.floor(f);
  const x = path[i * 2] + (path[j * 2] - path[i * 2]) * t;
  const y = path[i * 2 + 1] + (path[j * 2 + 1] - path[i * 2 + 1]) * t + line[2];
  return [[x + line[0], y], [x + line[1], y]];
}

/**
 * Pokémon Stadium in the plain look while a replay plays (round 1151): the forms on this frame (lib/stadiumForms.ts:
 * each squashed by `sy` and lifted by `ty`, as the game does while one sinks and the next rises) as lines from their
 * own collision, in place of the shape's two everyday platforms. `floor`: whether the everyday flat floor is up (only
 * the normal form, or none, is showing).
 */
export function stadiumPlain(shape: StageShape, forms: { key: string; sy: number; ty: number }[]): { shape: StageShape; lines: [number, number][][]; floor: boolean } {
  const lines: [number, number][][] = [];
  for (const e of forms) for (const [x1, y1, x2, y2] of STADIUM_LINES[e.key] ?? []) lines.push([[x1, y1 * e.sy + e.ty], [x2, y2 * e.sy + e.ty]]);
  return { shape: { ...shape, platforms: [] }, lines, floor: forms.every((e) => e.key === "stadiumNormal") };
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
export function stageArtImage(key: string | null | undefined, always = false): Decoded | null {
  const art = key ? STAGE_ART[key] : undefined;
  if (!art || !(always || stageDetail())) return null; // the plain look: nothing is downloaded (round 1150)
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
export function drawStageArt(ctx: CanvasRenderingContext2D, key: string | null | undefined, sx: (x: number) => number, sy: (y: number) => number, heights?: Record<string, number>, frame?: number, extras?: LiveExtra[], screen?: number | null, always = false): boolean {
  const art = key ? STAGE_ART[key] : undefined;
  if (!art || !(always || stageDetail())) return false; // `always`: the pictures made for link previews (CardShots)
  const img = stageArtImage(key, always);
  if (!img) {
    missed(); // the stage's picture is on its way
    return false;
  }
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
  if (frame === undefined || !drawLiveStage(ctx, key, sx, sy, frame, extras, screen ?? null)) {
    // Pokémon Stadium's form as a still (round 1124): the picture of the form most shown on this frame (the new one once
    // it's past half its height), the stadium's own until that has loaded.
    const shown = extras?.length ? ([...extras].reverse().find((e) => e.sy >= 0.5) ?? extras[0]) : null;
    const url = shown ? art.forms?.[shown.key] : undefined;
    const form = url ? artImage(url) : null;
    drawWhole(ctx, form ?? img, sx(art.left), top, sx(art.right) - sx(art.left), bottom - top);
  }
  // Moving pieces (round 1051: Fountain's side platforms) at their heights: the replay's, else where a match starts.
  for (const [name, m] of Object.entries(art.movers ?? {})) {
    const piece = artImage(m.url);
    if (!piece) continue;
    // The replay's height is the platform joint's own, under the stage's scale joint (round 1119: Fountain's 0.75; a
    // fighter on the right platform at height 28 stands at 22.1 = 0.75 x 28 + 1.1, its top's own height scaled).
    const dy = (heights?.[name] ?? MOVER_START[name] ?? 0) * (art.scale ?? 1);
    drawWhole(ctx, piece, sx(m.left), sy(m.top + dy), sx(m.right) - sx(m.left), sy(m.bottom) - sy(m.top));
  }
  ctx.restore();
  return true;
}
