// The short hop trainer (round 1380, a second new Melee trainer from the Arcade review): press and let go fast enough
// that the character short hops. The rule and every number are the game's (lib/shortHop.data.ts, read from the disc
// by tools/melee-disc/build-shorthop.mjs; the rule is ftCo_KneeBend.c in the decompilation): a jump starts with the
// jump squat, which lasts the character's own count of frames (Fox 3, Ganondorf 6); on each of those frames the game
// looks at the jump button, and if it isn't held the jump is a short hop. So the button must be held for fewer frames
// than the jump squat lasts. The flight is the character's own: the hop or jump speed up, less their gravity each
// frame, down to their falling speed.
//
// No allowance is taken off for the screen or keyboard: what counts is how long the button was held, and both ends of
// a hold are delayed alike. A hold can still be measured a frame off from what the game would have read.
//
// Pure: the flight, who jumps next, and how a hold is judged.
import { HOP_CHARS, type HopChar } from "@/lib/shortHop.data";

export const HOP_ROUND = 10;
export type HopWho = keyof typeof HOP_CHARS;

/** The feet's height on each airborne frame of a jump, ending on the frame they land (0). */
export function hopFlight(c: Pick<HopChar, "jump" | "hop" | "gravity" | "fall">, short: boolean): number[] {
  const ys: number[] = [];
  let v = short ? c.hop : c.jump;
  let y = 0;
  while (ys.length < 600) {
    y += v;
    v = Math.max(-c.fall, v - c.gravity);
    if (y <= 0) break;
    ys.push(y);
  }
  ys.push(0);
  return ys;
}

/** Whole frames a hold of `ms` milliseconds lasted. */
export const heldFrames = (ms: number) => Math.max(0, Math.floor((ms * 60) / 1000));

/** A hold of `held` frames (null: still held when the jump squat ended): a short hop when it was let go before the squat's last frame was read. */
export function judgeHop(squat: number, held: number | null): { short: boolean; held: number | null; squat: number } {
  return { short: held !== null && held < squat, held, squat };
}

/** Who jumps next: not the same character twice running. */
export function nextHopper(random: () => number, last?: HopWho | null): HopWho {
  const names = (Object.keys(HOP_CHARS) as HopWho[]).filter((n) => n !== last);
  return names[Math.floor(random() * names.length)];
}
