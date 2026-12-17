// The respawn platform in the replay player (round 1195, Matthew: "we also need a visual for the respawn platform"),
// painted from the disc by tools/melee-disc/build-replay-platform.mjs into public/outlines/melee/replay/platform/ (kept
// out of the public copy, where the plain one is drawn instead). The game hangs it under a fighter for as long as they
// are in Rebirth and RebirthWait (ft/ft_0D4D.c): at their position, sized by their own respawn_platform_scale, its
// animation playing from the moment it appears. Ice Climbers' Nana has none (she isn't the main fighter).
import { fighterDetail } from "./outlines";
import { missed } from "./drawMisses";

type PlatformFile = { v: number; unit: number; sheet: string; w: number; h: number; frames: number; box: [number, number, number, number]; scale: number[] };
let file: PlatformFile | null = null;
let img: HTMLImageElement | null = null;
let state: "idle" | "loading" | "ready" | "failed" = "idle";
const listeners = new Set<() => void>();
/** Call `f` when the platform's picture arrives (to draw again). */
export function onReplayPlatform(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function load(): void {
  if (state !== "idle" || typeof window === "undefined") return;
  state = "loading";
  fetch("/outlines/melee/replay/platform/platform.json")
    .then((r) => (r.ok ? (r.json() as Promise<PlatformFile>) : Promise.reject(new Error("platform"))))
    .then((f) => {
      file = f;
      const im = new Image();
      im.onload = () => {
        img = im;
        state = "ready";
        listeners.forEach((g) => g());
      };
      im.onerror = () => (state = "failed");
      im.src = f.sheet;
    })
    .catch(() => (state = "failed"));
}

/** How many frames the fighter has been on the platform at `frame` (Rebirth, RebirthWait: action states 12 and 13). */
export function platformAge(states: ArrayLike<number>, present: ArrayLike<number>, frame: number): number {
  let i = frame;
  while (i > 0 && present[i - 1] && (states[i - 1] === 12 || states[i - 1] === 13)) i--;
  return frame - i;
}

/**
 * Draws the platform under a fighter standing at (x, y) on the canvas, `s` pixels a game unit, `age` frames after it
 * appeared, for internal character `kind`. Painted from the game when the details are on and the picture is here,
 * else a plain one.
 */
export function drawRespawnPlatform(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, age: number, kind: number): void {
  if (fighterDetail()) load();
  if (fighterDetail() && file && img) {
    const k = file.scale[kind] ?? 1;
    const [left, right, bottom, top] = file.box;
    const f = Math.max(0, Math.floor(age)) % file.frames;
    ctx.drawImage(img, f * file.w, 0, file.w, file.h, x + left * k * s, y - top * k * s, (right - left) * k * s, (top - bottom) * k * s);
    return;
  }
  if (fighterDetail() && state === "loading") missed();
  drawPlainPlatform(ctx, x, y, s);
}

/** The plain platform (the public copy, the plain look, or while the picture loads): a light disc under the feet. */
function drawPlainPlatform(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * s);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.6, "rgba(200,225,255,0.55)");
  g.addColorStop(1, "rgba(160,190,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.6 * s, 9 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,170,255,0.95)";
  ctx.lineWidth = Math.max(1, 0.4 * s);
  ctx.beginPath();
  ctx.ellipse(x, y + 0.6 * s, 7 * s, 1.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
}
