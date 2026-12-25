// Smash history: a year's head-to-head grid among the top players at majors, the kind ranking voters
// keep by hand (e.g. the community's SSBMRank head-to-head sheets; Matthew, 2026-11-19). Counted from the
// sets saved at that year's majors (major_sets): facts only, no verdicts. The grid logic is plain (tested).
import "server-only";
import type { GameKey } from "./games";
import type { MajorEvent } from "./majorEvents";
import { sideId, tagOnly } from "./majorSets";
import { applyNameLinks, getNameLinks, linksForGame, nameKey } from "./playerLinks";
import { playersHidingStats } from "./playerStats";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "./supabase/admin";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { MAJOR_THRESHOLDS, MAJORS_TAG, getPastMajors } from "./majors";
import { getMajorEvents } from "./majorEvents";
import { yearTally } from "./yearTally";

export const GRID_PLAYERS = 12;

export type GridSet = {
  set_id: string;
  major_slug: string;
  round: string | null;
  sort_order: number;
  p1_id: string | null;
  p1_name: string;
  p1_score: number | null;
  p2_id: string | null;
  p2_name: string;
  p2_score: number | null;
  winner: 1 | 2;
};
export type GridPlayer = { playerId: string; name: string };

/**
 * Years before 2014 (sets read by hand from Liquipedia) have few players with a start.gg id, so their grid
 * also counts players by name (round 764): "n-<name key>", the same key a placing and a bracket side share.
 */
export const nameGridId = (name: string) => `n-${nameKey(tagOnly(name))}`;
export const isNameGridId = (id: string) => id.startsWith("n-");
/** A set side's grid id: its player (start.gg id or linked tag), else, when names count, its name. */
const gridSide = (id: string | null, name: string, links: Map<string, string>, byName: boolean) =>
  sideId(id, name, links) ?? (byName ? nameGridId(name) : null);
/** `cells[a][b]`: a's wins and losses against b (empty when they never played). */
export type Grid = {
  players: GridPlayer[];
  cells: Record<string, Record<string, { wins: number; losses: number }>>;
  totals: Record<string, { wins: number; losses: number }>;
  sets: number; // sets between two of these players
};

/** Counts the sets between the given players (by start.gg id, or a tag an admin linked to one). */
export function yearGrid(players: GridPlayer[], sets: GridSet[], links: Map<string, string>, byName = false): Grid {
  const ids = new Set(players.map((p) => p.playerId));
  const cells: Grid["cells"] = {};
  const totals: Grid["totals"] = {};
  for (const p of players) {
    cells[p.playerId] = {};
    totals[p.playerId] = { wins: 0, losses: 0 };
  }
  let counted = 0;
  for (const s of sets) {
    const a = gridSide(s.p1_id, s.p1_name, links, byName);
    const b = gridSide(s.p2_id, s.p2_name, links, byName);
    if (!a || !b || a === b || !ids.has(a) || !ids.has(b)) continue;
    const [w, l] = s.winner === 1 ? [a, b] : [b, a];
    (cells[w][l] ??= { wins: 0, losses: 0 }).wins++;
    (cells[l][w] ??= { wins: 0, losses: 0 }).losses++;
    totals[w].wins++;
    totals[l].losses++;
    counted++;
  }
  return { players, cells, totals, sets: counted };
}

/** One set in a player's year, from their side. */
export type RecordSet = { setId: string; majorSlug: string; round: string | null; won: boolean; myScore: number | null; oppScore: number | null; opp: { playerId: string | null; name: string } };
export type YearRecord = { wins: number; losses: number; sets: RecordSet[] };

/**
 * Every saved set a player played at the year's majors, against anyone (the kind of wins-and-losses list
 * ranking voters keep): majors in the order given (newest first), then bracket order. `skip`: opponents
 * left out (players who asked not to be listed).
 */
export function yearRecord(playerId: string, sets: GridSet[], links: Map<string, string>, majorOrder: string[], skip: Set<string> = new Set(), byName = false): YearRecord {
  const rank = new Map(majorOrder.map((slug, i) => [slug, i]));
  const out: { r: RecordSet; order: number; sort: number }[] = [];
  for (const s of sets) {
    const a = gridSide(s.p1_id, s.p1_name, links, byName);
    const b = gridSide(s.p2_id, s.p2_name, links, byName);
    const mine = a === playerId ? 1 : b === playerId ? 2 : 0;
    if (!mine || a === b) continue;
    const oppId = mine === 1 ? b : a;
    if (oppId && skip.has(oppId)) continue;
    out.push({
      r: {
        setId: s.set_id,
        majorSlug: s.major_slug,
        round: s.round,
        won: s.winner === mine,
        myScore: mine === 1 ? s.p1_score : s.p2_score,
        oppScore: mine === 1 ? s.p2_score : s.p1_score,
        opp: { playerId: oppId, name: tagOnly(mine === 1 ? s.p2_name : s.p1_name) },
      },
      order: rank.get(s.major_slug) ?? rank.size,
      sort: s.sort_order,
    });
  }
  out.sort((x, y) => x.order - y.order || x.sort - y.sort || x.r.setId.localeCompare(y.r.setId));
  const wins = out.filter((x) => x.r.won).length;
  return { wins, losses: out.length - wins, sets: out.map((x) => x.r) };
}

/**
 * The players the grid is about: the year's most successful at majors (the tally's order), with a start.gg
 * id, or (byName) by name for players without one.
 */
export function gridPlayers(byMajor: MajorEvent[][], game: GameKey, hidden: Set<string>, n = GRID_PLAYERS, byName = false): GridPlayer[] {
  const seen = new Set<string>();
  return yearTally(byMajor, game, MAJOR_THRESHOLDS[game])
    .rows.filter((r) => (r.playerId ? !hidden.has(r.playerId) : byName))
    .map((r) => ({ playerId: r.playerId ?? nameGridId(r.name), name: tagOnly(r.name) }))
    .filter((p) => !seen.has(p.playerId) && !!seen.add(p.playerId))
    .slice(0, n);
}

/**
 * The sets played at these majors in one game (public records, saved by the background fill). Kept in the
 * shared cache for up to 15 minutes (round 707): the head-to-head page is History's most visited, and each
 * visit read up to a couple of thousand sets.
 */
async function yearSets(slugs: string[], game: GameKey): Promise<GridSet[]> {
  return orThrow(await keptYearSets(slugs, game)).sets;
}

/**
 * The kept part of `yearSets`. A failed read isn't thrown in here (round 1596, as in round 1550, lib/savedRead.ts):
 * Next.js logs an error thrown inside a kept answer as a page error even when the caller catches it. Wrapped in
 * `{ sets }` so the answer can't look like the failure marker.
 */
async function keptYearSets(slugs: string[], game: GameKey): Promise<{ sets: GridSet[] } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  // Exactly one cacheLife call may run per call, so each path sets its own.
  // A thousand at a time, each page after the last set id (round 1068): the database answers at most 1,000 rows a
  // request, so the single "up to 20,000" read had quietly dropped every set past the first thousand (Melee 2018 has
  // about 2,000, Ultimate 2019 about 2,000).
  const db = createAdminClient({ forPage: true });
  const out: GridSet[] = [];
  let after = "";
  for (let page = 0; page < 40; page++) {
    const { data, error } = await db
      .from("major_sets")
      .select("set_id, major_slug, round, sort_order, p1_id, p1_name, p1_score, p2_id, p2_name, p2_score, winner")
      .in("major_slug", slugs)
      .eq("game", game)
      .gt("set_id", after)
      .order("set_id")
      .limit(1000);
    if (error) {
      cacheLife("seconds"); // kept only briefly: the next visit asks again
      return unreadable(`Year head-to-head sets unreadable: ${errorText(error)}`);
    }
    const got = (data ?? []) as GridSet[];
    out.push(...got);
    if (got.length < 1000) break;
    after = got[got.length - 1].set_id;
  }
  // Was every 15 minutes, for up to 2,000 sets that hardly ever change (round 1657).
  cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 24 * 3600 });
  return { sets: out };
}

/** Sets are saved from start.gg from 2014 on, when majors' brackets are there. */
export const FIRST_GRID_YEAR = 2014;

/**
 * The years before 2014 with sets read from Liquipedia by hand (round 734: a year at a time), oldest
 * first. One count per year, kept in the shared cache for hours.
 */
export async function handSetYears(): Promise<number[]> {
  return orThrow(await keptHandSetYears()).years;
}

/** The kept part of `handSetYears`; a failed count is a warning and a briefly kept marker, as in `keptYearSets`. */
async function keptHandSetYears(): Promise<{ years: number[] } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const db = createAdminClient({ forPage: true });
  const years = Array.from({ length: FIRST_GRID_YEAR - 1999 }, (_, i) => 1999 + i);
  const counts = await Promise.all(
    years.map(async (y) => {
      const { count, error } = await db.from("major_sets").select("set_id", { count: "exact", head: true }).like("major_slug", `manual/${y}-%`);
      return error ? { error } : { count: count ?? 0 };
    }),
  );
  const failed = counts.find((c) => "error" in c);
  if (failed && "error" in failed) {
    cacheLife("seconds"); // kept only briefly: the next visit asks again
    return unreadable(`Hand-read set years unreadable: ${errorText(failed.error)}`);
  }
  cacheLife("hours");
  return { years: years.filter((_, i) => (counts[i] as { count: number }).count > 0) };
}

/** Whether a year has a head-to-head grid: 2014 on, and earlier years with sets read by hand. */
export const hasGrid = (year: number, handYears: number[]) => year >= FIRST_GRID_YEAR || handYears.includes(year);

/**
 * A year's grid for one game, with how many of the year's majors have sets saved so far (they're
 * saved in the background over weeks). Null when it can't be checked who asked not to be listed.
 */
export async function getYearGrid(
  year: number,
  game: GameKey,
  playerId: string | null = null,
): Promise<(Grid & { majors: number; withSets: number; majorNames: Map<string, string>; record: (YearRecord & GridPlayer) | null }) | null> {
  const majors = (await getPastMajors(year)).filter((m) => m.games.includes(game)).sort((a, b) => b.startAt.localeCompare(a.startAt));
  const slugs = majors.map((m) => m.slug);
  // The year's sets only need the majors: read alongside the rest (round 707; they waited for the
  // results and the privacy check before).
  const setsLoad = slugs.length ? yearSets(slugs, game) : Promise.resolve([] as GridSet[]);
  setsLoad.catch(() => {}); // awaited below; this only keeps an early failure from going unhandled
  const [events, allLinks] = await Promise.all([getMajorEvents(slugs), getNameLinks().catch(() => new Map<string, string>())]);
  const byMajor = majors.map((m) => applyNameLinks(events.get(m.slug) ?? [], allLinks));
  const links = linksForGame(allLinks, game); // the grid is one game's sets
  const tallied = yearTally(byMajor, game, MAJOR_THRESHOLDS[game]).rows.flatMap((r) => (r.playerId ? [r.playerId] : []));
  const hidden = tallied.length ? await playersHidingStats(tallied).catch(() => null) : new Set<string>();
  if (!hidden) return null;
  const byName = year < FIRST_GRID_YEAR; // sets read by hand: few players have a start.gg id
  const players = gridPlayers(byMajor, game, hidden, GRID_PLAYERS, byName);
  const sets: GridSet[] = slugs.length && (players.length > 1 || playerId) ? await setsLoad : [];
  // A player's whole year (only the grid's players: they're the ones checked as fine to list).
  const who = playerId ? players.find((p) => p.playerId === playerId) : undefined;
  let record: (YearRecord & GridPlayer) | null = null;
  if (who) {
    const opps = yearRecord(who.playerId, sets, links, slugs, new Set(), byName).sets.flatMap((r) => (r.opp.playerId && !isNameGridId(r.opp.playerId) ? [r.opp.playerId] : []));
    const skip = opps.length ? await playersHidingStats([...new Set(opps)]).catch(() => null) : new Set<string>();
    if (skip) record = { ...who, ...yearRecord(who.playerId, sets, links, slugs, skip, byName) };
  }
  return {
    ...yearGrid(players, sets, links, byName),
    majors: majors.length,
    withSets: new Set(sets.map((s) => s.major_slug)).size,
    majorNames: new Map(majors.map((m) => [m.slug, m.name])),
    record,
  };
}
