// The ledge trainer's rules (round 1386; the numbers are in ledge.data.ts, from the game's files). A fighter hangs on
// the ledge for a moment you can't count, then gets up, rolls, attacks, jumps or lets go; you name which as fast as you
// can after it starts.
import { LEDGE_CAST, type LedgeWho } from "./ledge.data";

export const LEDGE_ROUND = 10;
export type { LedgeWho };

export type LedgeOption = "climb" | "roll" | "attack" | "jump" | "drop";
export const LEDGE_OPTIONS: LedgeOption[] = ["climb", "roll", "attack", "jump", "drop"];
/** Each option's animation (the jump's first part; the rest is the fighter moving through the air). */
export const OPTION_STATE: Record<LedgeOption, string> = { climb: "Climb", roll: "Roll", attack: "Attack", jump: "Jump", drop: "Fall" };

/** One time on the ledge: who, what they do, and how long they hang first (ms). Never the same fighter twice in a row. */
export type LedgePick = { who: LedgeWho; option: LedgeOption; hangMs: number };
export function nextLedge(random: () => number, last?: LedgePick): LedgePick {
  const cast = (Object.keys(LEDGE_CAST) as LedgeWho[]).filter((w) => w !== last?.who);
  return {
    who: cast[Math.floor(random() * cast.length)],
    option: LEDGE_OPTIONS[Math.floor(random() * LEDGE_OPTIONS.length)],
    hangMs: 500 + Math.floor(random() * 1300),
  };
}

/** The speed up that reaches `height` under `gravity` (units a frame). */
export const jumpSpeed = (height: number, gravity: number) => Math.sqrt(2 * gravity * height);

/** How far up (down is negative) a fighter is `t` frames after leaving with speed `v` up: each frame they move by their
 *  speed, then gravity takes `gravity` off it, down to the top fall speed `fall`. Between frames, in proportion. */
export function airY(t: number, v: number, gravity: number, fall: number): number {
  let y = 0;
  let speed = v;
  const whole = Math.max(0, Math.floor(t));
  for (let i = 0; i < whole; i++) {
    y += speed;
    speed = Math.max(speed - gravity, -fall);
  }
  return y + speed * Math.max(0, t - whole);
}
