// Smashy's own online brackets (round 1615): the events an admin hosts "as Smashy" (hosted_events.official).
// /online shows the next ones, how it works and every past champion; the home page shows a card while one is
// taking sign-ups. Free to enter, no cash prizes: winners get a profile badge (lib/badges.ts) and a place on /online.
import "server-only";
import { cacheLife } from "next/cache";
import type { GameKey } from "./games";
import { openOfficial, type OfficialNext } from "./onlineSeriesPick";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";

/** The next event taking sign-ups, for the home page (null when there's none, or the read failed). */
export async function getNextOfficial(): Promise<OfficialNext | null> {
  try {
    return openOfficial(orThrow(await keptOfficial()).events, Date.now());
  } catch {
    return null; // an extra: the home page shows without it
  }
}

// Shared by every visitor and kept 15 minutes, so the home page costs no database read per visit (the sign-up
// count can be that old). Only what anyone can see: the event's name, game, time and how many are in.
async function keptOfficial(): Promise<{ events: OfficialNext[] } | Unreadable> {
  "use cache: remote";
  const { data, error } = await createAdminClient()
    .from("hosted_events")
    .select("id, name, game, starts_at, entrants:hosted_entrants ( count ), guests:hosted_guests ( count )")
    .eq("official", true)
    .eq("status", "open")
    .is("removed_at", null)
    .is("parent_id", null)
    .order("starts_at")
    .limit(10);
  if (error) {
    cacheLife("seconds");
    return unreadable(`Online brackets unreadable: ${errorText(error)}`);
  }
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  return {
    events: (data as unknown as { id: string; name: string; game: GameKey; starts_at: string; entrants: { count: number }[]; guests: { count: number }[] }[]).map((e) => ({
      id: e.id, name: e.name, game: e.game, startsAt: e.starts_at, entrants: (e.entrants[0]?.count ?? 0) + (e.guests[0]?.count ?? 0), // teams in a doubles bracket are guests rows
    })),
  };
}

export type PastOfficial = { id: string; name: string; game: GameKey; startsAt: string; champion: { tag: string; handle: string | null } | null };

/** Finished ones, newest first, with who won. Read as the viewer, so a player hidden from them (a teen, for a guest) is left out. */
export async function getPastOfficial(limit = 50): Promise<PastOfficial[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hosted_events")
    .select("id, name, game, starts_at")
    .eq("official", true)
    .eq("status", "completed")
    .is("removed_at", null)
    .is("parent_id", null)
    .order("starts_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const events = data as { id: string; name: string; game: GameKey; starts_at: string }[];
  if (!events.length) return [];
  const ids = events.map((e) => e.id);
  const [{ data: won }, { data: guests }] = await Promise.all([
    supabase.from("hosted_entrants").select("event_id, profile:profiles!hosted_entrants_user_id_fkey ( tag, handle )").in("event_id", ids).eq("placement", 1),
    supabase.from("hosted_guests").select("event_id, tag").in("event_id", ids).eq("placement", 1),
  ]);
  const champions = new Map<string, PastOfficial["champion"]>();
  for (const g of (guests ?? []) as { event_id: string; tag: string }[]) champions.set(g.event_id, { tag: g.tag, handle: null });
  for (const w of (won ?? []) as unknown as { event_id: string; profile: { tag: string; handle: string } | null }[]) if (w.profile) champions.set(w.event_id, w.profile);
  return events.map((e) => ({ id: e.id, name: e.name, game: e.game, startsAt: e.starts_at, champion: champions.get(e.id) ?? null }));
}
