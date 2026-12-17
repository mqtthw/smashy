import { describe, expect, it } from "vitest";
import {
  BLUESKY_SEARCHES,
  X_SHORTLIST,
  blueskyPostUrl,
  draftCard,
  escalationPost,
  mayAutoSend,
  pickBlueskyPosts,
  settledSearches,
  shortlistDue,
  shortlistMessage,
  xSearchUrl,
  neverFeature,
  topTournaments,
  type RegionTournament,
  type FoundPost,
} from "@/lib/personaRules";

const NOW = new Date("2026-12-05T21:00:00Z"); // 3pm Texas
const post = (over: Partial<FoundPost> & { text?: string; at?: string; handle?: string; did?: string } = {}): FoundPost => ({
  uri: over.uri ?? `at://${over.did ?? "did:plc:a"}/app.bsky.feed.post/${Math.random().toString(36).slice(2)}`,
  cid: "bafy",
  author: { did: over.did ?? "did:plc:a", handle: over.handle ?? "someone.bsky.social" },
  record: { text: over.text ?? "Just got into melee, any tips for a total beginner?", createdAt: over.at ?? "2026-12-05T20:00:00Z" },
  replyCount: over.replyCount ?? 0,
});

describe("Bluesky searches run together (round 1246)", () => {
  const ok = <T,>(value: T[]): PromiseSettledResult<T[]> => ({ status: "fulfilled", value });
  const no = (reason: unknown): PromiseSettledResult<number[]> => ({ status: "rejected", reason });

  it("keeps the searches that worked when one fails", () => {
    const out = settledSearches([ok([1, 2]), no(new Error("Bluesky search 429: rate limited")), ok([3])]);
    expect(out.found).toEqual([1, 2, 3]);
    expect(out.failed).toEqual(["Bluesky search 429: rate limited"]);
  });

  it("is an error only when every search failed", () => {
    expect(() => settledSearches([no(new Error("timed out")), no("down")])).toThrow("timed out");
  });

  it("no searches: nothing found, nothing failed", () => {
    expect(settledSearches([])).toEqual({ found: [], failed: [] });
  });
});

describe("Bluesky search finds (round 1242)", () => {
  it("keeps a recent question", () => {
    expect(pickBlueskyPosts([post()], "smashy.gg", NOW)).toHaveLength(1);
  });

  it("drops Smashy's own posts, short posts, old posts and busy threads", () => {
    const out = pickBlueskyPosts(
      [
        post({ handle: "Smashy.gg", did: "did:plc:me" }),
        post({ text: "melee tips", did: "did:plc:b" }),
        post({ at: "2026-12-02T20:00:00Z", did: "did:plc:c" }),
        post({ replyCount: 12, did: "did:plc:d" }),
        post({ at: "not a date", did: "did:plc:e" }),
      ],
      "smashy.gg",
      NOW,
    );
    expect(out).toEqual([]);
  });

  it("keeps one post per author, the newest, and drops repeats from overlapping searches", () => {
    const a = post({ did: "did:plc:x", at: "2026-12-05T19:00:00Z" });
    const b = post({ did: "did:plc:x", at: "2026-12-05T20:30:00Z" });
    const c = post({ did: "did:plc:y", at: "2026-12-05T18:00:00Z" });
    const out = pickBlueskyPosts([a, c, b, { ...c }], "smashy.gg", NOW);
    expect(out.map((p) => p.uri)).toEqual([b.uri, c.uri]);
  });

  it("links to the post on bsky.app", () => {
    expect(blueskyPostUrl("pat.bsky.social", "at://did:plc:a/app.bsky.feed.post/3kabc")).toBe("https://bsky.app/profile/pat.bsky.social/post/3kabc");
  });

  it("searches a short, fixed list", () => {
    expect(BLUESKY_SEARCHES.length).toBeLessThanOrEqual(8);
  });
});

describe("Bluesky replies are always Matthew's tap", () => {
  it("never sends on its own, even after the auto-send day", () => {
    expect(mayAutoSend({ today: "2027-06-01", autoSendFrom: "2027-01-04", paused: false, target: "bluesky_reply", category: "howto", platforms: ["bluesky"] })).toBe(false);
  });

  it("shows as a reply on Bluesky, with no Open X button, and escalations name Bluesky", () => {
    const card = draftCard(
      { id: "00000000-0000-0000-0000-000000000001", target: "bluesky_reply", platforms: ["bluesky"], category: "howto", subject: null, body: "Hi!", status: "sent", meta: { results: ["Bluesky reply: https://bsky.app/x"] } },
      () => "https://example.com",
    );
    expect(JSON.stringify(card.embeds)).toContain("Reply on Bluesky");
    expect(JSON.stringify(card.components)).not.toContain("Open X");
    expect(escalationPost({ source: "bluesky", link: null, summary: "s", reason: "r" })).toContain("Bluesky");
  });
});

describe("the daily X shortlist", () => {
  it("is due once a Texas day, from 9am", () => {
    expect(shortlistDue(new Date("2026-12-05T14:30:00Z"), null)).toBe(false); // 8:30am Texas
    expect(shortlistDue(new Date("2026-12-05T15:05:00Z"), null)).toBe(true); // 9:05am
    expect(shortlistDue(new Date("2026-12-05T15:05:00Z"), "2026-12-05")).toBe(false); // already posted today
    expect(shortlistDue(new Date("2026-12-06T04:30:00Z"), "2026-12-05")).toBe(false); // 10:30pm on the 5th
    expect(shortlistDue(new Date("2026-12-06T15:05:00Z"), "2026-12-05")).toBe(true);
  });

  it("is a row of live-search links on x.com, at most five, with the instructions", () => {
    const m = shortlistMessage();
    const buttons = (m.components[0] as { components: { url: string; label: string }[] }).components;
    expect(buttons).toHaveLength(Math.min(5, X_SHORTLIST.length));
    for (const b of buttons) expect(b.url).toMatch(/^https:\/\/x\.com\/search\?q=.+&f=live$/);
    expect(m.content).toContain("/assistant reply");
    expect(m.allowed_mentions).toEqual({ parse: [] });
  });

  it("encodes the search", () => {
    expect(xSearchUrl('"new to" melee')).toBe("https://x.com/search?q=%22new%20to%22%20melee&f=live");
  });
});

describe("last week's results and this week's locals (round 1243)", () => {
  const sec = (iso: string) => Date.parse(iso) / 1000;
  const t = (id: string, over: Partial<RegionTournament> = {}): RegionTournament => ({
    id,
    name: `Weekly ${id}`,
    slug: `weekly-${id}`,
    city: "Austin",
    startAt: sec("2026-12-01T00:00:00Z"),
    endAt: sec("2026-12-01T06:00:00Z"),
    events: [{ game: "melee", name: "Melee Singles", numEntrants: 40 }],
    ...over,
  });

  it("picks the biggest singles brackets that ended in the past week", () => {
    const list = [
      t("a"),
      t("b", { events: [{ game: "melee", name: "Melee Singles", numEntrants: 90 }] }),
      t("old", { endAt: sec("2026-11-20T06:00:00Z") }),
      t("ult", { events: [{ game: "ultimate", name: "Ultimate Singles", numEntrants: 200 }] }),
      t("tiny", { events: [{ game: "melee", name: "Melee Singles", numEntrants: 5 }] }),
      t("a"), // the same tournament listed in a second region
    ];
    expect(topTournaments(list, "melee", "ended", NOW).map((h) => [h.slug, h.entrants])).toEqual([
      ["weekly-b", 90],
      ["weekly-a", 40],
    ]);
  });

  it("counts singles, not doubles", () => {
    const list = [t("d", { events: [{ game: "melee", name: "Melee Doubles", numEntrants: 120 }, { game: "melee", name: "Melee Singles", numEntrants: 30 }] })];
    expect(topTournaments(list, "melee", "ended", NOW)[0].entrants).toBe(30);
  });

  it("finds locals starting in the next week", () => {
    const list = [
      t("soon", { startAt: sec("2026-12-08T00:00:00Z"), endAt: sec("2026-12-08T06:00:00Z") }),
      t("later", { startAt: sec("2026-12-20T00:00:00Z"), endAt: sec("2026-12-20T06:00:00Z") }),
    ];
    expect(topTournaments(list, "melee", "starting", NOW).map((h) => h.slug)).toEqual(["weekly-soon"]);
  });

  it("never features events on the never-feature list", () => {
    expect(neverFeature("Jungle Melee #12")).toBe(true);
    expect(topTournaments([t("j", { name: "JUNGLE MELEE 40" })], "melee", "ended", NOW)).toEqual([]);
  });

  it("keeps the fullest copy of a tournament listed twice, whichever comes first (round 1245)", () => {
    const list = [
      // An older saved copy from another region: still in its upcoming list, no end time yet, fewer sign-ups.
      t("dup", { endAt: null, events: [{ game: "melee", name: "Melee Singles", numEntrants: 12 }] }),
      // An out-of-window copy must not hide the in-window one.
      t("moved", { endAt: sec("2026-11-20T06:00:00Z") }),
      t("moved", { endAt: sec("2026-12-02T06:00:00Z"), events: [{ game: "melee", name: "Melee Singles", numEntrants: 20 }] }),
      t("dup", { events: [{ game: "melee", name: "Melee Singles", numEntrants: 64 }] }),
    ];
    expect(topTournaments(list, "melee", "ended", NOW).map((h) => [h.slug, h.entrants])).toEqual([
      ["weekly-dup", 64],
      ["weekly-moved", 20],
    ]);
  });

  it("counts a tournament with no end time as ended 12 hours after it started", () => {
    const list = [t("noend", { endAt: null, startAt: sec("2026-12-05T06:00:00Z") }), t("today", { endAt: null, startAt: sec("2026-12-05T18:00:00Z") })];
    expect(topTournaments(list, "melee", "ended", NOW).map((h) => h.slug)).toEqual(["weekly-noend"]);
  });

  it("copes with missing fields", () => {
    expect(topTournaments([t("x", { events: null, endAt: null })], "melee", "ended", NOW)).toEqual([]);
  });
});
