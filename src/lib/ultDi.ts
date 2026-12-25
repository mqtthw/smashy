// DI survival for Ultimate (round 1394, Matthew's goal: "accurate visuals for ultimate di survival"): the same game as
// the Melee one (lib/diSurvival.ts), flown with Ultimate's rules (lib/ultimateKill.ts: knockback, DI and LSI from the
// Smash Ultimate Calculator) on Final Destination's blast lines, by the six fighters painted from Ultimate's own files.
// A hit is one of the attacker's smash attacks (ultDi.data.ts: the kill hit Does it kill? uses, where it lands on its
// frame) at a percent where no DI dies and the best DI lives; early hits sit low in that band, later ones climb.
import { ULT_FIGHTERS, ULT_MOVES, ULT_STAGES, type UltMove, type UltMoveKey } from "./ultimateKill.data";
import { ULT_BODY } from "./ultScale.data";

// Round 1517: Pyra and Mythra have no calculator numbers, so their weight and falls are the game's own (ULT_BODY).
const body = (who: UltDiWho) => ULT_FIGHTERS[who] ?? ULT_BODY[who];
import { ultBestDi, ultFly, ultKillPercent, ultLaunch, ultStick, type UltLaunch } from "./ultimateKill";
import { ULT_DI_CAST, type UltDiMove, type UltDiMoveKey, type UltDiWho } from "./ultDi.data";
import type { Flight, Stick } from "./diSurvival";

export const ULT_DI_STAGE = ULT_STAGES.find((s) => s.name === "Final Destination")!;
export const ULT_DI_WHO = Object.keys(ULT_DI_CAST) as UltDiWho[];

export type UltDiHit = { attacker: UltDiWho; key: UltDiMoveKey; at: UltDiMove; move: UltMove; percent: number };

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/** The percents a hit kills with no DI but not through the best DI: [first, last], or null when there are none. */
export function ultDiBand(move: UltMove, victim: UltDiWho): [number, number] | null {
  const v = body(victim);
  const noDi = ultKillPercent(move, v, ULT_DI_STAGE);
  if (noDi === null || noDi > 250) return null;
  const withDi = ultKillPercent(move, v, ULT_DI_STAGE, true, noDi);
  const last = (withDi ?? Math.min(300, noDi + 40)) - 1;
  return last - noDi >= 2 ? [noDi, last] : null;
}

/** The next hit of a run against `victim`, `level` hits in. */
export function dealUltHit(rand: () => number, victim: UltDiWho, level: number): UltDiHit {
  for (let tries = 0; tries < 60; tries++) {
    const attacker = pick(ULT_DI_WHO, rand);
    const moves = Object.entries(ULT_DI_CAST[attacker].moves) as [UltDiMoveKey, UltDiMove][];
    if (!moves.length) continue;  // round 1475: a fighter you can play who has no smash drawn (Pac-Man)
    const [key, at] = pick(moves, rand);
    // Round 1521: Steve's sword swings carry their own numbers, read from his move script (ultDi.data.ts `kill`).
    const move = at.kill ?? ULT_MOVES[attacker][key as UltMoveKey];
    if (!move) continue;
    const band = ultDiBand(move, victim);
    if (!band) continue;
    const reach = Math.min(1, 0.35 + level * 0.07);
    return { attacker, key, at, move, percent: band[0] + Math.floor(rand() * (band[1] - band[0] + 1) * reach) };
  }
  const at = ULT_DI_CAST.fox.moves.fsmash!;
  return { attacker: "fox", key: "fsmash", at, move: ULT_MOVES.fox.fsmash!, percent: 120 };
}

/**
 * Whether a hit dealt ahead of time may be played now: it was dealt for this fighter, this many hits into the run.
 * The game deals a first hit whenever its page is shown, also on coming back to it in the middle of a run.
 */
export function ultDiQueuedFits(queued: { victim: UltDiWho; survived: number } | null, victim: UltDiWho, survived: number): boolean {
  return !!queued && queued.victim === victim && queued.survived === survived;
}

/**
 * A stick as Ultimate reads it, the calculator's way (ultimateKill.ts ultStick: 128 at the gate, under 24 on an axis is
 * 0, 120 or more is full): a keyboard's direction is a stick held at the gate that way; a touch stick or a controller's
 * (`analog`) is taken where it is, clamped to the gate.
 */
export function ultHeard(s: Stick, analog: boolean): Stick {
  if (!s.x && !s.y) return { x: 0, y: 0 };
  if (!analog) return ultStick((Math.atan2(s.y, s.x) * 180) / Math.PI);
  const k = Math.min(1, 1 / Math.hypot(s.x, s.y));
  const axis = (v: number) => (Math.abs(128 * v * k) < 24 ? 0 : Math.max(-1, Math.min(1, (128 * v * k) / 120)));
  return { x: axis(s.x), y: axis(s.y) };
}

export type UltDiSolved = { launch: UltLaunch; mine: Flight; none: Flight; best: { stick: Stick; flight: Flight }; turned: number };

/** The hit flown with what was held as the freeze ended, with no DI, and with the best DI. */
export function resolveUltHit(hit: UltDiHit, victim: UltDiWho, held: Stick): UltDiSolved {
  const v = body(victim);
  const plain = ultLaunch(hit.move, hit.percent, v);
  const launch = ultLaunch(hit.move, hit.percent, v, held.x || held.y ? held : null);
  const best = ultBestDi(hit.move, hit.percent, v, ULT_DI_STAGE);
  return {
    launch,
    mine: ultFly(launch, v, ULT_DI_STAGE),
    none: ultFly(plain, v, ULT_DI_STAGE),
    best: { stick: best.stickAngle === null ? { x: 0, y: 0 } : ultStick(best.stickAngle), flight: best.flight },
    turned: launch.angle - plain.angle,
  };
}

/** The pose the hit puts the victim in: the game's "damage fly top" for a steep launch (as the calculator flies it), else its plain one. */
export const ultFlyPose = (hit: UltDiHit, victim: UltDiWho) => (ultLaunch(hit.move, hit.percent, body(victim)).flyTop ? "FlyTop" : "Fly");
