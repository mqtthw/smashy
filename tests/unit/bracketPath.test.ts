// A player's path through a bracket across both sides (round 1605).
import { describe, expect, it } from "vitest";
import { onePlayer, playerPath } from "@/lib/brackets/path";
import type { BracketRound, BracketSet, SetPlayer } from "@/lib/brackets/types";

const p = (id: string, score: number | null = null, won = false, prefix: string | null = null): SetPlayer => ({ entrantId: id, name: id, prefix, seed: null, score, won });
const set = (id: string, round: number, label: string, a: SetPlayer | null, b: SetPlayer | null, state: BracketSet["state"] = "done"): BracketSet => ({ id, identifier: id, round, roundLabel: label, winnersSide: round > 0, state, players: [a, b], waitingOn: [null, null], completedAt: null });
const round = (sets: BracketSet[]): BracketRound => ({ key: sets[0].id, label: sets[0].roundLabel, winnersSide: sets[0].winnersSide, round: sets[0].round, sets });

// Wizz wins a Winners set, loses the next, comes back through Losers to the grand final.
const rounds: BracketRound[] = [
  round([set("GF", 4, "Grand Final", p("Zain", 3, true), p("Wizzrobe", 1))]),
  round([set("L2", -2, "Losers Final", p("Wizzrobe", 3, true), p("moky", 2))]),
  round([set("L1", -1, "Losers Semi-Final", p("Aklo", 0), p("Wizzrobe", 3, true)), set("LX", -1, "Losers Semi-Final", p("Mango"), p("Mangle"), "pending")]),
  round([set("W2", 2, "Winners Final", p("Zain", 3, true), p("Wizzrobe", 2))]),
  round([set("W1", 1, "Winners Semi-Final", p("Wizzrobe", 3, true, "Envy"), p("Krudo", 0))]),
];

describe("playerPath", () => {
  it("goes Winners, then Losers, then the grand final, whatever order the rounds come in", () => {
    expect(playerPath(rounds, "Wizzrobe").map((s) => s.set.id)).toEqual(["W1", "W2", "L1", "L2", "GF"]);
  });
  it("marks only the Winners loss as the set that sent them to Losers", () => {
    expect(playerPath(rounds, "Wizzrobe").filter((s) => s.toLosers).map((s) => s.set.id)).toEqual(["W2"]);
  });
  it("gives the opponent from either slot", () => {
    expect(playerPath(rounds, "Wizzrobe").map((s) => s.opponent?.name)).toEqual(["Krudo", "Zain", "Aklo", "moky", "Zain"]);
  });
  it("has no drop mark in single elimination or for an unplayed set", () => {
    const single = [round([set("A", 1, "Semi-Final", p("a", 0), p("b", 2, true))])];
    expect(playerPath(single, "a")[0].toLosers).toBe(false);
    const open = [round([set("A", 1, "Winners Final", p("a"), p("b"), "live")]), round([set("B", -1, "Losers Final", null, null, "pending")])];
    expect(playerPath(open, "a")[0].toLosers).toBe(false);
  });
});

describe("onePlayer", () => {
  it("finds the one entrant a search means, by tag or sponsor and tag", () => {
    expect(onePlayer(rounds, "wizz")).toBe("Wizzrobe");
    expect(onePlayer(rounds, " Envy wizzrobe ")).toBe("Wizzrobe");
  });
  it("is null for nobody, for several players, and for an empty search", () => {
    expect(onePlayer(rounds, "nobody")).toBeNull();
    expect(onePlayer(rounds, "mang")).toBeNull();
    expect(onePlayer(rounds, "  ")).toBeNull();
  });
});
