// Seeding by rating (round 1085): only rated entrants move, within the spots they hold; the rest keep their seed.
import { describe, expect, it } from "vitest";
import { seedByRating } from "@/lib/seedByRating";

const e = (name: string, seed: number | null, playerId: string | null = name) => ({ entrantId: name, name, seed, playerId });

describe("seeding by rating", () => {
  it("reorders rated entrants in their own spots and leaves the rest", () => {
    const rows = seedByRating([e("a", 1), e("x", 2, null), e("b", 3), e("y", 4), e("c", 5)], new Map([["a", { rating: 1600, rd: 80 }], ["b", { rating: 1900, rd: 80 }], ["c", { rating: 1700, rd: 80 }]]));
    expect(rows.map((r) => r.name)).toEqual(["b", "x", "c", "y", "a"]);
    expect(rows.map((r) => r.suggested)).toEqual([1, 2, 3, 4, 5]);
    expect(rows[0].moved).toBe(2); // b: 3rd → 1st
    expect(rows[4].moved).toBe(-4); // a: 1st → 5th
    expect(rows[1].moved).toBeNull(); // x has no rating
  });

  it("puts entrants with no seed last, and changes nothing with no ratings", () => {
    const rows = seedByRating([e("z", null), e("a", 2), e("b", 1)], new Map());
    expect(rows.map((r) => r.name)).toEqual(["b", "a", "z"]);
    expect(rows.every((r) => r.moved === null)).toBe(true);
  });
});

describe("before the seeds are set", () => {
  const ratings = new Map([["mid", { rating: 1700, rd: 80 }], ["top", { rating: 1900, rd: 80 }]]);
  it("puts rated entrants first, best first, with no moves", () => {
    const rows = seedByRating([e("a", null), e("b", null, null), e("mid", null), e("top", null)], ratings);
    expect(rows.map((x) => x.name)).toEqual(["top", "mid", "a", "b"]);
    expect(rows.map((x) => x.suggested)).toEqual([1, 2, 3, 4]);
    expect(rows.every((x) => x.moved === null)).toBe(true);
  });
  it("keeps seeded entrants ahead of late ones", () => {
    expect(seedByRating([e("late", null), e("mid", null), e("s2", 2), e("s1", 1)], ratings).map((x) => x.name)).toEqual(["s1", "s2", "mid", "late"]);
  });
});

describe("event strength", () => {
  it("averages the best eight and all rated entrants, or says nothing with too few", async () => {
    const { eventStrength } = await import("@/lib/seedByRating");
    const rows = [2000, 1900, 1800, 1700, 1600, 1500, 1400, 1300, 1000].map((r) => ({ rating: { rating: r, rd: 80 } }));
    expect(eventStrength([...rows, { rating: null }])).toEqual({ top: 1650, all: 1578, rated: 9 });
    expect(eventStrength(rows.slice(0, 5))).toBeNull();
  });
});
