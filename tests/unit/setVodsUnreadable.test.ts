// Round 1589: the shared "which sets have a VOD" list failing to load is one warning in the log, not an error thrown
// inside the kept answer; callers carry on as before (getSetVods asks the set directly, listVods asks the database).
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/brackets", () => ({ getSet: async () => null }));
vi.mock("@/lib/hostedBracket", () => ({ bracketPlayers: () => [], loadEngineSets: async () => [], toBracket: () => null }));
vi.mock("@/lib/hostedEvents", () => ({ getHostedEvent: async () => null }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("not in unit tests"); } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => { throw new Error("not in unit tests"); } }));

// A tiny stand-in for the guest connection: the list read ("source, set_id") fails or answers `listed`; the one-set
// read answers `rows`.
let listFails = false;
let listed: { source: string; set_id: string }[] = [];
let setReads = 0;
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    from: () => ({
      select: (fields: string) => {
        if (fields === "source, set_id") {
          return {
            limit: async () =>
              listFails ? { data: null, error: { message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" } } : { data: listed, error: null },
          };
        }
        const chain = { eq: () => chain, order: () => chain, limit: async () => { setReads++; return { data: [], error: null }; } };
        return chain;
      },
    }),
  }),
}));

import { getSetVods } from "@/lib/setVods";

afterEach(() => {
  listFails = false;
  listed = [];
  setReads = 0;
  vi.restoreAllMocks();
});

describe("getSetVods when the list of sets with VODs can't be read", () => {
  it("warns once, logs no error, and asks about the set itself", async () => {
    listFails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getSetVods("startgg", "123")).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("Couldn't read which sets have VODs: AbortError: TimeoutError");
    expect(error).not.toHaveBeenCalled();
    expect(setReads).toBe(1);
  });

  it("answers none without asking about the set when the list doesn't have it, as before", async () => {
    listed = [{ source: "startgg", set_id: "999" }];
    await expect(getSetVods("startgg", "123")).resolves.toEqual([]);
    expect(setReads).toBe(0);
    await getSetVods("startgg", "999");
    expect(setReads).toBe(1);
  });
});
