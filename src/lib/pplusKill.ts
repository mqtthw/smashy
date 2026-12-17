// "Does it kill?" for Project+ (round 1191, Matthew: "Could we get game trainers for p+", then "Does it kill?").
//
// The numbers (pplusKill.data.ts) are read from Matthew's copy of Project+ 3.2.1 by tools/pplus/build-kill.mjs:
// every fighter's weight, gravity and falling speed, each move's strongest hit, five stages' blast lines and floors.
//
// The rules are Melee's, flown by the Melee maths (lib/diSurvival.ts), because Project+'s own code list says so.
// On its SD card, Project+/RSBE01.TXT and the files under Project+/Source/ it includes:
// - "Disable Vertical Boost on Tumble KB [Dantarion, Magus]": Brawl's extra upward speed from the target's gravity
//   ((gravity - 0.075) * 5, ssbwiki.com/Knockback) is switched off.
// - "Melee 361 Angle [Magus]": 44 degrees from 32.1 knockback, flat under 32 (three numbers in the code).
// - "Trajectory DI limited to 18 degree change, & DI Input is Squared v2.0 [Magus, DukeItOut]"
//   (Source/ProjectM/DirectionalInfluence.asm): Melee's DI.
// - "Hitstun Modifier [Phantom Wings, spunit262]": the multiplier is written as 0x3ECCCCCD, 0.4.
// - "Stale Move Ratio Modifier [spunit262]" (Source/ProjectM/Damage.asm): the first number, the bonus for a fresh
//   move, is 0.0, so a fresh hit does its listed damage (Brawl's is 1.05).
// - The knockback formula itself is the one every game from Melee on shares, and a launch is knockback * 0.03 a frame
//   losing 0.051 a frame (ssbwiki.com/Knockback); Project+ lists no change to either.
//
// What has NOT been read for Project+, and is taken as Melee's: the speed the top blast line needs (2.4 a frame;
// SmashWiki only says "sufficient vertical launch speed"), and how a controller's stick is cut into steps for DI
// (Project+ rescales DI input to a circle: "DI/SDI/ASDI Inputs Scaled within a 1.0025/1/1 Radius [Magus]"). Both sit
// in Brawl's own files, which haven't been opened. Also not modelled, as on the Melee side: hurtboxes and where the
// hit lands (every hit is on a standing target in the middle of the stage), platforms, walls, anything after the launch.
import { bestAnalogDi, fly, knockback, type Flight, type Stage } from "./diSurvival";
import { PPLUS_FIGHTERS, PPLUS_MOVES, PPLUS_STAGES, type PplusFighter, type PplusMove, type PplusMoveKey } from "./pplusKill.data";
import type { KillView } from "./ultimateKill";

/** The angle a move launches a standing target at: Project+'s "Melee 361 Angle" for 361, else its own. */
export function pplusAngle(moveAngle: number, kb: number): number {
  if (moveAngle !== 361) return moveAngle;
  if (kb < 32) return 0;
  return kb >= 32.1 ? 44 : ((kb - 32) / 0.1) * 44;
}

const asMove = ([damage, , base, growth]: PplusMove) => ({ damage, base, growth });
/** The knockback and launch angle of a fresh hit. `percent` is the victim's percent before it. */
export function pplusLaunch(move: PplusMove, percent: number, victim: PplusFighter): { kb: number; angle: number } {
  const kb = knockback(asMove(move), percent, victim.weight);
  return { kb, angle: pplusAngle(move[1], kb) };
}

const flyAt = (move: PplusMove, pct: number, victim: PplusFighter, stage: Stage) => {
  const { kb, angle } = pplusLaunch(move, pct, victim);
  return fly(kb, angle, victim, 0, stage);
};
const bestAt = (move: PplusMove, pct: number, victim: PplusFighter, stage: Stage) => {
  const { kb, angle } = pplusLaunch(move, pct, victim);
  return bestAnalogDi(kb, angle, victim, 0, stage);
};

/** The lowest percent at which a hit kills from the middle of a stage (with no DI, or through the best DI); null if not by 300%. */
export function pplusKillPercent(move: PplusMove, victim: PplusFighter, stage: Stage, bestDi = false, from = 0): number | null {
  for (let pct = from; pct <= 300; pct++) if ((bestDi ? bestAt(move, pct, victim, stage).flight : flyAt(move, pct, victim, stage)).ko !== null) return pct;
  return null;
}

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
/** Moves worth asking about: a launch upward or sideways (or the Sakurai angle) with real growth, as on the Melee side. */
export const pplusAskable = ([, angle, , growth]: PplusMove) => growth >= 60 && (angle === 361 || (angle >= 25 && angle <= 155));

/** A Project+ hit near the percent where it starts to kill: half a little above, half a little below. */
export function newPplusKillQuestion(rand: () => number, hard = false): KillView {
  const attackers = Object.keys(PPLUS_MOVES);
  const victims = Object.keys(PPLUS_FIGHTERS);
  for (let i = 0; i < 400; i++) {
    const attacker = pick(attackers, rand);
    const entries = Object.entries(PPLUS_MOVES[attacker]) as [PplusMoveKey, PplusMove][];
    if (!entries.length) continue;
    const [moveKey, move] = pick(entries, rand);
    if (!pplusAskable(move)) continue;
    const victimKey = pick(victims, rand);
    const victim = PPLUS_FIGHTERS[victimKey];
    const stage: Stage = pick(PPLUS_STAGES, rand);
    const noDiFrom = pplusKillPercent(move, victim, stage);
    if (noDiFrom === null || noDiFrom < 40 || noDiFrom > 170) continue; // the percents people actually die at
    const diFrom = pplusKillPercent(move, victim, stage, true, noDiFrom);
    if (diFrom === null) continue;
    const killsFrom = hard ? diFrom : noDiFrom;
    const kills = rand() < 0.5;
    const percent = Math.max(0, kills ? killsFrom + Math.floor(rand() * 25) : killsFrom - 1 - Math.floor(rand() * Math.max(6, hard ? killsFrom - noDiFrom + 6 : 22)));
    const noDi: Flight = flyAt(move, percent, victim, stage);
    const best = bestAt(move, percent, victim, stage);
    const flight = hard ? best.flight : noDi;
    // The stick to show: the best DI here, or, when nothing saves them at this percent, the DI that lasts longest.
    const stickAngle = best.flight.ko ? bestAt(move, diFrom - 1, victim, stage).stickAngle : best.stickAngle;
    if ((flight.ko !== null) !== kills) continue; // with DI in play, just above the line isn't always a kill
    return { game: "pplus", attacker, move: moveKey, victim: victimKey, stage, percent, killsFrom, kills, flight, hard, stickAngle, noDi, noDiFrom, diFrom };
  }
  throw new Error("no Project+ kill question could be made");
}
