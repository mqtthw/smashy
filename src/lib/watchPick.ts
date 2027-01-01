// Which brackets and players "Who to watch" shows (round 1699, majorWatch.ts). Plain logic, so it can be tested.
import type { GameKey } from "./games";
import { RANKED_GAMES } from "./rankingQuery";

export type Watched = { playerId: string; name: string; /** Their place on the game's rating list. */ rank: number; rating: number; chars?: string[]; seed: number | null };

/** Kept a little longer than shown: a few may hide their stats. */
export const KEPT_TO_WATCH = 16;
/** In the picture to share, and on the page. */
export const SHOWN_TO_WATCH = 8;

/** Each rated game's biggest singles bracket, biggest first (not its amateur bracket, or a squad strike). */
export function mainEvents<E extends { game: GameKey; entrants: number }>(events: E[]): E[] {
  const best = new Map<GameKey, E>();
  for (const e of events) if (RANKED_GAMES.includes(e.game) && e.entrants > (best.get(e.game)?.entrants ?? 0)) best.set(e.game, e);
  return [...best.values()].sort((a, b) => b.entrants - a.entrants);
}

/** The entrants highest on the rating list, and how many are on it at all. */
export function toWatch(
  entrants: { name: string; seed: number | null; playerId: string | null }[],
  list: { playerId: string; rank: number; rating: number; chars?: string[] }[],
  n: number,
): { rated: number; top: Watched[] } {
  const on = new Map(list.map((r) => [r.playerId, r]));
  const rows = new Map<string, Watched>();
  for (const e of entrants) {
    const r = e.playerId ? on.get(e.playerId) : undefined;
    // The name they entered under, which is what a viewer will see on stream.
    if (r) rows.set(r.playerId, { playerId: r.playerId, name: e.name, rank: r.rank, rating: r.rating, seed: e.seed, ...(r.chars && { chars: r.chars }) });
  }
  return { rated: rows.size, top: [...rows.values()].sort((a, b) => a.rank - b.rank).slice(0, n) };
}
