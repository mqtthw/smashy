// The weekly Discord post's channels (round 1685): the links are keys, so no member can read or write the table, and
// the sender marks, forgets and keeps them as Discord answers.
import { afterAll, describe, expect, it, vi } from "vitest";
import { admin, cleanup, guest, hasDb, makeUser } from "./helpers";

vi.mock("server-only", () => ({}));
// The area's week is the unit tests' part; here it's one event, so nothing asks start.gg.
vi.mock("@/lib/events", () => ({
  refreshRegionIfStale: async () => {},
  readWeekAhead: async () => ({ city: null, rows: [{ href: "/events/x", name: "X", city: "Houston", startAt: Date.UTC(2027, 0, 15, 1) / 1000, timezone: "America/Chicago", games: ["melee"], players: 9, expected: false }] }),
}));
const { sendLocalsPosts } = await import("@/lib/localsPostRun");

const HOOK = (n: number) => `https://discord.com/api/webhooks/${Date.now()}0000${n}/abcDEF_123-abcDEF_123-abcDEF_123`;

describe.skipIf(!hasDb)("weekly Discord posts", () => {
  afterAll(cleanup);

  it("keeps the links closed to everyone but the server, and takes only Discord webhook addresses", async () => {
    const [mod, other] = await Promise.all([makeUser("DlMod"), makeUser("DlOther")]);
    const row = { url: HOOK(1), region: "US-TX", created_by: mod.id };
    for (const who of [mod.c, other.c, guest()]) expect((await who.from("discord_locals").insert(row)).error).not.toBeNull();
    expect((await admin.from("discord_locals").insert(row)).error).toBeNull();
    for (const who of [mod.c, other.c, guest()]) {
      expect((await who.from("discord_locals").select("url").eq("created_by", mod.id)).data ?? []).toEqual([]);
      expect((await who.from("discord_locals").delete().eq("created_by", mod.id).select("id")).data ?? []).toEqual([]);
    }
    expect((await admin.from("discord_locals").insert(row)).error?.code).toBe("23505"); // one post per channel
    for (const bad of [{ url: HOOK(2).replace("discord.com", "evil.example") }, { url: HOOK(2), region: "texas" }, { url: HOOK(2), lang: "de" }]) {
      expect((await admin.from("discord_locals").insert({ ...row, ...bad })).error, JSON.stringify(bad)).not.toBeNull();
    }
  });

  it("marks a channel once a week, and forgets one whose webhook is gone", async () => {
    const mod = await makeUser("DlRun");
    const [alive, gone, down] = [HOOK(3), HOOK(4), HOOK(5)];
    expect((await admin.from("discord_locals").insert([alive, gone, down].map((url) => ({ url, region: "US-TX", created_by: mod.id })))).error).toBeNull();
    const status: Record<string, number> = { [alive]: 204, [gone]: 404, [down]: 500 };
    const sent: string[] = [];
    const fetcher = (async (url: string) => (sent.push(url), new Response(null, { status: status[url] }))) as unknown as typeof fetch;
    const monday = new Date("2027-01-11T11:00:00Z");
    const run = await sendLocalsPosts({ now: monday, fetcher, onlyBy: mod.id });
    const left = ((await admin.from("discord_locals").select("url, last_run_at").eq("created_by", mod.id)).data ?? []) as { url: string; last_run_at: string | null }[];
    const at = (url: string) => left.find((r) => r.url === url)?.last_run_at;
    expect(run).toEqual({ posted: 1, quiet: 0, gone: 1, failed: 1 });
    expect(new Date(at(alive)!).toISOString()).toBe(monday.toISOString());
    expect(at(gone)).toBeUndefined();
    expect(at(down)).toBeNull();
    sent.length = 0;
    await sendLocalsPosts({ now: monday, fetcher, onlyBy: mod.id });
    expect(sent).toEqual([down]);
  });
});
