// Reading Lucky Stats' player answers (round 1113): only checked fields, nothing odd from another site.
import { describe, expect, it } from "vitest";
import { luckyHasStats, parseLuckyPlayer } from "@/lib/luckyStatsPlayer";

// The example from luckystats.gg/api-docs (players/resolve), cut down.
const example = {
  player: {
    id: "101",
    gamerTag: "Cody Schwab",
    url: "https://luckystats.gg/player/101",
    primaryRegion: "Michigan",
    regionRank: 1,
    elo: 2385.4,
    eloRank: 1,
    luckyRank: { rank: 1, points: 5400 },
    playerClass: { key: "world-class", name: "World Class", minPoints: 2500 },
    mainCharacter: "Fox",
    advancedStats: { opkPlus: 124.8, defPlus: 118.2, neutralPlus: 121.5, overallPlus: 138.4, games: 310 },
  },
};

describe("parseLuckyPlayer", () => {
  it("reads the documented example", () => {
    expect(parseLuckyPlayer(example)).toEqual({
      id: "101",
      url: "https://luckystats.gg/player/101",
      elo: 2385.4,
      eloRank: 1,
      points: 5400,
      pointsRank: 1,
      className: "World Class",
      region: "Michigan",
      regionRank: 1,
      main: "Fox",
      advanced: { opk: 124.8, def: 118.2, neutral: 121.5, overall: 138.4, games: 310 },
    });
  });

  it("links to Lucky Stats only, building the link from the id otherwise", () => {
    expect(parseLuckyPlayer({ player: { ...example.player, url: "https://evil.example/x" } })?.url).toBe("https://luckystats.gg/player/101");
    expect(parseLuckyPlayer({ player: { ...example.player, url: "javascript:alert(1)", id: "../x" } })).toBeNull();
  });

  it("drops fields of the wrong shape", () => {
    const p = parseLuckyPlayer({
      player: { ...example.player, elo: "2385", eloRank: 0, primaryRegion: "<b>x</b>", playerClass: { name: "x".repeat(200) }, advancedStats: { opkPlus: 1 } },
    });
    expect(p).toMatchObject({ elo: null, eloRank: null, region: null, className: null, advanced: null });
  });

  it("is not a player without a player object", () => {
    expect(parseLuckyPlayer(null)).toBeNull();
    expect(parseLuckyPlayer({ error: "not found" })).toBeNull();
    expect(parseLuckyPlayer({ player: [] })).toBeNull();
  });

  it("needs a rating or points to be worth a card", () => {
    expect(luckyHasStats(parseLuckyPlayer(example))).toBe(true);
    expect(luckyHasStats(parseLuckyPlayer({ player: { id: "5" } }))).toBe(false);
    expect(luckyHasStats(null)).toBe(false);
  });
});
