// A guest's replay numbers, kept in this browser while they sign in or join (round 1636): signing in reloads the page,
// and the numbers used to be gone when they came back to save them. Only what a profile would keep (no replays, connect
// codes or opponents' names), written only when they press the sign-in link, and dropped after a day.
import { readSavedSummary, type SavedReplaySummary } from "./replayProfile";

const KEY = "smashy-replay-stats-kept";
const DAY = 24 * 60 * 60 * 1000;

export function keptText(summary: SavedReplaySummary, now: number): string {
  return JSON.stringify({ at: now, summary });
}

/** The kept numbers, or null when there are none, they're over a day old, or they don't check out. */
export function readKept(text: string | null, now: number): SavedReplaySummary | null {
  if (!text) return null;
  try {
    const kept = JSON.parse(text) as { at?: unknown; summary?: unknown };
    if (typeof kept.at !== "number" || kept.at > now || now - kept.at > DAY) return null;
    return readSavedSummary(kept.summary);
  } catch {
    return null;
  }
}

export function keepReplayStats(summary: SavedReplaySummary): void {
  try {
    localStorage.setItem(KEY, keptText(summary, Date.now()));
  } catch {} // storage off or full: they can read their replays again
}
export function keptReplayStats(): SavedReplaySummary | null {
  try {
    const kept = readKept(localStorage.getItem(KEY), Date.now());
    if (!kept) localStorage.removeItem(KEY);
    return kept;
  } catch {
    return null;
  }
}
export function forgetReplayStats(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
