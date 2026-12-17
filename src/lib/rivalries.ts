// Rivalries (round 1531, inspired by NEO!'s rivalries page; Matthew: "Both"): the pairs of players who met most often
// at majors in one game, counted in the database (major_rivalries, from major_sets). Facts only: how many sets, each
// side's wins, when they first and last met. Players who hide their stats on Smashy are left out.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { GameKey } from "./games";
import { tagOnly } from "./majorSets";
import { MAJORS_TAG } from "./majors";
import { playersHidingStats } from "./playerStats";
import { createGuestClient } from "./supabase/guest";

export const RIVALRIES_SHOWN = 30;

export type Rivalry = {
  a: { id: string; name: string; wins: number };
  b: { id: string; name: string; wins: number };
  sets: number;
  majors: number;
  firstAt: string | null;
  lastAt: string | null;
};

/** The most-played pairs, before anyone hiding their stats is taken out. Shared by every server for hours. */
async function topPairs(game: GameKey): Promise<Rivalry[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(MAJORS_TAG);
  const { data, error } = await createGuestClient().rpc("major_rivalries", { p_game: game, p_limit: 60 });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    a: { id: r.a_id, name: tagOnly(r.a_name), wins: Number(r.a_wins) },
    b: { id: r.b_id, name: tagOnly(r.b_name), wins: Number(r.b_wins) },
    sets: Number(r.sets),
    majors: Number(r.majors),
    firstAt: r.first_at,
    lastAt: r.last_at,
  }));
}

/** Leave out pairs with a player who hides their stats. Plain, so it can be tested. */
export function withoutHidden(pairs: Rivalry[], hidden: Set<string>, shown = RIVALRIES_SHOWN): Rivalry[] {
  return pairs.filter((p) => !hidden.has(p.a.id) && !hidden.has(p.b.id)).slice(0, shown);
}

/** The biggest rivalries in a game, or null when they can't be read (never shows a hidden player by mistake). */
export async function getRivalries(game: GameKey): Promise<Rivalry[] | null> {
  const pairs = await topPairs(game);
  if (!pairs.length) return [];
  const hidden = await playersHidingStats(pairs.flatMap((p) => [p.a.id, p.b.id])).catch(() => null);
  return hidden ? withoutHidden(pairs, hidden) : null;
}
