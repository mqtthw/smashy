// Which names in a hosted bracket may leave Smashy. Pure, so it's unit-tested.

/** A bracket entry as someone sees it (from bracketPlayers): an account they can see has a handle; a walk-in or a team never has one. */
type Seen = { handle: string };

/**
 * Whether a signed-out visitor can't see this entry's name: a teen's account (it comes back without its handle), or a team
 * with a teen (it doesn't come back at all). `seen` is the entry as the host sees it, `asGuest` as a guest does.
 */
export const hiddenFromGuests = (seen: Seen, asGuest: Seen | undefined): boolean => !asGuest || (!!seen.handle && !asGuest.handle);

/**
 * The name an entry goes out with in a copy to Challonge, which is public: the name the host typed for the scene's PR,
 * else the tag visitors can see here, else "Player 4".
 */
export function copyName(place: number, seen: (Seen & { tag: string }) | undefined, asGuest: Seen | undefined, prName: string | undefined): string {
  if (prName?.trim()) return prName.trim();
  return !seen || hiddenFromGuests(seen, asGuest) ? `Player ${place}` : seen.tag;
}
