// Results from every offline Melee event (round 1700): which events and sets count, and a week's ratings.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
import { majorsDone, shouldContinue } from "@/lib/historyFillChain";
import { mainsOf } from "@/lib/majorRatings";
import { countsForRatings, meleeSet, rateWeek, type RawSet } from "@/lib/meleeResults";

const event = (over = {}) => ({ id: 1, name: "Melee Singles", numEntrants: 20, isOnline: false, teamRosterSize: { maxPlayers: 1 }, ...over });
const slot = (entrant: number, player: number, score: number | null) => ({ entrant: { id: entrant, participants: [{ gamerTag: `P${player}`, prefix: "", player: { id: player } }] }, standing: { stats: { score: { value: score } } } });
const set = (over: Partial<RawSet> = {}): RawSet => ({ id: 555, winnerId: 11, slots: [slot(11, 1, 3), slot(22, 2, 1)], games: null, ...over });
const pick = (entrant: number, name: string) => ({ entrant: { id: entrant }, character: { name } });

describe("Melee results", () => {
  it("counts offline singles events, and leaves side events out", () => {
    expect(countsForRatings(event())).toBe(true);
    expect(countsForRatings(event({ name: null, teamRosterSize: null }))).toBe(true);
    for (const over of [{ isOnline: true }, { isOnline: null }, { numEntrants: 3 }, { teamRosterSize: { maxPlayers: 2 } }, { name: "Melee Doubles" }, { name: "Melee Team Battle" }, { name: "Iron Man" }, { name: "Low Tier Melee" }]) expect(countsForRatings(event(over))).toBe(false);
  });

  it("turns a finished set into a row, with who each player used most", () => {
    const games = [{ selections: [pick(11, "Fox"), pick(22, "Mr. Game & Watch")] }, { selections: [pick(11, "Falco"), pick(22, "Mr. Game & Watch")] }, { selections: [pick(11, "Falco"), pick(22, "Random Character")] }];
    expect(meleeSet(set({ games }), 9)).toEqual({
      row: { set_id: 555, event_id: 9, p1: 1, p2: 2, winner: 1, s1: 3, s2: 1, c1: "falco", c2: "mr-game-and-watch" },
      players: [{ player_id: 1, tag: "P1", prefix: null }, { player_id: 2, tag: "P2", prefix: null }],
    });
    expect(meleeSet(set({ winnerId: 22, slots: [slot(11, 1, null), slot(22, 2, null)] }), 9)?.row).toMatchObject({ winner: 2, s1: null, s2: null, c1: null });
  });

  it("leaves out DQs, unplayed sets and anything without two known players", () => {
    for (const over of [{ id: "preview_1_2" }, { winnerId: null }, { slots: [slot(11, 1, 0), slot(22, 2, -1)] }, { slots: [slot(11, 1, 0), slot(22, 2, 0)] }, { slots: [slot(11, 1, 2), slot(22, 1, 0)] }, { slots: [slot(11, 1, 2)] }, { slots: [slot(11, 1, 2), { entrant: null, standing: null }] }]) expect(meleeSet(set(over), 9)).toBeNull();
  });

  it("rates a week from where each player was, and keeps count", () => {
    const first = rateWeek(1252, { sets: [[1, 2, 1], [1, 3, 1], [2, 3, 2]], players: [] }, 150);
    const by = new Map(first.map((r) => [r[0], r]));
    expect(by.get(1)![1]).toBeGreaterThan(1500);
    expect(by.get(2)![1]).toBeLessThan(1500);
    expect(by.get(1)!.slice(4)).toEqual([2, 2, null]); // too unsure for a peak yet
    // Two weeks off: less sure than they were, then surer for having played.
    const later = rateWeek(1255, { sets: [[1, 2, 2]], players: first.map((r) => [...r, 1252]) }, 400);
    const one = later.find((r) => r[0] === 1)!;
    expect(later.map((r) => r[0])).toEqual([1, 2]);
    expect(one[1]).toBeLessThan(by.get(1)![1]);
    expect(one.slice(4)).toEqual([3, 2, one[1]]);
    expect(rateWeek(1253, { sets: [], players: [] }, 150)).toEqual([]);
  });

  it("says who someone plays from counts, by the same rule as at majors", () => {
    expect(mainsOf([["marth", 3], ["fox", 9]])).toEqual(["fox", "marth"]);
    expect(mainsOf([["marth", 2], ["fox", 9]])).toEqual(["fox"]);
    expect(mainsOf([["fox", 1]])).toEqual([]);
    expect(mainsOf([])).toEqual([]);
  });

  it("keeps the chain going, without the majors once they're done", () => {
    const none = { saved: 0, standings: 0, brackets: 0, players: 0 };
    expect(shouldContinue(1, { ...none, melee: 3 })).toBe(true);
    expect(shouldContinue(1, { ...none, melee: 0 })).toBe(false);
    expect(majorsDone({ ...none, melee: 3 })).toBe(true);
    expect(majorsDone({ ...none, brackets: 1 })).toBe(false);
    expect(majorsDone(null)).toBe(false);
  });
});
