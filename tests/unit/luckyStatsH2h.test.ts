// Lucky Stats head-to-heads (round 1118, src/lib/luckyStatsH2h.ts): only a checked answer about exactly these two.
import { describe, expect, it } from "vitest";
import { luckyH2hPlayed, parseLuckyH2h } from "@/lib/luckyStatsH2h";

const answer = (p1: unknown, p2: unknown, m: Record<string, unknown> = { ok: true, player1Wins: 3, player2Wins: 1 }) => ({
  players: [
    { id: p1, elo: 2100.4 },
    { id: p2, elo: 1950 },
  ],
  matchup: m,
});

describe("parseLuckyH2h", () => {
  it("reads the record in the order asked", () => {
    expect(parseLuckyH2h(answer("11", "22"), "11", "22")).toEqual({ aWins: 3, bWins: 1, aElo: 2100.4, bElo: 1950 });
  });

  it("swaps wins and ratings when the answer lists them the other way round", () => {
    expect(parseLuckyH2h(answer(22, 11), "11", "22")).toEqual({ aWins: 1, bWins: 3, aElo: 1950, bElo: 2100.4 });
  });

  it("refuses an answer about someone else", () => {
    expect(parseLuckyH2h(answer("11", "33"), "11", "22")).toBeNull();
  });

  it("refuses a matchup Lucky Stats couldn't work out", () => {
    expect(parseLuckyH2h(answer("11", "22", { ok: false }), "11", "22")).toBeNull();
  });

  it("refuses odd win counts", () => {
    expect(parseLuckyH2h(answer("11", "22", { ok: true, player1Wins: 1.5, player2Wins: 0 }), "11", "22")).toBeNull();
    expect(parseLuckyH2h(answer("11", "22", { ok: true, player1Wins: -1, player2Wins: 0 }), "11", "22")).toBeNull();
    expect(parseLuckyH2h(answer("11", "22", { ok: true, player1Wins: "2", player2Wins: 0 }), "11", "22")).toBeNull();
  });

  it("drops a rating that isn't a sensible number but keeps the record", () => {
    const json = { players: [{ id: "11", elo: "high" }, { id: "22" }], matchup: { ok: true, player1Wins: 0, player2Wins: 2 } };
    expect(parseLuckyH2h(json, "11", "22")).toEqual({ aWins: 0, bWins: 2, aElo: null, bElo: null });
  });

  it("refuses anything that isn't two players", () => {
    expect(parseLuckyH2h(null, "11", "22")).toBeNull();
    expect(parseLuckyH2h({ players: [{ id: "11" }], matchup: { ok: true, player1Wins: 1, player2Wins: 0 } }, "11", "22")).toBeNull();
  });
});

describe("luckyH2hPlayed", () => {
  it("is true only when they've played", () => {
    expect(luckyH2hPlayed({ aWins: 0, bWins: 0, aElo: null, bElo: null })).toBe(false);
    expect(luckyH2hPlayed({ aWins: 0, bWins: 1, aElo: null, bElo: null })).toBe(true);
    expect(luckyH2hPlayed(null)).toBe(false);
  });
});
