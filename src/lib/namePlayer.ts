// Name the player (docs/arcade-games-plan.md game 3; Matthew chose "Checked top-player list"): a few seconds of a top
// player's real Slippi game from Lunar Melee, the names hidden; pick who it is from four. The players are Smashy's own
// list in namePlayer.data.ts: the Melee players with the most major top 8s since 2023 in Smashy's majors, each with
// the Slippi connect code(s) checked on Lunar (named as them, mostly playing their main). The game is found by
// their code, so the answer is always who was really playing.
//
// Pure: the question from a game already read for watching (lib/replayWatch.ts).

import { NAME_PLAYERS, type NamePlayer } from "@/lib/namePlayer.data";
import type { Watch } from "@/lib/replayWatch";

/** Shown before the punish the clip is built around (5 seconds) and after it starts (4 seconds). */
export const BEFORE = 300;
export const AFTER = 240;

export type NameQuestion = {
  from: number;
  to: number;
  /** Plays on a loop until it's answered: there's no stop. */
  stop: number;
  loop: true;
  /** The port of the player to name, and the names shown instead of the real ones (character and port). */
  port: number;
  names: Record<number, string>;
  answer: NamePlayer;
  /** Four, the answer among them, in the order they're shown. */
  choices: NamePlayer[];
};

/** Which listed player a connect code belongs to. */
export function playerByCode(code: string | null, list: readonly NamePlayer[] = NAME_PLAYERS): NamePlayer | null {
  if (!code) return null;
  return list.find((p) => p.codes.includes(code.toUpperCase())) ?? null;
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Four choices: the answer and three others, those who play the same character first (so it isn't a giveaway). */
export function nameChoices(answer: NamePlayer, character: string | null, random: () => number, list: readonly NamePlayer[] = NAME_PLAYERS): NamePlayer[] {
  const others = list.filter((p) => p.id !== answer.id);
  const same = shuffle(others.filter((p) => character && p.characters.includes(character)), random);
  const rest = shuffle(others.filter((p) => !same.includes(p)), random);
  return shuffle([answer, ...[...same, ...rest].slice(0, 3)], random);
}

/**
 * The question a game gives: the listed player in it (one-on-one only; the first listed if both are), a clip around
 * one of their punishes picked at random (or the middle of the game when they have none), names shown as the
 * character and port. Null when no listed player is in the game. `characterOf`: a character's name from Slippi's number.
 */
export function nameQuestion(w: Pick<Watch, "events" | "tracks" | "frames">, characterOf: (id: number) => string | null, random: () => number = Math.random, list: readonly NamePlayer[] = NAME_PLAYERS): NameQuestion | null {
  const players = w.tracks.filter((t) => !t.follower);
  if (players.length !== 2) return null;
  const target = players.find((t) => playerByCode(t.code, list));
  if (!target) return null;
  const answer = playerByCode(target.code, list)!;
  const theirs = w.events.filter((e) => e.kind === "punish" && e.attacker === target.port && e.start >= BEFORE && e.start + AFTER < w.frames);
  const at = theirs.length ? (theirs[Math.floor(random() * theirs.length)] as { start: number }).start : Math.floor(w.frames / 2);
  const from = Math.max(0, at - BEFORE);
  const to = Math.min(w.frames - 1, at + AFTER);
  const names: Record<number, string> = {};
  for (const t of players) names[t.port] = `${characterOf(t.character) ?? "?"} (P${t.port})`;
  const character = characterOf(target.character);
  return { from, to, stop: to, loop: true, port: target.port, names, answer, choices: nameChoices(answer, character, random, list) };
}
