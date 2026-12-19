// Round 1598: the Arcade's saved finals (majorSets.ts `finalsSets`) timing out are one warning in the log, not an error thrown
// inside the kept answer; callers still get the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

// A tiny stand-in for the database: the finals read either fails or answers the rows below.
const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" };
const set = (over: Record<string, unknown>) => ({
  set_id: "1",
  major_slug: "genesis",
  game: "melee",
  round: "Grand Final",
  p1_id: "1",
  p1_name: "Zain",
  p1_score: 3,
  p1_chars: [],
  p2_id: "2",
  p2_name: "Cody",
  p2_score: 1,
  p2_chars: [],
  winner: 1,
  ...over,
});
let fails = false;
let reads = 0;
const rows = [set({}), set({ set_id: "2", round: "Winners Final", p1_name: "Deleted User" }), set({ set_id: "3", p1_score: 0, p2_score: 0 })];
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    from: () => ({
      select: () => {
        const chain = {
          ilike: () => chain,
          not: () => chain,
          gte: () => chain,
          limit: async () => {
            reads++;
            return fails ? { data: null, error: TIMEOUT } : { data: rows, error: null };
          },
        };
        return chain;
      },
    }),
  }),
}));

import { finalsSets } from "@/lib/majorSets";

afterEach(() => {
  fails = false;
  reads = 0;
  vi.restoreAllMocks();
});

describe("the saved finals when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(finalsSets()).rejects.toThrow("Finals sets unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(reads).toBe(1);
  });

  it("answers the real finals when the read works", async () => {
    const sets = await finalsSets();
    expect(sets.map((s) => s.set_id)).toEqual(["1"]);
  });
});
