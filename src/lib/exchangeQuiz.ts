// Who won the exchange? (round 1148, docs/arcade-games-plan.md game 2): a few seconds of neutral from a real tournament
// game on Lunar Melee, stopped just before someone lands the hit that wins it. Pick who lands it; then it plays out.
// The answer is what happened in the game: the first hit of Slippi's next punish that was won from neutral (its
// "neutral-win" opening; trades and counter-attacks are left out, since neither player won those cleanly).
//
// Pure: questions from a replay already read for watching (lib/replayWatch.ts).

import type { Watch } from "@/lib/replayWatch";
import { missChoices, punishMove, type PunishMove } from "@/lib/punishQuiz";

/** Neutral shown before the stop (3 seconds), and the hit's follow-through shown after it lands (1.25 seconds). */
export const NEUTRAL = 180;
export const AFTER = 75;
/** How long before the hit the clip stops: between these many frames (a third to half a second), picked at random. */
export const STOP_MIN = 18;
export const STOP_MAX = 30;

export type ExchangeQuestion = {
  /** The stretch of the game the question plays, where it stops, and where the hit lands: frames of the whole replay. */
  from: number;
  to: number;
  stop: number;
  hitAt: number;
  /** The two players' ports, in port order, and the one who lands the hit. */
  ports: [number, number];
  winner: number;
  /** round 1364: the move that won it (a throw counts as its grab; null when the game doesn't say), and what the whole punish took. */
  move: PunishMove | "grab" | null;
  damage: number;
  /** round 1368: four moves to pick from for the second question (empty when the move isn't known). */
  moveChoices: (PunishMove | "grab")[];
};

/**
 * The questions a one-on-one game gives: each punish won from neutral, when no punish (of either player) and no lost
 * stock fall in the neutral before it, so the clip is a real exchange from both players standing. At most `most`,
 * picked at random and put in the order they happen.
 */
export function exchangeQuestions(w: Pick<Watch, "events" | "tracks" | "frames">, random: () => number = Math.random, most = 3): ExchangeQuestion[] {
  const players = w.tracks.filter((t) => !t.follower);
  if (players.length !== 2) return [];
  const ports = [players[0].port, players[1].port].sort((a, b) => a - b) as [number, number];
  const busy: [number, number][] = []; // stretches someone was being punished, and each lost stock
  for (const e of w.events) busy.push(e.kind === "punish" ? [e.start, e.end] : [e.at, e.at]);
  const all: ExchangeQuestion[] = [];
  for (const e of w.events) {
    if (e.kind !== "punish" || e.opening !== "neutral-win" || !ports.includes(e.attacker) || !ports.includes(e.victim)) continue;
    const hitAt = e.hits?.[0]?.at ?? e.start;
    const stop = hitAt - (STOP_MIN + Math.floor(random() * (STOP_MAX - STOP_MIN + 1)));
    const from = stop - NEUTRAL;
    if (from < 0) continue;
    // Nothing else happening in the neutral shown (the punish before it over, no stock lost, both players in).
    if (busy.some(([a, b]) => b >= from && a < hitAt && !(a === e.start && b === e.end))) continue;
    if (players.some((t) => !t.present[from] || !t.present[hitAt] || t.stocks[from] !== t.stocks[hitAt])) continue;
    const first = e.hits?.[0] ? punishMove(e.hits[0].move) : null;
    const move = first && /throw$/.test(first) ? "grab" : first;
    all.push({ from, to: Math.min(w.frames - 1, hitAt + AFTER), stop, hitAt, ports, winner: e.attacker, move, damage: Math.round(e.damage), moveChoices: move ? missChoices(move, [], random) : [] });
  }
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, most).sort((a, b) => a.from - b.from);
}
