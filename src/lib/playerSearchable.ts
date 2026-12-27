// Which player pages search engines are told about (docs/searchable-player-pages-plan.md, step S5):
// players with a top 8 at a major in Smash history (Matthew's choice, 2026-11-24), minus anyone who asked
// not to be listed and members who hide their stats. Everything here reads Smashy's own tables; start.gg
// isn't asked.
import "server-only";
import { cacheLife } from "next/cache";
import { acrossReleases } from "./acrossReleases";
import { MAJORS_TAG } from "./cacheTags";
import { top8sVersion } from "./majorPlaces";
import { getSavedPlayer } from "./playerIndex";
import { hasMajorTop8 } from "./playerSnapshots";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { playersHidingStats } from "./playerStats";
import { createAdminClient } from "./supabase/admin";

// Moved to savedRead.ts in round 1589 (the VOD list uses it too); still exported here for the tests.
export { errorText };

/**
 * What a player page's title and "index me" mark need: the saved tag, and whether they have a top 8 at a
 * major. Null when Smashy hasn't saved them, or they asked not to be listed. Kept for an hour and shared by
 * every server (the page still checks who may be shown on every visit; this is only the tag and the mark).
 * Fails when the saved player can't be read (every caller catches that and carries on without it).
 */
export async function playerSearchFacts(playerId: string): Promise<{ tag: string; prefix: string | null; top8: boolean } | null> {
  return orThrow(await keptSearchFacts(playerId));
}

// The kept part. A failed read used to be thrown in here, and Next.js logs every error thrown inside a kept
// answer as an uncaught page error (35 a day on /players/[id] on 2026-12-16, all database timeouts); now it
// logs one warning and hands back savedRead's marker, kept for a few seconds (round 1569).
async function keptSearchFacts(playerId: string): Promise<{ tag: string; prefix: string | null; top8: boolean } | null | Unreadable> {
  "use cache: remote";
  if (!/^\d{1,12}$/.test(playerId)) return null;
  let saved: Awaited<ReturnType<typeof getSavedPlayer>>;
  try {
    saved = await getSavedPlayer(playerId);
  } catch (e) {
    // Exactly one cacheLife call may run per call, so each path sets its own.
    cacheLife("seconds");
    return unreadable(`Couldn't read a saved player for the page's title: ${errorText(e)}`);
  }
  if (!saved) {
    cacheLife("minutes");
    return null;
  }
  cacheLife("hours");
  return { tag: saved.tag, prefix: saved.prefix, top8: await hasMajorTop8(playerId) };
}


/** The player ids in a page of saved top 8s (singles rows only carry one). Exported for tests. */
export function top8PlayerIds(rows: { top8: unknown }[]): string[] {
  const ids = new Set<string>();
  for (const row of rows) {
    for (const r of Array.isArray(row.top8) ? row.top8 : []) {
      const id = (r as { playerId?: unknown } | null)?.playerId;
      if (typeof id === "string" && /^\d{1,12}$/.test(id)) ids.add(id);
    }
  }
  return [...ids];
}

/** Everyone in a top 8 (singles) at a major that isn't hidden, read from the table. `failed`: a page couldn't be read. */
async function readTop8Ids(): Promise<{ ids: string[]; failed: boolean }> {
  const db = createAdminClient();
  const ids = new Set<string>();
  let failed = false;
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await db
      .from("major_events")
      .select("top8, major:majors!inner ( hidden )")
      .eq("teams", false)
      .eq("major.hidden", false)
      .order("event_id")
      .range(from, from + 999);
    if (error) {
      failed = true;
      break;
    }
    for (const id of top8PlayerIds(data ?? [])) ids.add(id);
    if ((data ?? []).length < 1000) break;
  }
  return { ids: [...ids], failed };
}

/**
 * The same list, from a kept copy when there is one (round 1662). Making it means reading every top 8 there is (about
 * 1.5 MB), and it was read whole for every site map and, in the fill chain, for every run. The copy is filed under
 * how many top 8s are saved and when the last one was, and an admin's change to a major (hiding one) clears it, so it's
 * read again only when it could have changed. Only public placings are kept; who is hidden is asked fresh every time.
 * Exported (with stand-ins) for tests.
 */
export async function top8Ids(
  version: () => Promise<string | null> = top8sVersion,
  read: () => Promise<{ ids: string[]; failed: boolean }> = readTop8Ids,
  keep: typeof acrossReleases = acrossReleases,
): Promise<{ ids: string[]; failed: boolean }> {
  const filedUnder = await version().catch(() => null);
  if (!filedUnder) return read(); // can't tell what's saved right now: read it, as before
  // Part of the list is never kept, but the caller still gets it (marked failed), as before.
  const seen: { partial?: { ids: string[]; failed: boolean } } = {};
  try {
    const ids = await keep(
      `top8-player-ids:v1:${filedUnder}`,
      async () => {
        const got = await read();
        if (!got.failed) return got.ids;
        seen.partial = got;
        throw new Error("the saved top 8s couldn't all be read");
      },
      { days: 7, tags: [MAJORS_TAG] },
    );
    return { ids, failed: false };
  } catch {
    return seen.partial ?? read(); // the copies themselves couldn't be reached: read it, as before
  }
}

/**
 * Every player the site map lists: a top 8 (singles) at a major that isn't hidden, and allowed to be shown.
 * `failed`: a read failed. If who is hidden can't be read, nobody is listed.
 */
export async function searchablePlayerIds(): Promise<{ ids: string[]; failed: boolean }> {
  const db = createAdminClient();
  const listed = await top8Ids();
  const ids = new Set(listed.ids);
  const failed = listed.failed;
  try {
    const [{ data: hidden, error: hiddenError }, { data: links, error: linksError }] = await Promise.all([
      db.from("startgg_players").select("player_id").eq("hidden", true).limit(10_000),
      db.from("startgg_links").select("startgg_player_id").limit(10_000),
    ]);
    if (hiddenError || linksError) throw hiddenError ?? linksError;
    for (const h of hidden ?? []) ids.delete(String(h.player_id));
    for (const id of await playersHidingStats((links ?? []).map((l) => String(l.startgg_player_id)))) ids.delete(id);
  } catch {
    return { ids: [], failed: true };
  }
  return { ids: [...ids], failed };
}
