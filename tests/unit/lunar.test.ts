// Games from Lunar Melee (round 1111): ids are checked before they're used, and another site's answer is read carefully.
import { describe, expect, it } from "vitest";
import { isLunarReplayId, isLunarSetId, lunarFromSearch, lunarSetId, lunarWatchPath, parseLunarSet } from "@/lib/lunar";

const ID = "6ab78a6e1dbcafcaf1248720";

describe("Lunar Melee games", () => {
  it("knows Lunar's ids, and which Smashy sets could have one", () => {
    expect(isLunarReplayId(ID)).toBe(true);
    expect(isLunarReplayId("../../etc")).toBe(false);
    expect(isLunarReplayId(ID.toUpperCase())).toBe(false);
    expect(isLunarSetId("sgg-106280010")).toBe(true);
    expect(isLunarSetId("dir-221f1ffb1aa9aa0a448d")).toBe(true);
    expect(isLunarSetId("sgg-1/../x")).toBe(false);
    expect(lunarSetId("startgg", "106280010")).toBe("sgg-106280010");
    expect(lunarSetId("parrygg", "106280010")).toBeNull();
    expect(lunarSetId("startgg", "preview_123")).toBeNull();
  });

  it("reads a set, keeping only well-formed games, in order", () => {
    const set = parseLunarSet({
      _id: "sgg-106280010",
      tournament: { key: "supernova-2026", name: "Supernova 2026" },
      round: "Losers Round 3",
      players: [{ name: "EggdogSpiral | Krudo", score: 3 }, { name: "BTE | n0ne", score: 1 }],
      games: [{ replayId: "6ab78a6e1dbcafcaf1248721", n: 2, winner: 1 }, { replayId: ID, n: 1, winner: 0 }, { replayId: "javascript:alert(1)", n: 3 }, null],
    });
    expect(set).toEqual({
      id: "sgg-106280010",
      tournament: "Supernova 2026",
      round: "Losers Round 3",
      players: ["EggdogSpiral | Krudo", "BTE | n0ne"],
      games: [{ replayId: ID, n: 1, winner: 0 }, { replayId: "6ab78a6e1dbcafcaf1248721", n: 2, winner: 1 }],
    });
    expect(parseLunarSet({ _id: "sgg-1", games: [] })).toBeNull();
    expect(parseLunarSet({ _id: "nope", games: [{ replayId: ID, n: 1 }] })).toBeNull();
    expect(parseLunarSet("<html>")).toBeNull();
  });

  it("makes and reads the player's address", () => {
    expect(lunarWatchPath(ID, "sgg-106280010")).toBe(`/replays/watch?lunar=${ID}&set=sgg-106280010`);
    expect(lunarWatchPath(ID, "bad id")).toBe(`/replays/watch?lunar=${ID}`);
    expect(lunarFromSearch(`?lunar=${ID}&set=sgg-106280010`)).toEqual({ replayId: ID, setId: "sgg-106280010" });
    expect(lunarFromSearch(`lunar=${ID}&set=%3Cscript%3E`)).toEqual({ replayId: ID, setId: null });
    expect(lunarFromSearch("?lunar=https://evil.example/x.slp")).toBeNull();
    expect(lunarFromSearch("")).toBeNull();
  });
});
