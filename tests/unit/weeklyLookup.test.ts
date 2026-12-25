// Round 1656: a weekly's address is looked up in the regions its city is in, and each region's own list decides, the
// one its Events page shows. Before, an index made hours earlier decided alone, and it left out regions whose list was
// over a day old: on 2026-12-25 all six of Arizona's weeklies led to "Weekly not found".
// The database and start.gg are small stand-ins; the weekly rules (lib/weeklies) are the real ones.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SmashyTournament } from "@/lib/startgg";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/refreshJobs", () => ({ runRefresh: async () => "skipped" }));

type List = { tournaments: SmashyTournament[]; recent: SmashyTournament[]; cities?: string[] };
type Row = { region: string; data: List; saved_at: string };

const NOW = Date.parse("2026-12-25T10:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const NOTHING: List = { tournaments: [], recent: [] };

let rows: Row[] = [];
let texas: List = NOTHING;
/** What start.gg answers for a region. */
let startgg: Record<string, List> = {};
/** The regions start.gg was asked about, in order. */
let asked: string[] = [];
let reads: { columns: string; region?: string }[] = [];
/** Runs once, when a region's "when was it saved" is next read: a new save landing after the index was made. */
let beforeSavedAtRead: (() => void) | null = null;
/** A region whose whole list can't be read right now. */
let failsFor: string | null = null;
/** A region that can't even say when its list was saved. */
let busy: string | null = null;

vi.mock("@/lib/startgg", () => ({
  getTexasTournaments: async () => [],
  getRecentTexasTournaments: async () => [],
  getRegionTournaments: async (region: string) => {
    asked.push(region);
    return startgg[region]?.tournaments ?? [];
  },
  getRecentRegionTournaments: async (region: string) => startgg[region]?.recent ?? [],
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => {
        const read: (typeof reads)[number] = { columns };
        if (table === "region_events") reads.push(read);
        // "cities:data->cities" is the list's own `cities`, as the database would answer it.
        const pick = (r: Row | undefined) =>
          r ? Object.fromEntries(columns.split(", ").map((c) => (c === "cities:data->cities" ? ["cities", r.data.cities ?? null] : [c, r[c as keyof Row]]))) : null;
        const chain = {
          eq: (column: string, value: string) => {
            if (column === "region") read.region = value;
            return chain;
          },
          not: () => chain,
          limit: async () => ({ data: rows.map(pick), error: null }),
          maybeSingle: async () => {
            if (table === "events_sync") return { data: pick({ region: "US-TX", data: texas, saved_at: hoursAgo(1) }), error: null };
            if (columns === "data" && failsFor === read.region) return { data: null, error: { message: "timeout" } };
            if (columns === "saved_at" && busy === read.region) return { data: null, error: { message: "timeout" } };
            if (columns === "saved_at" && beforeSavedAtRead) {
              beforeSavedAtRead();
              beforeSavedAtRead = null;
            }
            return { data: pick(rows.find((r) => r.region === read.region)), error: null };
          },
        };
        return chain;
      },
      upsert: async (row: Row) => {
        rows = [...rows.filter((r) => r.region !== row.region), { region: row.region, data: row.data, saved_at: row.saved_at }];
        return { error: null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));

import { findWeekly, getExpectedWeekly } from "@/lib/events";

/** A tournament at 7:00 PM Arizona time (no clock changes there) on a day of December 2026. */
function tournament(name: string, city: string, day: number): SmashyTournament {
  const startAt = Date.UTC(2026, 11, day + 1, 2, 0) / 1000;
  return {
    id: name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name,
    city,
    venueName: null,
    venueAddress: null,
    startAt,
    endAt: startAt + 5 * 3600,
    timezone: "America/Phoenix",
    numAttendees: 16,
    isRegistrationOpen: false,
    imageUrl: null,
    bannerUrl: null,
    startggUrl: "",
    registerUrl: "",
    events: [{ id: `${name}-e`, name: "Ultimate Singles", game: "ultimate", startAt, numEntrants: 16 }],
    streams: [],
  };
}

// Tuesdays: December 8, 15 and 22. The next one is expected on the 29th and has no page yet.
const tuesdays = [8, 15, 22].map((day, i) => tournament(`Tempe Tuesdays #${10 + i}`, "Tempe", day));
const TUESDAYS = "tempe-tuesdays--tempe";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  rows = [];
  texas = NOTHING;
  startgg = {};
  asked = [];
  reads = [];
  beforeSavedAtRead = null;
  failsFor = null;
  busy = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a weekly in a region whose saved list is over a day old", () => {
  it("is found by its city: that region is read again, as its Events page would", async () => {
    rows = [{ region: "US-AZ", data: { ...NOTHING, cities: ["tempe"] }, saved_at: hoursAgo(30) }];
    startgg = { "US-AZ": { tournaments: [], recent: [...tuesdays, tournament("Mesa Monthly", "Mesa", 12)] } };

    const found = await findWeekly(TUESDAYS);
    expect(found).toMatchObject({ weekly: { id: TUESDAYS, name: "Tempe Tuesdays #13" }, region: "US-AZ", posted: null });
    expect(asked).toEqual(["US-AZ"]);
    // The old list itself was never read: its cities came with "when was it saved".
    expect(reads.filter((r) => r.columns === "data")).toEqual([]);
    // The new save carries its cities, for the next time it goes quiet.
    expect(rows[0].data.cities).toEqual(["mesa", "tempe"]);
    expect((await getExpectedWeekly(TUESDAYS))?.id).toBe(TUESDAYS);
  });

  it("leads to its sign-up page once that's posted, which only the region's own list knows", async () => {
    rows = [{ region: "US-AZ", data: { ...NOTHING, cities: ["tempe"] }, saved_at: hoursAgo(30) }];
    startgg = { "US-AZ": { tournaments: [tournament("Tempe Tuesdays #13", "Tempe", 29)], recent: tuesdays } };
    expect(await findWeekly(TUESDAYS)).toEqual({ weekly: null, region: null, posted: "tempe-tuesdays-13" });
  });

  it("saved before cities were kept: the list is read for them while it's under two weeks old", async () => {
    rows = [{ region: "US-AZ", data: { tournaments: [], recent: tuesdays }, saved_at: hoursAgo(30) }];
    startgg = { "US-AZ": { tournaments: [], recent: tuesdays } };
    expect((await findWeekly(TUESDAYS)).region).toBe("US-AZ");
    expect(reads.filter((r) => r.columns === "data")).toEqual([{ columns: "data", region: "US-AZ" }]);
  });

  it("saved before cities were kept and over two weeks old: left alone", async () => {
    rows = [{ region: "US-AZ", data: { tournaments: [], recent: tuesdays }, saved_at: hoursAgo(15 * 24) }];
    startgg = { "US-AZ": { tournaments: [], recent: tuesdays } };
    expect(await findWeekly(TUESDAYS)).toEqual({ weekly: null, region: null, posted: null });
    expect(reads.map((r) => r.columns)).toEqual(["region, saved_at, cities:data->cities"]);
    expect(asked).toEqual([]);
  });
});

describe("an old list that can't be read for its cities", () => {
  it("is left out this time, and the other regions' weeklies are still found", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const paris = [8, 15, 22].map((day, i) => ({ ...tournament(`Paris Smash ${i + 1}`, "Paris", day), timezone: "Europe/Paris" }));
    rows = [
      { region: "US-AZ", data: { tournaments: [], recent: tuesdays }, saved_at: hoursAgo(30) },
      { region: "FR", data: { tournaments: [], recent: paris }, saved_at: hoursAgo(2) },
    ];
    failsFor = "US-AZ";
    expect(await findWeekly("paris-smash--paris")).toMatchObject({ weekly: { name: "Paris Smash 4" }, region: "FR" });
    expect(await findWeekly(TUESDAYS)).toEqual({ weekly: null, region: null, posted: null });
  });
});

describe("a weekly that's new since the index was made", () => {
  it("is found in its region's newer list", async () => {
    // An hour ago the series had run twice: not a weekly yet, but its city was already in California's list.
    rows = [{ region: "US-CA", data: { tournaments: [], recent: tuesdays.slice(0, 2) }, saved_at: hoursAgo(1) }];
    beforeSavedAtRead = () => {
      rows = [{ region: "US-CA", data: { tournaments: [], recent: tuesdays, cities: ["tempe"] }, saved_at: hoursAgo(0) }];
    };
    expect(await findWeekly(TUESDAYS)).toMatchObject({ weekly: { id: TUESDAYS }, region: "US-CA" });
    expect(asked).toEqual([]); // saved lists only
  });
});

describe("a city in more than one region", () => {
  it("asks each region's list, and the one with the weekly answers", async () => {
    rows = [
      { region: "US-OR", data: { ...NOTHING, cities: ["portland"] }, saved_at: hoursAgo(40) },
      { region: "US-ME", data: { ...NOTHING, cities: ["bangor", "portland"] }, saved_at: hoursAgo(40) },
    ];
    const punchout = [8, 15, 22].map((day, i) => tournament(`Portland Punchout ${i + 1}`, "Portland", day));
    startgg = { "US-OR": { tournaments: [], recent: [tournament("Rose City Rumble", "Portland", 19)] }, "US-ME": { tournaments: [], recent: punchout } };
    expect(await findWeekly("portland-punchout--portland")).toMatchObject({ weekly: { name: "Portland Punchout 4" }, region: "US-ME" });
    expect([...asked].sort()).toEqual(["US-ME", "US-OR"]);
  });

  it("one region that can't be read doesn't hide the weekly in the other, but it isn't \"no such weekly\" either", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rows = [
      { region: "US-OR", data: { ...NOTHING, cities: ["portland"] }, saved_at: hoursAgo(40) },
      { region: "US-ME", data: { ...NOTHING, cities: ["portland"] }, saved_at: hoursAgo(40) },
    ];
    startgg = { "US-ME": { tournaments: [], recent: [8, 15, 22].map((day, i) => tournament(`Portland Punchout ${i + 1}`, "Portland", day)) } };
    busy = "US-OR";
    expect((await findWeekly("portland-punchout--portland")).region).toBe("US-ME");
    await expect(findWeekly("rose-city-weekly--portland")).rejects.toThrow("Saved region events unreadable: timeout");
  });
});

describe("an address that leads nowhere", () => {
  it("in a city no list has: nothing more is read, and start.gg isn't asked", async () => {
    rows = [{ region: "US-AZ", data: { ...NOTHING, cities: ["tempe"] }, saved_at: hoursAgo(30) }];
    for (const id of ["some-weekly--nowhere", "no-city", "constructor", "x--constructor", "__proto__", "x--__proto__", "--"]) {
      expect(await findWeekly(id), id).toEqual({ weekly: null, region: null, posted: null });
    }
    expect(reads.every((r) => r.columns === "region, saved_at, cities:data->cities")).toBe(true);
    expect(asked).toEqual([]);
  });

  it("in a known city: that region's list says no", async () => {
    rows = [{ region: "US-AZ", data: { tournaments: [], recent: tuesdays }, saved_at: hoursAgo(2) }];
    expect(await findWeekly("gone-weekly--tempe")).toEqual({ weekly: null, region: null, posted: null });
    expect(asked).toEqual([]);
  });
});

describe("Texas", () => {
  it("is looked in first, for the weekly and for its posted page", async () => {
    const austin = [8, 15, 22].map((day, i) => ({ ...tournament(`Austin Tuesdays #${10 + i}`, "Austin", day), timezone: "America/Chicago" }));
    texas = { tournaments: [], recent: austin };
    expect(await findWeekly("austin-tuesdays--austin")).toMatchObject({ weekly: { name: "Austin Tuesdays #13" }, region: "US-TX" });
    expect(reads).toEqual([]); // no other region was needed

    texas = { tournaments: [{ ...tournament("Austin Tuesdays #13", "Austin", 29), timezone: "America/Chicago" }], recent: austin };
    expect(await findWeekly("austin-tuesdays--austin")).toEqual({ weekly: null, region: null, posted: "austin-tuesdays-13" });
  });
});
