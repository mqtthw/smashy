// Trending videos (round 1642): which videos count, and their order. No database or YouTube here, so it can be tested.
import type { GameKey } from "./games";

/** How far back a video can have gone up. */
export const TREND_DAYS = 7;
/** Shorts live in Reels; a trending video is longer than YouTube's longest Short. */
export const MIN_SECONDS = 181;
/** Under this many views nothing is trending: the Project+ list had a stream with 6 (round 1658). */
export const MIN_VIEWS = 100;

export type TrendingVideo = {
  videoId: string;
  game: GameKey;
  channelId: string;
  channelName: string;
  title: string;
  views: number;
  duration: number | null;
  publishedAt: string;
  /** "channel": from a YouTube channel Smashy follows. "search": found by a YouTube search for the game. */
  source: "channel" | "search";
};

/** Never shown, whoever uploads it (Matthew: Jungle Melee is listed plainly, never featured; Nomad isn't promoted). */
const NEVER = [/jungle\s*melee/i, /\bnomad\b/i];
/** A search find has to say it is Smash where a viewer sees it. A description full of hashtags doesn't count. */
const SMASH = /smash|ssb[mu4b]?\b|\bmelee\b|project ?(\+|plus)|\bp\+|スマブラ|大乱闘/i;
/** What a search drags in that isn't the scene's own videos: mods of other games, mobile clones, kids' compilations. */
const NOT_OURS = /roblox|minecraft|fortnite|brawl ?stars|smash ?karts|smash ?legends|nursery|for kids|asmr/i;

export function neverShown(v: { title: string; channelName: string }): boolean {
  return NEVER.some((re) => re.test(v.title) || re.test(v.channelName));
}

/** Whether a video YouTube's search returned belongs in Trending. Followed channels' videos skip this. */
export function keepSearchFind(v: { title: string; tags: string[] }): boolean {
  const seen = `${v.title} , ${v.tags.join(" , ")}`;
  return SMASH.test(seen) && !NOT_OURS.test(seen);
}

/** Views per hour since it went up. The first day counts as a whole day, so a video an hour old can't lead on 500 views. */
export function trendScore(v: { views: number; publishedAt: string }, now: number): number {
  const hours = Math.max(24, (now - Date.parse(v.publishedAt)) / 3600e3);
  return v.views / hours;
}

/** This week's videos, fastest first. Everything saved: the admin's list. */
export function byTrend<T extends { views: number; publishedAt: string }>(videos: T[], now: number): T[] {
  return videos.filter((v) => now - Date.parse(v.publishedAt) <= TREND_DAYS * 86400e3).sort((a, b) => trendScore(b, now) - trendScore(a, now));
}

/** A title as people read it: capitals, spacing, punctuation and emoji aside. */
const titleKey = (title: string) => title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * The list people see: fastest first, at most `perChannel` from one channel (a tournament weekend would otherwise be
 * twelve uploads from one stream), nothing older than a week, and nothing with next to no views. A channel's uploads
 * under one title (a daily stream called "fight ME!!!!") are one entry: the fastest.
 */
export function rankTrending<T extends { views: number; publishedAt: string; channelId: string; title?: string }>(videos: T[], now: number, limit: number, perChannel = 2): T[] {
  const out: T[] = [];
  const used = new Map<string, number>();
  const titles = new Set<string>();
  for (const v of byTrend(videos, now)) {
    if (v.views < MIN_VIEWS) continue;
    const n = used.get(v.channelId) ?? 0;
    if (n >= perChannel) continue;
    const title = titleKey(v.title ?? "");
    if (title) {
      const key = `${v.channelId} ${title}`;
      if (titles.has(key)) continue;
      titles.add(key);
    }
    used.set(v.channelId, n + 1);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}
