// Round 1657: event and player pages don't ask a table about something the shared short list says isn't in it, and
// ask as before when it is, or when the list can't say.
import { beforeEach, describe, expect, it, vi } from "vitest";

let lists: Record<string, string[] | null>; // null: the kept list can't say
let asked: string[];
let links: { user_id: string; startgg_player_id: number }[] | null; // null: the table can't be read either

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("@/lib/smallLists", () => {
  const smallList = async (name: string) => (lists[name] ? new Set(lists[name]) : null);
  return {
    smallList,
    noneListed: async (name: string, keys: string[]) => {
      const all = await smallList(name);
      return !!all && !keys.some((k) => all.has(k));
    },
    linkedMembers: async () => (lists.links ? new Map(lists.links.map((k) => k.split(":") as [string, string])) : null),
  };
});
const client = {
  rpc: async (name: string) => (asked.push(name), { data: [{ total: 3, interested: 1, friends: [] }], error: null }),
  from: (table: string) => {
    asked.push(table);
    const answer = () =>
      table === "startgg_links" ? (links ? { data: links, error: null } : { data: null, error: new Error("timeout") })
      : table === "profiles" ? { data: [{ id: "teen", show_stats: null }, { id: "adult", show_stats: null }], error: null }
      : table === "private_profile_data" ? { data: [{ user_id: "teen", date_of_birth: `${new Date().getFullYear() - 15}-01-01` }, { user_id: "adult", date_of_birth: "1990-01-01" }], error: null }
      : { data: [], error: null };
    const q: Record<string, unknown> = { then: (done: (v: unknown) => unknown) => done(answer()), maybeSingle: async () => ({ data: null, error: null }) };
    for (const m of ["select", "eq", "in", "is", "or", "order", "limit", "filter", "gte", "throwOnError"]) q[m] = () => q;
    return q;
  },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => client }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));
vi.mock("@/lib/playerIndex", () => ({ hiddenPlayers: async () => new Set<string>(), rememberPlayers: async () => {} }));

beforeEach(() => {
  lists = { rulesets: [], rsvps: [], seasonEvents: [], majors: [], majorVods: [], links: [] };
  asked = [];
  links = [];
});

describe("lookups about something that isn't there", () => {
  it("asks the database nothing", async () => {
    const [{ getGoing }, { getAttachedRulesets }, { seasonsCounting, seasonRanksFor }, { getMajor }, { playersHidingStats }, { getMajorVods }] = await Promise.all([import("@/lib/rsvps"), import("@/lib/scenes"), import("@/lib/seasons"), import("@/lib/majors"), import("@/lib/playerStats"), import("@/lib/majorVods")]);
    expect(await getGoing("tournament", "x", "me")).toEqual({ total: 0, interested: 0, mine: null, friends: [] });
    expect(await getAttachedRulesets({ tournamentSlug: "x", seriesId: "y" })).toEqual([]);
    expect(await seasonsCounting("startgg", ["1", "2"])).toEqual([]);
    expect(await seasonRanksFor(["startgg:1"], null)).toEqual([]);
    expect(await getMajor("x")).toBeNull();
    expect((await playersHidingStats(["1", "2"])).size).toBe(0);
    expect((await getMajorVods(["x"])).size).toBe(0);
    expect(asked).toEqual([]);
  });

  it("asks as before when the list has it, or can't say", async () => {
    const [{ getGoing }, { getAttachedRulesets }, { seasonsCounting }, { getMajor }, { getMajorVods }] = await Promise.all([import("@/lib/rsvps"), import("@/lib/scenes"), import("@/lib/seasons"), import("@/lib/majors"), import("@/lib/majorVods")]);
    for (const known of [true, false]) {
      lists = known ? { rulesets: ["series:y"], rsvps: ["tournament:x"], seasonEvents: ["startgg:2"], majors: ["x"], majorVods: ["x"], links: [] } : { rulesets: null, rsvps: null, seasonEvents: null, majors: null, majorVods: null, links: null };
      asked = [];
      expect((await getGoing("tournament", "x", null)).total).toBe(3);
      await getAttachedRulesets({ tournamentSlug: "x", seriesId: "y" });
      await seasonsCounting("startgg", ["1", "2"]);
      await getMajor("x");
      await getMajorVods(["x"]);
      expect(asked).toEqual(["event_going", "event_rulesets", "season_events", "majors", "major_vods"]);
    }
  });
});

describe("who hides their stats", () => {
  it("still hides a linked teen, read fresh, when the list has them", async () => {
    const { playersHidingStats } = await import("@/lib/playerStats");
    lists.links = ["7:teen", "8:adult"];
    expect([...(await playersHidingStats(["7", "8", "9"]))]).toEqual(["7"]);
    expect(asked).not.toContain("startgg_links");
    expect(asked).toContain("private_profile_data");
  });
  it("asks the table when the list can't say, and fails rather than show someone when that fails too", async () => {
    const { playersHidingStats } = await import("@/lib/playerStats");
    lists.links = null;
    links = [{ user_id: "teen", startgg_player_id: 7 }];
    expect([...(await playersHidingStats(["7", "9"]))]).toEqual(["7"]);
    links = null;
    await expect(playersHidingStats(["7"])).rejects.toThrow("timeout");
  });
});
