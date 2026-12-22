// Contributor credit: profile_credits() counts what a player added to Smashy from rows the database
// already keeps (20270125940000_contributor_credits.sql). Players can't write any of it directly.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser, type TestUser } from "./helpers";

type Credits = { invited: number; hosted: number; vods: number; helped: number };

describe.skipIf(!hasDb)("contributor credit", () => {
  let maker: TestUser;
  let other: TestUser;
  const events: string[] = [];
  const credits = async (userId: string) => (await guest().rpc("profile_credits", { p_user: userId })).data as Credits;
  const must = <T,>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  const soon = new Date(Date.now() + 48 * 3600_000).toISOString();

  /** A bracket hosted by `maker` with this many guest entrants. */
  async function bracket(status: string, entrants: number, extra: Record<string, unknown> = {}) {
    const ev = must(await admin.from("hosted_events").insert({ host_id: maker.id, name: `TestDb credit ${randomUUID().slice(0, 6)}`, game: "melee", starts_at: soon, status, ...extra }).select("id").single());
    if (!ev) throw new Error("no event");
    events.push(ev.id);
    if (entrants) must(await admin.from("hosted_guests").insert(Array.from({ length: entrants }, (_, i) => ({ event_id: ev.id, tag: `Guest ${i + 1}` }))));
    return ev.id as string;
  }

  beforeAll(async () => {
    maker = await makeUser("Maker");
    other = await makeUser("Bystander");
  });
  afterAll(async () => {
    await admin.from("major_vods").delete().eq("major_slug", "tournament/testdb-credit");
    await admin.from("majors").delete().eq("slug", "tournament/testdb-credit");
    await admin.from("history_moments").delete().eq("suggested_by", maker.id);
    for (const id of events) await admin.from("hosted_events").delete().eq("id", id);
    await cleanup();
  });

  it("starts at zero for everything", async () => {
    expect(await credits(maker.id)).toEqual({ champion: 0, played: 0, invited: 0, hosted: 0, vods: 0, helped: 0 });
  });

  it("a bracket counts once it finished with 4 or more entrants, and not when removed", async () => {
    await bracket("open", 8); // not finished
    await bracket("completed", 3); // a test bracket: too small
    await bracket("canceled", 8);
    const real = await bracket("completed", 3);
    must(await admin.from("hosted_entrants").insert({ event_id: real, user_id: other.id })); // 3 guests + 1 member = 4
    const removed = await bracket("completed", 6, { removed_at: new Date().toISOString(), removed_reason: "test" });
    expect(removed).toBeTruthy();
    expect((await credits(maker.id)).hosted).toBe(1);
    expect((await credits(other.id)).hosted).toBe(0); // entering isn't hosting
  });

  it("VODs count per set, not per link; a major VOD counts once approved", async () => {
    const set = `testdb-${randomUUID().slice(0, 8)}`;
    const row = { source: "startgg", set_id: set, added_by: maker.id };
    must(await admin.from("set_vods").insert([
      { ...row, url: "https://youtu.be/aaaaaaaaaaa" },
      { ...row, url: "https://youtu.be/bbbbbbbbbbb" },
      { ...row, set_id: `${set}-2`, url: "https://youtu.be/ccccccccccc" },
    ]));
    must(await admin.from("majors").upsert({ slug: "tournament/testdb-credit", name: "TestDb Credit Major", start_at: "2015-01-01T00:00:00Z", end_at: "2015-01-02T00:00:00Z", hidden: true }));
    must(await admin.from("major_vods").insert([
      { major_slug: "tournament/testdb-credit", game: "melee", url: "https://youtu.be/ddddddddddd", suggested_by: maker.id, status: "pending" },
      { major_slug: "tournament/testdb-credit", game: "melee", url: "https://youtu.be/eeeeeeeeeee", suggested_by: maker.id, status: "approved" },
    ]));
    expect((await credits(maker.id)).vods).toBe(3); // two sets + one approved major VOD
  });

  it("a suggestion counts only once an admin approved it", async () => {
    must(await admin.from("history_moments").insert([
      { happened_on: "2015-01-01", title: "TestDb pending moment", link: "https://youtu.be/fffffffffff", suggested_by: maker.id, status: "pending" },
      { happened_on: "2015-01-02", title: "TestDb rejected moment", link: "https://youtu.be/ggggggggggg", suggested_by: maker.id, status: "rejected" },
      { happened_on: "2015-01-03", title: "TestDb approved moment", link: "https://youtu.be/hhhhhhhhhhh", suggested_by: maker.id, status: "approved" },
    ]));
    expect((await credits(maker.id)).helped).toBe(1);
  });

  it("a player can't write any of it directly", async () => {
    const before = await credits(other.id);
    const c = other.c;
    const id = events[0];
    expect((await c.from("hosted_events").update({ host_id: other.id }).eq("id", id).select("id")).data ?? []).toEqual([]);
    expect((await c.from("hosted_events").insert({ host_id: other.id, name: "TestDb mine", game: "melee", starts_at: soon, status: "completed" })).error).not.toBeNull();
    expect((await c.from("set_vods").insert({ source: "startgg", set_id: "testdb-x", url: "https://youtu.be/iiiiiiiiiii", added_by: other.id })).error).not.toBeNull();
    expect((await c.from("major_vods").insert({ major_slug: "tournament/testdb-credit", game: "melee", url: "https://youtu.be/jjjjjjjjjjj", suggested_by: other.id, status: "approved" })).error).not.toBeNull();
    expect((await c.from("history_moments").insert({ happened_on: "2015-01-04", title: "TestDb self-approved", link: "https://youtu.be/kkkkkkkkkkk", suggested_by: other.id, status: "approved" })).error).not.toBeNull();
    expect(await credits(other.id)).toEqual(before);
  });
});
