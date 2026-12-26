// Smashy Rankings (round 1081, docs/luckystats-parity-plan.md #2: Lucky Stats' Lucky Rank, with Smashy's own points):
// for each game, players ranked by their best results at majors in the last 365 days, from the placings Smash history
// saved (top 64 where full standings are saved, else the top 8). A result's points grow with the placing and the size
// of the bracket; a player's best RESULTS_COUNTED results count. Movers: the rank 30 days ago from the same rules.
// Majors only (not locals or regionals), and players hiding their stats are left out by the page.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { GameKey } from "./games";
import { isSideEvent, pickMainEvent } from "./mainEvent";
import type { Top8Row } from "./majorEvents";
import { MAJORS_TAG } from "./majors";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { createGuestClient } from "./supabase/guest";
import { allRows } from "./supabase/allRows";

export const WINDOW_DAYS = 365;
export const MOVER_DAYS = 30;
export const RESULTS_COUNTED = 7;

/** Points for a placing, before the bracket's size: first 300, then down to 64th. Smashy's own table. */
const PLACE_POINTS: [number, number][] = [
  [1, 300], [2, 210], [3, 150], [4, 120], [6, 90], [8, 70], [12, 50], [16, 35], [24, 22], [32, 14], [48, 8], [64, 4],
];
/** How much a bracket's size counts: a 1,000-player major is worth about three times a 128-player one. */
export function sizeWeight(entrants: number): number {
  if (entrants >= 1000) return 3;
  if (entrants >= 500) return 2.3;
  if (entrants >= 250) return 1.7;
  if (entrants >= 128) return 1.2;
  return 1;
}
/** A result's points: the placing's (ties share the top of their band, e.g. 5th and 6th) times the size. */
export function resultPoints(place: number, entrants: number): number {
  const band = PLACE_POINTS.find(([upTo]) => place <= upTo);
  return band ? Math.round(band[1] * sizeWeight(entrants)) : 0;
}

export type Result = { playerId: string; name: string; place: number; entrants: number; majorSlug: string; majorName: string; at: string };
export type Ranked = { rank: number; playerId: string; name: string; points: number; results: Result[]; best: Result; was: number | null };

/** The ranking as of `asOf` (ISO): best results in the window before it, highest points first; ties share a rank. */
export function rankAt(results: Result[], asOf: string, days = WINDOW_DAYS): Omit<Ranked, "was">[] {
  const end = Date.parse(asOf);
  const start = end - days * 86400_000;
  const by = new Map<string, Result[]>();
  for (const r of results) {
    const t = Date.parse(r.at);
    if (t < start || t > end) continue;
    (by.get(r.playerId) ?? by.set(r.playerId, []).get(r.playerId)!).push(r);
  }
  const rows = [...by].map(([playerId, list]) => {
    const best = [...list].sort((a, b) => resultPoints(b.place, b.entrants) - resultPoints(a.place, a.entrants) || b.at.localeCompare(a.at)).slice(0, RESULTS_COUNTED);
    const latest = [...list].sort((a, b) => b.at.localeCompare(a.at))[0];
    return { playerId, name: latest.name, points: best.reduce((s, r) => s + resultPoints(r.place, r.entrants), 0), results: best, best: best[0] };
  });
  rows.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let rank = 0;
  return rows.map((r, i) => {
    if (i === 0 || r.points !== rows[i - 1].points) rank = i + 1;
    return { rank, ...r };
  });
}

/** The ranking now, with each player's rank MOVER_DAYS ago (null: not ranked then). */
export function rankingWithMovers(results: Result[], now: string): Ranked[] {
  const before = new Map(rankAt(results, new Date(Date.parse(now) - MOVER_DAYS * 86400_000).toISOString()).map((r) => [r.playerId, r.rank]));
  return rankAt(results, now).map((r) => ({ ...r, was: before.get(r.playerId) ?? null }));
}

type EventRow = { major_slug: string; event_id: string; name: string; entrants: number | null; top8: Top8Row[]; major: { name: string; start_at: string; hidden: boolean } };

/**
 * Every main-bracket placing with a start.gg player id at a game's majors in the last WINDOW_DAYS + MOVER_DAYS days
 * (enough to rank now and 30 days ago). Kept for a few hours and shared; a history change clears it.
 * A failed read throws here, outside the kept answer (round 1660, as in rounds 1550 and 1603, lib/savedRead.ts).
 */
export async function majorResults(game: GameKey): Promise<Result[]> {
  return orThrow(await keptMajorResults(game)).results;
}

/** The kept answer. A failed read isn't thrown in here: Next.js logs an error thrown inside a kept answer as a page
 *  error even when the caller catches it (the Rankings page does). Wrapped in `{ results }` so the answer can't
 *  look like the failure marker. */
async function keptMajorResults(game: GameKey): Promise<{ results: Result[] } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  try {
    const results = await readMajorResults(game);
    // Exactly one cacheLife call may run per call, so each path sets its own.
    cacheLife({ stale: 1800, revalidate: 12 * 3600, expire: 86400 });
    return { results };
  } catch (e) {
    cacheLife("seconds"); // kept only briefly: the next visit asks again
    return unreadable(`Major results unreadable: ${errorText(e)}`);
  }
}

async function readMajorResults(game: GameKey): Promise<Result[]> {
  const db = createGuestClient();
  const since = new Date(Date.now() - (WINDOW_DAYS + MOVER_DAYS) * 86400_000).toISOString();
  const events = await allRows<EventRow>((from, to) =>
    db
      .from("major_events")
      .select("major_slug, event_id, name, entrants, top8, major:majors!inner ( name, start_at, hidden )")
      .eq("game", game)
      .eq("teams", false)
      .eq("online", false)
      .eq("major.hidden", false)
      .gte("major.start_at", since)
      .order("major_slug")
      .order("event_id")
      .range(from, to) as unknown as PromiseLike<{ data: EventRow[] | null; error: unknown }>,
  );
  // Each major's main bracket in this game (not a side event or doubles).
  const byMajor = new Map<string, EventRow[]>();
  for (const e of events) if (!isSideEvent(e.name) && !/doubles|dubs|2v2|teams?\b/i.test(e.name)) (byMajor.get(e.major_slug) ?? byMajor.set(e.major_slug, []).get(e.major_slug)!).push(e);
  const mains = [...byMajor.values()].map((list) => pickMainEvent(list)).filter((e): e is EventRow => !!e);
  if (!mains.length) return [];
  const { data: standings, error } = await db.from("major_standings").select("major_slug, event_id, standings").in("major_slug", mains.map((m) => m.major_slug)).limit(1000);
  if (error) throw error;
  const full = new Map((standings ?? []).map((s) => [`${s.major_slug}|${s.event_id}`, s.standings as Top8Row[]]));
  const out: Result[] = [];
  for (const m of mains) {
    const rows = full.get(`${m.major_slug}|${m.event_id}`) ?? m.top8;
    const entrants = m.entrants ?? rows.length;
    const seen = new Set<string>();
    for (const r of rows) {
      if (!r.playerId || seen.has(r.playerId) || !(r.place >= 1)) continue;
      seen.add(r.playerId);
      out.push({ playerId: r.playerId, name: r.name.replace(/^.*\|\s*/, ""), place: r.place, entrants, majorSlug: m.major_slug, majorName: m.major.name, at: m.major.start_at });
    }
  }
  return out;
}
