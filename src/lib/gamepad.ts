// A game controller in the Arcade's trainers (round 1358; GameCube adapters read properly since round 1395, see
// lib/gcController.ts). The trainers get a small `Pad`: the main stick with Melee's deadzone (the d-pad wins when
// pressed), A, any other action button (B, X, Y, Z, L, R), and any button at all. `usePad`
// (components/arcade/usePad.ts) hands them one each screen frame.
import { DEADZONE, deadzone, fromGamepad, layoutFor, lDown, rDown, type GC, type PadReading } from "@/lib/gcController";

export type { PadReading } from "@/lib/gcController";

/** The stick (x right, y up, each -1 to 1, 0 inside the deadzone), and the buttons as the games use them. */
export type Pad = { x: number; y: number; a: boolean; other: boolean; any: boolean };
export const NO_PAD: Pad = { x: 0, y: 0, a: false, other: false, any: false };

/** Melee's own stick deadzone (0.275 of full tilt). */
export const PAD_DEADZONE = DEADZONE;
/** How far the stick must be pushed to count as a direction pressed (a step left or right, a crouch). */
export const PAD_PUSH = 0.5;

/** A GameCube reading as the trainers use it. */
export function toPad(g: GC): Pad {
  let x = deadzone(g.sx);
  let y = deadzone(g.sy);
  if (g.left) x = -1;
  if (g.right) x = 1;
  if (g.up) y = 1;
  if (g.down) y = -1;
  const other = g.b || g.x || g.y || g.z || lDown(g) || rDown(g);
  return { x, y, a: g.a, other, any: g.a || other || g.start };
}

/** One browser reading straight to a Pad (tests, and anything without the hub). */
export function readPad(p: PadReading): Pad {
  return toPad(fromGamepad(p, layoutFor(p).layout));
}

/** What changed since the last reading: buttons that went down, and the stick crossing into a direction. */
export function padEdges(now: Pad, was: Pad) {
  return {
    a: now.a && !was.a,
    other: now.other && !was.other,
    any: now.any && !was.any,
    left: now.x <= -PAD_PUSH && was.x > -PAD_PUSH,
    right: now.x >= PAD_PUSH && was.x < PAD_PUSH,
    down: now.y <= -PAD_PUSH,
    wasDown: was.y <= -PAD_PUSH,
  };
}
