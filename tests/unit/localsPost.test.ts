// The weekly Discord post of an area's Smash events (round 1685): what's in it, how it reads, and when it's sent.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localsMessage, localsPost, weekAhead, type Week, type WeekRow } from "@/lib/localsPost";
import type { SmashyTournament } from "@/lib/startgg";

vi.mock("server-only", () => ({}));
type Row = { id: string; url: string; region: string; city: string | null; game: string | null; lang: string; last_run_at: string | null };
let rows: Row[] = [];
let week: Week | null = null;
let unreadable = false;
/** Just enough of the database for the sender: filters on the one table, an update that only takes rows still matching. */
function table() {
  let picked = [...rows];
  let patch: Partial<Row> | null = null;
  let remove = false;
  const run = () => {
    if (remove) rows = rows.filter((r) => !picked.includes(r));
    if (patch) for (const r of picked) Object.assign(r, patch);
    return { data: picked.map((r) => ({ ...r })), error: null };
  };
  const q = {
    select: () => q, order: () => q, limit: () => q,
    or: (f: string) => ((picked = picked.filter((r) => !r.last_run_at || r.last_run_at < f.split("last_run_at.lt.")[1])), q),
    eq: (k: keyof Row, v: string) => ((picked = picked.filter((r) => r[k] === v)), q),
    is: (k: keyof Row, v: null) => ((picked = picked.filter((r) => r[k] === v)), q),
    update: (p: Partial<Row>) => ((patch = p), q),
    delete: () => ((remove = true), q),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => table() }) }));
vi.mock("@/lib/events", () => ({
  refreshRegionIfStale: async () => {},
  readWeekAhead: async () => {
    if (unreadable) throw new Error("busy");
    return week;
  },
}));
const { sendFirstLocalsPost, sendLocalsPosts, weekStart } = await import("@/lib/localsPostRun");

const DAY = 86400;
const NOW = Date.UTC(2027, 0, 11, 11) / 1000; // Monday January 11, 5 AM in Texas
const TZ = "America/Chicago";
const HOOK = (n: number) => `https://discord.com/api/webhooks/12345678901234567${n}/abcDEF_123-abcDEF_123-abcDEF_123`;
let id = 0;
function event(name: string, city: string | null, startAt: number, more: Partial<SmashyTournament> = {}): SmashyTournament {
  id++;
  return {
    id: String(id), slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id}`, name, city, venueName: "The Shop", venueAddress: null, startAt, endAt: startAt + 5 * 3600, timezone: TZ,
    numAttendees: 30, isRegistrationOpen: true, imageUrl: null, bannerUrl: null, startggUrl: "", registerUrl: "", streams: [], lat: 29.76, lng: -95.37,
    events: [{ id: String(id), name: "Melee Singles", game: "melee", startAt, numEntrants: 24, state: "CREATED", isOnline: false } as unknown as SmashyTournament["events"][number]],
    ...more,
  };
}
const thursday = Date.UTC(2027, 0, 15, 1) / 1000; // Thursday January 14, 7 PM in Texas
const row = (name: string, more: Partial<WeekRow> = {}): WeekRow => ({ href: `/events/${name.toLowerCase()}`, name, city: "Houston", startAt: thursday, timezone: TZ, games: ["melee"], players: 10, expected: false, ...more });
const text = (post: ReturnType<typeof localsPost>) => (localsMessage(post, "en", "https://smashy.gg") as { embeds: { description: string; title: string; url: string }[] }).embeds[0];

describe("what's in the week", () => {
  const dallas = { lat: 32.78, lng: -96.8 };
  const lists = {
    recent: [4, 3, 2, 1].map((back, i) => event(`Bayou Smash ${40 + i}`, "Houston", thursday - back * 7 * DAY)),
    tournaments: [
      event("Big Houston Monthly", "Houston, TX", NOW + 5 * DAY),
      event("Next Month", "Houston", NOW + 30 * DAY),
      event("Houston Smash Archive", "Houston", NOW + 4 * DAY),
      event("Already Going", "Houston", NOW - 3600),
      event("Katy Weekly", "Katy", NOW + 2 * DAY, { lat: 29.79, lng: -95.82 }),
      event("Dallas Weekly", "Dallas", NOW + 3 * DAY, dallas),
    ],
  };
  it("takes seven days, the city and what's around it, and weeklies nobody has posted yet", () => {
    const got = weekAhead(lists, "houston", NOW)!;
    expect(got.city?.name).toBe("Houston");
    expect(got.rows.map((r) => [r.name, r.expected])).toEqual([["Katy Weekly", false], ["Bayou Smash", "expected"], ["Big Houston Monthly", false]]);
    expect(weekAhead(lists, null, NOW)!.rows.map((r) => r.name)).toContain("Dallas Weekly");
    expect(weekAhead(lists, "atlantis", NOW)).toBeNull();
  });
  it("still knows a weekly from a list saved before its last one", () => {
    const old = { recent: lists.recent.slice(0, 3), tournaments: [lists.recent[3]] };
    expect(weekAhead(old, "houston", NOW)!.rows.map((r) => r.name)).toEqual(["Bayou Smash"]);
  });
});

describe("how the post reads", () => {
  const city = { slug: "houston", name: "Houston", total: 9, at: null };
  it("lists each day's events with links that say where the visitor came from", () => {
    const post = localsPost({ city, rows: [row("Moonwalk", { games: ["melee", "pplus"] }), row("Katy", { city: "Katy", startAt: thursday + DAY, expected: "expected" })] }, { region: "US-TX", game: null, lang: "en" });
    expect(text(post)).toMatchObject({ title: "Smash near Houston this week", url: "https://smashy.gg/events/in/us-tx/houston?ref=discord-weekly" });
    expect(text(post).description).toBe(
      "**Thu, Jan 14**\n[Moonwalk](https://smashy.gg/events/moonwalk?ref=discord-weekly) · Melee, P+ · 7:00 PM CST\n\n**Fri, Jan 15**\n[Katy](https://smashy.gg/events/katy?ref=discord-weekly) · Melee · 7:00 PM CST · Katy · Expected",
    );
  });
  it("can be about one game, and is nothing on a quiet week", () => {
    const rows = [row("A"), row("B", { games: ["ultimate"] })];
    const post = localsPost({ city: null, rows }, { region: "US-TX", game: "ultimate", lang: "en" })!;
    expect(post.title).toBe("Ultimate in Texas this week");
    expect(post.href).toBe("/events?region=US-TX&ref=discord-weekly");
    expect(JSON.stringify(localsMessage(post, "en", "https://smashy.gg"))).not.toContain("Expected"); // explained only when it's used
    expect(post.days[0].rows).toEqual([{ name: "B", href: "/events/b?ref=discord-weekly", detail: "7:00 PM CST · Houston" }]);
    expect(localsPost({ city, rows }, { region: "US-TX", game: "pplus", lang: "en" })).toBeNull();
  });
  it("keeps the biggest when there are too many, in order, and links the rest", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(`E${i}`, { players: i, startAt: thursday + i * 3600 }));
    const post = localsPost({ city: null, rows }, { region: "US-TX", game: null, lang: "en" })!;
    expect(post.more).toBe(10);
    expect(post.days.flatMap((d) => d.rows.map((r) => r.name))).toEqual(Array.from({ length: 20 }, (_, i) => `E${i + 10}`));
    expect(text(post).description).toContain("[+10 more this week](https://smashy.gg/events?region=US-TX&ref=discord-weekly)");
  });
  it("fits Discord's limit whatever the names are, and can't ping or format", () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(`@everyone [x](http://evil.example) *${"n".repeat(260)}* ${i}`, { href: `/events/${"s".repeat(100)}-${i}` }));
    const post = localsPost({ city: null, rows }, { region: "US-TX", game: null, lang: "en" });
    const message = localsMessage(post, "en", "https://smashy.gg");
    const { description } = text(post);
    expect(description.length).toBeLessThanOrEqual(4096);
    expect(description).toMatch(/\+\d+ more this week/);
    expect(description).not.toContain("@everyone");
    expect(description).not.toContain("[x](");
    expect(message.allowed_mentions).toEqual({ parse: [] });
  });
  it("reads in every language", () => {
    for (const lang of ["en", "es", "fr", "ja"] as const) {
      const post = localsPost({ city, rows: [row("A", { expected: "holiday" })] }, { region: "US-TX", game: null, lang });
      expect(JSON.stringify(localsMessage(post, lang, "https://smashy.gg"))).not.toMatch(/browse\.|\{\w+\}/);
    }
  });
});

describe("sending it", () => {
  const monday = new Date(NOW * 1000);
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let status: Record<string, number> = {};
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(init.body as string) });
    return new Response(null, { status: status[url] ?? 204 });
  }) as unknown as typeof fetch;
  const channel = (n: number, last: string | null = null): Row => ({ id: `c${n}`, url: HOOK(n), region: "US-TX", city: null, game: null, lang: "en", last_run_at: last });
  beforeEach(() => {
    sent.length = 0;
    status = {};
    unreadable = false;
    week = { city: null, rows: [row("Moonwalk")] };
    rows = [];
  });

  it("goes out once a week", async () => {
    rows = [channel(1), channel(2, "2027-01-04T11:00:00.000Z"), channel(3, "2027-01-11T03:00:00.000Z")];
    expect(weekStart(monday).toISOString()).toBe("2027-01-11T00:00:00.000Z");
    expect(weekStart(new Date("2027-01-17T23:00:00Z")).toISOString()).toBe("2027-01-11T00:00:00.000Z"); // Sunday
    expect(await sendLocalsPosts({ now: monday, fetcher })).toEqual({ posted: 2, quiet: 0, gone: 0, failed: 0 });
    expect(await sendLocalsPosts({ now: monday, fetcher })).toEqual({ posted: 0, quiet: 0, gone: 0, failed: 0 });
    expect(sent.map((s) => s.url)).toEqual([HOOK(1), HOOK(2)]);
    expect(await sendLocalsPosts({ now: new Date("2027-01-14T11:00:00Z"), fetcher })).toBe("not Monday");
  });
  it("tries again the next day when Discord is down, and forgets a deleted webhook", async () => {
    rows = [channel(1), channel(2)];
    status = { [HOOK(1)]: 500, [HOOK(2)]: 404 };
    expect(await sendLocalsPosts({ now: monday, fetcher })).toEqual({ posted: 0, quiet: 0, gone: 1, failed: 1 });
    expect(rows).toEqual([channel(1)]);
    status = {};
    expect(await sendLocalsPosts({ now: new Date("2027-01-12T11:00:00Z"), fetcher })).toMatchObject({ posted: 1 });
  });
  it("says nothing on a quiet week, and waits when the list can't be read", async () => {
    rows = [channel(1)];
    unreadable = true;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await sendLocalsPosts({ now: monday, fetcher })).toMatchObject({ failed: 1 });
    expect(rows[0].last_run_at).toBeNull();
    unreadable = false;
    week = { city: null, rows: [] };
    expect(await sendLocalsPosts({ now: monday, fetcher })).toMatchObject({ quiet: 1, posted: 0 });
    expect(sent).toEqual([]);
  });
  it("the first one says hello, with the week or without, and passes on what Discord said", async () => {
    const area = { region: "US-TX", city: null, game: null, lang: "en" as const };
    expect(await sendFirstLocalsPost(HOOK(1), area, fetcher)).toEqual({ ok: true });
    week = null;
    await sendFirstLocalsPost(HOOK(1), area, fetcher);
    expect(sent[0].body).toMatchObject({ content: "This channel now gets the week's Smash events every Monday.", embeds: [{ title: "Smash in Texas this week" }] });
    expect(sent[1].body.content).toContain("Nothing is on this week");
    expect(sent[1].body.embeds).toBeUndefined();
    status = { [HOOK(1)]: 400 };
    expect(await sendFirstLocalsPost(HOOK(1), area, fetcher)).toEqual({ ok: false, gone: false, refused: true });
    expect(await sendFirstLocalsPost("https://evil.example/x", area, fetcher)).toEqual({ ok: false, gone: true });
  });
});
