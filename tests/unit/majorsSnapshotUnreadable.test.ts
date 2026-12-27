// Round 1665: the shared list of live and upcoming majors (majors.ts `getMajorsSnapshot`) timing out is one warning in
// the log, not an error thrown inside the kept answer; callers still get the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ after: () => {}, connection: async () => {} }));
vi.mock("@/lib/startgg", () => ({ SUPPORTED_GAME_IDS: [], startggQuery: async () => ({}) }));
vi.mock("@/lib/brackets/parrygg", () => ({}));
vi.mock("@/lib/refreshJobs", () => ({ runRefresh: async () => {} }));
vi.mock("@/lib/smallLists", () => ({ smallList: async () => null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 10 s", code: "" };
let fail = false;
const later = (days: number) => new Date(Date.now() + days * 86400_000).toISOString();
const rows = [
  { slug: "genesis-x", name: "Genesis X", start_at: later(-1), end_at: later(2), games: ["ultimate"], entrants: 1000, city: null, country: null, image_url: null, stream_source: null, stream_name: null, source: "auto", hidden: false, timezone: null },
  { slug: "the-big-house", name: "The Big House", start_at: later(30), end_at: later(32), games: ["melee"], entrants: 800, city: null, country: null, image_url: null, stream_source: null, stream_name: null, source: "auto", hidden: false, timezone: null },
];

// A stand-in query: every method returns itself; awaiting it answers the rows (or the timeout).
function query() {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gt", "order", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
    Promise.resolve(fail ? { data: null, error: TIMEOUT } : { data: rows, error: null }).then(ok, bad);
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => query() }) }));

import { getMajors, getMajorsSnapshot } from "@/lib/majors";

afterEach(() => {
  fail = false;
  vi.restoreAllMocks();
});

describe("the shared majors list when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fail = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getMajorsSnapshot()).rejects.toThrow("Majors list unreadable: AbortError: TimeoutError");
    await expect(getMajors()).rejects.toThrow("Majors list unreadable");
    expect(warn).toHaveBeenCalledTimes(2);
    expect(error).not.toHaveBeenCalled();
  });

  it("splits the list into live and upcoming when the read works", async () => {
    const { live, upcoming } = await getMajors();
    expect(live.map((m) => m.slug)).toEqual(["genesis-x"]);
    expect(upcoming.map((m) => m.slug)).toEqual(["the-big-house"]);
  });
});
