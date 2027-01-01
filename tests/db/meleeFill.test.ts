// The fill of every offline Melee event (round 1700), with start.gg stood in for: a week is found, saved and rated once, a
// big event goes on where a run stopped, a broken one is skipped after three tries, and members can't reach any of it.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser } from "./helpers";

vi.mock("server-only", () => ({}));
const WEEK_1 = Date.UTC(2024, 0, 3) / 1000;
const E = 2_000_000_000; // event, player and set ids no real start.gg data has
const P = 2_100_000_000;
const S = 900_000_000_000_000;
let answer: (query: string, v: Record<string, number>) => unknown = () => ({});
let asked: Record<string, number>[] = [];
vi.mock("@/lib/startgg", () => ({
  startggLoad: () => 0,
  isTooComplex: (e: Error) => /complexity/.test(e.message),
  startggQuery: async (q: string, v: Record<string, number>) => (asked.push(v), answer(q, v)),
}));
const { fillMeleeResults } = await import("@/lib/meleeFill");
const { meleeCharacterCounts } = await import("@/lib/meleeMains");

const run = (ms = 60_000) => fillMeleeResults({ until: Date.now() + ms, every: 0 });
const event = (id: number, over = {}) => ({ id, name: "Melee Singles", startAt: WEEK_1, numEntrants: 8, isOnline: false, teamRosterSize: null, ...over });
const set = (id: number, a: number, b: number) => ({ id: S + id, winnerId: a, games: [{ selections: [{ entrant: { id: a }, character: { name: "Fox" } }] }], slots: [a, b].map((n) => ({ entrant: { id: n, participants: [{ gamerTag: `ZZ${n}`, prefix: null, player: { id: P + n } }] }, standing: { stats: { score: { value: n === a ? 2 : 0 } } } })) });
const clear = async () => {
  await admin.from("melee_events").delete().gte("event_id", E);
  await admin.from("melee_ratings").delete().gte("player_id", P);
  await admin.from("melee_rating_months").delete().gte("player_id", P);
  await admin.from("startgg_players").delete().gte("player_id", P);
  await admin.from("melee_fill").update({ found_week: 1251, rated_week: 1251, busy_until: null }).eq("id", 1);
};
/** start.gg with these tournaments in the first week, nothing after, and then a full stop. */
const startgg = (events: unknown[], sets: (v: Record<string, number>) => unknown) => (q: string, v: Record<string, number>) => {
  if (!q.includes("MeleeWeek")) return sets(v);
  if (v.after > WEEK_1) throw new Error("rate limited");
  return { tournaments: { pageInfo: { totalPages: 1 }, nodes: [{ slug: "tournament/zz-local", name: "ZZ Local", startAt: WEEK_1, countryCode: "US", addrState: "TX", events }] } };
};

describe.skipIf(!hasDb)("the Melee results fill", () => {
  beforeAll(clear);
  afterAll(async () => { await clear(); await cleanup(); });

  it("is closed to everyone but the server", async () => {
    const me = await makeUser("MeleeClosed");
    for (const who of [me.c, guest()]) {
      for (const t of ["melee_events", "melee_sets", "melee_ratings", "melee_rating_months", "melee_fill"] as const) expect((await who.from(t).select("*").limit(1)).error).not.toBeNull();
      expect((await who.rpc("melee_fill_start", { seconds: 60 })).error).not.toBeNull();
      expect((await who.rpc("melee_rated", { week: 1252, ratings: [], sure: 150 })).error).not.toBeNull();
    }
  });

  it("finds a week, saves its sets and rates it, once", async () => {
    answer = startgg([event(E + 1), event(E + 2, { name: "Melee Doubles" }), event(E + 3, { startAt: WEEK_1 + 8 * 86400 })], () => ({ event: { sets: { pageInfo: { totalPages: 1 }, nodes: [set(1, 1, 2), set(2, 1, 3), set(3, 3, 2), { ...set(4, 1, 2), winnerId: null }] } } }));
    expect(await run()).toEqual({ weeks: 1, events: 1, sets: 3, rated: 1 });
    expect((await admin.from("melee_events").select("event_id, slug, region, state, sets").gte("event_id", E)).data).toEqual([{ event_id: E + 1, slug: "zz-local", region: "TX", state: 1, sets: 3 }]);
    expect((await admin.from("melee_sets").select("p1, p2, winner, s1, c1, c2").eq("set_id", S + 1).single()).data).toEqual({ p1: P + 1, p2: P + 2, winner: 1, s1: 2, c1: "fox", c2: null });
    const rated = (await admin.from("melee_ratings").select("player_id, sets, wins, week").gte("player_id", P).order("rating", { ascending: false })).data;
    expect(rated).toEqual([{ player_id: P + 1, sets: 2, wins: 2, week: 1252 }, { player_id: P + 3, sets: 2, wins: 1, week: 1252 }, { player_id: P + 2, sets: 2, wins: 0, week: 1252 }]);
    expect((await admin.from("startgg_players").select("tag").eq("player_id", P + 1).single()).data?.tag).toBe("ZZ1");
    expect((await admin.from("melee_fill").select("found_week, rated_week, busy_until").single()).data).toEqual({ found_week: 1252, rated_week: 1252, busy_until: null });
    // Again: start.gg has nothing more to give, and nothing is counted twice.
    expect(await run()).toEqual({ weeks: 0, events: 0, sets: 0, rated: 0 });
    expect((await admin.rpc("melee_rated", { week: 1252, ratings: [], sure: 150 })).error?.message).toMatch(/not the next/);
  });

  it("counts who players used lately, for the server only", async () => {
    await admin.from("melee_events").insert([{ event_id: E + 20, slug: "zz-new", tournament: "ZZ", name: "Melee", start_at: new Date(Date.now() - 86400_000).toISOString(), state: 1 }, { event_id: E + 21, slug: "zz-old", tournament: "ZZ", name: "Melee", start_at: new Date(Date.now() - 800 * 86400_000).toISOString(), state: 1 }]);
    const row = (n: number, event: number, p1: number, p2: number, c1: string | null, c2: string | null) => ({ set_id: S + 100 + n, event_id: event, p1: P / 10 + p1, p2: P / 10 + p2, winner: 1, c1, c2 });
    await admin.from("melee_sets").insert([row(1, E + 20, 1, 2, "fox", "marth"), row(2, E + 20, 3, 1, "falco", "fox"), row(3, E + 20, 1, 2, null, "marth"), row(4, E + 21, 1, 2, "sheik", "sheik")]);
    const got = await meleeCharacterCounts([String(P / 10 + 1), String(P / 10 + 2), "hand-added"]);
    expect(Object.fromEntries(got)).toEqual({ [P / 10 + 1]: [["fox", 2]], [P / 10 + 2]: [["marth", 2]] });
    const me = await makeUser("MeleeMains");
    for (const who of [me.c, guest()]) expect((await who.rpc("melee_mains", { players: [1] })).error).not.toBeNull();
  });

  it("goes on in a big event where the last run stopped, in smaller pages when start.gg asks", async () => {
    await clear();
    let calls = 0;
    answer = startgg([event(E + 5)], (v) => {
      if (v.per > 25) throw new Error("query complexity is too high");
      if (++calls === 3) throw new Error("rate limited");
      return { event: { sets: { pageInfo: { totalPages: 3 }, nodes: [set(10 + v.page, v.page, v.page + 1)] } } };
    });
    expect(await run()).toMatchObject({ weeks: 1, events: 0, sets: 2, rated: 0 });
    expect((await admin.from("melee_events").select("state, page, per").eq("event_id", E + 5).single()).data).toEqual({ state: 0, page: 3, per: 25 });
    asked = [];
    expect(await run()).toMatchObject({ events: 1, sets: 1, rated: 1 });
    expect(asked[0]).toMatchObject({ id: E + 5, page: 3, per: 25 });
    expect((await admin.from("melee_events").select("state, sets").eq("event_id", E + 5).single()).data).toEqual({ state: 1, sets: 3 });
  });

  it("skips an event start.gg won't give after three tries, and waits its turn", async () => {
    await clear();
    answer = startgg([event(E + 7), event(E + 8)], (v) => {
      if (v.id === E + 7) throw new Error("not found");
      return { event: { sets: { pageInfo: { totalPages: 1 }, nodes: [set(20, 1, 2)] } } };
    });
    expect(await run()).toMatchObject({ weeks: 1, rated: 1, sets: 1 });
    expect((await admin.from("melee_events").select("event_id, state").gte("event_id", E).order("event_id")).data).toEqual([{ event_id: E + 7, state: 2 }, { event_id: E + 8, state: 1 }]);
    await admin.from("melee_fill").update({ busy_until: new Date(Date.now() + 60_000).toISOString() }).eq("id", 1);
    asked = [];
    expect(await run()).toEqual({ weeks: 0, events: 0, sets: 0, rated: 0 });
    expect(asked).toEqual([]);
  });
});
