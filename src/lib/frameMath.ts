// What a hit does, by the game's own rules (round 1689): for the numbers on /frame-data and the crouch cancel
// calculator. The rules are Melee's decompiled code (doldecomp/melee: ftcoll.c, ftCo_Damage.c), the constants Matthew's
// own copy of the game (NTSC 1.02, PlCo.dat).
//
// Knockback = ((P/10 + P*d/20) * 200/(weight+100) * 1.4 + 18) * growth/100 + base, P the percent after the hit and d
// the move's fresh damage. A move with set knockback uses 1 + set/2 in place of the first bracket. Staling: each of the
// last nine moves that landed and was this one takes a share off its damage, 9% for the latest down to 1%; P gets the
// staled damage, d doesn't.
//
// Under 80 units a fighter isn't sent tumbling, so holding down keeps them standing ("ASDI down"). Crouching cuts
// knockback to two thirds, so the same line is at 120 ("crouch cancel").

export type Hit = { damage: number; growth: number; set: number; base: number };
export const ASDI_DOWN = 80;
export const CROUCH_CANCEL = 120;
/** The Sakurai angle (361) sends someone on the ground flat along it under this, and up at 44 degrees over it; crouching moves it too. */
export const SAKURAI = 32;
export const SAKURAI_CROUCHED = 48;
const STALE = [0.09, 0.08, 0.07, 0.06, 0.05, 0.04, 0.03, 0.02, 0.01];

/** How much of its damage a move keeps when it's `slots` (0-8 = latest to oldest) of the last nine moves landed. */
export const staleness = (slots: readonly number[]) => 1 - slots.reduce((sum, i) => sum + (STALE[i] ?? 0), 0);
export const STALE_SLOTS = STALE.length;

export function knockback(hit: Hit, percent: number, weight: number, stale = 1): number {
  const p = percent + hit.damage * stale;
  const inner = hit.set ? 1 + hit.set / 2 : p / 10 + (p * hit.damage) / 20;
  return Math.min(2500, (((inner * 200) / (weight + 100)) * 1.4 + 18) * (hit.growth / 100) + hit.base);
}

/**
 * The percent (before the hit) at which it reaches `units` of knockback: 0 when it always does, null when it never
 * does (set knockback, or no growth, under the line; or past 999%, the most the game counts).
 */
export function percentFor(hit: Hit, units: number, weight: number, stale = 1): number | null {
  if (knockback(hit, 0, weight, stale) >= units) return 0;
  if (hit.set || !hit.growth) return null;
  const inner = ((((units - hit.base) * 100) / hit.growth - 18) / 1.4) * ((weight + 100) / 200);
  const p = inner / (0.1 + hit.damage / 20) - hit.damage * stale;
  return p > 999 ? null : Math.max(0, p);
}

/** Frames of shield stun from a hit's damage. */
export const shieldstun = (damage: number) => (damage > 0 ? Math.floor(((Math.floor(damage) * 0.45 + 2) * 200) / 201) : 0);
const ELECTRIC = 2;
/** Frames both sides freeze when it hits. Electric hits hold the one hit half as long again; crouching, a third less. */
export function hitlag(damage: number, element = 0, crouched = false): number {
  if (!(damage > 0)) return 0;
  const n = Math.min(20, Math.floor(Math.floor(damage) / 3 + 3));
  const e = element === ELECTRIC ? Math.floor(n * 1.5) : n;
  return crouched ? Math.floor(e * 0.667) : e;
}
/** Landing lag after an L-cancel. */
export const lCanceled = (lag: number) => Math.max(1, Math.floor(lag / 2));
