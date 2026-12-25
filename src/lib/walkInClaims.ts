// "That walk-in is me" (round 1655): a walk-in is a name the host typed or brought in from start.gg,
// and a member who is that person can ask for the entry. The rules are in the database
// (supabase/migrations/20270126060000_walk_in_claims.sql); this is what the event page works out
// before showing the line. No server or browser code here, so both sides and the tests can use it.

/** A walk-in someone could ask for: its entry id and the name on the list. */
export type ClaimableWalkIn = { id: string; tag: string };

/** The same name, whatever the capitals or the spaces around it (how the database compares walk-in names). */
export const sameTag = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * What the line shows one viewer.
 * - `show`: only to someone who isn't in the event themselves, and only when there are walk-ins. The
 *   people running the event see it just when it's about them (their own name came over from start.gg,
 *   or they already asked), so their page stays about running the event.
 * - `match`: a walk-in with the viewer's own tag, offered first ("Is that you?").
 * - `asked`: the walk-in they're waiting on the host for, if it's still on the list.
 */
export function claimOffer(o: { walkIns: ClaimableWalkIn[]; inEvent: boolean; runsIt: boolean; myTag: string | null; asked: string | null }): {
  show: boolean;
  match: string | null;
  asked: string | null;
} {
  const asked = o.asked && o.walkIns.some((w) => w.id === o.asked) ? o.asked : null;
  const mine = o.myTag?.trim();
  const match = mine ? (o.walkIns.find((w) => sameTag(w.tag, mine))?.id ?? null) : null;
  const show = !o.inEvent && o.walkIns.length > 0 && (!o.runsIt || !!match || !!asked);
  return { show, match, asked };
}
