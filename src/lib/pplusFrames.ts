// Project+ in the Arcade's frame quizzes (round 1193, Matthew: "Yes, frame quiz"): Which is faster? and Guess the
// move. The moves come from pplusMoves.data.ts (made by tools/pplus/build-frames.mjs from Matthew's copy of
// Project+ 3.2.1; the tool says how each rule was checked against Melee's frames). The questions are made here as
// plain data and worded by FrameQuiz.tsx. Loaded only when a Project+ round starts.
import { newDuel, newMoveGuess, type Duel, type MoveGuess, type MoveRef, type MoveTable } from "./frameGames";
import type { MoveData, MoveKey } from "./meleeMoves.data";
import { PPLUS_FRAME_MOVES, type PplusPackedMove } from "./pplusMoves.data";

/** A move's frames, as the Melee quizzes have them (no knockback numbers: Does it kill? has its own). */
export function unpackPplus([total, hits]: PplusPackedMove): MoveData {
  return { start: hits[0][0], end: hits[hits.length - 1][1], total, damage: Math.max(...hits.map((h) => h[2])), hits, kill: null };
}

export const PPLUS_FRAMES: Record<string, Partial<Record<MoveKey, MoveData>>> = Object.fromEntries(
  Object.entries(PPLUS_FRAME_MOVES).map(([char, moves]) => [char, Object.fromEntries(Object.entries(moves).map(([key, packed]) => [key, unpackPplus(packed!)]))]),
);

export const pplusAllMoves = (): MoveRef[] => Object.entries(PPLUS_FRAMES).flatMap(([char, moves]) => Object.entries(moves).map(([move, data]) => ({ char, move: move as MoveKey, data: data! })));

/** Which is faster?, from Project+'s moves. */
export const newPplusDuel = (rand: () => number): Duel => newDuel(rand, pplusAllMoves());
/** Guess the move, from one Project+ fighter's moves. */
export const newPplusMoveGuess = (rand: () => number): MoveGuess => newMoveGuess(rand, PPLUS_FRAMES as MoveTable);
