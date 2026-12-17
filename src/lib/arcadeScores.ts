// Signed-in daily scores (round 1372, migration 20270125840000_arcade_scores): a signed-in player's daily gauntlet
// result is also kept in the database, so the day has a leaderboard and the streak follows them to another device.
// The browser writes its own row once (the database's rules hold it to today's puzzle and a score within the total;
// the score itself is the browser's word) and anyone may read the board. Nothing here runs on the server.
import type { BrowserClient } from "@/lib/supabase/lazy";

import type { GameKey } from "@/lib/games";

/** The gauntlet, or a daily puzzle of one game series (round 1375). */
export type ScoreGame = "gauntlet" | `${"major" | "player"}:${GameKey}`;

/** A daily puzzle's score: the tries left when it was solved (first try: all of them), 0 when it wasn't. */
export const puzzleScore = (won: boolean, guesses: number, tries: number) => (won ? Math.max(0, tries + 1 - guesses) : 0);
/** The tries a puzzle score took, or null when it wasn't solved. */
export const puzzleTries = (score: number, tries: number) => (score > 0 ? tries + 1 - score : null);
export type BoardRow = { userId: string; handle: string; tag: string; score: number };
export const BOARD_SIZE = 20;
/** How many past days are read for a streak. */
const STREAK_DAYS = 400;

/** Days in a row ending today (or yesterday, when today isn't played yet) from the days a player has a score on. */
export function streakFromDays(days: readonly number[], today: number): number {
  const have = new Set(days);
  let d = have.has(today) ? today : today - 1;
  let n = 0;
  while (have.has(d)) {
    n++;
    d--;
  }
  return n;
}

/** Keep my score for a day. A second try is refused by the database (the first score stands), which is fine. */
export async function saveScore(client: BrowserClient, userId: string, game: ScoreGame, day: number, score: number, total: number): Promise<void> {
  await client.from("arcade_scores").insert({ user_id: userId, game, day, score, total });
}

/** A day's best scores, the earliest first among equals. */
export async function readBoard(client: BrowserClient, game: ScoreGame, day: number): Promise<BoardRow[]> {
  const { data } = await client
    .from("arcade_scores")
    .select("user_id, score, profiles(handle, tag)")
    .eq("game", game)
    .eq("day", day)
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(BOARD_SIZE);
  return (data ?? []).flatMap((r) => (r.profiles ? [{ userId: r.user_id, handle: r.profiles.handle, tag: r.profiles.tag, score: r.score }] : []));
}

/** My streak of days played, from the database. */
export async function readStreak(client: BrowserClient, userId: string, game: ScoreGame, today: number): Promise<number> {
  const { data } = await client.from("arcade_scores").select("day").eq("user_id", userId).eq("game", game).order("day", { ascending: false }).limit(STREAK_DAYS);
  return streakFromDays((data ?? []).map((r) => r.day), today);
}
