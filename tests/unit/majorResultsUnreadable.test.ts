// Round 1660: the Rankings page's placings (majorRankings.ts `majorResults`) timing out are one warning in the log, not
// an error thrown inside the kept answer; callers still get the same failure as before.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/majors", () => ({ MAJORS_TAG: "majors" }));

const TIMEOUT = { message: "AbortError: TimeoutError: the database took longer than 8 s", code: "" };
let failEvents = false;
let failStandings = false;
const events = [
  {
    major_slug: "genesis-x",
    event_id: "1",
    name: "Ultimate Singles",
    entrants: 1000,
    top8: [{ place: 1, name: "Sparg0", playerId: "42" }],
    major: { name: "Genesis X", start_at: new Date(Date.now() - 10 * 86400_000).toISOString(), hidden: false },
  },
];
const standings = [{ major_slug: "genesis-x", event_id: "1", standings: [
  { place: 1, name: "Sparg0", playerId: "42" },
  { place: 2, name: "FaZe | Tweek", playerId: "43" },
  { place: 3, name: "No id", playerId: null },
] }];

// A stand-in query: every method returns itself; awaiting it answers the table's rows (or the timeout).
function query(table: string) {
  const answer = () =>
    table === "major_events"
      ? failEvents ? { data: null, error: TIMEOUT } : { data: events, error: null }
      : failStandings ? { data: null, error: TIMEOUT } : { data: standings, error: null };
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gte", "order", "range", "in", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, bad);
  return q;
}
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({ from: (table: string) => query(table) }) }));

import { majorResults } from "@/lib/majorRankings";

afterEach(() => {
  failEvents = false;
  failStandings = false;
  vi.restoreAllMocks();
});

describe("the Rankings page's placings when the database times out", () => {
  it.each([
    ["the events", () => (failEvents = true)],
    ["the standings", () => (failStandings = true)],
  ])("reading %s: warns once, logs no error, and still fails as before", async (_name, fail) => {
    fail();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(majorResults("ultimate")).rejects.toThrow("Major results unreadable: AbortError: TimeoutError");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("answers the placings with a player id, sponsor tags dropped, when the read works", async () => {
    const results = await majorResults("ultimate");
    expect(results.map((r) => [r.playerId, r.name, r.place, r.entrants])).toEqual([
      ["42", "Sparg0", 1, 1000],
      ["43", "Tweek", 2, 1000],
    ]);
  });
});
