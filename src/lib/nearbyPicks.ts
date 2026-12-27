import type { EventRow } from "./eventRows";
import type { GameKey } from "./games";
import type { SmashyTournament } from "./startgg";

/** Other upcoming tournaments to suggest on an event page (round 704): not this one, soonest first, at most `max`. */
export function nearbyPicks(list: SmashyTournament[], slug: string, max = 4): SmashyTournament[] {
  return list.filter((x) => x.slug !== slug).sort((a, b) => a.startAt - b.startAt).slice(0, max);
}

/** The next events for Play's "In person" panel (round 1668): this game's (null: any), still to come or on now, not a weekly a holiday may skip. */
export function playPicks(rows: EventRow[], game: GameKey | null, max = 3): EventRow[] {
  return rows.filter((r) => !r.holiday && (r.live || r.startAt * 1000 > Date.now()) && (!game || r.games.some((g) => g.game === game))).slice(0, max);
}
