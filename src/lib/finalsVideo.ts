// The daily games' clip after the answer (round 1177, Matthew: "pull the grand finals from youtube and play the final
// game/ final moments / final stock of the set"; shown after the answer because YouTube's player shows the video's
// title, which names the tournament). The links come from Liquipedia (finalsVideos.data.ts).
//
// Pure: which video a major has, where in it to start, and the messages YouTube's player takes and sends. The player
// is YouTube's own embed (youtube-nocookie.com); it is told where to start by message, with no script of YouTube's
// loaded into the page.
import { FINALS_VIDEOS } from "./finalsVideos.data";

/** A major's grand finals video as the page shows it: the YouTube id, where the grand finals (or its last game) starts, and the Liquipedia page the link is from. */
export type FinalsVideo = { id: string; at: number; liquipedia: string };

export function finalsVideo(game: string, slug: string, videos = FINALS_VIDEOS): FinalsVideo | null {
  const v = videos[game]?.[slug];
  if (!v || !/^[\w-]{11}$/.test(v.id)) return null;
  return { id: v.id, at: Math.max(0, Math.floor(v.at ?? 0)), liquipedia: `https://liquipedia.net/smash/${v.page.split("/").map(encodeURIComponent).join("/")}` };
}

/**
 * Guess the player's clip (round 1178): a grand finals the player was in, of the majors that have a video. The latest
 * one they won; failing that the latest they lost. `topTwo` is each major's winner and runner-up by player key.
 */
export function playerFinalsVideo(
  game: string,
  playerKey: string,
  majors: { slug: string; name: string; game: string; date: string }[],
  topTwo: Record<string, string[]>,
  videos = FINALS_VIDEOS,
): { video: FinalsVideo; major: string } | null {
  const mine = majors
    .filter((m) => m.game === game && (topTwo[m.slug] ?? []).slice(0, 2).includes(playerKey))
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((m) => {
      const video = finalsVideo(game, m.slug, videos);
      return video ? [{ video, major: m.name, won: topTwo[m.slug][0] === playerKey }] : [];
    });
  const pick = mine.find((m) => m.won) ?? mine[0];
  return pick ? { video: pick.video, major: pick.major } : null;
}

/** How much of the end is shown (five minutes, Matthew, round 1181: videos often end with a few minutes of talk after the last stock, and two minutes landed on the commentators), and how long a video can run past its start and still be one set (a longer one is a whole stream). */
export const LAST_SECONDS = 300;
export const SET_AT_MOST = 50 * 60;

/**
 * Where to start: shortly before the video's end when it is the set's own video (the final moments), or where the
 * grand finals starts when it is a long stream whose end isn't the set's, or when the length isn't known.
 */
export function finalMoments(duration: number, at: number): number {
  if (!(duration > 0) || duration - at > SET_AT_MOST) return at;
  return Math.max(at, Math.floor(duration - LAST_SECONDS));
}

export const YOUTUBE_ORIGIN = "https://www.youtube-nocookie.com";
/** The player's address: starts at the grand finals even before any message, and takes messages from this site only. */
export function embedSrc(video: FinalsVideo, origin: string): string {
  const q = new URLSearchParams({ enablejsapi: "1", playsinline: "1", rel: "0", origin });
  if (video.at > 0) q.set("start", String(video.at));
  return `${YOUTUBE_ORIGIN}/embed/${video.id}?${q}`;
}

/** The messages the player takes: "tell me about yourself", "play", and "go to this second". */
export const listenMessage = () => JSON.stringify({ event: "listening", id: 1, channel: "widget" });
export const playMessage = () => JSON.stringify({ event: "command", func: "playVideo", args: [], id: 1, channel: "widget" });
export const seekMessage = (seconds: number) => JSON.stringify({ event: "command", func: "seekTo", args: [seconds, true], id: 1, channel: "widget" });

function info(data: unknown): { duration?: unknown; playerState?: unknown } | null {
  let m: unknown = data;
  if (typeof data === "string") {
    try {
      m = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const i = (m as { info?: unknown } | null)?.info;
  return i && typeof i === "object" ? i : null;
}
/** The video's length from one of the player's messages, or null when the message doesn't carry it. */
export function durationFrom(data: unknown): number | null {
  const d = info(data)?.duration;
  return typeof d === "number" && Number.isFinite(d) && d > 0 ? d : null;
}
/** Whether one of the player's messages says the video is now playing (YouTube's state 1). */
export const playingIn = (data: unknown): boolean => info(data)?.playerState === 1;
