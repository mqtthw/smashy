import { describe, expect, it } from "vitest";
import { direction, matchupLinks, STAT_PRACTICE, topicOf, trainerTitle, trend, TREND_MIN } from "@/lib/replayNext";
import type { ReplayGame, ReplayPlayer, ReplayTotals } from "@/lib/slippiStats";

const player = (code: string, character: string, won: boolean, kills: number): ReplayPlayer =>
  ({
    code, name: code, character, won, kills,
    openingsPerKill: { count: 4, total: 1 }, damagePerOpening: { count: 60, total: 4 }, neutralWins: { count: kills, total: 10 },
    counterHits: { count: 1, total: 10 }, inputsPerMinute: { count: 300, total: 1 }, lCancels: { success: 8, fail: 2 },
  }) as unknown as ReplayPlayer;
const game = (i: number, kills: number): ReplayGame => ({
  file: `g${i}.slp`, startAt: new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString(), stage: "Battlefield", frames: 3600 * 4,
  players: [player("ME#1", "Marth", true, kills), player("OPP#2", "Jigglypuff", false, 1)],
});

describe("practice links", () => {
  it("point at real topics and trainers", () => {
    for (const s of STAT_PRACTICE) {
      expect(topicOf(s.topic), s.stat).not.toBeNull();
      for (const tr of s.trainers) expect(trainerTitle(tr), tr).not.toBeNull();
    }
  });
});

describe("trend", () => {
  it("needs enough dated games on each side", () => {
    expect(trend(Array.from({ length: TREND_MIN * 2 - 1 }, (_, i) => game(i, 3)), "ME#1")).toBeNull();
  });
  it("compares the newest games with the ones just before", () => {
    const games = [...Array.from({ length: 30 }, (_, i) => game(i, 2)), ...Array.from({ length: 30 }, (_, i) => game(100 + i, 6))];
    const t = trend(games, "ME#1")!;
    expect(t.n).toBe(30);
    expect(t.recent.neutralWinRate).toBeGreaterThan(t.before.neutralWinRate!);
  });
});

describe("direction", () => {
  it("knows which way is better", () => {
    expect(direction(5, 4, false)).toBe("worse");
    expect(direction(3, 4, false)).toBe("better");
    expect(direction(0.5, 0.4, true)).toBe("better");
    expect(direction(0.401, 0.4, true)).toBe("same");
    expect(direction(null, 0.4, true)).toBeNull();
  });
});

describe("matchupLinks", () => {
  const totals = (mine: string, opps: string[]) =>
    ({ byCharacter: [{ name: mine, games: 9, wins: 5, losses: 4 }], byOpponentCharacter: opps.map((name, i) => ({ name, games: 9 - i, wins: 1, losses: 1 })) }) as unknown as ReplayTotals;
  it("opens each matchup from the most played character, leaving out the mirror", () => {
    const { main, links } = matchupLinks(totals("Marth", ["Jigglypuff", "Marth", "Captain Falcon", "Mr. Game & Watch"]));
    expect(main).toBe("marth");
    expect(links.map((l) => l.href)).toEqual(["/games/melee/marth/vs/jigglypuff", "/games/melee/marth/vs/captain-falcon", "/games/melee/marth/vs/mr-game-and-watch"]);
  });
});
