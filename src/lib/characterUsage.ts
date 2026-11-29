// Characters at majors (round 1066, docs/luckystats-parity-plan.md #11 "Characters" and #9 "Insights"): from the sets
// Smash history saved (major_sets: majors' main singles brackets, top 64 on), how often each character was played, how
// many players used them and how often they won the set. A set counts for the character each player played most in it
// (start.gg's game-by-game picks), or, where a set has none, the one they played most in that bracket. Mirror matches
// count as played but not in the win rate. Facts from start.gg; no rating of characters.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { characterName } from "./characters";
import type { GameKey } from "./games";
import { MAJORS_TAG } from "./majors";
import { startggCharacterKey } from "./majorSets";
import { createGuestClient } from "./supabase/guest";

export type UsageSet = { p1: string | null; p2: string | null; c1: string | null; c2: string | null; winner: 1 | 2; year: number };
export type CharacterUsage = { key: string; name: string; sets: number; share: number; players: number; wins: number; decided: number; winRate: number | null; recentShare: number | null };

/**
 * Each character's numbers from `sets` (characters as Smashy keys). `share`: of all character appearances (two a set);
 * `winRate`: sets won of sets against a different character (null under MIN_DECIDED); `recentShare`: the share in the
 * last two years of the sets, to show who is rising or falling.
 */
export const MIN_DECIDED = 20;
export function usageByCharacter(game: GameKey, sets: UsageSet[]): CharacterUsage[] {
  const latest = Math.max(0, ...sets.map((s) => s.year));
  const recentFrom = latest - 1;
  const by = new Map<string, { sets: number; players: Set<string>; wins: number; decided: number; recent: number }>();
  let appearances = 0;
  let recentAppearances = 0;
  const add = (key: string | null, player: string | null, won: boolean, mirror: boolean, recent: boolean) => {
    if (!key) return;
    const e = by.get(key) ?? { sets: 0, players: new Set<string>(), wins: 0, decided: 0, recent: 0 };
    e.sets++;
    if (player) e.players.add(player);
    if (!mirror) {
      e.decided++;
      if (won) e.wins++;
    }
    if (recent) e.recent++;
    by.set(key, e);
    appearances++;
    if (recent) recentAppearances++;
  };
  for (const s of sets) {
    const mirror = !!s.c1 && s.c1 === s.c2;
    const recent = s.year >= recentFrom;
    add(s.c1, s.p1, s.winner === 1, mirror, recent);
    add(s.c2, s.p2, s.winner === 2, mirror, recent);
  }
  return [...by]
    .flatMap(([key, e]) => {
      const name = characterName(game, key);
      if (!name) return [];
      return [{
        key,
        name,
        sets: e.sets,
        share: appearances ? e.sets / appearances : 0,
        players: e.players.size,
        wins: e.wins,
        decided: e.decided,
        winRate: e.decided >= MIN_DECIDED ? e.wins / e.decided : null,
        recentShare: recentAppearances ? e.recent / recentAppearances : null,
      }];
    })
    .sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));
}

type SetRow = { p1_id: string | null; p2_id: string | null; p1_chars: string[]; p2_chars: string[]; winner: number; completed_at: string | null; major_slug: string; event_id: string };

/** A game's sets with characters, kept for a day (shared by every server; a history change clears it). */
export async function majorCharacterSets(game: GameKey): Promise<{ sets: UsageSet[]; total: number; from: number | null; to: number | null }> {
  "use cache: remote";
  cacheLife({ stale: 3600, revalidate: 86400, expire: 7 * 86400 });
  cacheTag(MAJORS_TAG);
  const db = createGuestClient();
  const rows: SetRow[] = [];
  // A thousand at a time (the database's most per request), each page after the last set id seen.
  let after = "";
  for (let page = 0; page < 60; page++) {
    const { data, error } = await db.from("major_sets").select("set_id, p1_id, p2_id, p1_chars, p2_chars, winner, completed_at, major_slug, event_id").eq("game", game).gt("set_id", after).order("set_id").limit(1000);
    if (error) throw error;
    const got = (data ?? []) as (SetRow & { set_id: string })[];
    rows.push(...got);
    if (got.length < 1000) break;
    after = got[got.length - 1].set_id;
  }
  // Each bracket's characters per player, for sets start.gg has no picks for.
  const { data: brackets, error } = await db.from("major_set_progress").select("major_slug, event_id, characters").not("done_at", "is", null).limit(5000);
  if (error) throw error;
  const inBracket = new Map((brackets ?? []).map((b) => [`${b.major_slug}|${b.event_id}`, (b.characters ?? {}) as Record<string, string[]>]));
  const main = (chars: string[], player: string | null, bracket: Record<string, string[]> | undefined) => {
    const name = chars[0] ?? (player ? bracket?.[player]?.[0] : undefined);
    return name ? startggCharacterKey(name) : null;
  };
  const sets: UsageSet[] = [];
  let lo: number | null = null;
  let hi: number | null = null;
  for (const r of rows) {
    const bracket = inBracket.get(`${r.major_slug}|${r.event_id}`);
    const c1 = main(r.p1_chars ?? [], r.p1_id, bracket);
    const c2 = main(r.p2_chars ?? [], r.p2_id, bracket);
    if (!c1 || !c2 || !r.completed_at) continue;
    const year = Number(r.completed_at.slice(0, 4));
    lo = lo === null ? year : Math.min(lo, year);
    hi = hi === null ? year : Math.max(hi, year);
    sets.push({ p1: r.p1_id, p2: r.p2_id, c1, c2, winner: r.winner === 2 ? 2 : 1, year });
  }
  return { sets, total: rows.length, from: lo, to: hi };
}
