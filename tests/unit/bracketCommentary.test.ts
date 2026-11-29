// The start.gg commentator page's logic (round 1071): which set to show, the other sets, and a player's run.
import { describe, expect, it } from "vitest";
import { otherSets, pickCommentarySet, runOf, runRecord } from "@/lib/brackets/commentary";
import type { Bracket, BracketSet, SetPlayer } from "@/lib/brackets/types";

const p = (id: string, score: number | null = null, won = false): SetPlayer => ({ entrantId: id, name: id.toUpperCase(), prefix: null, seed: null, score, won });
const s = (id: string, round: number, state: BracketSet["state"], a: SetPlayer | null, b: SetPlayer | null, completedAt: number | null = null): BracketSet => ({
  id, identifier: null, round, roundLabel: `R${round}`, winnersSide: round > 0, state, players: [a, b], waitingOn: [null, null], completedAt,
});
const bracket = (sets: BracketSet[]): Bracket => ({
  event: { source: "startgg", eventId: "1", eventName: "Melee Singles", game: "melee", tournamentName: "T", tournamentSlug: null, sourceUrl: "", groups: [] },
  groupId: "g", type: "double", rounds: [{ key: "all", label: "", winnersSide: true, round: 1, sets }], live: true, finished: false,
});

const b = bracket([
  s("1", 1, "done", p("a", 2, true), p("b", 0), 100),
  s("2", 1, "done", p("c", 2, true), p("d", 1), 110),
  s("3", 2, "live", p("a"), p("c")),
  s("4", -1, "live", p("b"), p("d")),
  s("5", 3, "pending", p("x"), null),
  s("6", -2, "pending", p("e"), p("f")),
  s("7", 2, "done", p("g", -1), p("h", 0, true), 120),
]);

describe("start.gg commentator page", () => {
  it("shows the picked set, else the deepest live set, else the next ready one", () => {
    expect(pickCommentarySet(b, "6")?.id).toBe("6");
    expect(pickCommentarySet(b, "5")?.id).toBe("3"); // a set without both players can't be picked
    expect(pickCommentarySet(b)?.id).toBe("3"); // round 2 beats losers round 1
    expect(pickCommentarySet(bracket([s("6", -2, "pending", p("e"), p("f"))]))?.id).toBe("6");
    expect(pickCommentarySet(bracket([s("1", 1, "done", p("a", 2, true), p("b", 0))]))).toBeNull();
  });

  it("lists the other sets with both players, live first", () => {
    expect(otherSets(b, pickCommentarySet(b)).map((x) => x.id)).toEqual(["4", "6"]);
  });

  it("gives a player's run in the order played, with DQs out of the record", () => {
    expect(runOf(b, "a").map((r) => [r.opponent, r.won, r.score])).toEqual([["B", true, [2, 0]]]);
    const h = runOf(b, "h");
    expect(h[0].dq).toBe(true);
    expect(runRecord(h)).toEqual({ wins: 0, losses: 0 });
    expect(runRecord(runOf(b, "d"))).toEqual({ wins: 0, losses: 1 });
  });
});

describe("bracket path (round 1075)", () => {
  it("lists a player's sets so far, then the projected ones, winners side first", async () => {
    const { pathOf, entrantsBySeed } = await import("@/lib/brackets/commentary");
    const seeded = (id: string, seed: number, score: number | null = null, won = false): SetPlayer => ({ ...p(id, score, won), seed });
    const br = bracket([
      { ...s("1", 1, "done", seeded("a", 1, 2, true), seeded("d", 4, 0), 100), identifier: "A" },
      { ...s("2", 1, "pending", seeded("b", 2), seeded("c", 3)), identifier: "B" },
      { ...s("3", 2, "pending", seeded("a", 1), null), identifier: "C", waitingOn: [null, "Winner of B"] },
    ]);
    const slots = new Map([["3", [seeded("a", 1), seeded("b", 2)] as [SetPlayer, SetPlayer]]]);
    const path = pathOf(br, "a", slots);
    expect(path.map((x) => [x.id, x.opponent?.entrantId, x.projected, x.won])).toEqual([["1", "d", false, true], ["3", "b", true, null]]);
    expect(entrantsBySeed(br).map((x) => x.entrantId)).toEqual(["a", "b", "c", "d"]);
  });
});
