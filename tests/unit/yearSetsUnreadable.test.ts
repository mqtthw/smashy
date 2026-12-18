// Round 1596: the History head-to-head's saved-set reads timing out are one warning in the log, not an error thrown
// inside the kept answer; callers still get the same failure as before (getYearGrid rejects, handSetYears rejects).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/majors", () => ({
  MAJORS_TAG: "majors",
  MAJOR_THRESHOLDS: { melee: 250, ultimate: 400, pplus: 100, smash64: 48, brawl: 48, smash4: 64 },
  getPastMajors: async () => [{ slug: "tournament/genesis/event/melee-singles", name: "Genesis", games: ["melee"], startAt: "2024-02-01" }],
}));
vi.mock("@/lib/majorEvents", () => ({ getMajorEvents: async () => new Map() }));
vi.mock("@/lib/playerStats", () => ({ playersHidingStats: async () => new Set<string>() }));
vi.mock("@/lib/playerLinks", () => ({
  getNameLinks: async () => new Map<string, string>(),
  applyNameLinks: (events: unknown[]) => events,
  linksForGame: (links: Map<string, string>) => links,
  nameKey: (s: string) => s.toLowerCase(),
}));
vi.mock("@/lib/majorSets", () => ({ sideId: (id: string | null) => id, tagOnly: (s: string) => s }));

// A tiny stand-in for the database: the set pages ("major_sets" with .limit) and the hand-read year counts (.like)
// either fail or answer nothing.
const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 10 s", code: "" };
let fails = false;
let reads = 0;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => {
        const chain = {
          in: () => chain,
          eq: () => chain,
          gt: () => chain,
          order: () => chain,
          limit: async () => {
            reads++;
            return fails ? { data: null, error: TIMEOUT } : { data: [], error: null };
          },
          like: async () => {
            reads++;
            return fails ? { count: null, error: TIMEOUT } : { count: 0, error: null };
          },
        };
        return chain;
      },
    }),
  }),
}));

import { getYearGrid, handSetYears } from "@/lib/yearHeadToHead";

afterEach(() => {
  fails = false;
  reads = 0;
  vi.restoreAllMocks();
});

describe("the head-to-head's saved sets when the database times out", () => {
  it("warns once, logs no error, and the grid still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getYearGrid(2024, "melee", "1234")).rejects.toThrow("Year head-to-head sets unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(reads).toBe(1);
  });

  it("answers an empty grid when the read works", async () => {
    const grid = await getYearGrid(2024, "melee", "1234");
    expect(grid?.sets).toBe(0);
    expect(grid?.majors).toBe(1);
    expect(reads).toBe(1);
  });
});

describe("the hand-read years when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(handSetYears()).rejects.toThrow("Hand-read set years unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("answers no years when nothing was read by hand", async () => {
    await expect(handSetYears()).resolves.toEqual([]);
  });
});
