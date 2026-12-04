// Browsing Lunar Melee's replays from Smashy's replay player (round 1127, Matthew: "make lunar melee replays easy
// to browse when you go to the replay player"; lib/lunar.ts has the rest). Under the player: Lunar's tournaments
// (newest first, or searched by name) and a tournament's games, or a player found by tag or connect code and their
// games. Picking a game plays it in Smashy's player. The visitor's browser asks Lunar itself (its API is open to
// browsers, no key), so it costs Smashy nothing; each answer is kept for the page's life, searches wait for a pause
// in typing, and lists come 30 at a time, as Lunar's fair-use notes ask.
//
// Every answer is another site's data: each field is checked, and every id is checked before it goes into an address.
// Pure apart from the fetch helpers at the bottom.

import { characterKey, CHARACTERS } from "@/lib/characters";
import { LUNAR_API, isLunarReplayId, isLunarSetId } from "@/lib/lunar";

/** Rows asked for at a time. */
export const LUNAR_PAGE = 30;

/** A Lunar tournament key: a slug like `kotj-8`. */
export const isLunarTournamentKey = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,159}$/.test(s);
/** A Slippi connect code: a short tag, "#", a number (`MANG#0`). */
export const isConnectCode = (s: unknown): s is string => typeof s === "string" && /^[^\s#]{1,8}#\d{1,6}$/u.test(s);

const text = (v: unknown, max = 80): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const date = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** How many pages there are, from Lunar's `pagination` (null when it didn't count). */
const pagesOf = (v: unknown): number | null => count(obj(v)?.pages);

export type LunarTournament = { key: string; name: string; location: string | null; lastAt: string | null; games: number; series: string };

/**
 * The series a tournament is part of (round 1153): Lunar's own series key when it gives one, else the key without its
 * number at the end (`weekly-25` is `weekly`). So a weekly's 25 nights count as one when picking at random.
 */
export const seriesOf = (key: string, series?: unknown): string => {
  const own = obj(series)?.key;
  return typeof own === "string" && isLunarTournamentKey(own) ? own : key.replace(/-\d+(-\d+)?$/, "");
};

/** GET /api/tournaments: the tournaments with games, keeping only usable rows. */
export function parseLunarTournaments(json: unknown): { tournaments: LunarTournament[]; pages: number | null } {
  const o = obj(json);
  const out: LunarTournament[] = [];
  for (const t of Array.isArray(o?.tournaments) ? o.tournaments : []) {
    const r = obj(t);
    const name = text(r?.name, 120);
    const games = count(r?.games);
    if (!r || !isLunarTournamentKey(r._id) || !name || !games) continue;
    out.push({ key: r._id, name, location: text(r.location), lastAt: date(r.lastAt), games, series: seriesOf(r._id, r.series) });
  }
  return { tournaments: out, pages: pagesOf(o?.pagination) };
}

export type LunarPlayer = { code: string; name: string | null; games: number | null };

/** GET /api/players/autocomplete: an array of players. */
export function parseLunarPlayers(json: unknown): LunarPlayer[] {
  const out: LunarPlayer[] = [];
  for (const p of Array.isArray(json) ? json : []) {
    const r = obj(p);
    if (!r || !isConnectCode(r.connectCode) || out.some((q) => q.code === r.connectCode)) continue;
    out.push({ code: r.connectCode, name: text(r.displayName, 40), games: count(r.gameCount) });
  }
  return out;
}

/** One side of a game: the name shown in it (older tournament games have none), and the character, with Smashy's key when it's a Melee one. */
export type LunarSide = { name: string | null; code: string | null; character: string | null; characterName: string | null };
export type LunarGameRow = {
  replayId: string;
  setId: string | null;
  setGame: number | null;
  stage: string | null;
  startAt: string | null;
  tournament: string | null;
  source: "tournament" | "netplay" | null;
  sides: [LunarSide, LunarSide];
};

const MELEE_KEYS = new Set(CHARACTERS.melee.map((c) => c.key));
/** Slippi's names that aren't Smashy's: Popo plays Ice Climbers. */
const meleeCharacter = (name: string | null): string | null => {
  if (!name) return null;
  const key = name === "Popo" || name === "Nana" ? "ice-climbers" : characterKey(name);
  return MELEE_KEYS.has(key) ? key : null;
};

/** GET /api/replays: one-on-one games only (doubles and the rest are left out: they can't be told apart in a row). */
export function parseLunarGames(json: unknown): { games: LunarGameRow[]; pages: number | null } {
  const o = obj(json);
  const games: LunarGameRow[] = [];
  for (const g of Array.isArray(o?.replays) ? o.replays : []) {
    const r = obj(g);
    if (!r || !isLunarReplayId(r._id) || !Array.isArray(r.players)) continue;
    const sides = r.players
      .map(obj)
      .filter((p): p is Record<string, unknown> => !!p)
      .map((p): LunarSide => {
        const characterName = text(p.characterName, 40);
        return {
          name: text(p.displayName, 40) ?? text(p.tag, 40) ?? (isConnectCode(p.connectCode) ? p.connectCode : null),
          code: isConnectCode(p.connectCode) ? p.connectCode : null,
          character: meleeCharacter(characterName),
          characterName,
        };
      });
    if (sides.length !== 2) continue;
    const setGame = count(r.setGame);
    games.push({
      replayId: r._id,
      setId: isLunarSetId(r.setId) ? r.setId : null,
      setGame: setGame && setGame <= 99 ? setGame : null,
      stage: text(r.stageName, 40),
      startAt: date(r.startAt),
      tournament: text(r.tournamentName, 120),
      source: r.source === "tournament" || r.source === "netplay" ? r.source : null,
      sides: [sides[0], sides[1]],
    });
  }
  return { games, pages: pagesOf(o?.pagination) };
}

/** The address for a page of tournaments: newest first (or, `sort` "games", the ones with the most games), or matching `q`. */
export function tournamentsUrl(q: string, page: number, sort: "recent" | "games" = "recent", limit = LUNAR_PAGE): string {
  const p = new URLSearchParams({ sort, limit: String(limit), page: String(page) });
  const words = q.trim().slice(0, 60);
  if (words) p.set("q", words);
  return `${LUNAR_API}/api/tournaments?${p}`;
}

/** The address for players whose tag or connect code starts with `q`. */
export const playersUrl = (q: string): string => `${LUNAR_API}/api/players/autocomplete?${new URLSearchParams({ q: q.trim().slice(0, 30), limit: "12" })}`;

/** What a list of games is of: a tournament's, or a player's (tournament and netplay games; ranked ones are anonymised). */
export type LunarGamesOf = { tournament: string } | { player: string };

/** The address for a page of games, newest first; null when the key or code isn't one. */
export function gamesUrl(of: LunarGamesOf, page: number): string | null {
  const p = new URLSearchParams({ limit: String(LUNAR_PAGE), page: String(page) });
  if ("tournament" in of) {
    if (!isLunarTournamentKey(of.tournament)) return null;
    p.set("tournament", of.tournament);
  } else {
    if (!isConnectCode(of.player)) return null;
    p.set("p1ConnectCode", of.player);
    p.set("source", "tournament,netplay");
  }
  return `${LUNAR_API}/api/replays?${p}`;
}

// Answers kept for the page's life (Lunar's data changes at most daily); a failure isn't kept.
const kept = new Map<string, Promise<unknown>>();

/** Lunar's JSON at `url` (one of the addresses above). Rejects when Lunar can't be reached or refuses. */
export function askLunar(url: string): Promise<unknown> {
  let got = kept.get(url);
  if (!got) {
    got = fetch(url, { headers: { accept: "application/json" } }).then((r) => {
      if (!r.ok) throw new Error(`Lunar answered ${r.status}`);
      return r.json() as Promise<unknown>;
    });
    got.catch(() => kept.delete(url));
    kept.set(url, got);
  }
  return got;
}
