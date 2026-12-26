// Round 1661: every saved bracket's characters (majorSets.ts `allBracketCharacters`, read by the history, records, character
// and Arcade pages) timing out are one warning in the log, not an error thrown inside the kept answer; callers still get
// the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" };
let failPage: number | null = null; // which page of the read fails (0 = the first)
const PAGE = 1000;
// 1,500 saved brackets: two pages, so a failure on the second page is covered too.
const progress = Array.from({ length: 1500 }, (_, i) => ({ major_slug: `major-${i}`, event_id: String(i), characters: i === 0 ? { "42": ["Fox"] } : null }));

// A stand-in query: every method returns itself; `range(from, to)` answers those rows (or the timeout).
function query() {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "not", "order", "in"]) q[m] = () => q;
  q.range = async (from: number, to: number) =>
    failPage === Math.floor(from / PAGE) ? { data: null, error: TIMEOUT } : { data: progress.slice(from, to + 1), error: null };
  return q;
}
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({ from: () => query() }) }));

import { allBracketCharacters } from "@/lib/majorSets";

afterEach(() => {
  failPage = null;
  vi.restoreAllMocks();
});

describe("every saved bracket's characters when the database times out", () => {
  it.each([
    ["the first page", 0],
    ["the second page", 1],
  ])("on %s: warns once, logs no error, and still fails as before", async (_name, page) => {
    failPage = page;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(allBracketCharacters()).rejects.toThrow("Bracket characters unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("answers every bracket, keyed by major and event, when the read works", async () => {
    const rows = await allBracketCharacters();
    expect(rows).toHaveLength(1500);
    expect(rows[0]).toEqual(["major-0|0", { "42": ["Fox"] }]);
    expect(rows[1]).toEqual(["major-1|1", {}]);
  });
});
