// Round 1657: short shared lists say "there's nothing there", so pages don't ask small tables about every event.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { data: unknown[] | null; error: { message: string } | null };
let answers: Record<string, (from: number) => Answer>;
let asked: string[];

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        range: async (from: number) => (asked.push(`${table}@${from}`), answers[table]?.(from) ?? { data: [], error: null }),
      };
      return q;
    },
  }),
}));

import { linkedMembers, MOST_ROWS, noneListed, smallList } from "@/lib/smallLists";

beforeEach(() => {
  answers = {};
  asked = [];
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("smallList", () => {
  it("says nothing is there only when the list is known", async () => {
    expect(await noneListed("rulesets", ["tournament:genesis-x"])).toBe(true);
    answers.event_rulesets = () => ({ data: [{ target_type: "tournament", target_key: "genesis-x" }], error: null });
    expect(await noneListed("rulesets", ["tournament:genesis-x"])).toBe(false);
    expect(await noneListed("rulesets", ["tournament:other", "series:genesis-x"])).toBe(true);
    expect(await noneListed("rulesets", ["tournament:other", "tournament:genesis-x"])).toBe(false);
  });

  it("can't say when the table can't be read, so the page asks it", async () => {
    answers.event_rsvps = () => ({ data: null, error: { message: "timeout" } });
    expect(await smallList("rsvps")).toBeNull();
    expect(await noneListed("rsvps", ["tournament:genesis-x"])).toBe(false);
  });

  it("reads past the database's 1,000 rows", async () => {
    answers.majors = (from) => ({ data: from === 0 ? Array.from({ length: 1000 }, (_, i) => ({ slug: `m${i}` })) : [{ slug: "last" }], error: null });
    const slugs = await smallList("majors");
    expect(slugs?.size).toBe(1001);
    expect(slugs?.has("last")).toBe(true);
    expect(asked).toEqual(["majors@0", "majors@1000"]);
  });

  it("can't say once a list is too long to keep, whatever it has read", async () => {
    answers.season_events = (from) => ({ data: Array.from({ length: 1000 }, (_, i) => ({ source: "startgg", ref: String(from + i) })), error: null });
    expect(await smallList("seasonEvents")).toBeNull();
    expect(asked).toHaveLength(MOST_ROWS / 1000);
  });
});

describe("linkedMembers", () => {
  it("maps a start.gg player to the member who linked them", async () => {
    answers.startgg_links = () => ({ data: [{ startgg_player_id: 1000, user_id: "aaaa-bbbb" }], error: null });
    expect(await linkedMembers()).toEqual(new Map([["1000", "aaaa-bbbb"]]));
  });
  it("is null, not empty, when it can't be read: not knowing must never show a hidden player", async () => {
    answers.startgg_links = () => ({ data: null, error: { message: "timeout" } });
    expect(await linkedMembers()).toBeNull();
  });
});
