// Measuring a player's own delay (round 1663). The first power shield trainer (round 951) came out again in round 955:
// its window is two frames, a thirtieth of a second, and a browser, a screen and a keyboard add about that much delay
// by themselves, so a good press was judged late. Now the player taps along with a steady pulse first, and what's
// between the pulse and their taps (screen, keyboard, controller or touch, and their own habit) is taken off every press.
//
// Pure: beats, taps in, a delay out.

/** The pulse: one every 600 ms (100 a minute), slow enough that a tap always belongs to the nearest one. */
export const PULSE_MS = 600;
/** Taps asked for, and how many at the start don't count (finding the beat). */
export const TAPS = 12;
export const TAPS_SKIPPED = 4;
/** Taps further apart than this (the middle distance from their middle, ms) say nothing about the screen: try again. */
export const UNEVEN_MS = 40;
/** No real setup is outside these (ms); a delay past them is held to the edge. */
export const DELAY_MIN = -60;
export const DELAY_MAX = 250;

/** How far a tap came after the nearest pulse (ms; before it: negative). Pulses are at start, start + PULSE_MS, ... */
export function tapOffset(start: number, tap: number, every = PULSE_MS): number {
  const since = tap - start;
  return since - Math.round(since / every) * every;
}

const middle = (list: readonly number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The delay from a run of tap offsets (the first few left out): the middle one, so one slip doesn't move it. */
export function delayFrom(offsets: readonly number[]): { delay: number; spread: number; even: boolean } {
  const used = offsets.slice(TAPS_SKIPPED);
  if (!used.length) return { delay: 0, spread: 0, even: false };
  const mid = middle(used);
  const spread = middle(used.map((x) => Math.abs(x - mid)));
  return { delay: Math.round(Math.max(DELAY_MIN, Math.min(DELAY_MAX, mid))), spread: Math.round(spread), even: spread <= UNEVEN_MS };
}

/** A delay as this browser keeps it ("" = not measured yet). */
export function readDelay(stored: string): number | null {
  const n = Number(stored);
  return stored.trim() !== "" && Number.isFinite(n) ? Math.max(DELAY_MIN, Math.min(DELAY_MAX, n)) : null;
}
