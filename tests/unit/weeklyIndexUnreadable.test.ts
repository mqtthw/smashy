// Round 1591: the "which region is each weekly in" index failing to load is one warning in the log, not an error thrown
// inside the kept answer; getExpectedWeekly still fails as before, so the weekly page and its callers behave the same.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/startgg", () => ({}));
vi.mock("@/lib/refreshJobs", () => ({ runRefresh: async () => "skipped" }));
vi.mock("@/lib/weeklies", () => ({ predictWeeklies: () => [], postedEditions: () => ({}), postedFor: () => null, citySlug: (city: string) => city.toLowerCase(), weeklyCity: (id: string) => id.split("--")[1] ?? null }));

// A tiny stand-in for the database: Texas's saved list reads fine (and is fresh, with no weeklies); the index read
// ("region, data") fails or answers `rows`.
let indexFails = false;
let indexReads = 0;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => {
        if (table === "events_sync") {
          const chain = { eq: () => chain, maybeSingle: async () => ({ data: { data: { tournaments: [], recent: [] }, saved_at: new Date().toISOString() }, error: null }) };
          return chain;
        }
        const chain = {
          not: () => chain,
          gt: () => chain,
          limit: async () => {
            indexReads++;
            return indexFails
              ? { data: null, error: { message: "AbortError: TimeoutError: the database took longer than 10 s", code: "" } }
              : { data: [], error: null };
          },
        };
        return chain;
      },
    }),
  }),
}));

import { getExpectedWeekly } from "@/lib/events";

afterEach(() => {
  indexFails = false;
  indexReads = 0;
  vi.restoreAllMocks();
});

describe("getExpectedWeekly when the weekly → region index can't be read", () => {
  it("warns once, logs no error, and still fails the lookup as before", async () => {
    indexFails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getExpectedWeekly("some-weekly--austin")).rejects.toThrow("Weekly region index unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(indexReads).toBe(1);
  });

  it("answers null for a weekly in no region when the index reads fine", async () => {
    await expect(getExpectedWeekly("some-weekly--austin")).resolves.toBeNull();
    expect(indexReads).toBe(1);
  });
});
