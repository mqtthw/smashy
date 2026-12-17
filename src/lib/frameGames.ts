// The Arcade's Melee knowledge games (round 955, Matthew: "all of those knowledge games sound good"): three
// quizzes (a fourth, Punish it, was taken out in round 957: Matthew found it wordy, and ranking punishes by
// damage and frames alone "could teach unoptimal gameplay") asked from the game's own numbers (meleeMoves.data.ts, read from the disc), with no reflexes needed.
// The questions are made here, as plain data; the screen (FrameQuiz.tsx) words them.
//
// - Which is faster?: two moves; which comes out sooner. (It also asked "which does more damage?" until round 958:
//   Matthew didn't like that in a game about speed.)
// - Guess the move: a move's frames as a strip (startup, active, recovery); which of four moves is it.
// - Does it kill?: a move, a victim, a percent and a stage; flown with the DI trainer's maths (diSurvival.ts) with
//   no DI. Yes or no. Hard mode asks the same with the best DI held.
import { MELEE_STATS } from "./characterStats.melee";
import { DI_VICTIMS, STAGES, STAGE_KEYS, bestAnalogDi, fly, knockback, launchAngle, type Flight, type StageKey, type Victim } from "./diSurvival";
import { KILL_HITS, KILL_SETUPS } from "./killSetups.data";
import type { KillView } from "./ultimateKill";
import { MELEE_MOVES, MOVE_CHARS, MOVE_KEYS, type MoveChar, type MoveData, type MoveKey } from "./meleeMoves.data";

/** A move of a character (Melee's keys, or Ultimate's since round 968: lib/ultimateFrames.ts). */
export type MoveRef = { char: string; move: MoveKey; data: MoveData };
/** Every move of every character, by character. */
export type MoveTable = Record<string, Partial<Record<MoveKey, MoveData>>>;
export const QUIZ_LENGTH = 10;
const GRABS: MoveKey[] = ["grab", "dashGrab"];
const isGrab = (m: MoveKey) => GRABS.includes(m);

export const allMoves = (): MoveRef[] => MOVE_CHARS.flatMap((char) => MOVE_KEYS.flatMap((move) => (MELEE_MOVES[char][move] ? [{ char, move, data: MELEE_MOVES[char][move]! }] : [])));
const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
/** The list in a random order. */
/**
 * Whether a question was already asked this round, noting it when not (round 1350: every question was a fresh draw, so
 * ten could hold the same one twice). The caller draws again a few times on true, then takes what it has.
 */
export function askedBefore(asked: Set<string>, key: string): boolean {
  if (asked.has(key)) return true;
  asked.add(key);
  return false;
}
/** How many fresh draws to try for a question not asked yet. */
export const REDRAWS = 8;

export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const left = [...list];
  const out: T[] = [];
  while (left.length) out.push(left.splice(Math.min(left.length - 1, Math.floor(rand() * left.length)), 1)[0]);
  return out;
}

// ---------- Which is faster? ----------

export type Duel = { a: MoveRef; b: MoveRef; answer: "a" | "b" };
/** Two different moves that don't come out on the same frame; the answer is the sooner one. */
export function newDuel(rand: () => number, moves = allMoves()): Duel {
  for (let i = 0; i < 200; i++) {
    const a = pick(moves, rand);
    const b = pick(moves, rand);
    if (a === b || a.data.start === b.data.start) continue;
    return { a, b, answer: a.data.start < b.data.start ? "a" : "b" };
  }
  throw new Error("no duel could be made");
}

// ---------- Guess the move ----------

export type MoveGuess = { char: string; answer: MoveKey; data: MoveData; options: MoveKey[] };
const shape = (d: MoveData) => `${d.hits.map((h) => `${h[0]}-${h[1]}`).join(",")}|${d.total}`;
/** One character's move and three of their others whose frames look different. */
export function newMoveGuess(rand: () => number, table: MoveTable = MELEE_MOVES): MoveGuess {
  const chars = Object.keys(table);
  for (let i = 0; i < 200; i++) {
    const char = pick(chars, rand);
    const mine = MOVE_KEYS.filter((m) => table[char][m] && !isGrab(m));
    if (mine.length < 4) continue;
    const answer = pick(mine, rand);
    const data = table[char][answer]!;
    const others = shuffled(mine.filter((m) => m !== answer && shape(table[char][m]!) !== shape(data)), rand).slice(0, 3);
    if (others.length < 3) continue;
    return { char, answer, data, options: shuffled([answer, ...others], rand) };
  }
  throw new Error("no move guess could be made");
}

// ---------- Does it kill? ----------

/**
 * `hard`: the question is asked with the best DI (round 959, Matthew: "a hard mode that asks does it kill at
 * optimal DI"), and since round 960 that is the best an analog stick allows, as the game reads a controller
 * ("this knowledge check will be to apply to real gameplay"). Then `flight` is the launch with that DI, `stickAngle`
 * where the stick is held for it in degrees (null: holding nothing is best), `killsFrom` the percent it kills from
 * even so, and `noDi` / `noDiFrom` the same hit with nothing held. Since round 964 `stickAngle` and `diFrom` (the
 * percent it kills from through the best DI) are worked out for every question, so the stick can always be shown.
 */
export type KillQuestion = { attacker: MoveChar; move: MoveKey; victim: Victim; stage: StageKey; percent: number; killsFrom: number; kills: boolean; flight: Flight; hard: boolean; stickAngle: number | null; noDi: Flight; noDiFrom: number; diFrom: number };
/** The launch for a hit. `vy` (round 1005): how high the victim was hit; in the air, the Sakurai angle (361) is 45
 *  degrees (PlCo.dat common data x144, ftCo_Damage.c ftCo_Damage_CalcAngle). */
const launchOf = (kill: NonNullable<MoveData["kill"]>, pct: number, victim: Victim, vy = 0) => ({ kb: knockback(kill, pct, MELEE_STATS[victim].weight ?? 100), angle: vy > 0 && kill.angle === 361 ? AIR_SAKURAI : launchAngle(kill, 1) });
const AIR_SAKURAI = 45;
/** The lowest percent at which a hit kills from the middle of a stage with no DI, or null when it doesn't by 300%.
 *  `vy`: how high the victim is when hit (round 1005). */
export function killPercent(kill: NonNullable<MoveData["kill"]>, victim: Victim, stage: StageKey, vy = 0): number | null {
  // Knockback only grows with percent, so the first percent that kills can be found by halving.
  const dies = (pct: number) => fly(launchOf(kill, pct, victim, vy).kb, launchOf(kill, pct, victim, vy).angle, victim, 0, STAGES[stage], vy).ko !== null;
  if (!dies(300)) return null;
  let lo = 0;
  let hi = 300;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (dies(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
/**
 * The lowest percent at which a hit kills from the middle of a stage whatever an analog stick holds. Looked for
 * one percent at a time from where it kills with no DI: with DI in play a higher percent isn't always worse at once.
 */
export function killPercentBestDi(kill: NonNullable<MoveData["kill"]>, victim: Victim, stage: StageKey, vy = 0): number | null {
  const from = killPercent(kill, victim, stage, vy);
  if (from === null) return null;
  for (let pct = from; pct <= 300; pct++) {
    const { kb, angle } = launchOf(kill, pct, victim, vy);
    if (bestAnalogDi(kb, angle, victim, 0, STAGES[stage], vy).flight.ko) return pct;
  }
  return null;
}
/** The moves Does it kill? asks about: a hit that sends by percent, with real growth, upward or sideways (or the
 *  Sakurai angle). tools/melee-disc/build-kill.mjs draws each of these (round 1001). */
export const killMoves = (): MoveRef[] => allMoves().filter((m) => m.data.kill && m.data.kill.growth >= 60 && (m.data.kill.angle <= 180 || m.data.kill.angle === 361));
/** The hit a question is about: the move's own, or (round 1005) the one that really lands when the move's strongest
 *  never can (killSetups.data.ts KILL_HITS: Jigglypuff's up smash). */
export const killHitOf = (m: MoveRef) => KILL_HITS[`${m.char}-${m.move}`] ?? m.data.kill!;
/**
 * A hit near the percent where it starts to kill: half the questions a little above it, half a little below. Since
 * round 1005 the situation is the one the picture shows (killSetups.data.ts, lib/killSetup.ts): where the move's kill
 * hit really lands, and for a few moves (up airs and the like) with the victim in the air, launched from there.
 */
export function newKillQuestion(rand: () => number, hard = false): KillQuestion {
  const strong = killMoves();
  for (let i = 0; i < 200; i++) {
    const hit = pick(strong, rand);
    const victim = pick(DI_VICTIMS, rand);
    const stage = pick(STAGE_KEYS, rand);
    const setup = KILL_SETUPS[`${hit.char}-${hit.move}|${victim}`];
    if (!setup) continue;
    const vy = setup[4];
    const kill = killHitOf(hit);
    const noDiFrom = killPercent(kill, victim, stage, vy);
    if (noDiFrom === null || noDiFrom < 40 || noDiFrom > 160) continue; // the percents people actually die at
    const diFrom = killPercentBestDi(kill, victim, stage, vy);
    if (diFrom === null) continue;
    const killsFrom = hard ? diFrom : noDiFrom;
    const kills = rand() < 0.5;
    // Hard: a miss sits between the two answers when it can, where no DI dies and the best DI lives.
    const percent = Math.max(0, kills ? killsFrom + Math.floor(rand() * 25) : killsFrom - 1 - Math.floor(rand() * Math.max(6, hard ? killsFrom - noDiFrom + 6 : 22)));
    const { kb, angle } = launchOf(kill, percent, victim, vy);
    const noDi = fly(kb, angle, victim, 0, STAGES[stage], vy);
    const best = bestAnalogDi(kb, angle, victim, 0, STAGES[stage], vy);
    const flight = hard ? best.flight : noDi;
    // The stick to show: the best DI here, or, when nothing saves them at this percent, the DI that lasts longest
    // (the best one a percent under where it kills through DI).
    const last = launchOf(kill, diFrom - 1, victim, vy);
    const stickAngle = best.flight.ko ? bestAnalogDi(last.kb, last.angle, victim, 0, STAGES[stage], vy).stickAngle : best.stickAngle;
    if ((flight.ko !== null) !== kills) continue; // DI in play: just above the line isn't always a kill
    return { attacker: hit.char as MoveChar, move: hit.move, victim, stage, percent, killsFrom, kills, flight, hard, stickAngle, noDi, noDiFrom, diFrom };
  }
  throw new Error("no kill question could be made");
}

/** A Melee question in the shape the quiz screen shows (the same as Ultimate's, round 963). */
export const toKillView = (q: KillQuestion): KillView => ({ game: "melee", attacker: q.attacker, move: q.move, victim: q.victim, stage: STAGES[q.stage], stageKey: q.stage, percent: q.percent, killsFrom: q.killsFrom, kills: q.kills, flight: q.flight, hard: q.hard, stickAngle: q.stickAngle, noDi: q.noDi, noDiFrom: q.noDiFrom, diFrom: q.diFrom });
