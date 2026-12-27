// Play's "Right now" and "Pick a time" (round 1668, migration 20270126080000_play_times.sql): who sees whom, who
// hears, and who gets codes. Run on its own: npx vitest run --config vitest.db.config.mts tests/db/playTimes.test.ts
import { afterAll, describe, expect, it } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser, type TestUser } from "./helpers";

type Board = { looking: { id: string }[]; times: { id: string; in: boolean; people: { id: string; code: string | null }[] }[] };
const GAME = "smash64"; // a quiet room, so other people's times and alerts stay out of the way
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const board = async (u: TestUser) => {
  const { data, error } = await u.c.rpc("play_board", { p_game: GAME });
  expect(error).toBeNull();
  return data as Board;
};
const plan = (u: TestUser, at: string, game = GAME) => u.c.rpc("plan_play_time", { p_game: game, p_starts_at: at, p_skill: "beginner" });
const alerts = async (u: TestUser, type: string) => (await admin.from("notifications").select("actor_id, event_href").eq("user_id", u.id).eq("type", type)).data ?? [];
const minutes = (m: number) => ({ looking_game: GAME, looking_until: hours(m / 60) });

describe.skipIf(!hasDb)("Play: right now, and times", () => {
  afterAll(cleanup);

  it("shows someone who wants to play to every member but a blocked one, and alerts who asked", async () => {
    const [me, stranger, blocked, teen] = await Promise.all([makeUser("PtMe"), makeUser("PtFan"), makeUser("PtBlock"), makeUser("PtTeen", { teen: true })]);
    await blocked.c.from("blocks").insert({ blocker_id: blocked.id, blocked_id: me.id });
    for (const u of [stranger, blocked, teen]) expect((await u.c.from("play_settings").insert({ user_id: u.id, ping_games: [GAME] })).error).toBeNull();
    expect((await me.c.from("play_settings").insert({ user_id: me.id, ...minutes(60) })).error).toBeNull();

    expect((await board(stranger)).looking.map((l) => l.id)).toContain(me.id); // they don't follow each other
    expect((await board(blocked)).looking.map((l) => l.id)).not.toContain(me.id);
    expect((await board(me)).looking.map((l) => l.id)).not.toContain(me.id);
    expect(await alerts(stranger, "play_ping")).toEqual([{ actor_id: me.id, event_href: `/play?room=${GAME}` }]);
    expect(await alerts(blocked, "play_ping")).toEqual([]);
    expect(await alerts(teen, "play_ping")).toEqual([]); // alerts to strangers keep the age bands apart

    // Off and on again inside 30 minutes: no second alert.
    await me.c.from("play_settings").update({ looking_game: null, looking_until: null }).eq("user_id", me.id);
    await me.c.from("play_settings").update(minutes(30)).eq("user_id", me.id);
    expect(await alerts(stranger, "play_ping")).toHaveLength(1);
  }, 60_000);

  it("sets, joins and calls off a time, with codes only for the people in it and only near the start", async () => {
    const [host, joiner, other] = await Promise.all([makeUser("PtHost"), makeUser("PtJoin"), makeUser("PtOther")]);
    for (const u of [host, joiner]) expect((await u.c.from("play_codes").insert({ user_id: u.id, game: GAME, code: `CODE${u.id.slice(0, 4)}` })).error).toBeNull();
    const { data: id, error } = await plan(host, hours(5));
    expect(error).toBeNull();
    expect((await joiner.c.rpc("join_play_time", { p_id: id })).error).toBeNull();
    expect(await alerts(host, "play_time_join")).toEqual([{ actor_id: joiner.id, event_href: `/play?room=${GAME}#times` }]);
    const mine = async (u: TestUser) => (await board(u)).times.find((x) => x.id === id);
    expect((await mine(joiner))?.people.map((p) => [p.id, p.code])).toEqual([[host.id, null], [joiner.id, null]]); // 5 hours early

    // One that starts in 12 minutes: codes for the two in it.
    const { data: soon } = await plan(host, hours(0.2));
    expect((await joiner.c.rpc("join_play_time", { p_id: soon })).error).toBeNull();
    const near = async (u: TestUser) => (await board(u)).times.find((x) => x.id === soon);
    expect((await near(joiner))?.people[0].code).toBe(`CODE${host.id.slice(0, 4)}`);
    expect(await alerts(host, "play_time_join")).toHaveLength(1); // the host hears about one person once
    const seen = await near(other);
    expect(seen?.in).toBe(false);
    expect(seen?.people.map((p) => p.code)).toEqual([null, null]);

    expect((await host.c.rpc("leave_play_time", { p_id: id })).error).toBeNull();
    expect(await mine(joiner)).toBeUndefined();
    expect(await alerts(joiner, "play_time_off")).toHaveLength(1);
    expect((await other.c.rpc("join_play_time", { p_id: id })).error?.code).toBe("P0002");
  }, 60_000);

  it("keeps blocked people out, refuses bad times, and stops at 3 each", async () => {
    const [host, blocked] = await Promise.all([makeUser("PtLimit"), makeUser("PtBlocked")]);
    await host.c.from("blocks").insert({ blocker_id: host.id, blocked_id: blocked.id });
    expect((await plan(host, hours(-1))).error?.code).toBe("22023");
    expect((await plan(host, hours(24 * 15))).error?.code).toBe("22023");
    expect((await plan(host, hours(2), "general")).error?.code).toBe("22023");
    const { data: id } = await plan(host, hours(2));
    expect((await plan(host, hours(3))).error).toBeNull();
    expect((await plan(host, hours(4))).error).toBeNull();
    expect((await plan(host, hours(6))).error?.code).toBe("P0409");
    expect((await blocked.c.rpc("join_play_time", { p_id: id })).error?.code).toBe("P0002");
    expect((await board(blocked)).times.map((x) => x.id)).not.toContain(id);
  }, 60_000);

  it("tells a guest counts, never who, and keeps the tables shut", async () => {
    const g = guest();
    const { data, error } = await g.rpc("play_board_public", { p_game: GAME });
    expect(error).toBeNull();
    expect(Object.keys((data as { times: object[] }).times[0]).sort()).toEqual(["at", "game", "id", "players", "skill"]);
    expect((await g.rpc("play_board", { p_game: GAME })).error).not.toBeNull();
    expect((await plan({ id: "", c: g }, hours(1))).error).not.toBeNull();
    const u = await makeUser("PtTables");
    for (const c of [g, u.c]) for (const table of ["play_times", "play_time_players"]) expect((await c.from(table).select("*").limit(1)).error).not.toBeNull();
  }, 60_000);
});
