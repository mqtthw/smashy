// Round 1615: sign-ups stay open until the bracket starts, and the badges for Smashy's own online brackets.
import { afterAll, describe, expect, it } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser } from "./helpers";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const must = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data!;
};

describe.skipIf(!hasDb)("Smashy's own online brackets", () => {
  const events: string[] = [];
  afterAll(async () => {
    for (const id of events) await admin.from("hosted_events").delete().eq("id", id);
    await cleanup();
  });
  async function event(host: string, extra: Record<string, unknown>) {
    const e = must(await admin.from("hosted_events").insert({ host_id: host, name: "TestDb online", game: "melee", starts_at: inHours(48), checkin_minutes: 0, ...extra }).select("id").single());
    events.push(e.id);
    return e.id as string;
  }

  it("late players can sign up until the bracket starts, and not hours later", async () => {
    const [host, a, b] = await Promise.all(["OsHost", "OsA", "OsB"].map((l) => makeUser(l)));
    const ev = await event(host.id, {});
    must(await admin.from("hosted_events").update({ starts_at: inHours(-0.5) }).eq("id", ev).select("id"));
    expect((await a.c.rpc("join_hosted_event", { ev })).error).toBeNull();
    must(await admin.from("hosted_events").update({ status: "in_progress" }).eq("id", ev).select("id"));
    expect((await b.c.rpc("join_hosted_event", { ev })).error?.message).toMatch(/closed/);
    must(await admin.from("hosted_events").update({ status: "open", starts_at: inHours(-4) }).eq("id", ev).select("id"));
    expect((await b.c.rpc("join_hosted_event", { ev })).error?.message).toMatch(/already started/);
  });

  it("champion and played count official events only; no-shows and tiny brackets don't", async () => {
    const [host, win, lose, away] = await Promise.all(["OsHost2", "OsWin", "OsLose", "OsAway"].map((l) => makeUser(l)));
    const credits = async (id: string) => {
      const c = (await guest().rpc("profile_credits", { p_user: id })).data as { champion: number; played: number };
      return [c.champion, c.played];
    };
    const finish = async (official: boolean, guests: number) => {
      const ev = await event(host.id, { status: "completed", official });
      must(await admin.from("hosted_entrants").insert([win, lose, away].map((u, i) => ({ event_id: ev, user_id: u.id, placement: i + 1 }))).select("user_id"));
      if (guests) must(await admin.from("hosted_guests").insert(Array.from({ length: guests }, (_, i) => ({ event_id: ev, tag: `G${i}` }))).select("id"));
      const set = { event_id: ev, bracket: "W", round: 1, best_of: 3, state: "done", winner: 1 };
      must(await admin.from("hosted_sets").insert([
        { ...set, idx: 0, identifier: "A", p1_id: win.id, p2_id: lose.id, p1_score: 2, p2_score: 0 },
        { ...set, idx: 1, identifier: "B", p1_id: win.id, p2_id: away.id, p1_score: 0, p2_score: -1 }, // a no-show
      ]).select("id"));
    };
    await finish(false, 1);
    expect(await credits(win.id)).toEqual([0, 0]);
    await finish(true, 0); // three entrants: too small for the title, but it was played
    expect(await credits(win.id)).toEqual([0, 1]);
    await finish(true, 1);
    expect(await credits(win.id)).toEqual([1, 2]);
    expect(await credits(lose.id)).toEqual([0, 2]);
    expect(await credits(away.id)).toEqual([0, 0]);
  });
});
