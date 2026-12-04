// Two Melee players' head-to-head as Lucky Stats counts it (round 1118, lib/luckyStats.ts): offline sets, locals
// included, which Smashy only has for majors. From GET /api/v1/stream/players with both players' Lucky Stats ids
// (never start.gg numbers there: that endpoint's start.gg ids are user numbers, and a player number read as a user
// number would be someone else). Another site's data: every field is checked. Pure.

export type LuckyH2h = { aWins: number; bWins: number; aElo: number | null; bElo: number | null };

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const wins = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 10_000 ? v : null);
const elo = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 5000 ? v : null);
const idOf = (v: unknown): string | null => {
  const id = obj(v)?.id;
  return typeof id === "string" || typeof id === "number" ? String(id) : null;
};

/**
 * Lucky Stats' answer for players `a` then `b` (their Lucky Stats ids), or null when it isn't a usable head-to-head.
 * The answer's players must be exactly a and b: in that order, or the other way round (then the wins are swapped).
 */
export function parseLuckyH2h(json: unknown, a: string, b: string): LuckyH2h | null {
  const root = obj(json);
  const players = root?.players;
  const m = obj(root?.matchup);
  if (!Array.isArray(players) || players.length !== 2 || !m || m.ok !== true) return null;
  const w1 = wins(m.player1Wins);
  const w2 = wins(m.player2Wins);
  if (w1 === null || w2 === null) return null;
  const [p1, p2] = players.map(idOf);
  const e1 = elo(obj(players[0])?.elo);
  const e2 = elo(obj(players[1])?.elo);
  if (p1 === a && p2 === b) return { aWins: w1, bWins: w2, aElo: e1, bElo: e2 };
  if (p1 === b && p2 === a) return { aWins: w2, bWins: w1, aElo: e2, bElo: e1 };
  return null;
}

/** Whether there's a record to show (they've played). */
export const luckyH2hPlayed = (h: LuckyH2h | null): h is LuckyH2h => !!h && h.aWins + h.bWins > 0;
