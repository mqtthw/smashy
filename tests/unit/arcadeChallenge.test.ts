import { describe, expect, it } from "vitest";
import { challengeCode, newSeed, readChallenge, seededStream, type Challenge } from "@/lib/arcadeChallenge";
import { newDuel, newMoveGuess } from "@/lib/frameGames";

describe("challenge a friend", () => {
  it("deals the same questions from the same seed, and others from another", () => {
    const round = (seed: number) => {
      const rand = seededStream(seed);
      return Array.from({ length: 10 }, () => [newDuel(rand), newMoveGuess(rand)]);
    };
    expect(round(12345)).toEqual(round(12345));
    expect(round(12345)).not.toEqual(round(12346));
    const r = seededStream(7);
    for (let i = 0; i < 100; i++) expect(r()).toBeLessThan(1);
  });

  it("puts a challenge in a link and reads it back", () => {
    const c: Challenge = { game: "pplus", hard: true, hits: false, seed: 4294967295, score: 7 };
    expect(readChallenge(`?c=${challengeCode(c)}`, 10)).toEqual(c);
    const seed = newSeed(() => 0.5);
    expect(readChallenge(`?game=x&c=${challengeCode({ game: "melee", hard: false, hits: true, seed, score: 10 })}`, 10)).toEqual({ game: "melee", hard: false, hits: true, seed, score: 10 });
  });

  it("ignores a link that isn't a challenge", () => {
    for (const s of ["", "?c=", "?c=hello", "?c=m00-zz-11", "?c=x00-1-5", "?c=m00-zzzzzzz-5", "?c=m00-1-5-9"]) expect(readChallenge(s, 10)).toBeNull();
  });
});

// Round 1362.
import { GAUNTLET, savedRun } from "@/lib/arcade";
describe("the daily gauntlet's saved answers", () => {
  it("reads today's answers and nothing from another day or a broken save", () => {
    expect(savedRun(JSON.stringify({ day: 15, answers: [true, false] }), 15)).toEqual([true, false]);
    expect(savedRun(JSON.stringify({ day: 14, answers: [true, false] }), 15)).toEqual([]);
    expect(savedRun("", 15)).toEqual([]);
    expect(savedRun("{oops", 15)).toEqual([]);
    expect(savedRun(JSON.stringify({ day: 15, answers: [true, "x", false, true, true, true, true, true] }), 15)).toHaveLength(GAUNTLET.length);
  });
});

// round 1364.
import { archiveDay } from "@/lib/arcade";
describe("an earlier day of the gauntlet", () => {
  it("takes only whole days before today", () => {
    expect(archiveDay("?day=7", 15)).toBe(7);
    expect(archiveDay("?day=15", 15)).toBe(0);
    expect(archiveDay("?day=99", 15)).toBe(0);
    expect(archiveDay("?day=0", 15)).toBe(0);
    expect(archiveDay("?day=2.5", 15)).toBe(0);
    expect(archiveDay("?day=abc", 15)).toBe(0);
    expect(archiveDay("", 15)).toBe(0);
  });
});

// Round 1370.
import { clipChallengeCode, gameSeed, readClipChallenge } from "@/lib/arcadeChallenge";
describe("a replay quiz challenge", () => {
  const a = "0123456789abcdef01234567";
  const b = "fedcba9876543210fedcba98";
  const c = { seed: 123456, score: 2, games: [{ id: a, stops: [900, 2400] }, { id: b, stops: [1500] }] };
  it("goes into a link and comes back the same", () => {
    expect(readClipChallenge(`?c=${clipChallengeCode(c)}`, 3)).toEqual(c);
  });
  it("is refused when it isn't whole", () => {
    expect(readClipChallenge(`?c=${clipChallengeCode(c)}`, 10)).toBeNull(); // not ten questions
    expect(readClipChallenge(`?c=${clipChallengeCode({ ...c, score: 9 })}`, 3)).toBeNull();
    expect(readClipChallenge("?c=abc.2.nothex-900", 1)).toBeNull();
    expect(readClipChallenge("?c=m00-abc12-6", 10)).toBeNull();
    expect(readClipChallenge("", 10)).toBeNull();
  });
  it("gives each game its own seed", () => {
    expect(gameSeed(1, a)).not.toBe(gameSeed(1, b));
    expect(gameSeed(1, a)).toBe(gameSeed(1, a));
  });
});

describe("signed-in daily scores", () => {
  it("counts days in a row up to today, or to yesterday when today isn't played", async () => {
    const { streakFromDays } = await import("@/lib/arcadeScores");
    expect(streakFromDays([15, 14, 13, 11], 15)).toBe(3);
    expect(streakFromDays([14, 13, 11], 15)).toBe(2);
    expect(streakFromDays([13, 12], 15)).toBe(0);
    expect(streakFromDays([], 15)).toBe(0);
  });

  it("scores a guessing puzzle by the tries left", async () => {
    const { puzzleScore, puzzleTries } = await import("@/lib/arcadeScores");
    expect(puzzleScore(true, 1, 5)).toBe(5);
    expect(puzzleScore(true, 5, 5)).toBe(1);
    expect(puzzleScore(false, 5, 5)).toBe(0);
    expect(puzzleTries(5, 5)).toBe(1);
    expect(puzzleTries(1, 6)).toBe(6);
    expect(puzzleTries(0, 6)).toBeNull();
  });
});
