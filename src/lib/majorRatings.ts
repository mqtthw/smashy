// Smashy Ratings from majors (round 1082, docs/luckystats-parity-plan.md R1, without the database change): a Glicko-2
// rating (lib/glicko2.ts) for every player in the sets Smash history saved at majors, worked out in memory and kept for
// a day. Sets are grouped into weeks; each week every player is updated once from all their sets that week, against
// their opponents' ratings at the start of it. Sets with no finish time take their major's start date (same week).
// Majors only (not locals), so most players' ratings are less sure than a full ratings site's: the page shows only
// players whose rating is settled enough (rating deviation under SETTLED_RD: about 100 Melee and 160 Ultimate players
// in November 2026) and who played in the last year.
// Also gives the biggest upsets (the winner's chance at the time) and who climbed most in the last 90 days.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { GameKey } from "./games";
import { gameSets } from "./gameSets";
import { idle, NEW_PLAYER, update, winChance, type Glicko } from "./glicko2";
import { sideId, startggCharacterKey, tagOnly } from "./majorSets";
import { MAJORS_TAG } from "./majors";
import { meleeCharacterCounts } from "./meleeMains";
import { getNameLinks } from "./playerLinks";
import { errorText, isUnreadable, orThrow, unreadable, type Unreadable } from "./savedRead";
import { allRows } from "./supabase/allRows";
import { createGuestClient } from "./supabase/guest";

const DAY = 86400_000;
const WEEK = 7 * DAY;
/** Weeks start on Mondays, counted from 3 January 2000. */
const EPOCH = Date.UTC(2000, 0, 3);
export const weekOf = (ms: number) => Math.floor((ms - EPOCH) / WEEK);
export const weekStart = (w: number) => EPOCH + w * WEEK;

/** Shown in the list only when the rating is this sure (Glicko's rating deviation) and they played this recently. */
export const SETTLED_RD = 150;
export const ACTIVE_DAYS = 365;
export const CLIMB_DAYS = 90;
/** An upset: the winner had at most this chance going in. */
export const UPSET_CHANCE = 0.3;

export type RatingSet = { a: string; b: string; aName: string; bName: string; winner: 1 | 2; at: number; major: string; majorName: string; round: string | null; ca?: string | null; cb?: string | null };
/**
 * A character against the ratings (round 1090, docs/luckystats-parity-plan.md #9 "Insights"): over sets where both
 * players' ratings were sure going in (deviation under 150) and the characters differ, the sets its player won and the
 * wins the two ratings predicted. Above: its players won more than their ratings said they would.
 */
export type CharacterVsRating = { key: string; sets: number; wins: number; expected: number };
export type PlayerRating = {
  playerId: string;
  name: string;
  rating: number;
  rd: number;
  vol: number;
  sets: number;
  wins: number;
  /** Highest rating while settled (null: never settled). */
  peak: number | null;
  /** When they last played (ms). */
  last: number;
  /** Their rating after each week they played: [week start ms, rating]. */
  history: [number, number][];
  /** Who they've played most lately (`mainsAt`), most played first. Left out when start.gg rarely had it. */
  chars?: string[];
};
/**
 * The Rating list as it stood at the end of a month (round 1693): [player id, rating, deviation, characters joined by
 * "+"], best first. Kept as short rows: there are over a hundred months a game.
 */
export type PastMonth = { month: string; rows: [string, number, number, string?][] };
export type Upset = { at: number; winnerId: string; winnerName: string; loserId: string; loserName: string; chance: number; winnerRating: number; loserRating: number; major: string; majorName: string; round: string | null };

/** A player's characters count from this far back, and a month's list needs this many players to be worth showing. */
const MAINS_DAYS = 730;
export const PAST_MIN = 10;
export const BOARD_LIST = 200;

/** Who someone mostly played up to `at`: the character most of their recorded sets had (two at least), and a second one
 *  when it's a quarter of them (three at least). `picks`: [when, character] of each set start.gg has a character for. */
export function mainsAt(picks: [number, string][] | undefined, at: number): string[] {
  const n = new Map<string, number>();
  for (const [t, key] of picks ?? []) {
    if (t > at || t <= at - MAINS_DAYS * DAY) continue;
    n.set(key, (n.get(key) ?? 0) + 1);
  }
  return mainsOf([...n]);
}

/** The same from counts: [character, sets]. */
export function mainsOf(counts: [string, number][]): string[] {
  const all = counts.reduce((sum, [, k]) => sum + k, 0);
  const by = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return by.slice(0, 2).filter(([, k], i) => (i ? k >= 3 && k >= all / 4 : k >= 2)).map(([key]) => key);
}

/** The first moment of the month after the one `ms` is in. */
const nextMonth = (ms: number) => Date.UTC(new Date(ms).getUTCFullYear(), new Date(ms).getUTCMonth() + 1, 1);
/** "2023-12": the month that ended at `end` (the first moment of the next one). */
const monthBefore = (end: number) => new Date(end - 1).toISOString().slice(0, 7);

/**
 * Every player's rating after all the sets (pure: the cached reader below feeds it). Upsets are all sets whose winner had
 * at most UPSET_CHANCE. With `until` (now), also the list as it stood at the end of every finished month up to then: only
 * weeks that were over by the month's end count, so nothing played later leaks in.
 */
export function rateSets(sets: RatingSet[], until?: number): { players: Map<string, PlayerRating>; upsets: Upset[]; characters: CharacterVsRating[]; past: PastMonth[] } {
  const byWeek = new Map<number, RatingSet[]>();
  for (const s of sets) if (s.a !== s.b) (byWeek.get(weekOf(s.at)) ?? byWeek.set(weekOf(s.at), []).get(weekOf(s.at))!).push(s);
  const players = new Map<string, PlayerRating & { week: number }>();
  const upsets: Upset[] = [];
  const chars = new Map<string, CharacterVsRating>();
  const tally = (key: string, won: boolean, chance: number) => {
    const c = chars.get(key) ?? chars.set(key, { key, sets: 0, wins: 0, expected: 0 }).get(key)!;
    c.sets++;
    c.expected += chance;
    if (won) c.wins++;
  };
  const picks = new Map<string, [number, string][]>();
  const past: PastMonth[] = [];
  const weeks = [...byWeek.keys()].sort((x, y) => x - y);
  let monthEnd = weeks.length ? nextMonth(weekStart(weeks[0])) : Infinity;
  /** Notes the list for each month that ended by `by`. */
  const noteMonths = (by: number) => {
    if (until === undefined) return;
    for (; monthEnd <= Math.min(by, until); monthEnd = nextMonth(monthEnd)) {
      const rows = ratingList(players.values(), monthEnd).slice(0, BOARD_LIST);
      if (rows.length < PAST_MIN) continue;
      past.push({
        month: monthBefore(monthEnd),
        rows: rows.map((r) => {
          const mains = mainsAt(picks.get(r.playerId), monthEnd).join("+");
          return mains ? [r.playerId, r.rating, r.rd, mains] : [r.playerId, r.rating, r.rd];
        }),
      });
    }
  };
  for (const week of weeks) {
    noteMonths(weekStart(week + 1) - 1);
    const list = byWeek.get(week)!;
    const before = new Map<string, Glicko>();
    const prior = (id: string): Glicko => {
      let g = before.get(id);
      if (!g) {
        const p = players.get(id);
        g = p ? idle(p, week - p.week - 1) : NEW_PLAYER;
        before.set(id, g);
      }
      return g;
    };
    const results = new Map<string, { opp: Glicko; score: number }[]>();
    const names = new Map<string, string>();
    for (const s of list) {
      const a = prior(s.a);
      const b = prior(s.b);
      (results.get(s.a) ?? results.set(s.a, []).get(s.a)!).push({ opp: b, score: s.winner === 1 ? 1 : 0 });
      (results.get(s.b) ?? results.set(s.b, []).get(s.b)!).push({ opp: a, score: s.winner === 2 ? 1 : 0 });
      names.set(s.a, s.aName);
      names.set(s.b, s.bName);
      if (s.ca) (picks.get(s.a) ?? picks.set(s.a, []).get(s.a)!).push([s.at, s.ca]);
      if (s.cb) (picks.get(s.b) ?? picks.set(s.b, []).get(s.b)!).push([s.at, s.cb]);
      // Only between two players whose ratings meant something going in.
      const [w, l, wId, lId, wName, lName] = s.winner === 1 ? [a, b, s.a, s.b, s.aName, s.bName] : [b, a, s.b, s.a, s.bName, s.aName];
      const chance = winChance(w, l);
      if (s.ca && s.cb && s.ca !== s.cb && a.rd < 150 && b.rd < 150) {
        const aChance = winChance(a, b);
        tally(s.ca, s.winner === 1, aChance);
        tally(s.cb, s.winner === 2, 1 - aChance);
      }
      if (chance <= UPSET_CHANCE && w.rd < 150 && l.rd < 150) upsets.push({ at: s.at, winnerId: wId, winnerName: wName, loserId: lId, loserName: lName, chance, winnerRating: Math.round(w.rating), loserRating: Math.round(l.rating), major: s.major, majorName: s.majorName, round: s.round });
    }
    for (const [id, res] of results) {
      const next = update(prior(id), res);
      const old = players.get(id);
      const settled = next.rd < SETTLED_RD;
      const rating = Math.round(next.rating);
      players.set(id, {
        playerId: id,
        name: names.get(id) ?? old?.name ?? "",
        ...next,
        sets: (old?.sets ?? 0) + res.length,
        wins: (old?.wins ?? 0) + res.filter((r) => r.score === 1).length,
        peak: settled ? Math.max(old?.peak ?? -Infinity, rating) : (old?.peak ?? null),
        last: Math.max(old?.last ?? 0, ...list.filter((s) => s.a === id || s.b === id).map((s) => s.at)),
        history: [...(old?.history ?? []), [weekStart(week), rating]],
        week,
      });
    }
  }
  noteMonths(Infinity);
  const out = new Map<string, PlayerRating>();
  const latest = until ?? Infinity;
  for (const [id, { week, ...p }] of players) {
    void week; // only needed while rating
    const chars = mainsAt(picks.get(id), latest === Infinity ? p.last : latest);
    out.set(id, chars.length ? { ...p, chars } : p);
  }
  return { players: out, past, upsets, characters: [...chars.values()].map((c) => ({ ...c, expected: Math.round(c.expected * 10) / 10 })) };
}

/** A rating as of now: unsure grows with each week away. */
export function ratingNow(p: PlayerRating, now: number): PlayerRating {
  const weeks = weekOf(now) - weekOf(p.last);
  return weeks > 0 ? { ...p, ...idle(p, weeks) } : p;
}

/** Their rating as of a time (the last week they played before it), or null. */
export function ratingAt(p: PlayerRating, at: number): number | null {
  let r: number | null = null;
  for (const [t, v] of p.history) {
    if (t > at) break;
    r = v;
  }
  return r;
}

export type RatedRow = { rank: number; playerId: string; name: string; rating: number; rd: number; sets: number; wins: number; peak: number | null; last: number; climb: number | null; chars?: string[] };

/** The ranked list now: settled, recently active players by rating; `climb`: change over CLIMB_DAYS (null: new). */
export function ratingList(players: Iterable<PlayerRating>, now: number): RatedRow[] {
  const since = now - ACTIVE_DAYS * DAY;
  const climbFrom = now - CLIMB_DAYS * DAY;
  const rows = [...players]
    .filter((p) => p.last >= since)
    .map((p) => ratingNow(p, now))
    .filter((p) => p.rd < SETTLED_RD)
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  return rows.map((p, i) => {
    const then = ratingAt(p, climbFrom);
    return { rank: i + 1, playerId: p.playerId, name: p.name, rating: Math.round(p.rating), rd: Math.round(p.rd), sets: p.sets, wins: p.wins, peak: p.peak, last: p.last, climb: then === null ? null : Math.round(p.rating) - then, ...(p.chars && { chars: p.chars }) };
  });
}

/** A rough band for a rating within its game's list: the top 1%, 5%, 15%, 40% (each at least one player), then the rest. */
export const TIERS = ["s", "a", "b", "c", "d"] as const;
export type Tier = (typeof TIERS)[number];
export function tierOf(rank: number, total: number): Tier {
  // Each band holds at least one player, so a short list still has an S.
  const upTo = (share: number) => Math.max(1, Math.round(total * share));
  return rank <= upTo(0.01) ? "s" : rank <= upTo(0.05) ? "a" : rank <= upTo(0.15) ? "b" : rank <= upTo(0.4) ? "c" : "d";
}

type Ratings = { players: PlayerRating[]; upsets: Upset[]; characters: CharacterVsRating[]; past: PastMonth[] };
const KEPT_A_DAY = { stale: 3600, revalidate: 86400, expire: 7 * 86400 };

/** Every rated player at a game's majors, and the upsets. Kept for a day and shared; a history change clears it. */
export async function majorRatings(game: GameKey): Promise<Ratings> {
  return orThrow(await keptMajorRatings(game)).ratings;
}

/** The kept part of `majorRatings`. A failed read isn't thrown in here (round 1610, as in round 1550,
 *  lib/savedRead.ts): Next.js logs an error thrown inside a kept answer as a page error even though every caller
 *  catches it (a database timeout on /discuss, through the home side column's upsets). Wrapped in `{ ratings }` so
 *  the answer can't look like the failure marker. */
async function keptMajorRatings(game: GameKey): Promise<{ ratings: Ratings } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  // Exactly one cacheLife call may run per call, so each path sets its own.
  try {
    const ratings = await readRatings(game);
    cacheLife(KEPT_A_DAY);
    return { ratings };
  } catch (e) {
    cacheLife("seconds"); // kept only briefly: the next visit asks again
    return unreadable(`Smashy Ratings unreadable: ${errorText(e)}`);
  }
}

/**
 * The players worth keeping (round 1693): sure enough to be used anywhere, on a past month's list, or with a character
 * to show. The rest, most of them, played a set or two at one major: no page uses their rating, and with every month's
 * list beside them the whole would near the 2 MB a kept answer may be.
 */
export function keptPlayers(players: Map<string, PlayerRating>, past: PastMonth[]): PlayerRating[] {
  const listed = new Set(past.flatMap((m) => m.rows.map((r) => r[0])));
  const short = (x: number, digits: number) => Number(x.toFixed(digits));
  return [...players.values()]
    .filter((p) => p.rd < SETTLED_RD || listed.has(p.playerId) || p.chars)
    .map((p) => ({ ...p, rating: short(p.rating, 2), rd: short(p.rd, 2), vol: short(p.vol, 6), history: p.rd < SETTLED_RD ? p.history : [] }));
}

async function readRatings(game: GameKey): Promise<Ratings> {
  const db = createGuestClient();
  const [links, majors, rows] = await Promise.all([getNameLinks(), allRows<{ slug: string; name: string; start_at: string }>((from, to) => db.from("majors").select("slug, name, start_at").eq("hidden", false).order("slug").range(from, to)), gameSets(game)]);
  // (major_sets links to majors through major_events, so the majors are read on their own; hidden ones are left out.)
  const bySlug = new Map(majors.map((m) => [m.slug, m]));
  // The character each player played most in the set (start.gg's game-by-game picks), as Smashy's key.
  const main = (list: string[] | null) => (list?.[0] ? startggCharacterKey(list[0]) : null);
  const sets: RatingSet[] = [];
  for (const r of rows) {
    const major = bySlug.get(r.major_slug);
    if (!major) continue;
    const a = sideId(r.p1_id, r.p1_name, links, game);
    const b = sideId(r.p2_id, r.p2_name, links, game);
    const at = Date.parse(r.completed_at ?? major.start_at);
    if (!a || !b || !(at > 0) || (r.winner !== 1 && r.winner !== 2)) continue;
    sets.push({ a, b, aName: tagOnly(r.p1_name), bName: tagOnly(r.p2_name), winner: r.winner, at, major: r.major_slug, majorName: major.name, round: r.round, ca: main(r.p1_chars), cb: main(r.p2_chars) });
  }
  const { players, upsets, characters, past } = rateSets(sets, Date.now());
  // Melee players whose sets at majors never said who they use: from their sets at every other event (round 1701).
  if (game === "melee") {
    const counts = await meleeCharacterCounts([...players.values()].filter((p) => !p.chars && p.rd < SETTLED_RD).map((p) => p.playerId));
    for (const [id, list] of counts) {
      const chars = mainsOf(list);
      const p = players.get(id);
      if (p && chars.length) players.set(id, { ...p, chars });
    }
  }
  // Kept small: the biggest upsets of the last two years.
  const recent = Date.now() - 2 * 365 * DAY;
  return { players: keptPlayers(players, past), upsets: upsets.filter((u) => u.at >= recent).sort((x, y) => x.chance - y.chance).slice(0, 200), characters, past };
}

/** A rating's path by month (the last rating each month they played), the last `months` months: [month start ms, rating]. */
export function monthlyHistory(history: [number, number][], now: number, months = 36): [number, number][] {
  const d = new Date(now);
  const from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months + 1, 1);
  const byMonth = new Map<number, number>();
  for (const [t, r] of history) {
    if (t < from) continue;
    const m = new Date(t);
    byMonth.set(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), 1), r);
  }
  return [...byMonth];
}

/** Each listed player's place at the end of each of the last RANK_MONTHS months: `null` when they weren't listed. */
export const RANK_MONTHS = 36;
export function placesByMonth(past: PastMonth[], ids: string[]): { months: string[]; places: Map<string, (number | null)[]> } {
  const recent = past.slice(-RANK_MONTHS);
  const places = new Map(ids.map((id) => [id, recent.map((): number | null => null)]));
  recent.forEach((m, i) => m.rows.forEach(([id], k) => {
    const row = places.get(id);
    if (row) row[i] = k + 1;
  }));
  return { months: recent.map((m) => m.month), places };
}

/**
 * The list (with each listed player's path by month, for their player page), the climbers and last year's upsets.
 * `places` goes with `placeMonths`; `pastMonths` are all the months the list can be looked at for, oldest first.
 */
export type RatingBoard = { list: (RatedRow & { months: [number, number][]; places: (number | null)[] })[]; placeMonths: string[]; pastMonths: string[]; climbers: RatedRow[]; upsets: Upset[]; players: number; characters: CharacterVsRating[] };

/** What the Rankings page shows, small enough to read on every visit: the list, the climbers and last year's upsets. */
export async function ratingBoard(game: GameKey): Promise<RatingBoard> {
  return orThrow(await keptRatingBoard(game)).board;
}

/** The kept part of `ratingBoard`: a failed ratings read passes the marker on instead of throwing (round 1610). */
async function keptRatingBoard(game: GameKey): Promise<{ board: RatingBoard } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const read = await keptMajorRatings(game);
  if (isUnreadable(read)) {
    cacheLife("seconds");
    return read;
  }
  cacheLife(KEPT_A_DAY);
  const { players, upsets, characters, past } = read.ratings;
  const now = Date.now();
  const list = ratingList(players, now);
  const yearAgo = now - 365 * DAY;
  const byId = new Map(players.map((p) => [p.playerId, p]));
  const shown = list.slice(0, BOARD_LIST);
  const { months, places } = placesByMonth(past, shown.map((r) => r.playerId));
  const board: RatingBoard = {
    list: shown.map((r) => ({ ...r, months: monthlyHistory(byId.get(r.playerId)?.history ?? [], now), places: places.get(r.playerId)! })),
    placeMonths: months,
    pastMonths: past.map((m) => m.month),
    climbers: list.filter((r) => r.climb !== null && r.climb > 0).sort((a, b) => b.climb! - a.climb! || a.rank - b.rank).slice(0, 30),
    upsets: upsets.filter((u) => u.at >= yearAgo).slice(0, 40),
    players: list.length,
    characters,
  };
  return { board };
}

export type PastRow = { rank: number; playerId: string; name: string; rating: number; rd: number; climb: number | null; chars?: string[] };

/** A past month's list, with each player's change over the three months before it (null: not listed then). */
export function pastList(past: PastMonth[], month: string, nameOf: (id: string) => string): PastRow[] | null {
  const at = past.findIndex((m) => m.month === month);
  if (at < 0) return null;
  const [y, m] = month.split("-").map(Number);
  const before = new Date(Date.UTC(y, m - 1 - 3, 1)).toISOString().slice(0, 7);
  const then = new Map(past.find((p) => p.month === before)?.rows.map(([id, r]) => [id, r]));
  return past[at].rows.map(([playerId, rating, rd, chars], i) => ({ rank: i + 1, playerId, name: nameOf(playerId), rating, rd, climb: then.has(playerId) ? rating - then.get(playerId)! : null, ...(chars && { chars: chars.split("+") }) }));
}

/** The Rating list as it stood at the end of `month` ("2023-12"; ask only for one of the board's `pastMonths`). */
export async function pastRatings(game: GameKey, month: string): Promise<PastRow[] | null> {
  return orThrow(await keptPast(game, month)).list;
}

async function keptPast(game: GameKey, month: string): Promise<{ list: PastRow[] | null } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const read = await keptMajorRatings(game);
  if (isUnreadable(read)) {
    cacheLife("seconds");
    return read;
  }
  cacheLife(KEPT_A_DAY);
  const names = new Map(read.ratings.players.map((p) => [p.playerId, p.name]));
  return { list: pastList(read.ratings.past, month, (id) => names.get(id) ?? id) };
}

/** Who each player in the saved sets mostly plays, by player id, for lists that aren't the ratings'. */
export async function playerMains(game: GameKey): Promise<Record<string, string[]>> {
  return orThrow(await keptMains(game)).mains;
}

async function keptMains(game: GameKey): Promise<{ mains: Record<string, string[]> } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const read = await keptMajorRatings(game);
  if (isUnreadable(read)) {
    cacheLife("seconds");
    return read;
  }
  cacheLife(KEPT_A_DAY);
  return { mains: Object.fromEntries(read.ratings.players.flatMap((p) => (p.chars ? [[p.playerId, p.chars]] : []))) };
}

/** Ratings now for these players, leaving out ones less sure than `maxRd` (the seeding helper's input). */
export function ratingsNowFor(players: PlayerRating[], ids: Set<string>, maxRd: number): Map<string, { rating: number; rd: number }> {
  const now = Date.now();
  const out = new Map<string, { rating: number; rd: number }>();
  for (const p of players) {
    if (!ids.has(p.playerId)) continue;
    const r = ratingNow(p, now);
    if (r.rd < maxRd) out.set(p.playerId, { rating: Math.round(r.rating), rd: Math.round(r.rd) });
  }
  return out;
}

export type GameUpset = Upset & { game: GameKey };

/** The biggest upsets at Melee and Ultimate majors in the last `days` days, biggest first (the home page's side column). */
export async function recentUpsets(days = 60, n = 6): Promise<GameUpset[]> {
  const games: GameKey[] = ["melee", "ultimate"];
  const boards = await Promise.all(games.map((g) => ratingBoard(g).catch(() => null)));
  const since = Date.now() - days * DAY;
  return games
    .flatMap((game, i) => (boards[i]?.upsets ?? []).filter((u) => u.at >= since).map((u) => ({ ...u, game })))
    .sort((a, b) => a.chance - b.chance)
    .slice(0, n);
}
