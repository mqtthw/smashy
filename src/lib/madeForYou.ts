// What the "Made for you" page picks for a member (round 1696): the next local worth going to, one trainer set to
// their character, and top players of that character. Plain logic, so it can be tested.
import type { Main } from "./characters";
import { sameCity } from "./cityMatch";
import { NEAR_KM, kmBetween, type Point } from "./distance";
import type { EventRow } from "./eventRows";
import type { GameKey } from "./games";
import type { MessageKey } from "./i18n/core";
import { LCANCEL_CHARS } from "./lcancel.data";

/** How far ahead "next" reaches while there's something in that time: nobody plans a first local for two months from now. */
const SOON_DAYS = 21;

/**
 * The next event to go to, among those with a game they play (else any game): in their city, else within a normal drive of
 * it, in the next three weeks or else later; then the closest one in those three weeks. When their city isn't on the map
 * (`at` null), the soonest. Never one that has started, or a weekly a holiday may skip.
 * `near`: in their city or a normal drive away. `km`: how far from their city, when it's another one and that's known.
 */
export function nextLocal(rows: EventRow[], me: { city: string | null; games: readonly GameKey[] }, now: number, at: Point | null = null, cityAt: (city: string | null) => Point | null = () => null): { row: EventRow; near: boolean; km: number | null } | null {
  const coming = rows
    .filter((r) => !r.holiday && !r.live && r.startAt > now)
    .sort((a, b) => a.startAt - b.startAt)
    .map((row) => {
      const home = !!me.city && sameCity(me.city, row.city);
      const spot = typeof row.lat === "number" && typeof row.lng === "number" ? { lat: row.lat, lng: row.lng } : cityAt(row.city);
      const km = !home && at && spot ? kmBetween(at, spot) : null;
      return { row, near: home || (km !== null && km <= NEAR_KM), km, home, soon: row.startAt <= now + SOON_DAYS * 86_400 };
    });
  const mine = me.games.length ? coming.filter((c) => c.row.games.some((g) => me.games.includes(g.game))) : [];
  for (const list of [mine, coming]) {
    const closest = [...list].filter((c) => c.km !== null).sort((a, b) => a.km! - b.km!);
    const pick =
      list.find((c) => c.home && c.soon) ?? list.find((c) => c.near && c.soon) ?? list.find((c) => c.near) ?? // later, but reachable
      closest.find((c) => c.soon) ?? closest[0] ?? list[0];
    if (pick) return { row: pick.row, near: pick.near, km: pick.km };
  }
  return null;
}

/** What the Going button needs to know about a row: a weekly's answer is for one date (rsvps.ts). */
export function rsvpOf(row: Pick<EventRow, "href" | "expected" | "startAt">): { kind: "tournament" | "weekly"; ref: string } {
  const id = row.href.split("/").at(-1)!;
  return row.expected ? { kind: "weekly", ref: `${id}@${row.startAt}` } : { kind: "tournament", ref: id };
}

export type Trainer = { href: string; title: MessageKey; /** It opens with their character chosen. */ own: boolean };

/** Two fighters in the DI trainer's cast, one pick on the roster. */
const ULT_AS: Record<string, string> = { "pyra-and-mythra": "pyra" };
/** On the roster but not in the DI trainer's cast (a test checks it). Named here, so the page doesn't load the trainer's data. */
const NOT_IN_DI = ["mii-brawler", "mii-gunner", "mii-swordfighter", "pokemon-trainer", "sora"];

/** One trainer: set to their character where the trainer has it, else the one to start with for their game. */
export function trainerFor(main: Pick<Main, "game" | "character"> | null, game: GameKey | null): Trainer {
  const g = main?.game ?? game;
  if (g === "melee") {
    const own = !!main && main.character in LCANCEL_CHARS;
    return { href: `/arcade/l-cancel${own ? `?as=${main!.character}` : ""}`, title: "history.arcade.lc.title", own };
  }
  if (g === "ultimate") {
    const own = !!main && !NOT_IN_DI.includes(main.character);
    return { href: `/arcade/di?game=ultimate${own ? `&as=${ULT_AS[main!.character] ?? main!.character}` : ""}`, title: "history.arcade.di.title", own };
  }
  if (g === "pplus") return { href: "/arcade/kill", title: "history.arcade.fq.kill.title", own: false };
  return { href: "/arcade/react", title: "history.arcade.react.title", own: false }; // reactions count in every game
}

/** The best players of a character; when fewer than two are listed, of the whole game (`own` false). */
export function playersFor<R extends { playerId: string; chars?: string[] }>(list: R[], character: string | null, hidden: ReadonlySet<string>, n = 3): { rows: R[]; own: boolean } {
  const shown = list.filter((r) => !hidden.has(r.playerId));
  const own = character ? shown.filter((r) => r.chars?.includes(character)) : [];
  return own.length >= 2 ? { rows: own.slice(0, n), own: true } : { rows: shown.slice(0, n), own: false };
}

/** How long a new member's Feed points to the page. */
export const NEW_FOR_DAYS = 14;
export const isNewMember = (createdAt: string | null | undefined, now: number) => !!createdAt && now - Date.parse(createdAt) < NEW_FOR_DAYS * 86_400_000;
