import { describe, expect, it } from "vitest";
import { buildLeagueSets, mergeSetupRows, roundRobinWeeks, suggestDivisions, suggestedDivisionCount, weekDeadline } from "@/lib/leagueSchedule";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const key = (a: string, b: string) => [a, b].sort().join("-");

describe("league divisions (round 465)", () => {
  it("puts the best seeds in Division 1, sizes differing by at most one", () => {
    const players = [5, 1, null, 3, 2, 4, 7].map((seed, i) => ({ id: `p${i}`, seed }));
    const split = suggestDivisions(players, 2);
    expect(split.map((d) => d.length)).toEqual([4, 3]);
    expect(split[0].map((p) => p.seed)).toEqual([1, 2, 3, 4]);
    expect(split[1].map((p) => p.seed)).toEqual([5, 7, null]);
  });
  it("suggests about 8 players a division", () => {
    expect([1, 7, 12, 18, 30].map(suggestedDivisionCount)).toEqual([1, 1, 2, 2, 4]);
  });
});

describe("someone signs up while the organizer sets the league up", () => {
  const row = (userId: string, seed: number | null, division: number | null) => ({ userId, seed, division });
  it("adds them last, without a division, and keeps what was typed", () => {
    const typed = [row("b", 1, 1), row("a", 2, 2)];
    expect(mergeSetupRows(typed, [row("a", null, null), row("b", null, null), row("c", null, null)])).toEqual([row("b", 1, 1), row("a", 2, 2), row("c", null, null)]);
  });
  it("drops someone who left", () => {
    expect(mergeSetupRows([row("b", 1, 1), row("a", 2, 2)], [row("a", null, null)])).toEqual([row("a", 2, 2)]);
  });
});

describe("weekly round robin (round 465)", () => {
  it("meets everyone once before repeating, everyone plays each week (even size)", () => {
    const weeks = roundRobinWeeks(ids(6), 5);
    const seen = new Set<string>();
    for (const week of weeks) {
      expect(week).toHaveLength(3);
      expect(new Set(week.flat()).size).toBe(6);
      for (const [a, b] of week) seen.add(key(a, b));
    }
    expect(seen.size).toBe(15); // all 6*5/2 pairs
  });
  it("gives one bye a week in an odd division, and each player sits out once per cycle", () => {
    const weeks = roundRobinWeeks(ids(5), 5);
    const byes = weeks.map((w) => ids(5).find((p) => !w.flat().includes(p)));
    expect(weeks.every((w) => w.length === 2)).toBe(true);
    expect(new Set(byes).size).toBe(5);
  });
  it("starts over when there are more weeks than opponents", () => {
    const weeks = roundRobinWeeks(ids(4), 6);
    expect(key(...weeks[3][0])).toBe(key(...weeks[0][0]));
  });
  it("closes each week seven days after the last one", () => {
    const start = Date.parse("2026-11-16T06:00:00Z");
    expect(weekDeadline(start, 1).toISOString()).toBe("2026-11-23T05:59:59.000Z");
  });
});

describe("starting a league (scheduled review, 2026-11-29)", () => {
  const entry = (user_id: string, division: number | null, seed: number | null = null, created_at = "2026-11-01T00:00:00Z") => ({ user_id, division, seed, created_at });
  const start = Date.parse("2026-12-01T00:00:00Z");
  it("says why a league can't start", () => {
    expect(buildLeagueSets([entry("a", 1)], start, 3)).toEqual({ error: "fewPlayers" });
    expect(buildLeagueSets([entry("a", 1), entry("b", null)], start, 3)).toEqual({ error: "unplaced" });
    expect(buildLeagueSets([entry("a", 1), entry("b", 1), entry("c", 2)], start, 3)).toEqual({ error: "smallDivision" });
  });
  it("builds every week's sets per division, in seed order, with deadlines", () => {
    const built = buildLeagueSets([entry("a", 1, 2), entry("b", 1, 1), entry("c", 2), entry("d", 2), entry("e", 2)], start, 2);
    if ("error" in built) throw new Error(built.error);
    const div1 = built.sets.filter((s) => s.division === 1);
    expect(div1).toHaveLength(2); // one set a week
    expect(div1.every((s) => key(s.p1_id, s.p2_id) === "a-b")).toBe(true);
    expect(built.sets.filter((s) => s.division === 2)).toHaveLength(2); // three players: one set a week, one bye
    expect(built.sets.find((s) => s.week === 2)!.deadline).toBe(weekDeadline(start, 2).toISOString());
  });
});
