// One player's sets in the other brackets of the same event (round 1605): Top 8 only shows the end
// of a run, and the set that sent someone to Losers is often a bracket earlier (Wizzrobe at Blitz
// Box). Read only when a visitor asks; every bracket comes from the same cache its own page uses.
import "server-only";
import { getBracket } from "./index";
import { playerPath } from "./path";
import { scoreLine } from "./score";
import { findStartggEntrantGroups } from "./startgg";
import type { BracketSource } from "./types";

export type EventPathStep = { setId: string; roundLabel: string; opponent: string | null; state: "won" | "lost" | "open"; score: string | null; toLosers: boolean };
export type EventPathPart = { groupId: string; label: string; steps: EventPathStep[] };

/** parry.gg has no "which brackets is this player in": every other bracket is read, up to this many. */
const MAX_OTHER = 16;

export async function playerEventPath(source: BracketSource, eventId: string, currentGroupId: string, name: string): Promise<EventPathPart[]> {
  const here = await getBracket(source, eventId, currentGroupId || null);
  if (!here) return [];
  const groups = here.event.groups;
  let ids = groups.map((g) => g.id).filter((id) => id !== here.groupId);
  if (source === "startgg") {
    const theirs = new Set(await findStartggEntrantGroups(eventId, name));
    ids = ids.filter((id) => theirs.has(id));
  }
  const lower = name.toLowerCase();
  const parts = await Promise.all(
    ids.slice(0, MAX_OTHER).map(async (id): Promise<EventPathPart | null> => {
      const b = await getBracket(source, eventId, id).catch(() => null);
      if (!b) return null;
      const entrants = new Set(b.rounds.flatMap((r) => r.sets.flatMap((s) => s.players.flatMap((p) => (p && p.name.toLowerCase() === lower ? [p.entrantId] : [])))));
      if (entrants.size !== 1) return null;
      const steps = playerPath(b.rounds, [...entrants][0]).map(({ set, me, opponent, toLosers }): EventPathStep => ({
        setId: set.id,
        roundLabel: set.roundLabel,
        opponent: opponent?.name ?? null,
        state: set.state !== "done" ? "open" : me.won ? "won" : "lost",
        score: set.state === "done" && me.score !== null && opponent ? scoreLine(me.score, opponent.score) : null,
        toLosers,
      }));
      return steps.length ? { groupId: id, label: groups.find((g) => g.id === id)?.label ?? "", steps } : null;
    }),
  );
  return parts.filter((p): p is EventPathPart => !!p);
}
