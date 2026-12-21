// The rivalries list (rivalries.ts `getRivalries`) failing to read, e.g. a database "statement timeout", is one warning in
// the log, not an error thrown inside the kept answer; the page still gets the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/playerStats", () => ({ playersHidingStats: async () => new Set(["3"]) }));

const TIMEOUT = { code: "57014", details: null, hint: null, message: "canceling statement due to statement timeout" };
let fails = false;
let reads = 0;
const rows = [
  { a_id: "1", a_name: "C9 | Mang0", a_wins: 5, b_id: "2", b_name: "Zain", b_wins: 4, sets: 9, majors: 6, first_at: "2019-01-01", last_at: "2026-11-01" },
  { a_id: "1", a_name: "Mang0", a_wins: 3, b_id: "3", b_name: "Hidden", b_wins: 2, sets: 5, majors: 4, first_at: null, last_at: null },
];
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    rpc: async () => {
      reads++;
      return fails ? { data: null, error: TIMEOUT } : { data: rows, error: null };
    },
  }),
}));

import { getRivalries } from "@/lib/rivalries";

afterEach(() => {
  fails = false;
  reads = 0;
  vi.restoreAllMocks();
});

describe("the rivalries list when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getRivalries("melee")).rejects.toThrow("Rivalries unreadable: canceling statement due to statement timeout");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(reads).toBe(1);
  });

  it("answers the pairs, without anyone hiding their stats, when the read works", async () => {
    const list = await getRivalries("melee");
    expect(list).toHaveLength(1);
    expect(list?.[0]).toMatchObject({ a: { id: "1", wins: 5 }, b: { id: "2", name: "Zain", wins: 4 }, sets: 9, majors: 6 });
  });
});
