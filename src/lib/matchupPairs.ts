import { cacheLife } from "next/cache";
import type { GameKey } from "@/lib/games";
import { createGuestClient } from "@/lib/supabase/guest";

// Which matchups have anything at all (round 1015). Crawlers open thousands of matchup pages ("Fox vs
// Marth", every pair in every game) and each visit asked the database twice, on 2026-11-26/27 often while
// it was busy: about 2,700 "the database took longer than 8 s" errors in two days, for pages that were all
// empty (not one matchup guide, VOD or discussion yet). This keeps one short list per game, shared by every
// server, of the pairs that have something a guest can see; guests' visits to the other pairs skip the
// database. Signed-in players still read the database on every visit, so what they post shows at once.

/** The same key for "a vs b" and "b vs a". */
export function matchupKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Every game's in one list since round 1657 ("melee:fox|marth", "melee:fox"), with which characters have a guide or a post. */
type Content = { pairs: string[]; guides: string[]; posts: string[] };
type TaggedRow = { game: string | null; character: string | null; vs_character: string | null; removed_at: string | null };
const MOST_ROWS = 1000; // the database's most per request: a full answer may be missing some, so it says nothing

/** The kept list from the rows a guest can see. Exported for tests. */
export function contentLists(guides: TaggedRow[], posts: TaggedRow[]): Content {
  const who = (rows: TaggedRow[]) => [...new Set(rows.flatMap((r) => (r.game && r.character ? [`${r.game}:${r.character}`] : [])))];
  const pairs = [...guides, ...posts].flatMap((r) => (r.game && r.character && r.vs_character && !r.removed_at ? [`${r.game}:${matchupKey(r.character, r.vs_character)}`] : []));
  return { pairs: [...new Set(pairs)], guides: who(guides), posts: who(posts) };
}

async function keptContent(): Promise<Content | null> {
  "use cache: remote";
  const supabase = createGuestClient();
  const [guides, talk] = await Promise.all([
    supabase.from("highlights").select("game, character, vs_character, removed_at").not("character", "is", null).limit(MOST_ROWS),
    supabase.from("posts").select("game, character, vs_character, removed_at").is("parent_id", null).not("character", "is", null).limit(MOST_ROWS),
  ]);
  if (guides.error || talk.error) {
    cacheLife("seconds"); // try again soon; meanwhile the page reads the database as before
    return null;
  }
  // A new guide or post shows to guests within about 10 minutes.
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  if (guides.data.length >= MOST_ROWS || talk.data.length >= MOST_ROWS) return null;
  return contentLists(guides.data, talk.data);
}

/** Pairs in `game` with a matchup guide, VOD or discussion a guest can see, or null if it couldn't be read. */
export async function matchupPairsWithContent(game: GameKey): Promise<string[] | null> {
  const all = await keptContent();
  return all && all.pairs.flatMap((k) => (k.startsWith(`${game}:`) ? [k.slice(game.length + 1)] : []));
}

/**
 * What a guest would find on a character's page (round 1657): most characters have no guide and no post yet, and
 * each visit asked the database four times to learn that. Null when it can't be said: read the database.
 */
export async function characterContent(game: GameKey, character: string): Promise<{ guides: boolean; posts: boolean; matchups: boolean } | null> {
  const all = await keptContent().catch(() => null);
  if (!all) return null;
  const pairs = all.pairs.flatMap((k) => (k.startsWith(`${game}:`) ? [k.slice(game.length + 1).split("|")] : []));
  return { guides: all.guides.includes(`${game}:${character}`), posts: all.posts.includes(`${game}:${character}`), matchups: pairs.some((p) => p.includes(character)) };
}
