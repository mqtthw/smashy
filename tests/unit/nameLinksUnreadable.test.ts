// Round 1603: the name links (playerLinks.ts `getNameLinks`) timing out are one warning in the log, not an error thrown
// inside the kept answer; callers still get the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" };
let fails = false;
let reads = 0;
const rows = [
  { name_key: "mango", player_id: "1000", game: null },
  { name_key: "zero", player_id: "1001", game: "smash64" },
];
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    from: () => ({
      select: () => ({
        limit: async () => {
          reads++;
          return fails ? { data: null, error: TIMEOUT } : { data: rows, error: null };
        },
      }),
    }),
  }),
}));

import { getNameLinks } from "@/lib/playerLinks";

afterEach(() => {
  fails = false;
  reads = 0;
  vi.restoreAllMocks();
});

describe("the name links when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getNameLinks()).rejects.toThrow("Name links unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(reads).toBe(1);
  });

  it("answers every link, keyed by game where it has one, when the read works", async () => {
    const links = await getNameLinks();
    expect([...links]).toEqual([
      ["mango", "1000"],
      ["smash64:zero", "1001"],
    ]);
  });
});
