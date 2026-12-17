// The Ultimate trainers show when a fighter can't be hit (round 1393, Matthew: "make sure game states like
// intangibility and invulnerability are represented"): on its intangible frames (ultIntangible.data.ts, from the
// game's own animation list and, for rolls and the spot dodge, the calculator's data) the fighter flashes blue (round 1406: white
// before), the color Ultimate's training mode shows intangible in. None of these options is invincible (hit but unhurt) in Ultimate, so
// only intangibility is shown.
import { ULT_INTANGIBLE, ULT_PARTS } from "./ultIntangible.data";
import type { Tint } from "./outlines";

/** Whether `who` can't be hit on `frame` (counted from 1) of `state`. */
export function intangibleAt(who: string, state: string, frame: number): boolean {
  const w = ULT_INTANGIBLE[who]?.[state];
  return !!w && frame >= w[0] && frame <= w[1];
}

/** The blue the figure is washed with on an intangible frame (blinking every two frames), or null: the game's own color
 *  for intangible (round 1409: fighter/common/param/effect.prc, hit_status_xlu_color 4, 63, 255; round 1406 had a
 *  near guess from SmashWiki's training mode page). */
export function intangibleTint(who: string, state: string, frame: number): Tint | null {
  const f = Math.round(frame);
  return intangibleAt(who, state, f) ? [4, 63, 255, Math.floor(f / 2) % 2 ? 90 : 170] : null;
}

/** Ice Climbers (round 1505): Nana does what Popo does 6 frames later (the game's nana_delay, fighter/popo/param/vl.prc),
 *  so her picture (the "<state>#partner" frames) flashes on her own frames: his intangible window, 6 frames on. */
export const PARTNER_DELAY: Record<string, number> = { "ice-climbers": 6 };

/** The wash for a fighter's partner (PARTNER_DELAY) on `frame` of the state, else the fighter's own. */
export function partnerTint(who: string, state: string, frame: number): Tint | null {
  return intangibleTint(who, state, frame - (PARTNER_DELAY[who] ?? 0));
}

export type UltPart = "arms" | "head" | "legs";
/**
 * The body parts of `who` that can't be hit on `frame` of a smash attack (round 1399, DI survival's attackers: Donkey
 * Kong's arms, Fox's legs...), with the frames that lasts; empty when none.
 */
export function partsAt(who: string, state: string, frame: number): { parts: UltPart[]; from: number; to: number } {
  const on = (ULT_PARTS[who]?.[state] ?? []).filter(([, a, b]) => frame >= a && frame <= b);
  return { parts: [...new Set(on.map(([p]) => p))], from: Math.min(...on.map(([, a]) => a)), to: Math.max(...on.map(([, , b]) => b)) };
}
