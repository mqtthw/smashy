// Every saved set of a game at majors, for the ratings and the characters pages (round 1657). They each read all of
// them (11 MB for the six games) every day and again after every release. Now they share one copy, kept in pages across
// releases and read again only when the game has more sets than before.
import "server-only";
import { acrossReleases } from "./acrossReleases";
import type { GameKey } from "./games";
import { createGuestClient } from "./supabase/guest";

const COLUMNS = "set_id, p1_id, p2_id, p1_name, p2_name, p1_chars, p2_chars, winner, completed_at, round, major_slug, event_id";
const PAGE = 1000; // the database's most rows per request (about 270 KB)

export type GameSet = {
  set_id: string;
  p1_id: string | null;
  p2_id: string | null;
  p1_name: string;
  p2_name: string;
  p1_chars: string[];
  p2_chars: string[];
  winner: number;
  completed_at: string | null;
  round: string | null;
  major_slug: string;
  event_id: string;
};

/** All of them, by set id. Throws when the database can't be read. Call it from a kept answer, not on every visit. */
export async function gameSets(game: GameKey): Promise<GameSet[]> {
  const db = createGuestClient();
  // How many there are and the latest one: a newly saved bracket changes these. (A set corrected by hand doesn't: it
  // shows within three days.)
  const { data: latest, count, error } = await db
    .from("major_sets")
    .select("completed_at", { count: "exact" })
    .eq("game", game)
    .order("completed_at", { ascending: false, nullsFirst: false })
    .limit(1);
  if (error) throw error;
  const version = `${count}:${latest?.[0]?.completed_at ?? ""}`;
  const rows: GameSet[] = [];
  // Each page starts after the last set id seen.
  for (let after = "", page = 0; page < 60; page++) {
    const from = after;
    const got = await acrossReleases(
      `game-sets:v1:${game}:${version}:${from}`,
      async () => {
        const { data, error } = await db.from("major_sets").select(COLUMNS).eq("game", game).gt("set_id", from).order("set_id").limit(PAGE);
        if (error) throw error;
        return (data ?? []) as GameSet[];
      },
      { days: 3 },
    );
    rows.push(...got);
    if (got.length < PAGE) break;
    after = got[got.length - 1].set_id;
  }
  return rows;
}
