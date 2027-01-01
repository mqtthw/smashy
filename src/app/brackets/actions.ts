"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { takeGuestPage } from "@/lib/guestPages";
import { getVerifiedUserId } from "@/lib/supabase/server";
import { bracketPathForLink } from "@/lib/brackets";
import { findStartggEntrantPools, startggSinglesEvents } from "@/lib/brackets/startgg";
import { GAMES } from "@/lib/games";
import { RANKED_GAMES } from "@/lib/rankingQuery";
import { getT } from "@/lib/i18n/server";
import { isSource } from "@/lib/brackets";
import { playerEventPath, type EventPathPart } from "@/lib/brackets/eventPath";

/**
 * Guests' calls here reach start.gg, so they count against the same per-address allowance as opening a
 * bracket page (round 631: changing the search each time used to skip it). True when over it.
 */
async function guestOverAllowance(): Promise<boolean> {
  // Sign-in not answering doesn't stop the look: it counts as a guest's.
  if (await getVerifiedUserId().catch(() => null)) return false;
  const h = await headers();
  const address = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return !takeGuestPage(address, Date.now()).ok;
}

/** Paste a start.gg or parry.gg link, land on Smashy's bracket page for it. */
export async function openBracketLink(_prev: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const link = String(formData.get("link") ?? "").slice(0, 500);
  if (!/(start|parry)\.gg\//i.test(link)) return { error: (await getT())("browse.brackets.errLink") };
  // Said as it is: it used to blame the link (round 1625).
  if (await guestOverAllowance()) return { error: (await getT())("browse.past.limit") };
  const path = await bracketPathForLink(link).catch((e) => {
    console.warn("Bracket link not looked up:", e instanceof Error ? e.message : e);
    return undefined;
  });
  if (path === undefined) return { error: (await getT())("browse.bracket.loadFailed", { source: /start\.gg\//i.test(link) ? "start.gg" : "parry.gg" }) };
  if (!path) return { error: (await getT())("browse.brackets.errNotFound") };
  redirect(path);
}

export type SeedLinkState = { error?: string; events?: { id: string; name: string; game: string; entrants: number | null }[] };

/** Paste a start.gg link, land on its seeds by rating (round 1693). A tournament's own link lists its brackets in games
 *  with ratings, or goes straight there when it has one. */
export async function openSeedingLink(_prev: SeedLinkState, formData: FormData): Promise<SeedLinkState> {
  const link = String(formData.get("link") ?? "").slice(0, 500);
  const t = await getT();
  if (!/start\.gg\/tournament\/[^/?#\s]+/i.test(link)) return { error: t("browse.seed.errLink") };
  if (await guestOverAllowance()) return { error: t("browse.past.limit") };
  const found = await startggSinglesEvents(link).catch((e) => {
    console.warn("Seeding link not looked up:", e instanceof Error ? e.message : e);
    return undefined;
  });
  if (found === undefined) return { error: t("browse.bracket.loadFailed", { source: "start.gg" }) };
  if (!found) return { error: t("browse.seed.errNotFound") };
  // A link to one event goes to it whatever its game: the page says when it has no ratings.
  const events = found.one ? found.events : found.events.filter((e) => e.game && RANKED_GAMES.includes(e.game));
  if (!events.length) return { error: t("browse.seed.noGame") };
  if (events.length === 1) redirect(`/brackets/startgg/${events[0].id}/seeding`);
  return { events: events.map((e) => ({ id: e.id, name: e.name, game: e.game ? GAMES[e.game].short : "", entrants: e.entrants })) };
}

/** "Find a player" found nobody in this pool: which pools of the event they're in (start.gg, round 456).
 *  Null when it couldn't be looked up (over the guest limit, or start.gg didn't answer). */
export async function findPlayerInEvent(eventId: string, query: string): Promise<{ tag: string; groupId: string }[] | null> {
  const q = String(query ?? "").trim().slice(0, 40);
  if (!/^\d{1,12}$/.test(String(eventId)) || q.length < 2) return [];
  if (await guestOverAllowance()) return null;
  return findStartggEntrantPools(String(eventId), q).catch(() => null);
}

/**
 * A player's sets in the event's other brackets (round 1605), for the path row: asked for only when
 * someone taps "Other brackets". Null when it couldn't be read.
 */
export async function playerPathElsewhere(source: string, eventId: string, groupId: string, name: string): Promise<EventPathPart[] | null> {
  const who = String(name ?? "").trim().slice(0, 60);
  if (!isSource(source) || !/^[\w-]{1,64}$/.test(String(eventId)) || !/^[\w-]{0,64}$/.test(String(groupId)) || who.length < 1) return null;
  if (await guestOverAllowance()) return null;
  return playerEventPath(source, String(eventId), String(groupId), who).catch(() => null);
}
