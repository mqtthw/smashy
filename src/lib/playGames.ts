// Shared (server and browser) pieces of "I want to play now" (round 398). Server reads are in playNow.ts.
import type { GameKey } from "./games";

/** Games that have a Play room (and so can be asked for, pinged or saved a code for). */
export const PLAY_GAMES = ["melee", "ultimate", "pplus", "smash64", "brawl", "smash4"] as const satisfies readonly GameKey[];
export type PlayGame = (typeof PLAY_GAMES)[number];
export const isPlayGame = (g: unknown): g is PlayGame => typeof g === "string" && (PLAY_GAMES as readonly string[]).includes(g);

/** Minutes the "Looking to play" switch can stay on for. */
export const LOOKING_MINUTES = [30, 60, 120] as const;

export type PlayRequest = {
  id: string;
  game: PlayGame;
  status: "pending" | "accepted" | "declined" | "cancelled";
  incoming: boolean; // they asked you
  other: { id: string; tag: string; handle: string; avatarUrl: string | null };
  createdAt: string;
  expiresAt: string;
  answeredAt: string | null;
};

export type PlayFriend = { id: string; tag: string; handle: string; avatarUrl: string | null; lookingGame: PlayGame | null; lookingUntil: string | null };

export type PlayPerson = { id: string; tag: string; handle: string; avatarUrl: string | null };
/** Someone who pressed "I want to play" (every member sees them, round 1668). */
export type Looker = PlayPerson & { region: string | null; game: PlayGame; until: string };

export const PLAY_SKILLS = ["any", "beginner", "intermediate", "advanced"] as const;
export type PlaySkill = (typeof PLAY_SKILLS)[number];
export const isPlaySkill = (s: unknown): s is PlaySkill => typeof s === "string" && (PLAY_SKILLS as readonly string[]).includes(s);
export const MAX_IN_A_TIME = 8;

/** Games set for a time (round 1668). `people`: everyone in, whoever set it first; codes only when you're in and it's near. */
export type PlayTime = { id: string; game: PlayGame; skill: PlaySkill; at: string; hostId: string; region: string | null; joined: boolean; people: (PlayPerson & { code: string | null })[] };
export type PlayBoard = { looking: Looker[]; times: PlayTime[] };
/** What a guest sees: counts and times, never who. */
export type PublicPlayBoard = { looking: number; times: { id: string; game: PlayGame; skill: PlaySkill; at: string; players: number }[] };

/** Times to offer first, on the reader's own clock: 8pm today and tomorrow and Saturday at 3pm, whichever are still to come. */
export function quickTimes(now: Date): Date[] {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  const soonest = now.getTime() + 30 * 60_000;
  const saturday = (6 - now.getDay() + 7) % 7;
  return [at(0, 20), at(1, 20), [at(saturday, 15), at(saturday + 7, 15)].find((d) => d.getTime() >= soonest)!]
    .filter((d) => d.getTime() >= soonest)
    .sort((a, b) => a.getTime() - b.getTime());
}

/** A date as <input type="datetime-local"> wants it, on the reader's own clock. */
export function localInputValue(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

export type MyPlaySettings = { pingGames: PlayGame[]; lookingGame: PlayGame | null; lookingUntil: string | null; codes: Partial<Record<PlayGame, string>> };

/** The phrase for the database's slow-mode refusal (its own text is English), or null for any other error. */
export const slowModeKey = (message: string) => (!/slow mode/i.test(message) ? null : /a minute/i.test(message) ? "play.err.slowMinute" as const : "play.err.slow" as const);

/** Does this chat message tag @matchmaking? (The database uses the same rule.) */
export const tagsMatchmaking = (text: string) => /(^|[^A-Za-z0-9_])@matchmaking([^A-Za-z0-9_]|$)/i.test(text);
