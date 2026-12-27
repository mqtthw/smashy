// Which majors each start.gg player placed at (round 1657), from the saved top 8s and full standings (top 64).
// A player page used to ask the database for every standings list the player is in, whole: about 38 KB to find one
// placing in each, and two empty answers for everyone who never placed. That was the largest part of what player
// pages read. All the lists together are about 1.5 MB on the way out, so they're read once after a major is added,
// kept in pages of "player:place", and each server builds one index from them. A page then reads only the events its player is in.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { acrossReleases } from "./acrossReleases";
import { MAJORS_TAG } from "./cacheTags";
import { nameKey } from "./playerLinks";
import { errorText, isUnreadable, unreadable, type Unreadable } from "./savedRead";
import { createGuestClient } from "./supabase/guest";

type Source = "top8" | "standings";
/** [major slug, event id, "player:place player:place …"] */
type PlacedEvent = [string, string, string];

/** Events read at a time: a full standings list is about 3 KB, and a kept answer can't pass 2 MB. */
const PAGE: Record<Source, number> = { top8: 1000, standings: 250 };
const MOST_PAGES = 60;

/** How a hand-added result's name is written in the index ("~mang0"). `key` is playerLinks' nameKey of it. */
const named = (key: string) => `~${encodeURIComponent(key)}`;

/**
 * A list's players and places, packed ("123:1 456:2"). With `names`, rows without a player id are kept by name
 * ("~mang0:3"): results added by hand, which an admin may have linked to a player. Otherwise they're left out.
 */
export function packPlaces(rows: unknown, names = false): string {
  return (Array.isArray(rows) ? (rows as { place?: unknown; playerId?: unknown; name?: unknown }[]) : [])
    .flatMap((r) => {
      if (typeof r?.place !== "number") return [];
      if (/^\d{1,12}$/.test(String(r.playerId ?? ""))) return [`${r.playerId}:${r.place}`];
      return names && !r.playerId && typeof r.name === "string" && r.name ? [`${named(nameKey(r.name))}:${r.place}`] : [];
    })
    .join(" ");
}

/** How many rows each table has and when the last one was saved: the kept pages are read again only when this changes. */
async function keptVersions(): Promise<Record<Source, string> | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const db = createGuestClient();
  const [top8, standings] = await Promise.all([
    db.from("major_events").select("saved_at", { count: "exact" }).order("saved_at", { ascending: false }).limit(1),
    db.from("major_standings").select("saved_at", { count: "exact" }).order("saved_at", { ascending: false }).limit(1),
  ]);
  const error = top8.error ?? standings.error;
  // Exactly one cacheLife call may run per call, so each path sets its own.
  if (error) {
    cacheLife("seconds");
    return unreadable(`Major placings unreadable: ${errorText(error)}`);
  }
  cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 24 * 3600 });
  return { top8: `${top8.count}:${top8.data?.[0]?.saved_at}`, standings: `${standings.count}:${standings.data?.[0]?.saved_at}` };
}

/**
 * What kept copies of the saved top 8s are filed under: how many there are and when the last was saved, so a copy is
 * read again only after a major's results are saved. Null when that can't be read right now. For other lists made
 * from every top 8 (playerSearchable.ts, round 1662).
 */
export async function top8sVersion(): Promise<string | null> {
  const versions = await keptVersions();
  return isUnreadable(versions) ? null : versions.top8;
}

/** One page of a table's events, packed. An admin's change to the majors reads them again. */
function keptPage(source: Source, version: string, page: number): Promise<{ rows: PlacedEvent[]; last: boolean }> {
  return acrossReleases(`major-places:v1:${source}:${version}:${page}`, async () => {
    const from = page * PAGE[source];
    const db = createGuestClient();
    const { data, error } = source === "top8"
      ? await db.from("major_events").select("major_slug, event_id, rows:top8").order("major_slug").order("event_id").range(from, from + PAGE.top8 - 1)
      : await db.from("major_standings").select("major_slug, event_id, rows:standings").order("major_slug").order("event_id").range(from, from + PAGE.standings - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as { major_slug: string; event_id: string; rows: unknown }[];
    return { rows: rows.map((r): PlacedEvent => [r.major_slug, r.event_id, packPlaces(r.rows, source === "top8")]), last: rows.length < PAGE[source] };
  }, { days: 7, tags: [MAJORS_TAG] });
}

export type PlacedAt = { slug: string; eventId: string; place: number };

export class MajorPlaces {
  private events: [string, string][] = [];
  private players = new Map<string, number[]>(); // event number, place, event number, place, …
  private top8 = new Set<string>();

  add(source: Source, [slug, eventId, packed]: PlacedEvent) {
    if (!packed) return;
    const n = this.events.push([slug, eventId]) - 1;
    for (const one of packed.split(" ")) {
      const at = one.indexOf(":");
      const id = one.slice(0, at);
      const list = this.players.get(id);
      if (list) list.push(n, Number(one.slice(at + 1)));
      else this.players.set(id, [n, Number(one.slice(at + 1))]);
      if (source === "top8") this.top8.add(id);
    }
  }

  /** Every saved event this player placed in, with the best place each list gives them there. */
  of(playerId: string): PlacedAt[] {
    const list = this.players.get(playerId) ?? [];
    const best = new Map<string, PlacedAt>();
    for (let i = 0; i < list.length; i += 2) {
      const [slug, eventId] = this.events[list[i]];
      const key = `${slug}|${eventId}`;
      const had = best.get(key);
      if (!had || list[i + 1] < had.place) best.set(key, { slug, eventId, place: list[i + 1] });
    }
    return [...best.values()];
  }

  /** Every saved event with this name in its top 8 and no player id (results added by hand). */
  ofName(key: string): PlacedAt[] {
    return this.of(named(key));
  }

  /** Whether they're in the top 8 of any saved event. */
  hasTop8(playerId: string): boolean {
    return this.top8.has(playerId);
  }
}

async function build(): Promise<MajorPlaces | null> {
  const versions = await keptVersions();
  if (isUnreadable(versions)) return null;
  const index = new MajorPlaces();
  for (const source of ["top8", "standings"] as const) {
    for (let page = 0; ; page++) {
      if (page >= MOST_PAGES) return null; // far more than there are: don't answer from part of the lists
      const got = await keptPage(source, versions[source], page);
      for (const row of got.rows) index.add(source, row);
      if (got.last) break;
    }
  }
  return index;
}

/** How long one server uses the index it built before putting it together again from the kept pages. */
const HELD_MS = 3600_000;
/** After a failed build, pages read the database themselves for this long instead of trying again on every visit. */
const FAILED_MS = 60_000;
// Only a finished index is held, never one being built: a build started by a page Next.js gave up on may never finish,
// and every later page would wait for it. Two at once cost little (both read the kept pages).
let held: { until: number; index: MajorPlaces | null } | null = null;

/** The index, or null when it can't be built right now (ask the tables, as before). Never throws. */
export async function majorPlaces(): Promise<MajorPlaces | null> {
  if (held && performance.now() < held.until) return held.index; // not the time of day: this runs inside kept answers too
  const index = await build().catch((e) => {
    console.warn(`Major placings unavailable: ${errorText(e)}`);
    return null;
  });
  held = { until: performance.now() + (index ? HELD_MS : FAILED_MS), index };
  return index;
}

/** For tests: forget the index this server holds. */
export function resetMajorPlaces() {
  held = null;
}
