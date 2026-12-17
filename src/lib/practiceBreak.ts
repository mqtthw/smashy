// Taking a break (round 1353, from the same post as lib/practiceFocus.ts: "may need a break methinks"). A break
// pauses the two things that nag: the day streak waits instead of resetting, and the daily reminder is switched off
// and put back on return. Nothing counts missed days.
import { dayKey, LIMITS, type Break, type PracticeDoc } from "./practice";

/** The break the player is on now, if any. */
export function onBreak(d: PracticeDoc): Break | null {
  const last = d.breaks[d.breaks.length - 1];
  return last && !last.to ? last : null;
}
/** Starts a break; `remind` is the reminder that's on (weekdays and time), remembered for the way back. */
export function startBreak(d: PracticeDoc, remind: { days: number[]; at: string }, now = new Date()): PracticeDoc {
  if (onBreak(d)) return d;
  return { ...d, breaks: [...d.breaks, { from: now.toISOString(), to: "", days: remind.days, at: remind.days.length ? remind.at : "" }].slice(-LIMITS.breaks) };
}
export function endBreak(d: PracticeDoc, now = new Date()): PracticeDoc {
  return onBreak(d) ? { ...d, breaks: d.breaks.map((b, i) => (i === d.breaks.length - 1 ? { ...b, to: now.toISOString() } : b)) } : d;
}
/** Every calendar day (the player's own) covered by a break, for the streak to wait through. */
export function breakDays(d: PracticeDoc, now = new Date()): Set<string> {
  const out = new Set<string>();
  for (const b of d.breaks) {
    const end = b.to ? new Date(b.to) : now;
    const start = new Date(b.from);
    for (let day = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12), i = 0; dayKey(day) <= dayKey(end) && i < 4000; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12), i++) out.add(dayKey(day));
  }
  return out;
}
