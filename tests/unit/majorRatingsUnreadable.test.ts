// Smashy Ratings (majorRatings.ts) failing to read, e.g. "the database took longer than 8 s", is one warning in the log,
// not an error thrown inside the kept answers (`majorRatings` and `ratingBoard`); callers still get the same failure.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/playerLinks", () => ({ getNameLinks: async () => new Map() }));

const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", details: "", hint: "", code: "" };
let fails = false;
const majors = [{ slug: "genesis", name: "Genesis", start_at: "2026-02-01T00:00:00Z" }];
const set = { p1_id: "a", p2_id: "b", p1_name: "Mang0", p2_name: "Zain", p1_chars: null, p2_chars: null, winner: 1, completed_at: "2026-02-02T00:00:00Z", round: "GF", major_slug: "genesis" };
// Twenty sets between two players, enough for a sure rating, and one by someone else: a rating nobody can use isn't kept.
const sets = [...Array.from({ length: 20 }, (_, i) => ({ ...set, set_id: String(i), winner: i % 2 ? 2 : 1 })), { ...set, set_id: "last", p2_id: "once", p2_name: "Visitor" }];
// A query that answers whatever it was built for: majors, or one page of sets (which times out when `fails`).
function query(table: string) {
  const answer = () => (table === "major_sets" && fails ? { data: null, error: TIMEOUT } : { data: table === "majors" ? majors : sets, error: null });
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gt", "order", "limit", "range"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, bad);
  return q;
}
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({ from: query }) }));

import { majorRatings, ratingBoard } from "@/lib/majorRatings";

afterEach(() => {
  fails = false;
  vi.restoreAllMocks();
});

describe("Smashy Ratings when the database times out", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(majorRatings("melee")).rejects.toThrow("Smashy Ratings unreadable: AbortError: TimeoutError: the database took longer than 8 s");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("the Rankings board fails the same way, with one warning", async () => {
    fails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(ratingBoard("melee")).rejects.toThrow("Smashy Ratings unreadable");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("answers the ratings and the board when the read works", async () => {
    const r = await majorRatings("melee");
    expect(r.players.map((p) => p.playerId).sort()).toEqual(["a", "b"]);
    expect(r.players.find((p) => p.playerId === "a")).toMatchObject({ name: "Mang0", sets: 21, wins: 11 });
    const board = await ratingBoard("melee");
    expect(board).toMatchObject({ climbers: expect.any(Array), upsets: expect.any(Array), characters: expect.any(Array) });
    expect(board.players).toBe(board.list.length);
  });
});
