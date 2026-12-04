// Pick'em for majors: reading members' picks. The table is closed to members; this reads it on the
// server and only shows other people's picks once they're locked (the event has started), so
// nobody can copy. Names follow the viewer's privacy rules (a teen isn't shown to guests). Server-only.
import "server-only";
import { avatarUrl } from "./avatarLinks";
import { rankScores, scorePicks, type PickScore, type Ranked } from "./pickem";
import { createAdminClient } from "./supabase/admin";
import { allRows } from "./supabase/allRows";
import { createClient } from "./supabase/server";
import { big } from "@/lib/supabase/loose";

export type Pick = { userId: string; champion: string; top8: string[]; tags: Record<string, string>; pickedAt: string };

type Row = { user_id: string; champion: string; top8: string[]; tags: Record<string, string> | null; updated_at: string };
const toPick = (r: Row): Pick => ({ userId: r.user_id, champion: r.champion, top8: r.top8, tags: r.tags ?? {}, pickedAt: r.updated_at });

/** This person's picks for an event (null = none yet). */
export async function getMyPick(eventId: string, userId: string | null): Promise<Pick | null> {
  if (!userId || !/^\d{1,12}$/.test(eventId)) return null;
  const { data } = await createAdminClient().from("pickem_picks").select("user_id, champion, top8, tags, updated_at").eq("event_id", big(eventId)).eq("user_id", userId).maybeSingle();
  return data ? toPick(data as Row) : null;
}

/** How many have made picks for an event (shown before the lock, without anyone's picks). */
export async function countPicks(eventId: string): Promise<number> {
  if (!/^\d{1,12}$/.test(eventId)) return 0;
  const { count } = await createAdminClient().from("pickem_picks").select("event_id", { count: "exact", head: true }).eq("event_id", big(eventId));
  return count ?? 0;
}

/** `sheet`: whether they made the champion / top 8 sheet; `sheetPoints` and `setPoints` add up to `points`. */
export type BoardRow = Pick & PickScore & { tag: string; handle: string; avatarUrl: string | null; me: boolean; followed: boolean; sheet: boolean; sheetPoints: number; setPoints: number };

/**
 * Everyone's picks for an event once it has started, best first: the sheet scored when there are final standings,
 * plus the points from set picks (`sets`: member → points and when they first picked a set; set pickers without a
 * sheet are on the board too). Call only after the lock. People this viewer can't see (a teen, for a guest) are left
 * out.
 */
export async function getBoard(eventId: string, viewerId: string | null, placements: Map<string, number> | null, sets: Map<string, { points: number; firstAt: string }> = new Map()): Promise<{ rows: Ranked<BoardRow>[]; all: Pick[] }> {
  if (!/^\d{1,12}$/.test(eventId)) return { rows: [], all: [] };
  const { data } = await createAdminClient().from("pickem_picks").select("user_id, champion, top8, tags, updated_at").eq("event_id", big(eventId)).order("updated_at").limit(2000);
  const all = ((data ?? []) as Row[]).map(toPick);
  // Set pickers without a sheet take part with an empty one.
  const sheetless = [...sets].filter(([id]) => !all.some((p) => p.userId === id)).map(([userId, s]): Pick => ({ userId, champion: "", top8: [], tags: {}, pickedAt: s.firstAt }));
  const everyone = [...all, ...sheetless];
  if (!everyone.length) return { rows: [], all };
  const supabase = await createClient();
  const ids = everyone.map((p) => p.userId);
  const people = new Map<string, { tag: string; handle: string; avatar_path: string | null }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: profs } = await supabase.from("profiles").select("id, tag, handle, avatar_path").in("id", ids.slice(i, i + 200));
    for (const p of (profs ?? []) as { id: string; tag: string; handle: string; avatar_path: string | null }[]) people.set(p.id, p);
  }
  let followed = new Set<string>();
  if (viewerId) {
    const { data: f } = await supabase.from("follows").select("followee_id").eq("follower_id", viewerId).eq("status", "active").in("followee_id", ids.slice(0, 1000));
    followed = new Set(((f ?? []) as { followee_id: string }[]).map((r) => r.followee_id));
  }
  const rows = everyone.flatMap((p) => {
    const who = people.get(p.userId);
    if (!who) return [];
    const sheet = !!p.champion;
    const score = placements && sheet ? scorePicks(p, placements) : { points: 0, championRight: false, inTop8: [] };
    const setPoints = sets.get(p.userId)?.points ?? 0;
    return [{ ...p, ...score, points: score.points + setPoints, sheet, sheetPoints: score.points, setPoints, tag: who.tag, handle: who.handle, avatarUrl: avatarUrl(who.avatar_path), me: p.userId === viewerId, followed: followed.has(p.userId) }];
  });
  return { rows: rankScores(rows), all };
}

export type MyPickemRow = { eventId: string; eventName: string; tournament: string; locksAt: string; champion: string; tags: Record<string, string> };

/** This person's picks across events, newest first (for "Your picks"). */
export async function getMyPicks(userId: string | null, limit = 20): Promise<MyPickemRow[]> {
  if (!userId) return [];
  const { data } = await createAdminClient().from("pickem_picks").select("event_id, event_name, tournament, locks_at, champion, tags").eq("user_id", userId).order("locks_at", { ascending: false }).limit(limit);
  return ((data ?? []) as { event_id: number; event_name: string; tournament: string; locks_at: string; champion: string; tags: Record<string, string> | null }[]).map((r) => ({
    eventId: String(r.event_id),
    eventName: r.event_name,
    tournament: r.tournament,
    locksAt: r.locks_at,
    champion: r.champion,
    tags: r.tags ?? {},
  }));
}

// ---------- Set by set (docs/pickem-sets-plan.md) ----------

export type SetPickRow = { userId: string; setId: string; pick: string; worth: number; pickedAt: string };

/**
 * Every set pick for an event (each member's own picks and, once a set has locked, the crowd's split). The page only
 * shows other members' picks for sets that have locked; the caller filters.
 */
export async function getSetPicks(eventId: string): Promise<SetPickRow[]> {
  if (!/^\d{1,12}$/.test(eventId)) return [];
  const db = createAdminClient();
  const rows = await allRows<{ user_id: string; set_id: number; pick: string; worth: number; updated_at: string }>((from, to) =>
    db.from("pickem_set_picks").select("user_id, set_id, pick, worth, updated_at").eq("event_id", big(eventId)).order("set_id").order("user_id").range(from, to),
  );
  return rows.map((r) => ({ userId: r.user_id, setId: String(r.set_id), pick: r.pick, worth: r.worth, pickedAt: r.updated_at }));
}
