// Where everything in one frame of a move goes (round 1690): the painted character, the floor, and the hitboxes and
// hurtboxes, in pixels. The browser's viewer draws it on a canvas (components/frames/movePicture.ts), the server into a
// GIF for Discord (lib/frameGif.ts), so both show the same thing.
import { GRAB_COLOR, HIT_COLORS, type FrameMove } from "./frameData";

type Box = number[]; // [box number, hit, x, y, radius, from x, from y], tenths of a game unit
/** One move's picture file (tools/melee-disc/build-frame-pictures.mjs). */
export type PictureFile = {
  cells: number;
  sheets: string[];
  frames: (0 | [sheet: number, x: number, y: number, w: number, h: number, left: number, top: number])[];
  hits: [frame: number, boxes: Box[]][];
  hurt: { r: number[]; at: number[][] };
  view: [left: number, right: number, bottom: number, top: number];
};
export type Look = { grab: boolean; air: boolean; safe?: FrameMove["v"]; hurt: boolean; back?: string };
/** A ball, or two joined by a tube, from a to b. `fill` is how solid its inside is. */
export type Capsule = { ax: number; ay: number; bx: number; by: number; r: number; color: string; fill: number; line: number };
/** Behind a saved picture. */
export const PICTURE_BACK = "#14183a";
export const inTheAir = (m: Pick<FrameMove, "k" | "s" | "w">) => m.s === "air" || m.w === "air" || m.k === "zair" || m.k === "airDodge";

/** One frame (1 is the first), filling a picture `w` by `h`. */
export function frameShapes(p: PictureFile, frame: number, w: number, h: number, look: Look) {
  const [l, r, b, t] = p.view;
  const pad = Math.min(w, h) * 0.05;
  const k = Math.min((w - pad * 2) / Math.max(1, r - l), (h - pad * 2) / Math.max(1, t - b), h / 24);
  const ox = w / 2 - ((l + r) / 2) * k;
  const oy = h / 2 + ((b + t) / 2) * k; // the feet
  const at = p.frames[frame - 1];
  const s = k / p.cells;
  const sprite = at ? { sheet: at[0], x: at[1], y: at[2], w: at[3], h: at[4], left: ox + at[5] * s, top: oy + at[6] * s, scale: s } : null;
  const capsules: Capsule[] = [];
  const add = (x1: number, y1: number, x2: number, y2: number, radius: number, color: string, fill: number, line: number) =>
    capsules.push({ ax: ox + (x1 / 10) * k, ay: oy - (y1 / 10) * k, bx: ox + (x2 / 10) * k, by: oy - (y2 / 10) * k, r: Math.max(1.5, (radius / 10) * k), color, fill, line });
  if (look.hurt) {
    const color = look.safe?.some(([a, z]) => frame >= a && frame <= z) ? "#5ad1ff" : "#ffe45c";
    const ends = p.hurt.at[frame - 1] ?? [];
    for (let i = 0; i * 4 < ends.length; i++) add(ends[i * 4], ends[i * 4 + 1], ends[i * 4 + 2], ends[i * 4 + 3], p.hurt.r[i], color, 0x22 / 255, 1.5);
  }
  // As the game tests them: a ball on the frame a hitbox is made, then a capsule from where it was a frame ago.
  for (const [, hit, x, y, radius, px, py] of p.hits.find(([f]) => f === frame)?.[1] ?? []) add(px ?? x, py ?? y, x, y, radius, look.grab ? GRAB_COLOR : HIT_COLORS[hit % HIT_COLORS.length], 0x66 / 255, 2);
  return { sprite, floor: look.air ? null : oy, capsules };
}
