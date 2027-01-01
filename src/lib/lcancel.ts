// The L-cancel trainer (round 1371, the Arcade review's "new Melee trainers"): a character falls doing an aerial; press
// just before they land. The rule and every number are the game's (lib/lcancel.data.ts, read from the disc by
// tools/melee-disc/build-lcancel.mjs; the rule is ftCo_LandingAir_EnterWithLag in the decompilation): the game counts
// the frames since a trigger was last pressed, and on landing during an aerial, fewer than seven means the aerial's
// landing lag is halved (rounded down). So a press on the landing frame or any of the six frames before it counts.
// The fall is the character's own: their gravity up to their falling speed, or their fast-fall speed from the start.
//
// Not the game's: how long each fall lasts (a third to a bit over half a second, about a short hop's way down, so it
// can be timed by eye), and the fall always starts at rest, as from the top of a jump. Which frame a press lands on can be one off from the game's own count.
//
// Pure: the fall, the next drop, and how a press is judged.
import { LCANCEL_CHARS, LCANCEL_DIVIDE, LCANCEL_WINDOW, type Aerial, type LcancelChar } from "@/lib/lcancel.data";
import { SCREEN_FRAMES } from "@/lib/reactionTest";

export const LCANCEL_ROUND = 10;
export const LCANCEL_CAST = Object.keys(LCANCEL_CHARS) as LcancelWho[];
export const AERIALS: Aerial[] = ["nair", "fair", "bair", "uair", "dair"];
export type LcancelWho = keyof typeof LCANCEL_CHARS;
/** How many frames a fall lasts: a random count between these. */
export const FALL_MIN = 20;
export const FALL_MAX = 34;
/** Frames after landing before a round with no press counts as missed. */
export const MISSED_AFTER = 20;

/** The feet's height above the floor on each frame of a fall (first entry: frame 1), ending on the frame they land (0). */
export function fall(c: Pick<LcancelChar, "gravity" | "fall" | "fastFall">, height: number, fast: boolean): number[] {
  const ys: number[] = [];
  let v = fast ? c.fastFall : 0;
  let y = height;
  while (ys.length < 600) {
    if (!fast) v = Math.min(c.fall, v + c.gravity);
    y -= v;
    if (y <= 0) break;
    ys.push(y);
  }
  ys.push(0);
  return ys;
}

/** The height a fall of exactly `frames` frames starts from. */
export function heightFor(c: Pick<LcancelChar, "gravity" | "fall" | "fastFall">, frames: number, fast: boolean): number {
  let v = fast ? c.fastFall : 0;
  let y = 0;
  for (let i = 1; i <= frames; i++) {
    if (!fast) v = Math.min(c.fall, v + c.gravity);
    y += i === frames ? v / 2 : v;
  }
  return Math.round(y * 1000) / 1000;
}

export type Drop = { who: LcancelWho; move: Aerial; fast: boolean; height: number; ys: number[]; /** The frame they land on. */ land: number; lag: number };

/** The next fall: a character and aerial (not the same pair as the last), fast-falling half the time, lasting long enough to time by eye. `only`: one character (round 1696). */
export function nextDrop(random: () => number, last?: Pick<Drop, "who" | "move"> | null, only?: LcancelWho | null): Drop {
  const names = only ? [only] : LCANCEL_CAST;
  let who = names[Math.floor(random() * names.length)];
  let move = AERIALS[Math.floor(random() * AERIALS.length)];
  if (last && who === last.who && move === last.move) {
    who = names[(names.indexOf(who) + 1) % names.length];
    move = AERIALS[(AERIALS.indexOf(move) + 1) % AERIALS.length];
  }
  const c: LcancelChar = LCANCEL_CHARS[who];
  const fast = random() < 0.5;
  const height = heightFor(c, FALL_MIN + Math.floor(random() * (FALL_MAX - FALL_MIN + 1)), fast);
  const ys = fall(c, height, fast);
  return { who, move, fast, height, ys, land: ys.length, lag: c.lag[move] };
}

/** The frame of the fall a press came on: 1 on its first frame, with the screen-and-keyboard allowance taken off. */
export const pressFrame = (startedAt: number, pressedAt: number) => Math.max(1, Math.floor(((pressedAt - startedAt) * 60) / 1000) + 1 - SCREEN_FRAMES);

export type CancelVerdict =
  /** Pressed `before` frames before the landing frame (0: on it): the landing lag is halved. */
  | { kind: "in"; before: number }
  /** Pressed `by` frames before the window opened. */
  | { kind: "early"; by: number }
  /** Pressed `by` frames after landing. */
  | { kind: "late"; by: number }
  | { kind: "missed" };

export function judgeCancel(land: number, press: number | null): CancelVerdict {
  if (press === null) return { kind: "missed" };
  const before = land - press;
  if (before < 0) return { kind: "late", by: -before };
  return before < LCANCEL_WINDOW ? { kind: "in", before } : { kind: "early", by: before - (LCANCEL_WINDOW - 1) };
}

/** The landing lag after an aerial: halved (rounded down, at least 1) when it was canceled. */
export const lagAfter = (lag: number, canceled: boolean) => (canceled ? Math.max(1, Math.floor(lag / LCANCEL_DIVIDE)) : lag);
