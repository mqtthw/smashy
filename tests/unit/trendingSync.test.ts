// The trending videos collector (round 1642) with YouTube and the database stood in for: what it saves, what it
// leaves out, and what it deletes.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

const FOLLOWED = "UCfollowed00000000000000";
const BLOCKED = "UCblocked000000000000000";
const state = {
  channels: [
    { login: FOLLOWED, default_game: "melee", approved: true, blocked: false },
    { login: BLOCKED, default_game: null, approved: false, blocked: true },
  ],
  saved: [] as { video_id: string }[],
  upserts: [] as Record<string, unknown>[],
  deleted: [] as string[],
};
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => {
        const rows = { data: table === "reel_channels" ? state.channels : state.saved, error: null };
        return { eq: () => Promise.resolve(rows), then: (ok: (v: typeof rows) => unknown) => Promise.resolve(rows).then(ok) };
      },
      upsert: (rows: Record<string, unknown>[]) => (state.upserts.push(...rows), Promise.resolve({ error: null })),
      delete: () => ({ in: (_: string, ids: string[]) => (state.deleted.push(...ids), Promise.resolve({ error: null })) }),
    }),
  }),
}));

const NOW = Date.now();
const video = (id: string, o: Partial<{ channelId: string; title: string; tags: string[]; duration: number | null; hours: number; embeddable: boolean }> = {}) => ({
  id,
  channelId: o.channelId ?? "UCsomeoneelse00000000000",
  channelTitle: "Channel",
  title: o.title ?? "Smash Ultimate grand finals",
  description: "",
  tags: o.tags ?? [],
  publishedAt: new Date(NOW - (o.hours ?? 30) * 3600e3).toISOString(),
  duration: o.duration === undefined ? 900 : o.duration,
  views: 1000,
  thumbnailUrl: null,
  embeddable: o.embeddable ?? true,
});
const yt = { uploads: [] as string[], search: [] as string[], videos: [] as ReturnType<typeof video>[], searchFails: false };
vi.mock("@/lib/youtube", async (real) => ({
  ...(await real<typeof import("@/lib/youtube")>()),
  hasYouTubeKey: () => true,
  getChannelUploadIds: async () => yt.uploads,
  searchTrendingIds: async () => {
    if (yt.searchFails) throw new Error("quota");
    return yt.search;
  },
  getYouTubeVideos: async (ids: string[]) => yt.videos.filter((v) => ids.includes(v.id)),
}));

import { syncTrendingVideos } from "@/lib/trendingVideos";

beforeEach(() => {
  Object.assign(state, { saved: [], upserts: [], deleted: [] });
  Object.assign(yt, { uploads: [], search: [], videos: [], searchFails: false });
});

describe("collecting trending videos", () => {
  it("saves followed channels' videos and search finds, each labeled, and leaves the rest out", async () => {
    yt.uploads = ["followed-plain", "followed-short"];
    yt.search = ["found", "not-smash", "blocked", "old", "live", "no-embed", "never"];
    yt.videos = [
      video("followed-plain", { channelId: FOLLOWED, title: "Top 8 highlights" }), // no game named: the channel's usual game
      video("followed-short", { channelId: FOLLOWED, duration: 45 }),
      video("found"),
      video("not-smash", { title: "My ultimate gaming setup" }),
      video("blocked", { channelId: BLOCKED }),
      video("old", { hours: 9 * 24 }),
      video("live", { duration: null }),
      video("no-embed", { embeddable: false }),
      video("never", { title: "Jungle Melee Ultimate top 8" }),
    ];
    expect(await syncTrendingVideos()).toBe(2);
    expect(state.upserts.map((r) => [r.video_id, r.game, r.source])).toEqual([
      ["followed-plain", "melee", "channel"],
      ["found", "ultimate", "search"],
    ]);
    expect(state.upserts[0]).not.toHaveProperty("hidden"); // a hidden video stays hidden
  });

  it("reads saved videos again and deletes the ones that are gone or no longer pass", async () => {
    state.saved = [{ video_id: "still-here" }, { video_id: "taken-down" }];
    yt.videos = [video("still-here")];
    await syncTrendingVideos();
    expect(state.upserts.map((r) => r.video_id)).toEqual(["still-here"]);
    expect(state.deleted).toEqual(["taken-down"]);
  });

  it("carries on with channels when the searches fail, and changes nothing when YouTube can't be reached at all", async () => {
    yt.searchFails = true;
    yt.uploads = ["a"];
    yt.videos = [video("a", { channelId: FOLLOWED })];
    expect(await syncTrendingVideos()).toBe(1);

    state.channels = [state.channels[1]]; // no followed channels, and the searches fail
    state.saved = [{ video_id: "kept" }];
    state.deleted = [];
    await expect(syncTrendingVideos()).rejects.toThrow();
    expect(state.deleted).toEqual([]);
  });
});
