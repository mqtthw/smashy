// Pick'em, set by set (docs/pickem-sets-plan.md): the rules, with no database and no start.gg, so they can be tested.
// During a major, the sets of the final bracket (phases of 64 players or fewer at the end, as Smash history saves:
// `finalPhases` in lib/majorSets.ts) can be picked once both players are known and until start.gg shows the set has
// started (or been called to a setup, or has a game reported). Points by round (Matthew's choice): 1 for a set from top
// 64 to top 16, 2 in top 8, 3 in grand finals (and a reset).
import type { MessageKey } from "./i18n/core";
import type { RawPhase } from "./majorSets";

/** start.gg's set states that haven't begun: created, ready, queued. Anything else (started, called, done) locks it. */
const NOT_STARTED = new Set([1, 4, 7]);
/** start.gg's done state. */
const DONE = 3;

type RawSide = {
  entrant: { id: string | number; name: string | null; initialSeedNum: number | null; participants: { player: { id: string | number } | null }[] | null } | null;
  standing: { stats: { score: { value: number | null } | null } | null } | null;
};
export type RawBracketSet = {
  id: string | number;
  state: number | null;
  startedAt: number | null;
  winnerId: string | number | null;
  fullRoundText: string | null;
  round: number | null;
  phaseGroup: { phase: { id: string | number } | null } | null;
  slots: RawSide[] | null;
};

export type Side = { entrantId: string; tag: string; playerId: string | null; seed: number | null };
export type SetStatus = "waiting" | "open" | "locked" | "done";
export type BracketSet = {
  id: string;
  round: string;
  /** Bracket order: phase, then round (winners and losers side of a round together). */
  order: number;
  status: SetStatus;
  sides: [Side | null, Side | null];
  /** The winner's entrant id once done (none for a DQ). */
  winner: string | null;
  scores: [number | null, number | null];
  worth: 1 | 2 | 3;
};

/** A tag without its sponsor ("C9 | Mang0" → "Mang0"). */
const tagOnly = (name: string) => name.split(" | ").at(-1)!.trim();

function side(s: RawSide | undefined): Side | null {
  const e = s?.entrant;
  if (!e || e.id == null) return null;
  const people = e.participants ?? [];
  const player = people.length === 1 ? people[0]?.player?.id : null;
  return { entrantId: String(e.id), tag: tagOnly(e.name ?? "?") || "?", playerId: player != null && /^\d{1,12}$/.test(String(player)) ? String(player) : null, seed: e.initialSeedNum ?? null };
}

/** Where a set stands. A DQ (a score below 0) is done with no winner to score: it counts as done. */
export function setStatus(raw: Pick<RawBracketSet, "state" | "startedAt" | "winnerId" | "slots">): SetStatus {
  const both = (raw.slots ?? []).filter((s) => s.entrant).length === 2;
  if (raw.winnerId != null || raw.state === DONE) return "done";
  if (!both) return "waiting";
  const reported = (raw.slots ?? []).some((s) => (s.standing?.stats?.score?.value ?? 0) !== 0);
  if (raw.startedAt || reported || (raw.state != null && !NOT_STARTED.has(raw.state))) return "locked";
  return "open";
}

const GRAND = /^Grand Final/i;
const TOP8_ROUNDS = /^(Winners (Semi-Final|Final)|Losers (Quarter-Final|Semi-Final|Final))$/i;

/**
 * Each set's points: 3 in grand finals, 2 in top 8, else 1. Top 8 is a phase of 8 players or fewer, or in a bigger
 * phase the rounds start.gg names Winners Semi-Final / Final and Losers Quarter-Final / Semi-Final / Final, plus the
 * losers round just before Losers Quarter-Final (the first top 8 losers round, which start.gg calls "Losers Round n").
 */
export function setWorths(sets: Pick<RawBracketSet, "id" | "fullRoundText" | "round" | "phaseGroup">[], phases: Map<string, RawPhase>): Map<string, 1 | 2 | 3> {
  const phaseOf = (s: (typeof sets)[number]) => String(s.phaseGroup?.phase?.id ?? "");
  // The first top 8 losers round, per phase: one before Losers Quarter-Final.
  const firstLosers = new Map<string, number>();
  for (const s of sets) if (/^Losers Quarter-Final$/i.test(s.fullRoundText ?? "") && s.round != null) firstLosers.set(phaseOf(s), s.round + 1);
  const out = new Map<string, 1 | 2 | 3>();
  for (const s of sets) {
    const name = s.fullRoundText ?? "";
    const small = (phases.get(phaseOf(s))?.numSeeds ?? 99) <= 8;
    out.set(String(s.id), GRAND.test(name) ? 3 : small || TOP8_ROUNDS.test(name) || (s.round != null && s.round === firstLosers.get(phaseOf(s))) ? 2 : 1);
  }
  return out;
}

/** start.gg's sets (of the final phases) in bracket order. Sets start.gg only previews (ids not numbers) are left out. */
export function toBracketSets(raw: RawBracketSet[], phases: Map<string, RawPhase>): BracketSet[] {
  const real = raw.filter((s) => /^\d{1,12}$/.test(String(s.id)));
  const worth = setWorths(real, phases);
  return real
    .map((s) => {
      const phase = phases.get(String(s.phaseGroup?.phase?.id ?? ""));
      const round = s.round ?? 0;
      const slots = s.slots ?? [];
      const scores = [slots[0]?.standing?.stats?.score?.value ?? null, slots[1]?.standing?.stats?.score?.value ?? null] as [number | null, number | null];
      // A DQ (a score below 0) wasn't played: start.gg still names the player who goes through, but picks of it
      // score nothing either way (as Smash history leaves DQs out: toSavedSet in lib/majorSets.ts).
      const dq = scores.some((v) => v != null && v < 0);
      return {
        id: String(s.id),
        round: s.fullRoundText ?? "",
        // Grand finals last: start.gg numbers losers rounds past them.
        order: (phase?.phaseOrder ?? 0) * 1000 + (GRAND.test(s.fullRoundText ?? "") ? 900 + Math.abs(round) : Math.abs(round) * 2 + (round < 0 ? 1 : 0)),
        status: setStatus(s),
        sides: [side(slots[0]), side(slots[1])] as [Side | null, Side | null],
        winner: s.winnerId != null && !dq ? String(s.winnerId) : null,
        scores,
        worth: worth.get(String(s.id)) ?? 1,
      };
    })
    .sort((a, b) => a.order - b.order || Number(a.id) - Number(b.id));
}

/** Why `pick` can't be saved for this set now (a phrase key), or null when it can. */
export function checkSetPick(set: BracketSet | undefined, pick: unknown): MessageKey | null {
  if (!set) return "play.pickem.sets.err.notFound";
  if (set.status !== "open") return "play.pickem.sets.err.locked";
  if (typeof pick !== "string" || !set.sides.some((s) => s?.entrantId === pick)) return "play.pickem.sets.err.player";
  return null;
}

export type SetPick = { setId: string; pick: string; worth: number };
export type SetScore = { points: number; right: number; wrong: number; pending: number };

/** Points from set picks: a pick scores its worth when its set is done and the player picked won. */
export function scoreSetPicks(picks: SetPick[], sets: Map<string, BracketSet>): SetScore {
  const out: SetScore = { points: 0, right: 0, wrong: 0, pending: 0 };
  for (const p of picks) {
    const s = sets.get(p.setId);
    if (!s || s.status !== "done" || !s.winner) {
      if (!s || s.status !== "done") out.pending++;
      continue; // a DQ (done, no winner) scores nothing either way
    }
    if (s.winner === p.pick) {
      out.right++;
      out.points += p.worth;
    } else out.wrong++;
  }
  return out;
}

/** How many picked each side of a set: [first, second]. */
export function crowdSplit(set: BracketSet, picks: { setId: string; pick: string }[]): [number, number] {
  const mine = picks.filter((p) => p.setId === set.id);
  return [mine.filter((p) => p.pick === set.sides[0]?.entrantId).length, mine.filter((p) => p.pick === set.sides[1]?.entrantId).length];
}
