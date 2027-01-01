// The rules for Melee results from every offline event (round 1700, docs/luckystats-parity-plan.md R1), apart from
// fetching them (lib/meleeFill.ts) so they can be tested: which start.gg events and sets count, and one week's ratings.
import { CHARACTERS, characterKey } from "./characters";
import { idle, NEW_PLAYER, update, type Glicko } from "./glicko2";

/** start.gg's Melee game id. */
export const MELEE_ID = 1;

export type RawEvent = { id: number | string; name: string | null; startAt?: number | null; numEntrants: number | null; isOnline: boolean | null; teamRosterSize: { maxPlayers: number | null } | null };

/** An event worth rating: offline Melee singles with at least 4 entrants, not a ladder, a crew battle or a themed side event. */
export function countsForRatings(e: RawEvent): boolean {
  if (e.isOnline !== false || (e.teamRosterSize?.maxPlayers ?? 1) > 1 || (e.numEntrants ?? 0) < 4) return false;
  return !/doubles|dubs|\bteams?\b|2v2|crew|ladder|iron ?man|squad strike|low tier|all[- ]?star|random|turbo|friendlies/i.test(e.name ?? "");
}

type RawSlot = {
  entrant: { id: number | string; participants: { gamerTag?: string | null; prefix?: string | null; player: { id: number | string } | null }[] | null } | null;
  standing: { stats: { score: { value: number | null } | null } | null } | null;
};
export type RawSet = {
  id: number | string;
  winnerId: number | string | null;
  slots: RawSlot[] | null;
  games: { selections: { entrant: { id: number | string } | null; character: { name: string | null } | null }[] | null }[] | null;
};
export type MeleeSet = { set_id: number; event_id: number; p1: number; p2: number; winner: 1 | 2; s1: number | null; s2: number | null; c1: string | null; c2: string | null };
export type SeenPlayer = { player_id: number; tag: string; prefix: string | null };

const ROSTER = new Set(CHARACTERS.melee.map((c) => c.key));

/** Who an entrant used in the most games of a set, as Smashy's key (null when start.gg doesn't say). */
function mostUsed(games: RawSet["games"], entrant: string): string | null {
  const count = new Map<string, number>();
  for (const s of (games ?? []).flatMap((g) => g.selections ?? [])) {
    const key = s.character?.name && String(s.entrant?.id) === entrant ? characterKey(s.character.name) : "";
    if (ROSTER.has(key)) count.set(key, (count.get(key) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const id32 = (v: unknown) => (/^\d{1,10}$/.test(String(v)) && Number(v) < 2 ** 31 ? Number(v) : null);

/**
 * A finished set between two players as a row, with their tags. Null when it doesn't count: not finished, not one player a
 * side, a DQ (start.gg's -1), or 0-0 (a set marked done with no games).
 */
export function meleeSet(s: RawSet, eventId: number): { row: MeleeSet; players: SeenPlayer[] } | null {
  const sides = (s.slots ?? []).map((slot) => {
    const people = slot.entrant?.participants ?? [];
    const one = people.length === 1 ? people[0] : null;
    return { entrant: slot.entrant ? String(slot.entrant.id) : "", player: id32(one?.player?.id), tag: one?.gamerTag ?? "", prefix: one?.prefix || null, score: slot.standing?.stats?.score?.value ?? null };
  });
  const [a, b] = sides;
  // A set nobody has played yet has a made-up id ("preview_…").
  if (sides.length !== 2 || !/^\d{1,15}$/.test(String(s.id)) || !a.entrant || !b.entrant || !a.player || !b.player || a.player === b.player) return null;
  if ((a.score ?? 0) < 0 || (b.score ?? 0) < 0 || (a.score === 0 && b.score === 0)) return null;
  const winner = String(s.winnerId) === a.entrant ? 1 : String(s.winnerId) === b.entrant ? 2 : null;
  if (!winner) return null;
  const small = (n: number | null) => (n !== null && n < 1000 ? n : null);
  return {
    row: { set_id: Number(s.id), event_id: eventId, p1: a.player, p2: b.player, winner, s1: small(a.score), s2: small(b.score), c1: mostUsed(s.games, a.entrant), c2: mostUsed(s.games, b.entrant) },
    players: sides.filter((x) => x.tag).map((x) => ({ player_id: x.player!, tag: x.tag.slice(0, 60), prefix: x.prefix?.slice(0, 40) ?? null })),
  };
}

/** What the database gives for a week: its sets, and its players' ratings before it (see melee_week in the migration). */
export type WeekToRate = { sets: [p1: number, p2: number, winner: 1 | 2][]; players: [id: number, rating: number, rd: number, vol: number, sets: number, wins: number, peak: number | null, week: number][] };
export type Rated = [id: number, rating: number, rd: number, vol: number, sets: number, wins: number, peak: number | null];

/**
 * One week: everyone who played is updated once from all their sets that week, against their opponents' ratings at the
 * start of it, after the weeks they sat out have made them less sure. `sure`: a peak only counts under this deviation.
 */
export function rateWeek(week: number, { sets, players }: WeekToRate, sure: number): Rated[] {
  const old = new Map(players.map((p) => [p[0], p]));
  const before = new Map<number, Glicko>();
  const results = new Map<number, { opp: Glicko; score: number }[]>();
  const start = (id: number): Glicko => {
    const known = before.get(id);
    if (known) return known;
    const p = old.get(id);
    const g = p ? idle({ rating: p[1], rd: p[2], vol: p[3] }, week - p[7] - 1) : NEW_PLAYER;
    before.set(id, g);
    results.set(id, []);
    return g;
  };
  for (const [p1, p2, winner] of sets) {
    const a = start(p1);
    const b = start(p2);
    results.get(p1)!.push({ opp: b, score: winner === 1 ? 1 : 0 });
    results.get(p2)!.push({ opp: a, score: winner === 2 ? 1 : 0 });
  }
  return [...results].map(([id, list]) => {
    const next = update(before.get(id)!, list);
    const p = old.get(id);
    const peak = p?.[6] ?? null;
    return [id, next.rating, next.rd, next.vol, (p?.[4] ?? 0) + list.length, (p?.[5] ?? 0) + list.filter((r) => r.score).length, next.rd < sure ? Math.max(peak ?? -Infinity, next.rating) : peak];
  });
}
