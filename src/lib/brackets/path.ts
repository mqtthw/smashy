// One player's way through a bracket, across both sides (round 1605): Winners first, then Losers,
// then the grand final. Used by the bracket view's path row when "Find a player" lands on one player.
import type { BracketRound, BracketSet, SetPlayer } from "./types";

export type PathStep = {
  set: BracketSet;
  me: SetPlayer;
  opponent: SetPlayer | null;
  /** They lost this Winners set and play on in Losers: the set that sent them down. */
  toLosers: boolean;
};

const nameOf = (p: SetPlayer) => `${p.prefix ?? ""} ${p.name}`.toLowerCase();
const isGrand = (s: BracketSet) => /grand/i.test(s.roundLabel);

/**
 * The one player a search means: the entrant every matching name belongs to. Null when the search
 * matches nobody or more than one player ("mang" finding Mango and Mangle), so no path is shown.
 */
export function onePlayer(rounds: BracketRound[], query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const ids = new Set<string>();
  for (const r of rounds) for (const s of r.sets) for (const p of s.players) if (p && nameOf(p).includes(q)) ids.add(p.entrantId);
  return ids.size === 1 ? [...ids][0] : null;
}

/** Their sets in the order they're played: Winners rounds, then Losers rounds, then the grand final. */
export function playerPath(rounds: BracketRound[], entrantId: string): PathStep[] {
  const sets = rounds.flatMap((r) => r.sets).filter((s) => s.players.some((p) => p?.entrantId === entrantId));
  const rank = (s: BracketSet) => (isGrand(s) ? 2 : s.winnersSide ? 0 : 1);
  sets.sort((a, b) => rank(a) - rank(b) || Math.abs(a.round) - Math.abs(b.round));
  const hasLosers = rounds.some((r) => !r.winnersSide);
  return sets.map((s) => {
    const i = s.players[0]?.entrantId === entrantId ? 0 : 1;
    const me = s.players[i]!;
    return { set: s, me, opponent: s.players[1 - i], toLosers: hasLosers && s.winnersSide && !isGrand(s) && s.state === "done" && !me.won };
  });
}
