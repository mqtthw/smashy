// Lucky Stats (luckystats.gg), rounds 1113 and 1116: a Melee player's rating, rank and advanced stats on their player
// page, and a finished Melee event's tier, field and standings on its bracket page, credited to Lucky Stats as their
// API terms ask. Off until LUCKYSTATS_API_KEY is set in Vercel (set 2026-12-02; .env.example says where it comes from).
//
// The free key allows 300 lookups a day (60 an hour), so every answer is kept: a player's for a day in the shared
// cache, and the route in front of it (app/api/luckystats/player/[id]) lets the CDN keep it for a day too. The card
// asks only when it scrolls into view, and the route turns crawlers away. When Lucky Stats says "too many", this
// server stops asking until the wait it gives is over, and the card just doesn't show.
import "server-only";
import { cacheLife } from "next/cache";
import { parseLuckyPlayer, type LuckyPlayer } from "@/lib/luckyStatsPlayer";
import { LUCKY_STANDINGS, luckyEventQuery, parseLuckyEvent, type LuckyEvent } from "@/lib/luckyStatsEvent";
import { parseLuckyH2h, type LuckyH2h } from "@/lib/luckyStatsH2h";

const API = "https://luckystats.gg/api/v1";

export const luckyStatsOn = () => !!process.env.LUCKYSTATS_API_KEY;

/** No lookups from this server until then (Lucky Stats answered 429). */
let pausedUntil = 0;

/** Seconds to wait from a Retry-After header: a number, kept between a minute and a day. */
export function retryAfterSeconds(header: string | null): number {
  const n = Number(header);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, 60), 86_400) : 600;
}

/**
 * One GET to Lucky Stats: its JSON, null when it has no such thing (404), or undefined when it couldn't say just now
 * (no key, paused after "too many", no answer, or another error). The caller keeps the answer with cacheLife.
 */
async function ask(path: string, who: string): Promise<unknown | null | undefined> {
  const key = process.env.LUCKYSTATS_API_KEY;
  if (!key || Date.now() < pausedUntil) return undefined;
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      headers: { authorization: `Bearer ${key}`, "user-agent": `smashy.gg ${who} (+https://smashy.gg)` },
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    return undefined;
  }
  if (res.status === 404) return null;
  if (res.status === 429) pausedUntil = Date.now() + retryAfterSeconds(res.headers.get("retry-after")) * 1000;
  if (!res.ok) {
    // 401/403: the key is wrong, revoked or suspended; worth seeing in the server logs.
    if (res.status === 401 || res.status === 403) console.error("lucky stats refused the key", res.status);
    return undefined;
  }
  return res.json().catch(() => undefined);
}

/**
 * A start.gg player as Lucky Stats knows them: the player, null when Lucky Stats has no such player (kept a day), or
 * undefined when it couldn't say just now (kept a minute, so the next visit tries again).
 */
export async function getLuckyPlayer(startggPlayerId: string): Promise<LuckyPlayer | null | undefined> {
  "use cache: remote";
  const json = /^\d{1,12}$/.test(startggPlayerId) ? await ask(`/players/resolve?startgg_player_id=${startggPlayerId}`, "player pages") : undefined;
  if (json === undefined) {
    cacheLife("minutes");
    return undefined;
  }
  const player = json === null ? null : parseLuckyPlayer(json);
  if (json === null) cacheLife("days");
  else if (player) cacheLife("days");
  else cacheLife("hours");
  return player;
}

/**
 * A finished start.gg or parry.gg Melee event as Lucky Stats knows it (round 1116), with its top standings (LUCKY_STANDINGS).
 * Kept a week once found (Lucky Stats may still add late results the first days); "not on Lucky Stats" a day.
 */
export async function getLuckyEvent(source: string, eventId: string): Promise<LuckyEvent | null | undefined> {
  "use cache: remote";
  const query = luckyEventQuery(source, eventId);
  const json = query ? await ask(`/events/resolve?${query}&standings_limit=${LUCKY_STANDINGS}`, "brackets") : undefined;
  if (json === undefined) {
    cacheLife("minutes");
    return undefined;
  }
  const event = json === null ? null : parseLuckyEvent(json);
  if (event) cacheLife("weeks");
  else cacheLife("days");
  return event;
}

/**
 * Two start.gg players' head-to-head on Lucky Stats (round 1118): offline sets, locals included. Each player's Lucky
 * Stats id comes from getLuckyPlayer (kept a day, shared with the player card), then one stream/players lookup by
 * those ids. Null when either isn't on Lucky Stats or the answer doesn't fit; kept a day either way.
 */
export async function getLuckyHeadToHead(aStartgg: string, bStartgg: string): Promise<LuckyH2h | null | undefined> {
  "use cache: remote";
  const [a, b] = await Promise.all([getLuckyPlayer(aStartgg), getLuckyPlayer(bStartgg)]);
  if (a === undefined || b === undefined) {
    cacheLife("minutes");
    return undefined;
  }
  if (!a?.id || !b?.id || a.id === b.id) {
    cacheLife("days");
    return null;
  }
  const json = await ask(`/stream/players?ids=${a.id},${b.id}&source=luckystats`, "head-to-heads");
  if (json === undefined) {
    cacheLife("minutes");
    return undefined;
  }
  cacheLife("days");
  return json === null ? null : parseLuckyH2h(json, a.id, b.id);
}
