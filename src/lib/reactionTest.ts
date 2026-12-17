// React! (docs/arcade-games-plan.md game 4; Matthew: "not sure how well this would do because there are a lot of
// unreactable scenarios"): a character stands (or falls) doing nothing, then at a random moment starts a move; press as
// soon as you see it. Only moves a person can actually react to are used: those whose first hitbox comes out on frame
// 15 or later (a quarter of a second, about the quickest people react to something they see), from the game's own
// frame data (lib/meleeMoves.data.ts, NTSC 1.02, smash attacks uncharged). Grabs are left out: you'd answer one with
// something other than a shield. Each one says how many frames it gives you, and your time is counted in frames from
// the first frame of the move that was actually on screen.
//
// Pure: which moves, when one starts, and how a press is judged.

import { MELEE_MOVES, type MoveChar, type MoveData, type MoveKey } from "@/lib/meleeMoves.data";

/** The first frame a move's hitbox may come out on and still be in the game. */
export const REACT_MIN = 15;
/** How long the character waits before the move: a random time between these (milliseconds). */
export const WAIT_MIN = 1200;
export const WAIT_MAX = 4000;
/** Frames after the move's first hit before a round with no press counts as missed. */
export const LATE_AFTER = 45;
export const ROUND = 10;
/**
 * Frames taken off every measured time (round 1348): what a screen and a keyboard or touch screen add between the move
 * being drawn and the press arriving, about 50 ms on an ordinary setup. Without it a frame-15 move had to be answered
 * in 13 frames (217 ms) with that delay counted against the player, at or under what people can do.
 */
export const SCREEN_FRAMES = 3;

export type ReactMove = { who: MoveChar; move: MoveKey; data: MoveData; air: boolean };

const AIR: MoveKey[] = ["nair", "fair", "bair", "uair", "dair"];

/** Every move slow enough to react to, from `moves` (the game's data by default). */
export function reactableMoves(moves: Partial<Record<MoveChar, Partial<Record<MoveKey, MoveData>>>> = MELEE_MOVES): ReactMove[] {
  const out: ReactMove[] = [];
  for (const [who, list] of Object.entries(moves) as [MoveChar, Partial<Record<MoveKey, MoveData>>][]) {
    for (const [move, data] of Object.entries(list ?? {}) as [MoveKey, MoveData][]) {
      if (!data || data.start < REACT_MIN || move === "grab" || move === "dashGrab") continue;
      out.push({ who, move, data, air: AIR.includes(move) });
    }
  }
  return out;
}

/** A round's move (not the same as the last one, when there's a choice) and how long before it starts. */
export function nextRound(list: readonly ReactMove[], random: () => number, last?: ReactMove | null): { move: ReactMove; wait: number } {
  const pool = list.length > 1 && last ? list.filter((m) => m !== last) : list;
  const move = pool[Math.floor(random() * pool.length)];
  return { move, wait: Math.round(WAIT_MIN + random() * (WAIT_MAX - WAIT_MIN)) };
}

export type Verdict =
  /** Pressed before the move started. */
  | { kind: "early" }
  /** Pressed `frames` frames after the move's first frame showed: in time when that's before its first hit. */
  | { kind: "in" | "late"; frames: number }
  /** Didn't press at all. */
  | { kind: "missed" };

/**
 * How a press went. `shownAt`: when the move's first frame was on screen (ms, null if it hadn't started); `pressedAt`:
 * when the press came (ms, null for none). A press on frame f of the move (f = 0 on its first frame, so the time is in
 * whole frames since it showed) is in time when the move's hitbox isn't out yet: before frame `start`, counting the
 * first frame as frame 1.
 */
export function judge(move: MoveData, shownAt: number | null, pressedAt: number | null): Verdict {
  if (pressedAt === null) return { kind: "missed" };
  if (shownAt === null || pressedAt < shownAt) return { kind: "early" };
  const frames = Math.max(0, Math.floor(((pressedAt - shownAt) * 60) / 1000) - SCREEN_FRAMES);
  return { kind: frames + 1 < move.start ? "in" : "late", frames };
}

/** The middle of the reaction times (frames) of the rounds pressed after the move started, or null. */
export function medianFrames(verdicts: readonly Verdict[]): number | null {
  const f = verdicts.flatMap((v) => (v.kind === "in" || v.kind === "late" ? [v.frames] : [])).sort((a, b) => a - b);
  if (!f.length) return null;
  const m = Math.floor(f.length / 2);
  return f.length % 2 ? f[m] : Math.round((f[m - 1] + f[m]) / 2);
}
