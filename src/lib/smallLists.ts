// Short lists of "which ones have anything at all" (round 1657). Event and player pages ask several small tables
// about the one event or player they show, and nearly every answer is "nothing": on 2026-12-25 not one event had a
// ruleset or counted toward a season, 10 had someone going, and 9 players were linked to a member, yet those
// questions were about a third of all database requests. Every request costs about 1 KB of the free plan's 5 GB a
// month even when the answer is empty. Each list here is read once, kept and shared by every server, so a page only
// asks the table about something that's in it.
//
// The list only ever says "there's nothing there". Whatever it does contain is still read from the table, with the
// viewer's own permissions. When it can't be read, or has grown too long to keep, the answer is null: ask the table.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CLAIMS_TAG, EVENT_RSVPS_TAG, EVENT_RULESETS_TAG, MAJOR_VODS_TAG, MAJORS_TAG, SEASON_EVENTS_TAG } from "./cacheTags";
import { errorText } from "./savedRead";
import { createAdminClient } from "./supabase/admin";

/**
 * - `rulesets`: "tournament:<slug>" or "series:<id>" with a ruleset attached
 * - `rsvps`: "tournament:<slug>" or "weekly:<id>@<start>" someone answered
 * - `seasonEvents`: "startgg:<event id>" or "smashy:<event id>" that count toward a season
 * - `majors`: slugs of majors that aren't hidden
 * - `majorVods`: slugs of majors with an approved VOD
 * - `links`: "<start.gg player id>:<member id>", who linked their start.gg
 */
export type SmallList = "rulesets" | "rsvps" | "seasonEvents" | "majors" | "majorVods" | "links";

const TAGS: Record<SmallList, string> = {
  rulesets: EVENT_RULESETS_TAG,
  rsvps: EVENT_RSVPS_TAG,
  seasonEvents: SEASON_EVENTS_TAG,
  majors: MAJORS_TAG,
  majorVods: MAJOR_VODS_TAG,
  links: CLAIMS_TAG,
};

const PAGE = 1000; // the database's most rows per request
/** Past this many rows a list isn't short any more, and pages ask the table as they used to. */
export const MOST_ROWS = 3000;

/** One page of a list's keys. */
async function readPage(list: SmallList, from: number, to: number): Promise<{ keys: string[]; error: unknown }> {
  const db = createAdminClient({ forPage: true });
  switch (list) {
    case "rulesets": {
      const { data, error } = await db.from("event_rulesets").select("target_type, target_key").order("id").range(from, to);
      return { keys: (data ?? []).map((r) => `${r.target_type}:${r.target_key}`), error };
    }
    case "rsvps": {
      const { data, error } = await db.from("event_rsvps").select("event_kind, event_ref").order("user_id").order("event_kind").order("event_ref").range(from, to);
      return { keys: (data ?? []).map((r) => `${r.event_kind}:${r.event_ref}`), error };
    }
    case "seasonEvents": {
      const { data, error } = await db.from("season_events").select("source, ref").order("id").range(from, to);
      return { keys: (data ?? []).map((r) => `${r.source}:${r.ref}`), error };
    }
    case "majors": {
      const { data, error } = await db.from("majors").select("slug").eq("hidden", false).order("slug").range(from, to);
      return { keys: (data ?? []).map((r) => r.slug), error };
    }
    case "majorVods": {
      const { data, error } = await db.from("major_vods").select("major_slug").eq("status", "approved").order("id").range(from, to);
      return { keys: (data ?? []).map((r) => r.major_slug), error };
    }
    case "links": {
      const { data, error } = await db.from("startgg_links").select("startgg_player_id, user_id").order("user_id").range(from, to);
      return { keys: (data ?? []).map((r) => `${r.startgg_player_id}:${r.user_id}`), error };
    }
  }
}

/** The kept part: the list's keys, or null when it can't be read or is too long. */
async function keptKeys(list: SmallList): Promise<string[] | null> {
  "use cache: remote";
  cacheTag(TAGS[list]);
  const keys: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { keys: got, error } = await readPage(list, from, from + PAGE - 1);
    // Exactly one cacheLife call may run per call, so each path sets its own.
    if (error) {
      cacheLife("seconds"); // try again soon; meanwhile pages ask the table
      console.warn(`Short list "${list}" unreadable: ${errorText(error)}`);
      return null;
    }
    keys.push(...got);
    if (got.length < PAGE) break;
    if (keys.length >= MOST_ROWS) {
      cacheLife("hours");
      return null;
    }
  }
  // Whatever adds a row clears the list's tag at once; the times below are only for a clear that didn't arrive.
  // Links are the short one: a teen's history is hidden from the moment they link their account.
  cacheLife(list === "links" ? { stale: 300, revalidate: 600, expire: 1800 } : { stale: 300, revalidate: 3600, expire: 4 * 3600 });
  return [...new Set(keys)];
}

/** A list's keys, or null when the kept copy can't say (ask the table itself). Never throws. */
export async function smallList(list: SmallList): Promise<Set<string> | null> {
  try {
    const keys = await keptKeys(list);
    return keys && new Set(keys);
  } catch (e) {
    // No database key (tests, a build without settings), or the shared copy itself failed.
    console.warn(`Short list "${list}" unavailable: ${errorText(e)}`);
    return null;
  }
}

/** True only when the list is known and has none of these keys: there's nothing to ask the table about. */
export async function noneListed(list: SmallList, keys: string[]): Promise<boolean> {
  const all = await smallList(list);
  return !!all && !keys.some((k) => all.has(k));
}

/** Who linked which start.gg player (player id → member id), or null when the kept copy can't say. */
export async function linkedMembers(): Promise<Map<string, string> | null> {
  const links = await smallList("links");
  return links && new Map([...links].map((k) => [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)] as const));
}
