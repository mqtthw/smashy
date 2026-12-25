// Round 1657: which majors a player placed at, from one index every page shares.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { major_slug: string; event_id: string; rows: unknown };
let tables: Record<string, Row[] | null>; // null: can't be read
let reads: number;
let savedAt: string;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
// A stand-in for the copies kept across releases.
const kept = new Map<string, unknown>();
vi.mock("@/lib/acrossReleases", () => ({
  acrossReleases: async (key: string, read: () => Promise<unknown>) => {
    if (!kept.has(key)) kept.set(key, await read());
    return kept.get(key);
  },
}));
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        order: () => q,
        limit: async () => {
          const rows = tables[table];
          return rows ? { data: [{ saved_at: savedAt }], count: rows.length, error: null } : { data: null, count: null, error: { message: "timeout" } };
        },
        range: async (from: number, to: number) => {
          reads++;
          const rows = tables[table];
          return rows ? { data: rows.slice(from, to + 1), error: null } : { data: null, error: { message: "timeout" } };
        },
      };
      return q;
    },
  }),
}));

import { nameKey } from "@/lib/playerLinks";
import { majorPlaces, packPlaces, resetMajorPlaces } from "@/lib/majorPlaces";

beforeEach(() => {
  resetMajorPlaces();
  reads = 0;
  savedAt = "2026-12-01";
  kept.clear();
  tables = { major_events: [], major_standings: [] };
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("packPlaces", () => {
  it("keeps players and places, and leaves out rows without a player", () => {
    expect(packPlaces([{ place: 1, playerId: "1000", name: "Zain" }, { place: 2, playerId: null, name: "A / B" }, { place: 3, playerId: 6189 }])).toBe("1000:1 6189:3");
    expect(packPlaces([{ place: 1, playerId: null, name: "Ken" }, { place: 2, playerId: "9", name: "Isai" }], true)).toBe("~ken:1 9:2");
    expect(packPlaces(null)).toBe("");
    expect(packPlaces([{ place: null, playerId: "5" }, null])).toBe("");
  });
});

describe("majorPlaces", () => {
  it("finds a player in top 8s and full standings, one entry per event with the best place", async () => {
    tables.major_events = [{ major_slug: "genesis-9", event_id: "1", rows: [{ place: 2, playerId: "1000" }] }];
    tables.major_standings = [
      { major_slug: "genesis-9", event_id: "1", rows: [{ place: 2, playerId: "1000" }, { place: 33, playerId: "77" }] },
      { major_slug: "genesis-8", event_id: "4", rows: [{ place: 17, playerId: "1000" }] },
    ];
    const places = await majorPlaces();
    expect(places?.of("1000")).toEqual([{ slug: "genesis-9", eventId: "1", place: 2 }, { slug: "genesis-8", eventId: "4", place: 17 }]);
    expect(places?.of("77")).toEqual([{ slug: "genesis-9", eventId: "1", place: 33 }]);
    expect(places?.of("5")).toEqual([]);
    expect(places?.hasTop8("1000")).toBe(true);
    expect(places?.hasTop8("77")).toBe(false); // 33rd: in the standings, not the top 8
  });

  it("finds results added by hand by the name in them, apart from player ids", async () => {
    tables.major_events = [{ major_slug: "manual/2004-x", event_id: "manual-melee-1", rows: [{ place: 1, playerId: null, name: "Team Ben" }, { place: 2, playerId: "1000", name: "Ben" }] }];
    tables.major_standings = [{ major_slug: "manual/2004-x", event_id: "manual-melee-1", rows: [{ place: 9, playerId: null, name: "Nobody" }] }];
    const places = await majorPlaces();
    expect(places?.ofName(nameKey("Team Ben"))).toEqual([{ slug: "manual/2004-x", eventId: "manual-melee-1", place: 1 }]);
    expect(places?.ofName(nameKey("Ben"))).toEqual([]);
    expect(places?.ofName(nameKey("Nobody"))).toEqual([]); // only top 8s are matched by name
  });

  it("reads every page, and only once while the index is held", async () => {
    tables.major_standings = Array.from({ length: 620 }, (_, i) => ({ major_slug: `m${i}`, event_id: "1", rows: [{ place: 9, playerId: "1000" }] }));
    expect((await majorPlaces())?.of("1000")).toHaveLength(620);
    const before = reads;
    await majorPlaces();
    expect(reads).toBe(before);
  });

  it("reads the lists again only after something new is saved, whichever server or release asks", async () => {
    await majorPlaces();
    const before = reads;
    resetMajorPlaces(); // another server, or the same site after a release
    await majorPlaces();
    expect(reads).toBe(before);
    resetMajorPlaces();
    savedAt = "2026-12-20";
    await majorPlaces();
    expect(reads).toBeGreaterThan(before);
  });

  it("is null when any part can't be read: a page then asks the tables instead of missing placings", async () => {
    tables.major_events = [{ major_slug: "genesis-9", event_id: "1", rows: [{ place: 2, playerId: "1000" }] }];
    tables.major_standings = null;
    expect(await majorPlaces()).toBeNull();
  });
});
