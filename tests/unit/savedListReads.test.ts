// Round 1654: the saved event lists (up to 600 KB a region) are read in full only after a new save: a page first asks
// when the list was saved (a few bytes), and the full read is keyed by that time. The database is a small stand-in.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (life: unknown) => lives.push(life), cacheTag: () => {}, unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/startgg", () => ({
  getTexasTournaments: async () => [],
  getRecentTexasTournaments: async () => [],
  getRegionTournaments: async () => { throw new Error("start.gg is busy"); },
  getRecentRegionTournaments: async () => [],
}));
vi.mock("@/lib/refreshJobs", () => ({ runRefresh: async () => "skipped" }));
vi.mock("@/lib/weeklies", () => ({
  predictWeeklies: (recent: { name: string }[]) => recent.map((r) => ({ id: r.name })),
  postedEditions: () => ({}),
  postedFor: () => null,
  citySlug: (city: string) => city.toLowerCase(),
  weeklyCity: (id: string) => id.split("--")[1] ?? null,
}));

const lives: unknown[] = [];
const reads: { table: string; columns: string; region?: string }[] = [];
type Row = { region: string; data: unknown; saved_at: string };
let rows: Row[] = [];
let failsFor: string | null = null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => {
        const read: (typeof reads)[number] = { table, columns };
        reads.push(read);
        // "cities:data->cities" is the list's own `cities`, as the database would answer it.
        const pick = (r: Row | undefined) =>
          r ? Object.fromEntries(columns.split(", ").map((c) => (c === "cities:data->cities" ? ["cities", (r.data as { cities?: string[] }).cities ?? null] : [c, r[c as keyof Row]]))) : null;
        const chain = {
          eq: (column: string, value: string) => { if (column === "region") read.region = value; return chain; },
          not: () => chain,
          gt: () => chain,
          limit: async () => ({ data: rows.map(pick), error: null }),
          maybeSingle: async () => {
            if (columns === "data" && failsFor === read.region) return { data: null, error: { message: "timeout" } };
            if (table === "events_sync") return { data: { data: { tournaments: [], recent: [] }, saved_at: new Date().toISOString() }, error: null };
            return { data: pick(rows.find((r) => r.region === read.region)), error: null };
          },
        };
        return chain;
      },
    }),
  }),
}));

import { getExpectedWeekly, getRegionEvents, getSavedRecentTournaments, savedEventLists } from "@/lib/events";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const list = (name: string) => ({ tournaments: [], recent: [{ name, startAt: 0, endAt: 0, events: [] }] });

afterEach(() => {
  rows = [];
  reads.length = 0;
  lives.length = 0;
  failsFor = null;
  vi.restoreAllMocks();
});

describe("a region's saved list", () => {
  it("asks when it was saved, then reads that save, kept for a day", async () => {
    rows = [{ region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) }];
    const events = await getRegionEvents("US-IL");
    expect(events.expected.map((e) => e.id)).toEqual(["chicago-weekly"]);
    expect(reads).toEqual([
      { table: "region_events", columns: "saved_at", region: "US-IL" },
      { table: "region_events", columns: "data", region: "US-IL" },
    ]);
    // The save itself for a day, the answer built from it for 15 minutes.
    expect(lives).toEqual([{ stale: 300, revalidate: 86400, expire: 172800 }, { stale: 300, revalidate: 900, expire: 3600 }]);
  });

  it("fails (kept for seconds) when the save can't be read, instead of asking start.gg or showing an empty list", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [{ region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) }];
    failsFor = "US-IL";
    await expect(getRegionEvents("US-IL")).rejects.toThrow("Saved region events unreadable: US-IL saved");
    expect(lives).toEqual(["seconds", "seconds"]);
  });

  it("shows a save over a day old when start.gg doesn't answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [{ region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(30) }];
    expect((await getRegionEvents("US-IL")).expected.map((e) => e.id)).toEqual(["chicago-weekly"]);
  });
});

describe("the weekly → region index", () => {
  it("never reads every region's list in one go: only when each was saved, then each save", async () => {
    rows = [
      { region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) },
      { region: "FR", data: list("paris-weekly"), saved_at: hoursAgo(2) },
    ];
    expect((await getExpectedWeekly("paris-weekly"))?.id).toBe("paris-weekly");
    expect(reads.filter((r) => r.table === "region_events" && !r.region)).toEqual([{ table: "region_events", columns: "region, saved_at, cities:data->cities" }]);
    expect(reads.filter((r) => r.columns === "data" && r.region).map((r) => r.region)).toEqual(expect.arrayContaining(["US-IL", "FR"]));
  });

  it("is a failure, not a shorter index kept for hours, when one region's list can't be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [
      { region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) },
      { region: "FR", data: list("paris-weekly"), saved_at: hoursAgo(2) },
    ];
    failsFor = "FR";
    await expect(getExpectedWeekly("chicago-weekly")).rejects.toThrow("Weekly region index unreadable: FR saved");
  });
});

describe("every saved list (search engines, social posts; round 1657)", () => {
  it("asks when each was saved, then takes each save from its kept copy, Texas first", async () => {
    rows = [
      { region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) },
      { region: "FR", data: list("paris-weekly"), saved_at: hoursAgo(200) },
    ];
    const { lists, failed } = await savedEventLists();
    expect(failed).toBe(false);
    expect(lists.map((l) => l.region)).toEqual(["US-TX", "US-IL", "FR"]);
    expect(lists[2].recent.map((t) => t.name)).toEqual(["paris-weekly"]);
    expect(reads.filter((r) => r.table === "region_events" && !r.region)).toEqual([{ table: "region_events", columns: "region, saved_at" }]);
  });

  it("leaves out a list that cannot be read and says so", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [
      { region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) },
      { region: "FR", data: list("paris-weekly"), saved_at: hoursAgo(2) },
    ];
    failsFor = "FR";
    const { lists, failed } = await savedEventLists();
    expect(failed).toBe(true);
    expect(lists.map((l) => l.region)).toEqual(["US-TX", "US-IL"]);
  });

  it("gives one region's finished tournaments, or nothing when none are saved or they cannot be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [{ region: "US-IL", data: list("chicago-weekly"), saved_at: hoursAgo(1) }];
    expect((await getSavedRecentTournaments("US-IL")).map((t) => t.name)).toEqual(["chicago-weekly"]);
    expect(await getSavedRecentTournaments("FR")).toEqual([]);
    failsFor = "US-IL";
    expect(await getSavedRecentTournaments("US-IL")).toEqual([]);
  });
});
