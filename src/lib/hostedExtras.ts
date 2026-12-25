// Two things around an event's list of players: the waitlist for a full event (public, like the
// list itself) and the TO's "who has paid" ticks (never shown to anyone but the people running the
// event). Server-only.
import "server-only";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import type { Waiting } from "./waitlist";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The people waiting for a spot, first in line first. Read as the viewer: someone whose profile
 * this viewer can't see (a teen, for a guest) keeps their place in line but has no name.
 */
export async function getWaitlist(eventId: string): Promise<Waiting[]> {
  if (!UUID.test(eventId)) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("hosted_waitlist")
    .select("user_id, profile:profiles ( tag, handle )")
    .eq("event_id", eventId)
    .order("created_at")
    .order("user_id")
    .limit(200);
  return ((data ?? []) as unknown as { user_id: string; profile: { tag: string; handle: string } | null }[]).map((r) => ({
    userId: r.user_id,
    tag: r.profile?.tag ?? null,
    handle: r.profile?.handle ?? null,
  }));
}

/**
 * The entries a TO has ticked as paid (ids of players, walk-ins or teams). The table is closed to
 * members, so this reads with the server's own access: ONLY call it for someone who runs the event.
 */
export async function getPaidEntries(eventId: string): Promise<string[]> {
  if (!UUID.test(eventId)) return [];
  const { data } = await createAdminClient().from("hosted_paid").select("entry_id").eq("event_id", eventId).limit(1200);
  return ((data ?? []) as { entry_id: string }[]).map((r) => r.entry_id);
}

/** A member's request for a walk-in entry ("that's me"), as the people running the event see it. */
export type WalkInClaim = { userId: string; tag: string; handle: string; guestId: string; walkIn: string; at: string };

/**
 * What the "that walk-in is me" line needs for one member: the walk-in they already asked for (waiting
 * on the host), and their own tag (a walk-in with the same name is offered first). The table is closed
 * to members, so this reads with the server's own access: pass the SIGNED-IN member's id only.
 */
export async function getClaimState(eventId: string, userId: string | null): Promise<{ asked: string | null; tag: string | null }> {
  if (!userId || !UUID.test(eventId) || !UUID.test(userId)) return { asked: null, tag: null };
  const db = createAdminClient();
  const [{ data: claim }, { data: me }] = await Promise.all([
    db.from("hosted_claims").select("guest_id").eq("event_id", eventId).eq("user_id", userId).maybeSingle(),
    db.from("profiles").select("tag").eq("id", userId).maybeSingle(),
  ]);
  return { asked: (claim?.guest_id as string | undefined) ?? null, tag: (me?.tag as string | undefined) ?? null };
}

/**
 * Every request waiting in this event, oldest first: who asks, and for which walk-in. Read with the
 * server's own access: ONLY call it for someone who runs the event.
 */
export async function getEventClaims(eventId: string): Promise<WalkInClaim[]> {
  if (!UUID.test(eventId)) return [];
  const { data } = await createAdminClient()
    .from("hosted_claims")
    .select("user_id, guest_id, created_at, profile:profiles ( tag, handle ), walk_in:hosted_guests ( tag )")
    .eq("event_id", eventId)
    .order("created_at")
    .limit(100);
  type Row = { user_id: string; guest_id: string; created_at: string; profile: { tag: string; handle: string } | null; walk_in: { tag: string } | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.profile && r.walk_in)
    .map((r) => ({ userId: r.user_id, tag: r.profile!.tag, handle: r.profile!.handle, guestId: r.guest_id, walkIn: r.walk_in!.tag, at: r.created_at }));
}
