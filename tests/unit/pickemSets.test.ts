import { describe, expect, it } from "vitest";
import type { RawPhase } from "@/lib/majorSets";
import { checkSetPick, crowdSplit, scoreSetPicks, setStatus, setWorths, toBracketSets, type RawBracketSet } from "@/lib/pickemSets";

const entrant = (id: number, name: string, seed: number, player = id + 1000) => ({ entrant: { id, name, initialSeedNum: seed, participants: [{ player: { id: player } }] }, standing: null });
const scored = (e: ReturnType<typeof entrant>, value: number) => ({ ...e, standing: { stats: { score: { value } } } });
function set(id: number | string, round: number, text: string, slots: RawBracketSet["slots"], extra: Partial<RawBracketSet> = {}, phase = 1): RawBracketSet {
  return { id, state: 1, startedAt: null, winnerId: null, fullRoundText: text, round, phaseGroup: { phase: { id: phase } }, slots, ...extra };
}
const phases = new Map<string, RawPhase>([
  ["1", { id: 1, name: "Top 64", phaseOrder: 2, numSeeds: 64 }],
  ["2", { id: 2, name: "Top 8", phaseOrder: 3, numSeeds: 8 }],
]);
const A = entrant(1, "C9 | Mang0", 3);
const B = entrant(2, "Zain", 1);

describe("pick'em set by set", () => {
  it("knows when a set can be picked", () => {
    expect(setStatus(set(1, 1, "Winners Round 1", [A, B]))).toBe("open");
    expect(setStatus(set(1, 1, "Winners Round 1", [A, { entrant: null, standing: null }]))).toBe("waiting");
    expect(setStatus(set(1, 1, "Winners Round 1", [A, B], { state: 6 }))).toBe("locked"); // called to a setup
    expect(setStatus(set(1, 1, "Winners Round 1", [A, B], { state: 2 }))).toBe("locked");
    expect(setStatus(set(1, 1, "Winners Round 1", [A, B], { startedAt: 1700000000 }))).toBe("locked");
    expect(setStatus(set(1, 1, "Winners Round 1", [scored(A, 1), scored(B, 0)]))).toBe("locked"); // a game reported
    expect(setStatus(set(1, 1, "Winners Round 1", [A, B], { state: 3, winnerId: 1 }))).toBe("done");
  });

  it("gives 3 for grand finals, 2 for top 8, 1 before", () => {
    const sets = [
      set(10, 4, "Winners Quarter-Final", [A, B]),
      set(11, 5, "Winners Semi-Final", [A, B]),
      set(12, -6, "Losers Round 6", [A, B]),
      set(13, -5, "Losers Round 5", [A, B]),
      set(14, -7, "Losers Quarter-Final", [A, B]),
      set(15, 8, "Grand Final", [A, B]),
      set(16, 9, "Grand Final Reset", [A, B]),
      set(20, -1, "Losers Round 1", [A, B], {}, 2),
    ];
    const w = setWorths(sets, phases);
    expect(Object.fromEntries(w)).toEqual({ "10": 1, "11": 2, "12": 2, "13": 1, "14": 2, "15": 3, "16": 3, "20": 2 });
  });

  it("orders the bracket, tidies tags and leaves out previews", () => {
    const out = toBracketSets([set(31, 2, "Winners Round 2", [A, B]), set("preview_1_2", 1, "Winners Round 1", [A, B]), set(30, -2, "Losers Round 2", [A, B]), set(29, 1, "Winners Round 1", [A, B], {}, 2)], phases);
    expect(out.map((s) => s.id)).toEqual(["31", "30", "29"]);
    expect(toBracketSets([set(61, 4, "Grand Final", [A, B], {}, 2), set(60, -7, "Losers Final", [A, B], {}, 2)], phases).map((s) => s.id)).toEqual(["60", "61"]);
    expect(out[0].sides[0]).toEqual({ entrantId: "1", tag: "Mang0", playerId: "1001", seed: 3 });
  });

  it("only takes a pick of one of the two players, while the set is open", () => {
    const [open] = toBracketSets([set(40, 1, "Winners Round 1", [A, B])], phases);
    const [locked] = toBracketSets([set(41, 1, "Winners Round 1", [A, B], { state: 2 })], phases);
    expect(checkSetPick(open, "1")).toBeNull();
    expect(checkSetPick(open, "3")).toBe("play.pickem.sets.err.player");
    expect(checkSetPick(locked, "1")).toBe("play.pickem.sets.err.locked");
    expect(checkSetPick(undefined, "1")).toBe("play.pickem.sets.err.notFound");
  });

  it("scores picks when sets finish", () => {
    const sets = new Map(
      toBracketSets(
        [
          set(50, 1, "Winners Round 1", [A, B], { state: 3, winnerId: 1 }),
          set(51, 8, "Grand Final", [A, B], { state: 3, winnerId: 2 }),
          set(52, 2, "Winners Round 2", [A, B], { state: 2 }),
        ],
        phases,
      ).map((s) => [s.id, s]),
    );
    const score = scoreSetPicks(
      [
        { setId: "50", pick: "1", worth: 1 },
        { setId: "51", pick: "2", worth: 3 },
        { setId: "52", pick: "1", worth: 1 },
        { setId: "53", pick: "1", worth: 1 },
      ],
      sets,
    );
    expect(score).toEqual({ points: 4, right: 2, wrong: 0, pending: 2 });
    expect(scoreSetPicks([{ setId: "51", pick: "1", worth: 3 }], sets)).toEqual({ points: 0, right: 0, wrong: 1, pending: 0 });
    // A DQ: start.gg names the player who goes through, but it scores nothing either way.
    const [dq] = toBracketSets([set(54, 1, "Winners Round 1", [scored(A, 0), scored(B, -1)], { state: 3, winnerId: 1 })], phases);
    expect(dq.status).toBe("done");
    expect(dq.winner).toBeNull();
    expect(scoreSetPicks([{ setId: "54", pick: "1", worth: 1 }, { setId: "54", pick: "2", worth: 1 }], new Map([["54", dq]]))).toEqual({ points: 0, right: 0, wrong: 0, pending: 0 });
    expect(crowdSplit(sets.get("50")!, [{ setId: "50", pick: "1" }, { setId: "50", pick: "2" }, { setId: "50", pick: "1" }, { setId: "51", pick: "1" }])).toEqual([2, 1]);
  });
});
