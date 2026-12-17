// "Where to look next" under replay stats (round 1264, item 3 of docs/review-midlevel-melee-2026-12-09.md): for each
// number, the lesson topic and Arcade trainers that practise it; recent games against earlier ones; and a matchup
// page for each opponent character played. Links, never verdicts. Runs in the browser, on what was read there.
import { matchCharacter } from "./hashtags";
import type { MessageKey } from "./i18n/core";
import { MELEE_LESSON_TOPICS } from "./meleeLessonTopics";
import { totalsFor, type ReplayGame, type ReplayTotals } from "./slippiStats";

export type StatKey = "openingsPerKill" | "damagePerOpening" | "neutralWinRate" | "counterHitRate" | "lCancelRate";

/** Each number, the label it has above, whether higher is better, and where to practise it. */
export const STAT_PRACTICE: { stat: StatKey; label: MessageKey; higherIsBetter: boolean; percent: boolean; topic: string; trainers: string[] }[] = [
  { stat: "openingsPerKill", label: "play.replays.opk", higherIsBetter: false, percent: false, topic: "punish", trainers: ["/arcade/punish", "/arcade/kill"] },
  { stat: "damagePerOpening", label: "play.replays.dpo", higherIsBetter: true, percent: false, topic: "punish", trainers: ["/arcade/tech-chase"] },
  { stat: "neutralWinRate", label: "play.replays.neutral", higherIsBetter: true, percent: true, topic: "neutral", trainers: ["/arcade/react", "/arcade/exchange"] },
  { stat: "counterHitRate", label: "play.replays.counter", higherIsBetter: true, percent: true, topic: "shields", trainers: ["/arcade/shield", "/arcade/frames"] },
  { stat: "lCancelRate", label: "play.replays.lcancel", higherIsBetter: true, percent: true, topic: "movement", trainers: [] },
];

/** A lesson topic's title and link, and an Arcade trainer's title, from the Melee lesson topics. */
export function topicOf(key: string): { title: MessageKey; href: string } | null {
  const t = MELEE_LESSON_TOPICS.find((x) => x.key === key);
  return t ? { title: t.title, href: `/games/melee?topic=${key}#topic-${key}` } : null;
}
export function trainerTitle(href: string): MessageKey | null {
  for (const t of MELEE_LESSON_TOPICS) for (const tr of t.trainers) if (tr.href === href) return tr.title;
  return null;
}

export type Trend = { n: number; recent: ReplayTotals; before: ReplayTotals };
/** Fewest dated games on each side before recent and earlier are compared. */
export const TREND_MIN = 20;

/** The latest games (up to 100) against as many just before them. Null with fewer than 2 × TREND_MIN dated games. */
export function trend(games: ReplayGame[], me: string): Trend | null {
  const mine = games
    .filter((g) => g.startAt && g.players.some((p) => (p.code?.trim() || p.name?.trim()) === me))
    .sort((a, b) => b.startAt!.localeCompare(a.startAt!));
  const n = Math.min(100, Math.floor(mine.length / 2));
  if (n < TREND_MIN) return null;
  const recent = totalsFor(mine.slice(0, n), me);
  const before = totalsFor(mine.slice(n, 2 * n), me);
  return recent && before ? { n, recent, before } : null;
}

/** Whether a number moved: "better", "worse", or "same" within 3% either way. Null when either side has none. */
export function direction(recent: number | null, before: number | null, higherIsBetter: boolean): "better" | "worse" | "same" | null {
  if (recent === null || before === null || before === 0) return null;
  const change = (recent - before) / Math.abs(before);
  if (Math.abs(change) < 0.03) return "same";
  return change > 0 === higherIsBetter ? "better" : "worse";
}

export type MatchupLink = { key: string; name: string; games: number; href: string };

/**
 * A matchup page for each opponent character played, most played first. From the player's most played character
 * when it's known; otherwise the opponent's own page, at its matchups.
 */
export function matchupLinks(totals: ReplayTotals): { main: string | null; links: MatchupLink[] } {
  const main = totals.byCharacter[0] ? matchCharacter("melee", totals.byCharacter[0].name) : null;
  const links: MatchupLink[] = [];
  for (const row of totals.byOpponentCharacter) {
    const key = matchCharacter("melee", row.name);
    if (!key || key === main) continue;
    links.push({ key, name: row.name, games: row.games, href: main ? `/games/melee/${main}/vs/${key}` : `/games/melee/${key}#matchups` });
  }
  return { main, links };
}
