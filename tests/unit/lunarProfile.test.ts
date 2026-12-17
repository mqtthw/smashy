// A player's stats from Lunar Melee by connect code (round 1525, src/lib/lunarProfile.ts): only checked fields, safe addresses.
import { describe, expect, it } from "vitest";
import { normalizeConnectCode, parseLunarProfile, profileUrl, winPercent } from "@/lib/lunarProfile";

const profile = (over: Record<string, unknown> = {}) => ({
  connectCode: "MANG#0",
  names: [{ name: "old", games: 3 }, { name: "mang", games: 100 }],
  games: 120,
  decided: 100,
  wins: 60,
  firstPlayed: "2020-10-14T02:15:33.000Z",
  lastPlayed: "2025-06-02T05:22:56.000Z",
  characters: [
    { characterId: 20, games: 80, decided: 70, wins: 40 }, // Falco
    { characterId: 2, games: 30, decided: 25, wins: 15 }, // Fox
    { characterId: 0, games: 5, decided: 3, wins: 3 }, // Captain Falcon
    { characterId: 26, games: 50, decided: 40, wins: 1 }, // Master Hand: not a fighter
    { characterId: 9, games: 2, decided: 2, wins: 2 }, // Marth: fourth, left out
  ],
  stages: [
    { stageId: 31, games: 40, decided: 35, wins: 20 },
    { stageId: 99, games: 90, decided: 80, wins: 1 },
    { stageId: 32, games: 20, decided: 20, wins: 10 },
  ],
  opponents: [
    { connectCode: "KOD#0", name: "KoDoRiN", games: 50, decided: 40, wins: 20 },
    { connectCode: "NULL#478", name: "null", games: 45, decided: 40, wins: 20 }, // no name
    { connectCode: "bad code", name: "x", games: 60, decided: 50, wins: 25 },
    { connectCode: "MANG#0", name: "me", games: 70, decided: 60, wins: 30 },
    { connectCode: "ZAIN#0", name: "", games: 10, decided: 10, wins: 11 }, // more wins than games: left out
  ],
  totals: { kills: 200, openings: 900, neutralWins: 300, oppNeutralWins: 200, lCancelSuccess: 90, lCancelFail: 10 },
  ...over,
});

describe("parseLunarProfile", () => {
  it("keeps the record, the most-played fighters and stages, and real opponents", () => {
    const p = parseLunarProfile(profile())!;
    expect(p).toMatchObject({ code: "MANG#0", name: "mang", games: 120, decided: 100, wins: 60, firstPlayed: "2020-10-14T02:15:33.000Z" });
    expect(p.characters.map((c) => c.key)).toEqual(["falco", "fox", "captain-falcon"]);
    expect(p.stages.map((s) => s.name)).toEqual(["Battlefield", "Final Destination"]);
    expect(p.opponents).toEqual([
      { code: "KOD#0", name: "KoDoRiN", games: 50, decided: 40, wins: 20 },
      { code: "NULL#478", name: null, games: 45, decided: 40, wins: 20 },
    ]);
    expect(p.openingsPerKill).toBe(4.5);
    expect(p.neutralWinRate).toBe(0.6);
    expect(p.lCancelRate).toBe(0.9);
  });

  it("turns down what isn't a profile with games", () => {
    expect(parseLunarProfile(null)).toBeNull();
    expect(parseLunarProfile({ error: "Player not found" })).toBeNull();
    expect(parseLunarProfile(profile({ connectCode: "<script>" }))).toBeNull();
    expect(parseLunarProfile(profile({ games: 0, decided: 0, wins: 0 }))).toBeNull();
    expect(parseLunarProfile(profile({ wins: 101 }))).toBeNull();
  });

  it("copes with missing parts", () => {
    const p = parseLunarProfile(profile({ names: "x", characters: null, stages: [1, "a"], opponents: {}, totals: { kills: 0 }, lastPlayed: "yesterday" }))!;
    expect(p).toMatchObject({ name: null, characters: [], stages: [], opponents: [], openingsPerKill: null, neutralWinRate: null, lCancelRate: null, lastPlayed: null });
  });
});

describe("connect codes", () => {
  it("reads them as people type them", () => {
    expect(normalizeConnectCode(" mang#0 ")).toBe("MANG#0");
    expect(normalizeConnectCode("mang-0")).toBe("MANG#0");
    expect(normalizeConnectCode("MANG＃0")).toBe("MANG#0");
    expect(normalizeConnectCode("mang")).toBeNull();
    expect(normalizeConnectCode("a b#1")).toBeNull();
  });

  it("puts only a connect code into the address", () => {
    expect(profileUrl("MANG#0")).toBe("https://api.lunarmelee.com/api/players/MANG%230/profile");
    expect(profileUrl("../x#1/")).toBeNull();
  });

  it("counts a win rate from games with a winner", () => {
    expect(winPercent({ games: 10, decided: 8, wins: 6 })).toBe(75);
    expect(winPercent({ games: 3, decided: 0, wins: 0 })).toBeNull();
  });
});
