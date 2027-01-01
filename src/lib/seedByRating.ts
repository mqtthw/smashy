// Seeding by rating (round 1085, docs/luckystats-parity-plan.md #13): a TO's check of their seeds against ratings from
// majors (lib/majorRatings.ts). Only entrants with a rating move, and only between the seed spots rated entrants already
// hold, best rating in the best spot; everyone without one keeps their seed. So a local's unrated players (most of them,
// since ratings come from majors) stay where the TO put them. Entrants with no seed yet come after the seeded ones, rated ones first (round 1695: before a
// major is seeded, its start.gg list is alphabetical, and "their own spots" meant nothing). Plain logic, so it can be tested.

export type SeedInput = { entrantId: string; name: string; seed: number | null; playerId: string | null };
export type SeedRating = { rating: number; rd: number };
export type SeedRow = SeedInput & { rating: SeedRating | null; suggested: number; moved: number | null };

/** The entrants in suggested order; `suggested` is their new place (1 = top seed), `moved` how far up (+) or down (-), null without a seed to move from. */
export function seedByRating(entrants: SeedInput[], ratings: Map<string, SeedRating>): SeedRow[] {
  // Current order: by seed, then entrants without one: rated before unrated, by name.
  const unrated = (e: SeedInput) => Number(!(e.playerId && ratings.has(e.playerId)));
  const now = [...entrants].sort((a, b) =>
    a.seed !== null || b.seed !== null ? (a.seed ?? Infinity) - (b.seed ?? Infinity) : unrated(a) - unrated(b) || a.name.localeCompare(b.name));
  const rated = now.map((e, i) => ({ e, i, r: e.playerId ? (ratings.get(e.playerId) ?? null) : null })).filter((x) => x.r);
  const best = [...rated].sort((a, b) => b.r!.rating - a.r!.rating || a.i - b.i);
  const out: SeedRow[] = now.map((e) => ({ ...e, rating: null, suggested: 0, moved: null }));
  // The spots rated entrants hold now, filled best rating first.
  rated.forEach((spot, k) => {
    const who = best[k];
    out[spot.i] = { ...who.e, rating: who.r, suggested: spot.i + 1, moved: who.e.seed === null ? null : who.i - spot.i };
  });
  out.forEach((row, i) => {
    if (!row.rating) row.suggested = i + 1;
  });
  return out;
}

/**
 * How strong an event is from its rated entrants (round 1091, docs/luckystats-parity-plan.md #4, like Lucky Stats'
 * average event rating): the average rating of its best TOP rated players, and of all its rated players. Null with
 * fewer than TOP rated entrants (too few to say).
 */
export const STRENGTH_TOP = 8;
export function eventStrength(rows: Pick<SeedRow, "rating">[]): { top: number; all: number; rated: number } | null {
  const r = rows.flatMap((x) => (x.rating ? [x.rating.rating] : [])).sort((a, b) => b - a);
  if (r.length < STRENGTH_TOP) return null;
  const avg = (l: number[]) => Math.round(l.reduce((s, x) => s + x, 0) / l.length);
  return { top: avg(r.slice(0, STRENGTH_TOP)), all: avg(r), rated: r.length };
}
