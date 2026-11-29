// The commentator page for start.gg and parry.gg brackets (round 1071, docs/luckystats-parity-plan.md #19, Lucky
// Stats' Live Commentator): which set to show, and each player's run through this bracket so far. Plain logic on a
// Bracket (lib/brackets/types.ts), shared with tests. The hosted brackets' own page is /host/[id]/commentary.
import type { Bracket, BracketSet, SetPlayer } from "./types";

const both = (s: BracketSet): s is BracketSet & { players: [SetPlayer, SetPlayer] } => !!s.players[0] && !!s.players[1];
const depth = (s: BracketSet) => Math.abs(s.round) + (s.winnersSide ? 0.5 : 0);

/** Every set of the bracket, in order. */
export const allSets = (b: Bracket): BracketSet[] => b.rounds.flatMap((r) => r.sets);

/**
 * The set to show: the one picked (by id), else the deepest set being played, else the next set with both players
 * known (the earliest round), else none.
 */
export function pickCommentarySet(b: Bracket, picked?: string | null): BracketSet | null {
  const sets = allSets(b);
  const chosen = picked ? sets.find((s) => s.id === picked && both(s)) : undefined;
  if (chosen) return chosen;
  const live = sets.filter((s) => s.state === "live" && both(s)).sort((x, y) => depth(y) - depth(x));
  if (live[0]) return live[0];
  const ready = sets.filter((s) => s.state === "pending" && both(s)).sort((x, y) => depth(x) - depth(y));
  return ready[0] ?? null;
}

/** Sets being played or ready to play (both players known), other than `current`, deepest first. */
export function otherSets(b: Bracket, current: BracketSet | null): BracketSet[] {
  return allSets(b)
    .filter((s) => s.state !== "done" && both(s) && s.id !== current?.id)
    .sort((x, y) => Number(y.state === "live") - Number(x.state === "live") || depth(y) - depth(x));
}

export type RunSet = { id: string; opponent: string; won: boolean; score: [number | null, number | null]; dq: boolean; round: string };

/** A player's finished sets in this bracket, in the order they were played: who against, won or lost, the score. */
export function runOf(b: Bracket, entrantId: string): RunSet[] {
  return allSets(b)
    .filter((s) => s.state === "done" && both(s) && s.players.some((p) => p?.entrantId === entrantId))
    .sort((x, y) => (x.completedAt ?? 0) - (y.completedAt ?? 0) || Math.abs(x.round) - Math.abs(y.round))
    .map((s) => {
      const me = s.players[0]!.entrantId === entrantId ? s.players[0]! : s.players[1]!;
      const them = me === s.players[0] ? s.players[1]! : s.players[0]!;
      return { id: s.id, opponent: them.name, won: me.won, score: [me.score, them.score], dq: me.score === -1 || them.score === -1, round: s.roundLabel };
    });
}

/** Sets won and lost in a run (DQs left out, as in the bracket's own records). */
export function runRecord(run: RunSet[]): { wins: number; losses: number } {
  const counted = run.filter((r) => !r.dq);
  return { wins: counted.filter((r) => r.won).length, losses: counted.filter((r) => !r.won).length };
}

export type PathStep = { id: string; round: string; winnersSide: boolean; opponent: SetPlayer | null; projected: boolean; state: BracketSet["state"]; won: boolean | null };

/**
 * A player's path (round 1075, Lucky Stats' Bracket Path): their sets so far, then the ones the seeds say they reach
 * (lib/brackets/projected.ts: each unplayed set goes to the better seed), winners side first, each with who they'd
 * face. `slots` is projectBracket's result for the bracket.
 */
export function pathOf(b: Bracket, entrantId: string, slots: Map<string, [SetPlayer | null, SetPlayer | null]>): PathStep[] {
  const steps: (PathStep & { order: number })[] = [];
  for (const s of allSets(b)) {
    const shown = slots.get(s.id) ?? s.players;
    const mine = shown.findIndex((p) => p?.entrantId === entrantId);
    if (mine < 0) continue;
    const opp = shown[1 - mine];
    const real = s.players[1 - mine];
    steps.push({
      id: s.id,
      round: s.roundLabel,
      winnersSide: s.winnersSide,
      opponent: opp ?? null,
      projected: !real && !!opp,
      state: s.state,
      won: s.state === "done" ? (s.players[mine]?.won ?? null) : null,
      // Winners side in round order, then losers side in round order (grand finals last).
      order: (s.winnersSide ? 0 : 1000) + Math.abs(s.round),
    });
  }
  steps.sort((x, y) => x.order - y.order);
  return steps.map((s) => ({ id: s.id, round: s.round, winnersSide: s.winnersSide, opponent: s.opponent, projected: s.projected, state: s.state, won: s.won }));
}

/** The players in a bracket, best seed first (for picking whose path to show). */
export function entrantsBySeed(b: Bracket): SetPlayer[] {
  const seen = new Map<string, SetPlayer>();
  for (const s of allSets(b)) for (const p of s.players) if (p && !seen.has(p.entrantId)) seen.set(p.entrantId, p);
  return [...seen.values()].sort((x, y) => (x.seed ?? 99999) - (y.seed ?? 99999) || x.name.localeCompare(y.name));
}
