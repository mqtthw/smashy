import { describe, expect, it } from "vitest";
import { bracketLinks, treeOrder } from "@/lib/brackets/links";
import type { BracketRound, BracketSet, SetPlayer } from "@/lib/brackets/types";

const p = (name: string, won = false): SetPlayer => ({ entrantId: name, name, prefix: null, seed: null, score: null, won });
const set = (id: string, players: [SetPlayer | null, SetPlayer | null], waitingOn: [string | null, string | null] = [null, null], state: BracketSet["state"] = "pending"): BracketSet => ({
  id, identifier: id, round: 1, roundLabel: "R", winnersSide: true, state, players, waitingOn, completedAt: null,
});
const round = (key: string, sets: BracketSet[]): BracketRound => ({ key, label: key, winnersSide: true, round: 1, sets });

describe("bracket tree lines (round 1570)", () => {
  it("joins an unplayed set to the sets it waits on", () => {
    const rounds = [round("w1", [set("A", [p("One"), p("Four")]), set("B", [p("Two"), p("Three")])]), round("w2", [set("C", [null, null], ["Winner of A", "Winner of B"])])];
    expect(bracketLinks(rounds)).toEqual([
      { from: "A", to: "C", slot: 0 },
      { from: "B", to: "C", slot: 1 },
    ]);
  });

  it("joins a played slot to the set that player won, even past a round they skipped", () => {
    const rounds = [
      round("w1", [set("A", [p("One", true), p("Four")], [null, null], "done")]),
      round("w2", [set("B", [p("Two"), p("Three")])]),
      round("w3", [set("C", [p("One"), null], [null, "Winner of B"])]),
    ];
    expect(bracketLinks(rounds)).toEqual([
      { from: "A", to: "C", slot: 0 },
      { from: "B", to: "C", slot: 1 },
    ]);
  });

  it("draws nothing for players dropping in from the other side, or from nowhere", () => {
    const rounds = [round("l1", [set("D", [p("Four"), p("Three")])]), round("l2", [set("E", [p("Five"), null], [null, "Loser of C"])])];
    expect(bracketLinks(rounds)).toEqual([]);
  });

  it("uses the latest set a player won, and each set feeds only one place", () => {
    const rounds = [
      round("w1", [set("A", [p("One", true), p("Four")], [null, null], "done")]),
      round("w2", [set("B", [p("One", true), p("Two")], [null, null], "done")]),
      round("w3", [set("C", [p("One"), p("One")])]), // odd data: the same player twice
    ];
    expect(bracketLinks(rounds)).toEqual([
      { from: "A", to: "B", slot: 0 },
      { from: "B", to: "C", slot: 0 },
    ]);
  });

  it("orders each round so a set sits level with the sets that feed it", () => {
    const done = (id: string, w: string, l: string) => set(id, [p(w, true), p(l)], [null, null], "done");
    const rounds = [
      round("w1", [done("A", "1", "8"), done("B", "4", "5"), done("C", "2", "7"), done("D", "3", "6")]),
      // Listed the wrong way round, as start.gg did: the set fed by C and D first.
      round("w2", [set("AA", [p("2"), p("3")]), set("Y", [p("1"), p("4")])]),
      round("w3", [set("Z", [null, null], ["Winner of AA", "Winner of Y"])]),
    ];
    expect(treeOrder(rounds).map((r) => r.sets.map((s) => s.id))).toEqual([["A", "B", "C", "D"], ["Y", "AA"], ["Z"]]);
  });

  it("keeps a set nothing feeds where it was listed", () => {
    const rounds = [round("l1", [set("A", [p("1", true), p("2")], [null, null], "done")]), round("l2", [set("B", [p("5"), p("6")]), set("C", [p("1"), p("7")]), set("D", [p("8"), p("9")])])];
    expect(treeOrder(rounds)[1].sets.map((s) => s.id)).toEqual(["B", "C", "D"]);
  });

  it("ignores a 'Winner of' label that points at the same or a later round", () => {
    const rounds = [round("w1", [set("A", [null, null], ["Winner of B", null]), set("B", [p("Two"), p("Three")])])];
    expect(bracketLinks(rounds)).toEqual([]);
  });
});
