// Which of Smashy's own online brackets the home page shows (round 1615). Pure, so it's unit-tested.
import type { GameKey } from "./games";

export type OfficialNext = { id: string; name: string; game: GameKey; startsAt: string; entrants: number };

/** Sign-ups close this long after the listed start, even if the bracket never started (the database's own rule). */
export const LATE_JOIN_MS = 3 * 3600_000;
/** Whether an event still takes sign-ups. An extra bracket does until its host closes or starts it (they're often made on the day). */
export const signupsOpen = (e: { status: string; startsAt: string; extra: boolean }, now: number): boolean =>
  e.status === "open" && (e.extra || now < Date.parse(e.startsAt) + LATE_JOIN_MS);
/** The home page starts showing one this long before it begins. */
export const SHOW_FROM_MS = 21 * 24 * 3600_000;
/** A smaller count than this isn't shown on the card: "1 signed up" puts people off. The event's page always shows it. */
export const SHOW_COUNT_FROM = 4;

/** The soonest one still taking sign-ups and starting within three weeks. */
export function openOfficial(events: OfficialNext[], now: number): OfficialNext | null {
  return (
    [...events]
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
      .find((e) => {
        const start = Date.parse(e.startsAt);
        return now < start + LATE_JOIN_MS && start - now <= SHOW_FROM_MS;
      }) ?? null
  );
}

/** Nintendo asks community tournaments to show this notice and link its terms for players and viewers. */
export const NINTENDO_TERMS = {
  title: "Terms for participating in and viewing Community Tournaments using Nintendo Games",
  href: "https://en-americas-support.nintendo.com/app/answers/detail/a_id/63454",
} as const;
