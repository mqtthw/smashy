// A move as a looping GIF, made on the server (round 1690): the picture under the Discord bot's /move. The same drawing
// as the page's viewer (lib/frameShapes.ts), painted by hand because the server has no canvas, with the move's frames as
// a strip along the bottom. No files or network here: the route hands it the unpacked pictures.
import { GRAB_COLOR, HIT_COLORS, isGrab, strip, type FrameMove } from "./frameData";
import { frameShapes, inTheAir, PICTURE_BACK, type Capsule, type PictureFile } from "./frameShapes";
import { makeGif } from "./gif";

export type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number }; // RGBA
export const GIF_W = 360;
export const GIF_H = 280;
const STRIP_H = 10;
/** Hundredths of a second a frame stays: a bit under half speed, so a hit can be seen. */
const DELAY = 4;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const BACK = rgb(PICTURE_BACK);
const KINDS = { wait: "#5d6076", gap: "#4a4e68", end: "#3a3e5c", free: "#2c6f5f" };

function blend(px: Uint8Array, i: number, [r, g, b]: number[], a: number) {
  px[i] += (r - px[i]) * a;
  px[i + 1] += (g - px[i + 1]) * a;
  px[i + 2] += (b - px[i + 2]) * a;
}
function rect(px: Uint8Array, x0: number, y0: number, x1: number, y1: number, color: number[], a = 1) {
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(GIF_H, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(GIF_W, Math.round(x1)); x++) blend(px, (y * GIF_W + x) * 4, color, a);
}

/** Part of a sheet at (left, top), `scale` times its size: each pixel mixed from the four it falls between. */
function sprite(px: Uint8Array, sheet: Pixels, s: { x: number; y: number; w: number; h: number; left: number; top: number; scale: number }) {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? -1 : ((s.y + y) * sheet.width + s.x + x) * 4);
  for (let y = Math.max(0, Math.floor(s.top)); y < Math.min(GIF_H, Math.ceil(s.top + s.h * s.scale)); y++) {
    const v = (y + 0.5 - s.top) / s.scale - 0.5;
    const y0 = Math.floor(v);
    for (let x = Math.max(0, Math.floor(s.left)); x < Math.min(GIF_W, Math.ceil(s.left + s.w * s.scale)); x++) {
      const u = (x + 0.5 - s.left) / s.scale - 0.5;
      const x0 = Math.floor(u);
      let [r, g, b, a] = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const j = at(x0 + dx, y0 + dy);
        if (j < 0) continue;
        const w = (dx ? u - x0 : 1 - u + x0) * (dy ? v - y0 : 1 - v + y0) * (sheet.data[j + 3] / 255);
        r += sheet.data[j] * w;
        g += sheet.data[j + 1] * w;
        b += sheet.data[j + 2] * w;
        a += w;
      }
      if (a > 0.004) blend(px, (y * GIF_W + x) * 4, [r / a, g / a, b / a], Math.min(1, a));
    }
  }
}

function capsule(px: Uint8Array, c: Capsule) {
  const color = rgb(c.color);
  const reach = c.r + c.line;
  const [dx, dy] = [c.bx - c.ax, c.by - c.ay];
  const long = dx * dx + dy * dy;
  for (let y = Math.max(0, Math.floor(Math.min(c.ay, c.by) - reach)); y < Math.min(GIF_H, Math.ceil(Math.max(c.ay, c.by) + reach)); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(c.ax, c.bx) - reach)); x < Math.min(GIF_W, Math.ceil(Math.max(c.ax, c.bx) + reach)); x++) {
      const [qx, qy] = [x + 0.5 - c.ax, y + 0.5 - c.ay];
      const along = long ? Math.max(0, Math.min(1, (qx * dx + qy * dy) / long)) : 0;
      const d = Math.hypot(qx - dx * along, qy - dy * along) - c.r; // under 0 inside
      const i = (y * GIF_W + x) * 4;
      const inside = Math.max(0, Math.min(1, 0.5 - d));
      const edge = Math.max(0, Math.min(1, c.line / 2 + 0.5 - Math.abs(d)));
      if (inside) blend(px, i, color, inside * c.fill);
      if (edge) blend(px, i, color, edge);
    }
  }
}

/** Every frame of a move, painted. `sheets` are its picture file's, unpacked, in order. */
export function moveFrames(m: FrameMove, p: PictureFile, sheets: Pixels[]): { data: Uint8Array }[] {
  const grab = isGrab(m);
  const look = { grab, air: inTheAir(m), safe: m.v, hurt: true };
  const runs = strip(m);
  const total = p.frames.length;
  const wide = GIF_W / Math.max(1, runs.reduce((n, r) => n + r.n, 0));
  return p.frames.map((_, n) => {
    const px = new Uint8Array(GIF_W * GIF_H * 4);
    for (let i = 0; i < px.length; i += 4) px.set([...BACK, 255], i);
    const s = frameShapes(p, n + 1, GIF_W, GIF_H - STRIP_H, look);
    if (s.floor !== null) rect(px, 0, s.floor, GIF_W, s.floor + 2, [190, 200, 255], 0.35);
    if (s.sprite) sprite(px, sheets[s.sprite.sheet], s.sprite);
    for (const c of s.capsules) capsule(px, c);
    const top = GIF_H - STRIP_H;
    for (const r of runs) rect(px, (r.from - 1) * wide, top, (r.from - 1 + r.n) * wide, GIF_H, rgb(r.kind === "hit" ? (grab ? GRAB_COLOR : HIT_COLORS[(r.hit ?? 0) % HIT_COLORS.length]) : KINDS[r.kind]));
    const here = ((n + 0.5) / total) * GIF_W;
    rect(px, here - 1.5, top - 2, here + 1.5, GIF_H, [255, 255, 255]);
    return { data: px };
  });
}

/** The GIF, resting on its last frame for a moment before it starts over. */
export function moveGif(m: FrameMove, p: PictureFile, sheets: Pixels[]): Uint8Array<ArrayBuffer> {
  const frames = moveFrames(m, p, sheets);
  const last = frames.at(-1);
  return makeGif(last ? [...frames, ...Array(8).fill(last)] : frames, GIF_W, GIF_H, DELAY);
}
