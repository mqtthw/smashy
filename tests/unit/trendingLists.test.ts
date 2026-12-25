// Round 1658: every Trending list (all games, each game, the home page's row) is made from one read of the table,
// and that read is keyed by when the videos were last collected. The database is a small stand-in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

type Video = { video_id: string; game: string; channel_id: string; channel_name: string; title: string; views: number; duration: number; published_at: string; source: string; hidden: boolean };
let videos: Video[] = [];
let blocked: string[] = [];
let lastRun: string | null = null;
const reads: { table: string; columns: string; filters: string[] }[] = [];

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => {
        const read = { table, columns, filters: [] as string[] };
        reads.push(read);
        const rows = () => {
          if (table === "reel_channels") return blocked.map((login) => ({ login }));
          return videos.filter((v) => !read.filters.includes("hidden=false") || !v.hidden).map((v) => Object.fromEntries(columns.split(", ").map((c) => [c, v[c as keyof Video]])));
        };
        const chain = {
          eq: (column: string, value: unknown) => { read.filters.push(`${column}=${value}`); return chain; },
          order: () => chain,
          limit: async () => ({ data: rows(), error: null }),
          maybeSingle: async () => ({ data: lastRun ? { last_run: lastRun } : null, error: null }),
          then: (done: (answer: { data: unknown; error: null }) => unknown) => done({ data: rows(), error: null }),
        };
        return chain;
      },
    }),
  }),
}));

import { getTrendingGames, getTrendingVideos } from "@/lib/trendingVideos";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const video = (id: string, game: string, views: number, more: Partial<Video> = {}): Video => ({
  video_id: id, game, channel_id: `channel-${id}`, channel_name: id, title: id, views, duration: 600, published_at: hoursAgo(30), source: "search", hidden: false, ...more,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  lastRun = hoursAgo(2);
});
afterEach(() => {
  videos = [];
  blocked = [];
  reads.length = 0;
  vi.useRealTimers();
});

describe("the Trending lists", () => {
  it("makes a game's list from one read of the whole table, after asking when it was collected", async () => {
    videos = [video("m1", "melee", 5000), video("u1", "ultimate", 9000), video("m2", "melee", 700)];
    expect((await getTrendingVideos("melee", 24)).map((v) => v.videoId)).toEqual(["m1", "m2"]);
    expect(reads).toEqual([
      { table: "trending_sync", columns: "last_run", filters: ["id=1"] },
      // No game in the read: the other lists come from the same kept answer.
      { table: "trending_videos", columns: "video_id, game, channel_id, channel_name, title, views, duration, published_at, source", filters: ["hidden=false"] },
      { table: "reel_channels", columns: "login", filters: ["platform=youtube", "blocked=true"] },
    ]);
  });

  it("puts every game together, fastest first, and cuts to what was asked for", async () => {
    videos = [video("m1", "melee", 5000), video("u1", "ultimate", 9000), video("p1", "pplus", 300), video("u2", "ultimate", 7000)];
    expect((await getTrendingVideos(null, 24)).map((v) => v.videoId)).toEqual(["u1", "u2", "m1", "p1"]);
    expect((await getTrendingVideos(null, 2)).map((v) => v.videoId)).toEqual(["u1", "u2"]);
    expect(await getTrendingVideos("smash64", 24)).toEqual([]);
  });

  it("offers a tab only for games that have something to show", async () => {
    videos = [
      video("u1", "ultimate", 9000),
      video("m1", "melee", 5000),
      video("p-tiny", "pplus", 12), // next to no views
      video("b-hidden", "brawl", 4000, { hidden: true }), // an admin hid it
      video("s-blocked", "smash64", 4000, { channel_id: "UCblocked" }),
      video("w-old", "smash4", 4000, { published_at: hoursAgo(8 * 24) }), // over a week old
    ];
    blocked = ["UCblocked"];
    expect(await getTrendingGames()).toEqual(["melee", "ultimate"]);
  });

  it("offers nothing when nothing is saved", async () => {
    lastRun = null;
    expect(await getTrendingGames()).toEqual([]);
    expect(await getTrendingVideos(null, 24)).toEqual([]);
  });
});
