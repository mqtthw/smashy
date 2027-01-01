// "Who to watch" on an upcoming or live major's page (round 1699): the best-rated players signed up for each game's
// main bracket. Ratings come from results at majors (lib/majorRatings.ts), entrants from start.gg. The start.gg read is
// ten pages for a big bracket, so the short list made from it is kept for a few hours and shared.
import "server-only";
import { cacheLife } from "next/cache";
import { getStartggSeedList } from "./brackets/startgg";
import type { GameKey } from "./games";
import { majorRatings, ratingList } from "./majorRatings";
import { getMajorSinglesEvents, type PickemChoice } from "./pickemStartgg";
import { playersHidingStats } from "./playerStats";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { KEPT_TO_WATCH, mainEvents, toWatch, type Watched } from "./watchPick";

export type WatchList = { event: PickemChoice; /** Everyone signed up, and how many of them are on the rating list. */ entrants: number; rated: number; top: Watched[] };

type Kept = Omit<WatchList, "event">;

async function keptWatchList(eventId: string, game: GameKey): Promise<Kept | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  try {
    const [list, ratings] = await Promise.all([getStartggSeedList(eventId), majorRatings(game)]);
    const rows = list && !list.teams ? list.entrants : [];
    cacheLife({ stale: 1800, revalidate: 3 * 3600, expire: 86400 });
    return { entrants: list?.total ?? 0, ...toWatch(rows, ratingList(ratings.players, Date.now()), KEPT_TO_WATCH) };
  } catch (e) {
    cacheLife("minutes"); // the next visits ask again
    return unreadable(`Who to watch unreadable: ${errorText(e)}`);
  }
}

/** A major's games, biggest bracket first, each with its best-rated entrants. People who hide their stats are left out. */
export async function watchLists(slug: string): Promise<WatchList[]> {
  const events = mainEvents(await getMajorSinglesEvents(slug));
  const lists = (await Promise.all(events.map(async (event) => {
    const kept = await keptWatchList(event.id, event.game).then(orThrow).catch(() => null);
    return kept && { event, ...kept };
  }))).filter((l) => l !== null);
  const ids = [...new Set(lists.flatMap((l) => l.top.map((p) => p.playerId)))];
  // Asked every time: someone who hides their stats now is gone now. Not knowing shows nobody.
  const hidden = ids.length ? await playersHidingStats(ids) : new Set<string>();
  return lists.map((l) => ({ ...l, top: l.top.filter((p) => !hidden.has(p.playerId)) })).filter((l) => l.top.length >= 3);
}
