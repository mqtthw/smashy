// Trending videos (round 1642, Matthew's brother: "showcasing/featuring the top trending smash related videos on
// youtube"): the week's full-length Smash videos that are gaining views fastest. YouTube has no Smash trending list,
// so this is Smashy's own: videos from the YouTube channels Reels follows, plus one YouTube search per game
// (Matthew: "Both, labeled"), ranked by views per hour (lib/trendingRank.ts). Collected by the server every few
// hours into trending_videos; pages only read that table: all of it in one read per collection, which every list
// (all games, each game, the home page's row) is made from (round 1658).
//
// YouTube's allowance: a run is 4 searches (400 units) plus about 30 for channels and details; four runs a day is
// under 2,000 of the 10,000 daily units, beside Reels' roughly 1,000.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { GAME_KEYS, type GameKey } from "./games";
import { createAdminClient } from "./supabase/admin";
import { MIN_SECONDS, MIN_VIEWS, TREND_DAYS, byTrend, keepSearchFind, neverShown, rankTrending, type TrendingVideo } from "./trendingRank";
import { cleanPublicText } from "./wordFilter";
import { getChannelUploadIds, getYouTubeVideos, guessGame, hasYouTubeKey, searchTrendingIds } from "./youtube";

export type { TrendingVideo } from "./trendingRank";

const REFRESH_MINUTES = 6 * 60;
/** One search each: the two big games, Project+, and everything else by the series' name. */
const SEARCHES = ["super smash bros melee", "super smash bros ultimate", "project+ smash bros", "super smash bros"];
const isGameKey = (g: unknown): g is GameKey => (GAME_KEYS as readonly unknown[]).includes(g);

/** Collects the week's videos and saves them. Returns how many are saved. */
export async function syncTrendingVideos(): Promise<number> {
  if (!hasYouTubeKey()) return 0;
  const db = createAdminClient();
  const since = new Date(Date.now() - TREND_DAYS * 86400e3);
  const [{ data: channels, error: e1 }, { data: saved, error: e2 }] = await Promise.all([
    db.from("reel_channels").select("login, default_game, approved, blocked").eq("platform", "youtube"),
    db.from("trending_videos").select("video_id"),
  ]);
  if (e1 ?? e2) throw e1 ?? e2;
  const followed = new Map((channels ?? []).filter((c) => c.approved && !c.blocked).map((c) => [c.login, isGameKey(c.default_game) ? c.default_game : null]));
  const blocked = new Set((channels ?? []).filter((c) => c.blocked).map((c) => c.login));

  // Ids from every followed channel and every search, plus what is saved already (its views are read again).
  const ids = new Set((saved ?? []).map((r) => r.video_id));
  let reached = 0;
  const collect = async (what: string, get: () => Promise<string[]>) => {
    try {
      for (const id of await get()) ids.add(id);
      reached++;
    } catch (e) {
      console.error("Trending videos:", what, "failed:", e instanceof Error ? e.message : e);
    }
  };
  await Promise.all([...followed.keys()].map((id) => collect(`channel ${id}`, () => getChannelUploadIds(id, since))));
  for (const words of SEARCHES) await collect(`search "${words}"`, () => searchTrendingIds(words, since));
  // YouTube down or out of allowance: keep what is saved rather than read "nothing" as "all gone".
  if (reached === 0) throw new Error("Trending videos: YouTube couldn't be reached");

  const rows = [];
  for (const v of await getYouTubeVideos([...ids])) {
    if (Date.parse(v.publishedAt) < since.getTime()) continue;
    if (v.duration === null || v.duration < MIN_SECONDS) continue; // Shorts, and streams that are still live
    if (v.views < MIN_VIEWS) continue; // not trending yet; a later run picks it up if it takes off
    if (!v.embeddable || blocked.has(v.channelId)) continue;
    const isFollowed = followed.has(v.channelId);
    const title = cleanPublicText(v.title.slice(0, 200));
    if (title.flagged || !title.text || neverShown({ title: v.title, channelName: v.channelTitle })) continue;
    if (!isFollowed && !keepSearchFind(v)) continue;
    const game = guessGame(v, followed.get(v.channelId) ?? null);
    if (!game) continue; // can't tell which game: left out, as in Reels
    rows.push({
      video_id: v.id,
      game,
      channel_id: v.channelId,
      channel_name: cleanPublicText(v.channelTitle.slice(0, 100)).text,
      title: title.text,
      views: v.views,
      duration: v.duration,
      thumbnail_url: v.thumbnailUrl,
      published_at: v.publishedAt,
      source: isFollowed ? "channel" : "search",
      fetched_at: new Date().toISOString(),
    });
  }
  // `hidden` isn't sent, so a video an admin hid stays hidden.
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("trending_videos").upsert(rows.slice(i, i + 200), { onConflict: "video_id" });
    if (error) throw error;
  }
  // Everything else has aged out, been taken down or no longer passes: deleted (YouTube's rules for its data too).
  const keep = new Set(rows.map((r) => r.video_id));
  const gone = (saved ?? []).map((r) => r.video_id).filter((id) => !keep.has(id));
  for (let i = 0; i < gone.length; i += 200) {
    const { error } = await db.from("trending_videos").delete().in("video_id", gone.slice(i, i + 200));
    if (error) throw error;
  }
  return rows.length;
}

// A server that just asked waits before asking again (as lib/refreshJobs.ts does): the page is opened far more
// often than the list is due.
let lastAsked = 0;

/**
 * Collects again when the last run is `everyMinutes` old and no other run is going. 0: now, unless one is going. A
 * failed run keeps its claim for 10 minutes, so YouTube being down doesn't turn every visit into another try.
 */
export async function refreshTrending(everyMinutes = REFRESH_MINUTES, { fromPageView = false } = {}): Promise<"ran" | "skipped" | "failed"> {
  const now = Date.now();
  if (fromPageView) {
    if (now - lastAsked < 5 * 60_000) return "skipped";
    lastAsked = now;
  }
  if (!hasYouTubeKey()) return "skipped";
  const db = createAdminClient();
  const iso = (ms: number) => new Date(ms).toISOString();
  const { data: claimed, error } = await db
    .from("trending_sync")
    .update({ running_since: iso(now) })
    .eq("id", 1)
    .lte("last_run", iso(now - everyMinutes * 60_000))
    .or(`running_since.is.null,running_since.lt."${iso(now - 10 * 60_000)}"`)
    .select("id");
  if (error) {
    console.error("Couldn't start the trending videos refresh:", error.message);
    return "failed";
  }
  if (!claimed?.length) return "skipped";
  try {
    await syncTrendingVideos();
    await db.from("trending_sync").update({ running_since: null, last_run: iso(Date.now()) }).eq("id", 1);
    return "ran";
  } catch (e) {
    console.error("The trending videos refresh failed:", e instanceof Error ? e.message : e);
    if (everyMinutes === 0) await db.from("trending_sync").update({ running_since: null }).eq("id", 1);
    return "failed";
  }
}

type Row = { video_id: string; game: string; channel_id: string; channel_name: string; title: string; views: number; duration: number | null; published_at: string; source: string };
const SHOWN_COLUMNS = "video_id, game, channel_id, channel_name, title, views, duration, published_at, source";
const COLUMNS = `${SHOWN_COLUMNS}, hidden` as const;
const toVideo = (r: Row): TrendingVideo => ({
  videoId: r.video_id,
  game: r.game as GameKey,
  channelId: r.channel_id,
  channelName: r.channel_name,
  title: r.title,
  views: Number(r.views),
  duration: r.duration,
  publishedAt: r.published_at,
  source: r.source === "channel" ? "channel" : "search",
});

async function blockedChannels(): Promise<Set<string>> {
  const { data, error } = await createAdminClient().from("reel_channels").select("login").eq("platform", "youtube").eq("blocked", true);
  if (error) throw error;
  return new Set((data ?? []).map((c) => c.login));
}

/** How many videos a list holds: what the Trending page shows. */
const LIST_SIZE = 24;
type Lists = { all: TrendingVideo[]; games: Partial<Record<GameKey, TrendingVideo[]>> };

/**
 * When the videos were last collected: a few bytes, asked every 15 minutes. The table itself is read only after a
 * new collection (round 1658, as round 1654 did for the saved event lists). Before, each list read it again every
 * 15 minutes, and there are eight lists: all games, each game, and the home page's row.
 */
async function collectedAt(): Promise<string> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 900, expire: 86400 });
  cacheTag("trending-videos");
  const { data, error } = await createAdminClient({ forPage: true }).from("trending_sync").select("last_run").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data?.last_run ?? "";
}

/**
 * Every list the site shows, from one read: all games together, and each game that has videos. The same for
 * everyone, so it's kept and shared by every server. `collected` isn't used in the read; it's here so a new
 * collection has its own kept copy.
 */
async function listsAsOf(collected: string): Promise<Lists> {
  "use cache: remote";
  // The lists move with the clock too (a video leaves after a week, an older one slows down), so they're worked out
  // again every few hours even when nothing new was collected.
  cacheLife({ stale: 300, revalidate: 3 * 3600, expire: 86400 });
  cacheTag("trending-videos"); // an admin hiding a video or blocking a channel shows at once
  void collected;
  const db = createAdminClient({ forPage: true });
  const [{ data, error }, blocked] = await Promise.all([
    db.from("trending_videos").select(SHOWN_COLUMNS).eq("hidden", false).order("views", { ascending: false }).limit(400),
    blockedChannels(),
  ]);
  if (error) throw error;
  const videos = (data ?? []).filter((r) => !blocked.has(r.channel_id)).map(toVideo);
  const now = Date.now();
  const games: Lists["games"] = {};
  for (const game of GAME_KEYS) {
    const list = rankTrending(videos.filter((v) => v.game === game), now, LIST_SIZE);
    if (list.length) games[game] = list;
  }
  return { all: rankTrending(videos, now, LIST_SIZE), games };
}

// Once per page: the Trending page asks for its list and for the games that have one.
const trendingLists = cache(async () => listsAsOf(await collectedAt()));

/** The trending list for one game, or every game (at most 24). */
export async function getTrendingVideos(game: GameKey | null, limit: number): Promise<TrendingVideo[]> {
  const { all, games } = await trendingLists();
  return (game ? (games[game] ?? []) : all).slice(0, limit);
}

/** The games with a trending video this week, in the site's usual order: the tabs worth showing. */
export async function getTrendingGames(): Promise<GameKey[]> {
  const { games } = await trendingLists();
  return GAME_KEYS.filter((game) => games[game]?.length);
}

/** Admin: everything saved, hidden ones too, in the order people see, with when it was last collected. */
export async function getTrendingForAdmin(): Promise<{ videos: (TrendingVideo & { hidden: boolean })[]; lastRun: string | null }> {
  const db = createAdminClient();
  const [{ data, error }, { data: sync }] = await Promise.all([
    db.from("trending_videos").select(COLUMNS).order("views", { ascending: false }).limit(600),
    db.from("trending_sync").select("last_run").eq("id", 1).maybeSingle(),
  ]);
  if (error) throw error;
  const videos = byTrend((data ?? []).map((r) => ({ ...toVideo(r), hidden: r.hidden })), Date.now()).slice(0, 60);
  const lastRun = sync?.last_run && Date.parse(sync.last_run) > 0 ? sync.last_run : null;
  return { videos, lastRun };
}

export async function setTrendingHidden(videoId: string, hidden: boolean) {
  const { error } = await createAdminClient().from("trending_videos").update({ hidden }).eq("video_id", videoId);
  if (error) throw error;
}

/**
 * Keeps a channel out of Trending (and Reels) for good: a blocked reel_channels row, which the collector and the
 * list both check. A channel Smashy follows is blocked the same way from the channel list above it.
 */
export async function blockTrendingChannel(channelId: string, name: string) {
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) throw new Error("Not a YouTube channel id");
  const { error } = await createAdminClient()
    .from("reel_channels")
    .upsert({ login: channelId, platform: "youtube", display_name: name.slice(0, 100) || null, source: "admin", approved: false, blocked: true }, { onConflict: "login" });
  if (error) throw error;
}
