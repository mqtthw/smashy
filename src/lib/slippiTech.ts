// Tech skill moves read from a replay's frames (round 1389, after round 1388's tech check; Matthew: "'Tech' includes
// things like ledgedashes, multi shines, wave shines"). Melee's action state numbers, checked against real replays:
// 24 jumpsquat, 25/26 jump, 27/28 double jump, 29/30 fall, 43 the landing after an air dodge, 236 air dodge, 252/253
// ledge grab/hang. Fox's and Falco's shine is 360–364 on the ground and 365–369 in the air (the same numbers for both).
// Counts only: a ledgedash's "invincibility left" is the frames still intangible once it can act (the community's
// GALINT), negative when it was hittable before then.

export type TechMoves = {
  wavedash: number;
  waveland: number;
  ledgedash: number;
  /** Ledgedashes still intangible once able to act. */
  ledgedashLeft: number;
  /** Their frames of invincibility left, added up (for an average). */
  ledgedashFrames: number;
  /** Fox and Falco only (missing for others): a shine, then a wavedash. */
  waveshine?: number;
  /** Fox and Falco only: a shine jump-canceled straight into another shine. */
  multishine?: number;
};

/** Slippi's character numbers for Fox and Falco, the two with a shine. */
export const SHINE_CHARACTERS = new Set([2, 20]);

const LANDING = 43;
const AIR_DODGE = 236;
const JUMPSQUAT = 24;
const LEDGE = new Set([252, 253]);
const DOUBLE_JUMP = new Set([27, 28]);
const FALL = new Set([29, 30]);
const JUMP = new Set([25, 26]);
const isShine = (s: number) => s >= 360 && s <= 369;
/** Longest from leaving the ledge to landing that still counts as a ledgedash. */
const LEDGEDASH_FRAMES = 45;
/** Longest from a shine ending to the wavedash landing for a waveshine. */
const WAVESHINE_FRAMES = 20;

/**
 * Counts the moves above for one player. `states[i]` and `hurt[i]` are frame i's action state and hurtbox state
 * (0 hittable, 1 invulnerable, 2 intangible; null when the replay doesn't say). `shine`: the player is Fox or Falco.
 * Wavedashes and wavelands come from the Slippi library's own counts, so they're passed in.
 */
export function countTechMoves(states: number[], hurt: (number | null)[], shine: boolean, wavedash: number, waveland: number): TechMoves {
  const out: TechMoves = { wavedash, waveland, ledgedash: 0, ledgedashLeft: 0, ledgedashFrames: 0, ...(shine ? { waveshine: 0, multishine: 0 } : {}) };
  // The last few states the player went through, oldest first, each with the frame it started on.
  const recent: { s: number; at: number }[] = [];
  let lastShineEnd = -Infinity;
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    const prev = recent.at(-1);
    if (prev && prev.s === s) continue;
    if (prev && isShine(prev.s) && !isShine(s)) lastShineEnd = i;
    if (s === LANDING) {
      const back = recent.map((r) => r.s).reverse(); // newest first
      // Ledgedash: ledge → (fall) → double jump → air dodge → landing, quickly.
      if (back[0] === AIR_DODGE && DOUBLE_JUMP.has(back[1])) {
        const k = FALL.has(back[2]) ? 3 : 2;
        const ledge = recent[recent.length - 1 - k];
        if (ledge && LEDGE.has(ledge.s) && i - recent[recent.length - k].at <= LEDGEDASH_FRAMES) {
          const left = invincibilityLeft(states, hurt, i);
          if (left !== null) {
            out.ledgedash++;
            if (left > 0) {
              out.ledgedashLeft++;
              out.ledgedashFrames += left;
            }
          }
        }
      }
      // Waveshine: shine → jumpsquat → (jump) → air dodge → landing.
      if (shine && back[0] === AIR_DODGE) {
        const k = JUMP.has(back[1]) ? 2 : 1;
        if (back[k] === JUMPSQUAT && isShine(back[k + 1]) && i - lastShineEnd <= WAVESHINE_FRAMES) out.waveshine!++;
      }
    }
    // Multishine: a shine started from the jumpsquat that canceled a shine.
    if (shine && s === 360 && prev?.s === JUMPSQUAT && recent.length >= 2 && isShine(recent[recent.length - 2].s)) out.multishine!++;
    recent.push({ s, at: i });
    if (recent.length > 8) recent.shift();
  }
  return out;
}

/** Frames still intangible once the landing that starts at `landed` ends; negative: hittable that long before. Null without hurtbox data. */
export function invincibilityLeft(states: number[], hurt: (number | null)[], landed: number): number | null {
  let j = landed;
  while (j < states.length && states[j] === LANDING) j++;
  if (j >= states.length || hurt[j] === null || hurt[j] === undefined) return null;
  let n = 0;
  if (hurt[j]! > 0) {
    while (j + n < hurt.length && (hurt[j + n] ?? 0) > 0 && n < 120) n++;
    return n;
  }
  while (j - 1 - n >= landed && hurt[j - 1 - n] === 0) n++;
  return -n;
}
