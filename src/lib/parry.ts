// The parry trainer's rules (round 1381): Ultimate's parry, as the game's own settings have it (parry.data.ts, from
// common.prc). Letting go of shield starts the shield drop; a hit that lands on one of its first PARRY_WINDOW frames is
// parried. Still holding shield when it lands: shielded, no parry. Let go earlier: the shield is already down, and the
// hit lands.
import { PARRY_CAST, PARRY_WINDOW, type ParryMoveKey, type ParryWho } from "./parry.data";

export const PARRY_ROUND = 10;
export type { ParryWho };
export type ParryResult = "parry" | "shield" | "early";

/** The attack's frame (1: its first) that a moment falls on, `ms` after the attack began. */
export const attackFrame = (ms: number) => Math.floor((ms * 60) / 1000) + 1;

/**
 * How a let-go went. `hit`: the attack's first hitting frame; `drop`: the attack's frame the shield was let go on, or
 * null when it was still held. `gap`: frames from letting go to the hit (0: let go on the hitting frame).
 */
export function judgeParry(hit: number, drop: number | null): { result: ParryResult; gap: number | null } {
  if (drop === null || drop > hit) return { result: "shield", gap: null };
  const gap = hit - drop;
  return { result: gap < PARRY_WINDOW ? "parry" : "early", gap };
}

export type ParryPick = { attacker: ParryWho; move: ParryMoveKey; defender: ParryWho };

/** The next attack: a fighter and one of their moves, not the same as the last, against another fighter shielding. */
export function nextAttack(random: () => number, last?: ParryPick): ParryPick {
  const all = (Object.keys(PARRY_CAST) as ParryWho[]).flatMap((who) => (Object.keys(PARRY_CAST[who].moves) as ParryMoveKey[]).map((move) => ({ who, move })));
  const pool = all.filter((a) => !last || a.who !== last.attacker || a.move !== last.move);
  const { who, move } = pool[Math.floor(random() * pool.length)];
  const others = (Object.keys(PARRY_CAST) as ParryWho[]).filter((w) => w !== who);
  return { attacker: who, move, defender: others[Math.floor(random() * others.length)] };
}
