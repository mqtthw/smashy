// When an open start.gg or parry.gg bracket is worth asking for again. A page left open on a bracket that is days
// away, or that its organizer never closed, used to reload every 30 seconds with nothing that could change. Shared by
// server and browser code; components/brackets/AutoRefresh.tsx compares the times with the visitor's clock.
import type { Bracket } from "./types";

const HOUR = 3600;
const BEFORE = 2 * HOUR; // from 2 hours before it starts
const AFTER = 12 * HOUR; // until 12 hours after it ends
const AFTER_NO_END = 72 * HOUR; // or 3 days after it starts, when nobody says when it ends

/** From when, and until when, to keep asking (unix seconds). Null: no limit on that side. */
export function refreshWindow(b: Pick<Bracket, "event" | "poolStartAt" | "rounds">): { from: number | null; until: number | null } {
  const sets = b.rounds.flatMap((r) => r.sets);
  const starts = [b.poolStartAt, b.event.startAt].filter((x): x is number => !!x);
  // The earliest: a later pool (Top 8) fills up while the pools before it are played.
  const start = starts.length ? Math.min(...starts) : null;
  // The latest result counts too: a bracket running past its end time is still being played.
  const lastSet = sets.reduce((last, s) => Math.max(last, s.completedAt ?? 0), 0);
  const latest = Math.max(0, ...starts, b.event.endAt ?? 0, lastSet);
  return {
    // Already being played (whatever the schedule says): from now on.
    from: start && !sets.some((s) => s.state !== "pending") ? start - BEFORE : null,
    until: latest ? latest + (b.event.endAt ? AFTER : AFTER_NO_END) : null,
  };
}

/**
 * The link names no pool and the one it opened on is finished, in an event with others: the link moves on to the next
 * phase when that starts (lib/brackets/phases.ts), so an open page has to keep asking. Not once the event is decided
 * (it has a podium), which the caller checks.
 */
export function movesOn(b: Pick<Bracket, "event" | "groupId" | "finished">, linkGroup: string | null): boolean {
  return b.finished && linkGroup !== b.groupId && b.event.groups.length > 1;
}
