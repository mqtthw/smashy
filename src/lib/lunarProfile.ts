// A player's Melee stats from Lunar Melee, by Slippi connect code (round 1525, Matthew picked it after Nomad Matt
// suggested Lunar for Replay Stats). Lunar works out a profile for every connect code in its archive of public
// tournament and netplay games (GET /api/players/{code}/profile): games, wins, characters, stages, opponents and a few
// totals. Smashy shows it on a member's player page when they put their own Slippi code on their profile, and on
// Replay Stats for any code typed in, so a player sees their numbers without picking replay files.
//
// The visitor's browser asks Lunar itself (its API is open to browsers, no key), so it costs Smashy no server time and
// no database reads; the answer is kept for the page's life (askLunar), as Lunar's fair-use notes ask.
//
// Another site's data: every field is checked, and the names (what players typed into Slippi) go through Smashy's word
// filter. Pure apart from the fetch at the bottom.

import { LUNAR_API } from "@/lib/lunar";
import { askLunar, isConnectCode } from "@/lib/lunarBrowse";
import { characterKey, CHARACTERS } from "@/lib/characters";
import { meleeCharacterName } from "@/lib/lunarCombos";
import { cleanPublicText } from "@/lib/wordFilter";

/** The legal stages' names by Slippi's stage numbers; other stages aren't listed. */
const STAGES: Record<number, string> = { 2: "Fountain of Dreams", 3: "Pokémon Stadium", 8: "Yoshi's Story", 28: "Dream Land", 31: "Battlefield", 32: "Final Destination" };
const MELEE_KEYS = new Set(CHARACTERS.melee.map((c) => c.key));

/** How many characters, stages and opponents are kept. */
export const PROFILE_TOP = 3;
export const PROFILE_OPPONENTS = 5;

/** Games played, games with a winner, and wins. */
export type Record3 = { games: number; decided: number; wins: number };
export type ProfileCharacter = Record3 & { key: string; name: string };
export type ProfileStage = Record3 & { name: string };
export type ProfileOpponent = Record3 & { code: string; name: string | null };
export type LunarProfile = Record3 & {
  code: string;
  name: string | null;
  firstPlayed: string | null;
  lastPlayed: string | null;
  characters: ProfileCharacter[];
  stages: ProfileStage[];
  opponents: ProfileOpponent[];
  /** Openings it took to take a stock (null when there were no kills). */
  openingsPerKill: number | null;
  /** Share of neutral exchanges won, 0 to 1. */
  neutralWinRate: number | null;
  /** Share of L-cancels made, 0 to 1. */
  lCancelRate: number | null;
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const amount = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const date = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const name = (v: unknown): string | null => {
  // Lunar writes "null" for a player with no name.
  if (typeof v !== "string" || !v.trim() || /^(null|undefined)$/i.test(v.trim())) return null;
  return cleanPublicText(v.trim().slice(0, 40)).text || null;
};

/** Games, decided and wins from one of Lunar's rows; null when they don't add up. */
function record(r: Record<string, unknown> | null): Record3 | null {
  const games = count(r?.games);
  const decided = count(r?.decided);
  const wins = count(r?.wins);
  if (games === null || decided === null || wins === null || !games || decided > games || wins > decided) return null;
  return { games, decided, wins };
}

const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj).filter((r): r is Record<string, unknown> => !!r) : []);
const mostPlayed = <T extends Record3>(list: T[], n: number): T[] => list.sort((a, b) => b.games - a.games).slice(0, n);

/** A share between 0 and 1, or null when there's nothing to share. */
const share = (part: number | null, whole: number | null): number | null => (part !== null && whole && part <= whole ? part / whole : null);

/** GET /api/players/{code}/profile, keeping only what's shown and only what has the right shape. Null when it isn't a profile with games. */
export function parseLunarProfile(json: unknown): LunarProfile | null {
  const o = obj(json);
  const total = record(o);
  if (!o || !total || !isConnectCode(o.connectCode)) return null;

  const names = rows(o.names).sort((a, b) => (count(b.games) ?? 0) - (count(a.games) ?? 0));
  const characters = mostPlayed(
    rows(o.characters).flatMap((r) => {
      const n = typeof r.characterId === "number" ? meleeCharacterName(r.characterId) : null;
      const key = n ? characterKey(n) : null;
      const rec = record(r);
      return n && key && MELEE_KEYS.has(key) && rec ? [{ ...rec, key, name: n }] : [];
    }),
    PROFILE_TOP,
  );
  const stages = mostPlayed(
    rows(o.stages).flatMap((r) => {
      const n = typeof r.stageId === "number" ? STAGES[r.stageId] : undefined;
      const rec = record(r);
      return n && rec ? [{ ...rec, name: n }] : [];
    }),
    PROFILE_TOP,
  );
  const opponents = mostPlayed(
    rows(o.opponents).flatMap((r) => {
      const rec = record(r);
      return isConnectCode(r.connectCode) && r.connectCode !== o.connectCode && rec ? [{ ...rec, code: r.connectCode, name: name(r.name) }] : [];
    }),
    PROFILE_OPPONENTS,
  );

  const t = obj(o.totals);
  const kills = count(t?.kills);
  const openings = count(t?.openings);
  const made = count(t?.lCancelSuccess);
  const missed = count(t?.lCancelFail);
  const won = count(t?.neutralWins);
  const lost = count(t?.oppNeutralWins);
  return {
    ...total,
    code: o.connectCode,
    name: name(names[0]?.name),
    firstPlayed: date(o.firstPlayed),
    lastPlayed: date(o.lastPlayed),
    characters,
    stages,
    opponents,
    openingsPerKill: kills && openings !== null ? amount(openings / kills) : null,
    neutralWinRate: share(won, won !== null && lost !== null ? won + lost : null),
    lCancelRate: share(made, made !== null && missed !== null ? made + missed : null),
  };
}

/** A win rate as a whole percent, from games that had a winner; null when none did. */
export const winPercent = (r: Record3): number | null => (r.decided ? Math.round((r.wins / r.decided) * 100) : null);

/** The address of a connect code's profile; null when it isn't a connect code. */
export const profileUrl = (code: string): string | null => (isConnectCode(code) ? `${LUNAR_API}/api/players/${encodeURIComponent(code)}/profile` : null);

/**
 * A connect code as typed: "mang#0", " MANG＃0 " and "mang-0" (as slippi.gg writes it) all become "MANG#0". Null when
 * it can't be one.
 */
export function normalizeConnectCode(typed: string): string | null {
  const s = typed.trim().replace(/＃/g, "#").toUpperCase();
  const code = /^[^\s#-]{1,8}-\d{1,6}$/u.test(s) ? s.replace("-", "#") : s;
  return isConnectCode(code) ? code : null;
}

/** The profile for a connect code: null when Lunar has no games for it; rejects when Lunar can't be reached. */
export async function fetchLunarProfile(code: string): Promise<LunarProfile | null> {
  const url = profileUrl(code);
  if (!url) return null;
  try {
    return parseLunarProfile(await askLunar(url));
  } catch (e) {
    if (e instanceof Error && e.message === "Lunar answered 404") return null;
    throw e;
  }
}
