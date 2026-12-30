// Every player in a bracket on Smashy has a page of their own for it (round 1686): their place and
// their sets, with "that's me" for a walk-in. One link per event leads there: each player finds
// their name. Plain logic, so both sides and the tests can use it.

/** One entry of a bracket: `id` is a member's account, a walk-in's entry or a doubles team. */
export type RunEntry = { userId: string; tag: string; handle: string; placement: number | null; guest?: boolean; members?: { handle: string | null }[] };

/** The word on these links, so Admin's "Where people come from" shows what they bring. */
export const RESULT_REF = "result";

/** The page of everyone's names: the one link a host gives out. */
export const findRunPath = (eventId: string) => `/host/${eventId}/player`;

/** One entry's page. A member's goes by their handle; a walk-in or a team has only its entry id. */
export const runPath = (eventId: string, e: { id: string; handle: string }) => `${findRunPath(eventId)}/${e.handle || e.id}`;

/** The same page, for sending to someone. */
export const shared = (path: string) => `${path}?ref=${RESULT_REF}`;

/** Which entry an address means: a member's handle, a teammate's handle, or a walk-in's or team's id. */
export function findEntry<E extends RunEntry>(entries: E[], key: string): E | null {
  const k = key.toLowerCase();
  return entries.find((e) => (e.guest ? e.userId === k : e.handle === k)) ?? entries.find((e) => e.members?.some((m) => m.handle === k)) ?? null;
}

/** Best place first, then by name; people without a place last. */
export function byPlace<E extends RunEntry>(entries: E[]): E[] {
  return [...entries].sort((a, b) => (a.placement ?? Infinity) - (b.placement ?? Infinity) || a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })) as E[];
}
