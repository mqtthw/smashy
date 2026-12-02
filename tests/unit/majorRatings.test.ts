// Ratings from majors (round 1082): weekly Glicko-2 updates, the list's rules, climbers, upsets and tiers.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));

const { monthlyHistory, rateSets, ratingAt, ratingList, tierOf, weekOf, SETTLED_RD } = await import("@/lib/majorRatings");

const DAY = 86400_000;
const now = Date.UTC(2026, 10, 28);
const set = (a: string, b: string, winner: 1 | 2, daysAgo: number) => ({ a, b, aName: a.toUpperCase(), bName: b.toUpperCase(), winner, at: now - daysAgo * DAY, major: `m${daysAgo}`, majorName: `Major ${daysAgo}`, round: null });

describe("ratings from majors", () => {
  it("groups sets by week and raises winners", () => {
    expect(weekOf(Date.UTC(2026, 10, 23))).toBe(weekOf(Date.UTC(2026, 10, 29))); // Monday to Sunday
    const { players } = rateSets([set("a", "b", 1, 10), set("a", "c", 1, 10), set("b", "c", 1, 10)]);
    const a = players.get("a")!;
    expect(a.rating).toBeGreaterThan(1500);
    expect(players.get("c")!.rating).toBeLessThan(1500);
    expect(a.sets).toBe(2);
    expect(a.wins).toBe(2);
    expect(a.history).toHaveLength(1);
  });

  it("lists only settled, recent players, with their climb", () => {
    const sets = [];
    // "a" and "b" play many weeks; "a" wins more lately. "old" stopped two years ago.
    for (let w = 0; w < 40; w++) {
      sets.push(set("a", "b", w > 25 ? 1 : w % 2 ? 1 : 2, 300 - w * 7));
      sets.push(set("old", "b", 2, 900 - w * 7));
    }
    const { players } = rateSets(sets);
    const list = ratingList(players.values(), now);
    expect(list.map((r) => r.playerId)).not.toContain("old");
    expect(list.every((r) => r.rd < SETTLED_RD)).toBe(true);
    expect(list[0].playerId).toBe("a");
    expect(list[0].rank).toBe(1);
    expect(list[0].climb).toBeGreaterThan(0);
    expect(ratingAt(players.get("a")!, now - 1000 * DAY)).toBeNull();
  });

  it("finds upsets only between players whose ratings meant something", () => {
    const sets = [];
    for (let w = 0; w < 30; w++) {
      sets.push(set("top", "mid", 1, 400 - w * 7));
      sets.push(set("mid", "low", 1, 400 - w * 7));
      sets.push(set("top", "low", 1, 400 - w * 7));
    }
    sets.push(set("low", "top", 1, 10));
    sets.push(set("new", "top", 1, 10)); // a first set: no upset
    const { upsets } = rateSets(sets);
    expect(upsets.some((u) => u.winnerId === "low" && u.loserId === "top" && u.chance < 0.3)).toBe(true);
    expect(upsets.some((u) => u.winnerId === "new")).toBe(false);
  });

  it("bands ranks into tiers", () => {
    expect(tierOf(1, 200)).toBe("s");
    expect(tierOf(10, 200)).toBe("a");
    expect(tierOf(30, 200)).toBe("b");
    expect(tierOf(80, 200)).toBe("c");
    expect(tierOf(150, 200)).toBe("d");
    expect(tierOf(1, 71)).toBe("s"); // a short list still has an S
  });

  it("keeps the last rating of each month, for the player page", () => {
    const h: [number, number][] = [[Date.UTC(2023, 0, 2), 1400], [Date.UTC(2026, 9, 5), 1500], [Date.UTC(2026, 9, 26), 1550], [Date.UTC(2026, 10, 9), 1600]];
    expect(monthlyHistory(h, now, 3)).toEqual([[Date.UTC(2026, 9, 1), 1550], [Date.UTC(2026, 10, 1), 1600]]);
  });

  it("counts characters against the ratings only when both ratings were sure", () => {
    const sets = [];
    for (let w = 0; w < 30; w++)
      for (let k = 0; k < 4; k++) {
        sets.push({ ...set("top", "low", 1, 400 - w * 7), ca: "fox", cb: "samus" });
        sets.push({ ...set("low", "mid", 2, 400 - w * 7), ca: "samus", cb: "falco" });
        sets.push({ ...set("top", "mid", k ? 1 : 2, 400 - w * 7), ca: "peach", cb: "falco" });
      }
    sets.push({ ...set("x", "y", 1, 5), ca: "fox", cb: "marth" }); // two first sets: not counted
    const { characters } = rateSets(sets);
    const fox = characters.find((c) => c.key === "fox")!;
    expect(characters.find((c) => c.key === "marth")).toBeUndefined();
    expect(fox.sets).toBeGreaterThan(0);
    expect(fox.wins).toBe(fox.sets);
    expect(fox.expected).toBeLessThan(fox.sets);
    const samus = characters.find((c) => c.key === "samus")!;
    expect(samus.wins).toBe(0);
  });
});
