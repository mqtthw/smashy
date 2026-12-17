// The getup and dodge trainers' rules (round 1387; the animations' lengths are in floor.data.ts, from the game's files).
// Read the getup: a fighter lying face up gets up in place, rolls left or right on the screen, or does a getup attack.
// Read the dodge: a shielding fighter rolls left or right, or spot dodges. Either way you name it as fast as you can.
import { FLOOR_CAST, type FloorWho } from "./floor.data";

export const FLOOR_ROUND = 10;
export type { FloorWho };
export type FloorMode = "getup" | "dodge";
export type FloorOption = "stand" | "left" | "right" | "attack" | "spot";
export const FLOOR_OPTIONS: Record<FloorMode, FloorOption[]> = { getup: ["stand", "left", "right", "attack"], dodge: ["left", "spot", "right"] };
/** What the fighter does before choosing: lying there, or holding shield. */
export const FLOOR_START: Record<FloorMode, string> = { getup: "Lie", dodge: "Guard" };

/** An option's animation, by which way the fighter faces (`flip`: facing left); the rolls by their way on the screen. */
export function optionState(mode: FloorMode, option: FloorOption, flip: boolean): string {
  const forward = (option === "right") !== flip;
  if (mode === "getup") return option === "stand" ? "Stand" : option === "attack" ? "GetupAttack" : forward ? "GetupF" : "GetupB";
  return option === "spot" ? "Spot" : forward ? "RollF" : "RollB";
}

/** One read: who, which way they face, what they do, and how long before (ms). Never the same fighter twice in a row. */
export type FloorPick = { who: FloorWho; flip: boolean; option: FloorOption; waitMs: number };
export function nextFloor(mode: FloorMode, random: () => number, last?: FloorPick): FloorPick {
  const cast = (Object.keys(FLOOR_CAST) as FloorWho[]).filter((w) => w !== last?.who);
  const options = FLOOR_OPTIONS[mode];
  return {
    who: cast[Math.floor(random() * cast.length)],
    flip: random() < 0.5,
    option: options[Math.floor(random() * options.length)],
    waitMs: 500 + Math.floor(random() * 1300),
  };
}
