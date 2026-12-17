// The practice tool (docs/practice-tool-plan.md, Matthew 2026-12-09): free-form goals with a short cue to keep in
// mind, routines of timed blocks, and a log of sessions. This file is the plain logic: the shapes, cleaning what
// comes from storage (the account or this device), the log's numbers, and the starting points offered to players
// who don't know where to begin. Nothing here judges a player.
import type { MessageKey } from "./i18n/core";
import { CHARACTERS } from "./characters";
import { cleanBoard, EMPTY_BOARD, type Board } from "./practiceBoard";
import { cleanTree, type Tree } from "./practiceTree";

export const LIMITS = { breaks: 20, focusLog: 40, goals: 12, routines: 12, blocks: 20, text: 140, cue: 80, name: 60, note: 280, scratch: 2000, sessionNote: 1000, sessions: 400, minutes: 120 } as const;

export type Goal = {
  id: string;
  /** What the player wants to get better at, in their own words. */
  text: string;
  /** One short line to keep in mind between games, shown big on the glance view. */
  cue: string;
  /** Somewhere to work on it: a Smashy page or a web address. */
  link: string;
  done: boolean;
  created: string;
};
export type Block = {
  id: string;
  title: string;
  /** Minutes for this block; 0 runs as a stopwatch. */
  minutes: number;
  note: string;
  link: string;
  /** Count hits and misses during this block. */
  count: boolean;
};
export type Routine = { id: string; name: string; blocks: Block[] };
/** `week`: a routine id (or "") for each weekday, Sunday first: the player's own regimen. */
/** `board`: the chalkboard (lib/practiceBoard.ts): drawings, notes, pinned goals and stages. */
/** `focus`: the one goal being worked on now (lib/practiceFocus.ts): since when, and when the player last chose to keep it. */
export type Focus = { goal: string; since: string; checked: string };
/** `focusLog`: focuses the player finished or set aside, oldest first: what the log shows as "adding up". */
export type PastFocus = { text: string; from: string; to: string; done: boolean };
/** `breaks`: times the player stepped away (lib/practiceBreak.ts), oldest first; `to` is "" while on one. `days` and `at`: the reminder that was on, to put back. */
export type Break = { from: string; to: string; days: number[]; at: string };
export type PracticeDoc = { goals: Goal[]; routines: Routine[]; scratch: string; week: string[]; board: Board; focus: Focus | null; focusLog: PastFocus[]; breaks: Break[]; tree: Tree };
/** `games`: the session's games (wins as hits, losses as misses), kept apart from drills. */
/** `vs`: for games, the opponent's Melee character (a slug from CHARACTERS.melee). */
export type SessionBlock = { title: string; minutes: number; hits: number; misses: number; games?: true; vs?: string };
/** The Melee character for a slug, or null if it isn't one. */
export const meleeName = (key: string | undefined): string | null => (key ? CHARACTERS.melee.find((c) => c.key === key)?.name ?? null : null);
export type PracticeSession = { id: string; startedAt: string; minutes: number; routine: string | null; blocks: SessionBlock[]; note: string };

export const EMPTY_DOC: PracticeDoc = { goals: [], routines: [], scratch: "", week: ["", "", "", "", "", "", ""], board: EMPTY_BOARD, focus: null, focusLog: [], breaks: [], tree: [] };

export const newId = (): string => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).slice(0, 36);

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const num = (v: unknown, min: number, max: number, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 10) / 10)) : fallback);
const id = (v: unknown): string => (typeof v === "string" && /^[A-Za-z0-9-]{4,36}$/.test(v) ? v : newId());
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** A link is a Smashy page ("/arcade/react") or an http(s) address; anything else is dropped. */
export function cleanLink(v: unknown): string {
  const s = str(v, 300);
  if (!s) return "";
  if (s.startsWith("/")) return s.startsWith("//") || s.startsWith("/\\") ? "" : s;
  try {
    const u = new URL(/^[a-z]+:/i.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}
export const isOwnPage = (link: string): boolean => link.startsWith("/");

export function cleanGoal(v: unknown): Goal | null {
  const o = obj(v);
  const text = str(o.text, LIMITS.text);
  if (!text) return null;
  return { id: id(o.id), text, cue: str(o.cue, LIMITS.cue), link: cleanLink(o.link), done: o.done === true, created: typeof o.created === "string" && !Number.isNaN(Date.parse(o.created)) ? o.created : new Date().toISOString() };
}
export function cleanBlock(v: unknown): Block | null {
  const o = obj(v);
  const title = str(o.title, LIMITS.name);
  if (!title) return null;
  return { id: id(o.id), title, minutes: num(o.minutes, 0, LIMITS.minutes), note: str(o.note, LIMITS.note), link: cleanLink(o.link), count: o.count === true };
}
export function cleanRoutine(v: unknown): Routine | null {
  const o = obj(v);
  const name = str(o.name, LIMITS.name);
  const blocks = arr(o.blocks).map(cleanBlock).filter((b): b is Block => b !== null).slice(0, LIMITS.blocks);
  if (!name || !blocks.length) return null;
  return { id: id(o.id), name, blocks };
}
const when = (v: unknown): string => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");
/** The focus, if its goal is still there and not done. */
function cleanFocus(v: unknown, goals: Goal[]): Focus | null {
  const o = obj(v);
  const since = when(o.since);
  if (!since || !goals.some((g) => g.id === o.goal && !g.done)) return null;
  return { goal: o.goal as string, since, checked: when(o.checked) || since };
}
/** Only the last break can still be open. */
function cleanBreaks(v: unknown): Break[] {
  const list = arr(v).flatMap((x) => {
    const o = obj(x);
    const from = when(o.from);
    if (!from) return [];
    const days = [...new Set(arr(o.days).filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort();
    return [{ from, to: when(o.to), days, at: typeof o.at === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.at) ? o.at : "" }];
  }).slice(-LIMITS.breaks);
  return list.filter((b, i) => b.to || i === list.length - 1);
}
function cleanPastFocus(v: unknown): PastFocus | null {
  const o = obj(v);
  const [text, from, to] = [str(o.text, LIMITS.text), when(o.from), when(o.to)];
  return text && from && to ? { text, from, to, done: o.done === true } : null;
}
/** Whatever was stored, as a plan the app can show: unknown parts dropped, everything within its limits. */
export function cleanDoc(v: unknown): PracticeDoc {
  const o = obj(v);
  const unique = <T extends { id: string }>(xs: T[]): T[] => [...new Map(xs.map((x) => [x.id, x])).values()];
  const routines = unique(arr(o.routines).map(cleanRoutine).filter((r): r is Routine => r !== null)).slice(0, LIMITS.routines);
  const ids = new Set(routines.map((r) => r.id));
  const week = arr(o.week);
  const goals = unique(arr(o.goals).map(cleanGoal).filter((g): g is Goal => g !== null)).slice(0, LIMITS.goals);
  return {
    goals,
    routines,
    scratch: typeof o.scratch === "string" ? o.scratch.slice(0, LIMITS.scratch) : "",
    // A day whose routine was deleted goes back to free.
    week: Array.from({ length: 7 }, (_, d) => (typeof week[d] === "string" && ids.has(week[d] as string) ? (week[d] as string) : "")),
    board: cleanBoard(o.board, new Set(goals.map((g) => g.id))),
    focus: cleanFocus(o.focus, goals),
    focusLog: arr(o.focusLog).map(cleanPastFocus).filter((x): x is PastFocus => x !== null).slice(-LIMITS.focusLog),
    breaks: cleanBreaks(o.breaks),
    tree: cleanTree(o.tree, ids),
  };
}
export const docIsEmpty = (d: PracticeDoc): boolean => !d.goals.length && !d.routines.length && !d.scratch.trim() && !d.board.items.length && !d.board.strokes.length && !d.tree.length;

/** The routine planned for a day (this browser's weekday), if any. */
export function plannedFor(d: PracticeDoc, day = new Date()): Routine | null {
  const id = d.week[day.getDay()];
  return id ? (d.routines.find((r) => r.id === id) ?? null) : null;
}

export function cleanSession(v: unknown): PracticeSession | null {
  const o = obj(v);
  const startedAt = typeof o.startedAt === "string" ? o.startedAt : typeof o.started_at === "string" ? o.started_at : "";
  if (Number.isNaN(Date.parse(startedAt))) return null;
  return {
    id: id(o.id),
    startedAt: new Date(startedAt).toISOString(),
    minutes: Math.round(num(o.minutes, 0, 720)),
    routine: str(o.routine, 80) || null,
    blocks: arr(o.blocks).slice(0, LIMITS.blocks).map((b) => {
      const x = obj(b);
      const block: SessionBlock = { title: str(x.title, LIMITS.name), minutes: num(x.minutes, 0, 720), hits: Math.round(num(x.hits, 0, 99999)), misses: Math.round(num(x.misses, 0, 99999)) };
      if (x.games === true) block.games = true;
      if (block.games && typeof x.vs === "string" && meleeName(x.vs)) block.vs = x.vs;
      return block;
    }).filter((b) => b.title),
    note: str(o.note, LIMITS.sessionNote),
  };
}

/** What the daily reminder says: the first unfinished goal's cue, else its text. */
export function reminderLine(d: PracticeDoc): string {
  const g = d.goals.find((x) => !x.done);
  return g ? (g.cue || g.text).slice(0, 120) : "";
}

// ---- The log's numbers. Days are the player's own calendar days (the date in their time zone). ----

/** "2026-12-09" for a moment, in the time zone this runs in (the player's browser). */
export function dayKey(at: Date | string): string {
  const d = typeof at === "string" ? new Date(at) : at;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

/** Minutes practised on each day. */
export function minutesByDay(sessions: PracticeSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(dayKey(s.startedAt), (m.get(dayKey(s.startedAt)) ?? 0) + s.minutes);
  return m;
}

/**
 * Days in a row with practice logged, counting back from today. A streak that ended yesterday still counts until
 * today is over (the player hasn't practised *yet*). `best` is the longest run ever.
 */
export function streak(sessions: PracticeSession[], today = new Date(), frozen: ReadonlySet<string> = new Set()): { current: number; best: number; today: boolean } {
  const days = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const practisedToday = days.has(dayKey(today));
  // A day on a break (`frozen`) neither counts nor ends the run: the streak waits.
  const run = (from: Date, step: 1 | -1): number => {
    let n = 0;
    for (let d = from, i = 0; i < 4000; d = addDays(d, step), i++) {
      const k = dayKey(d);
      if (days.has(k)) n++;
      else if (!frozen.has(k)) break;
    }
    return n;
  };
  const current = run(practisedToday ? today : addDays(today, -1), -1);
  let best = 0;
  for (const k of days) {
    const [y, mo, da] = k.split("-").map(Number);
    const start = new Date(y, mo - 1, da, 12);
    if (days.has(dayKey(addDays(start, -1)))) continue; // only count runs from their first day
    best = Math.max(best, run(start, 1));
  }
  return { current, best: Math.max(best, current), today: practisedToday };
}

/** Minutes and sessions in the last 7 days (today and the 6 before). */
export function lastSevenDays(sessions: PracticeSession[], today = new Date()): { minutes: number; sessions: number; days: number } {
  const keys = new Set(Array.from({ length: 7 }, (_, i) => dayKey(addDays(today, -i))));
  const these = sessions.filter((s) => keys.has(dayKey(s.startedAt)));
  return { minutes: these.reduce((a, s) => a + s.minutes, 0), sessions: these.length, days: new Set(these.map((s) => dayKey(s.startedAt))).size };
}

/** The last `weeks` weeks as columns of 7 days (Monday first), oldest first, each day with its minutes. */
export function calendar(sessions: PracticeSession[], weeks = 12, today = new Date()): { key: string; minutes: number; future: boolean }[][] {
  const byDay = minutesByDay(sessions);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const todayKey = dayKey(today);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(monday, (w - weeks + 1) * 7 + d);
      const key = dayKey(day);
      return { key, minutes: byDay.get(key) ?? 0, future: key > todayKey };
    }),
  );
}

/** Hits over hits + misses for one block title across sessions, oldest first: how a counted drill is going. */
export function drillHistory(sessions: PracticeSession[], title: string): { at: string; hits: number; misses: number }[] {
  const t = title.trim().toLowerCase();
  return sessions
    .flatMap((s) => s.blocks.filter((b) => b.title.trim().toLowerCase() === t && b.hits + b.misses > 0).map((b) => ({ at: s.startedAt, hits: b.hits, misses: b.misses })))
    .sort((a, b) => a.at.localeCompare(b.at));
}

// ---- Sharing a routine by link ----
// A routine travels in the link itself (after #, so it never reaches the server): a coach or friend sends it, and
// whoever opens it can add their own copy. Short keys keep links short.

const toB64 = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (s: string): string => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
/** The part after "#r=" in a share link. */
export function encodeRoutine(r: Routine): string {
  return toB64(JSON.stringify({ n: r.name, b: r.blocks.map((b) => [b.title, b.minutes, b.count ? 1 : 0, b.note, b.link]) }));
}
/** A shared routine, cleaned like any other (new ids), or null for a broken link. */
export function decodeRoutine(code: string): Routine | null {
  try {
    const o = JSON.parse(fromB64(code.slice(0, 12000))) as { n?: unknown; b?: unknown };
    const blocks = (Array.isArray(o.b) ? o.b : []).map((x) => (Array.isArray(x) ? { title: x[0], minutes: x[1], count: x[2] === 1, note: x[3], link: x[4] } : null));
    return cleanRoutine({ id: newId(), name: o.n, blocks: blocks.filter(Boolean).map((b) => ({ ...b, id: newId() })) });
  } catch {
    return null;
  }
}

/** A drill's hit rate in each of its last `n` sessions, oldest first: for the trend line. */
export function drillTrend(sessions: PracticeSession[], title: string, n = 10): number[] {
  return drillHistory(sessions, title).slice(-n).map((r) => r.hits / (r.hits + r.misses));
}

/** Every counted drill in the log, with its total and its latest session, most practised first. */
export function drills(sessions: PracticeSession[]): { title: string; reps: number; rate: number; recentRate: number; sessions: number }[] {
  const by = new Map<string, { title: string; hits: number; misses: number; runs: { at: string; hits: number; misses: number }[] }>();
  for (const s of sessions)
    for (const b of s.blocks) {
      if (b.hits + b.misses === 0 || b.games) continue;
      const k = b.title.trim().toLowerCase();
      const e = by.get(k) ?? { title: b.title, hits: 0, misses: 0, runs: [] };
      e.hits += b.hits;
      e.misses += b.misses;
      e.runs.push({ at: s.startedAt, hits: b.hits, misses: b.misses });
      by.set(k, e);
    }
  return [...by.values()]
    .map((e) => {
      const latest = e.runs.sort((a, b) => b.at.localeCompare(a.at))[0];
      return { title: e.title, reps: e.hits + e.misses, rate: e.hits / (e.hits + e.misses), recentRate: latest.hits / (latest.hits + latest.misses), sessions: e.runs.length };
    })
    .sort((a, b) => b.reps - a.reps);
}

// ---- Reminders ----

/** Wins and losses against each opponent character, from games counted in the timer; most played first. */
export function matchups(sessions: PracticeSession[]): { vs: string; wins: number; losses: number }[] {
  const by = new Map<string, { vs: string; wins: number; losses: number }>();
  for (const s of sessions) for (const b of s.blocks) {
    if (!b.games || !b.vs) continue;
    const e = by.get(b.vs) ?? { vs: b.vs, wins: 0, losses: 0 };
    e.wins += b.hits;
    e.losses += b.misses;
    by.set(b.vs, e);
  }
  return [...by.values()].sort((a, b) => b.wins + b.losses - (a.wins + a.losses) || a.vs.localeCompare(b.vs));
}

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const; // Sunday first, as the database counts them
export const daysToMask = (days: number[]): number => days.reduce((m, d) => m | (1 << d), 0);
export const maskToDays = (mask: number): number[] => WEEKDAYS.filter((d) => (mask & (1 << d)) !== 0);

// ---- Starting points, for players who don't know where to look. ----
// Built only from things with a named source: Smashy's lesson topics and Arcade trainers, and the events of
// Training Mode – Community Edition (named as its README and v1.4 release notes name them). Minutes are starting
// points; everything is editable once added.

export const TRAINING_MODE_URL = "https://github.com/AlexanderHarrison/TrainingMode-CommunityEdition/releases/latest";
const topic = (key: string) => `/games/melee?topic=${key}#topic-${key}`;

export type StarterBlock = { title: MessageKey; minutes: number; note?: MessageKey; link?: string; count?: boolean };
export type Starter = { key: string; name: MessageKey; about: MessageKey; blocks: StarterBlock[] };

export const STARTERS: Starter[] = [
  {
    // New players first: only Melee's own Training mode and games, no mods to install.
    key: "firstweeks",
    name: "practice.st.firstweeks.name",
    about: "practice.st.firstweeks.about",
    blocks: [
      { title: "practice.st.b.basics", minutes: 5, note: "practice.st.n.basics" },
      { title: "practice.st.b.lcancel", minutes: 5, note: "practice.st.n.lcancelPlain", count: true },
      { title: "practice.st.b.recover", minutes: 5, note: "practice.st.n.recover" },
      { title: "practice.st.b.games", minutes: 0, note: "practice.st.n.games", link: "/play" },
    ],
  },
  {
    key: "warmup",
    name: "practice.st.warmup.name",
    about: "practice.st.warmup.about",
    blocks: [
      { title: "practice.st.b.movement", minutes: 3, note: "practice.st.n.movement", link: TRAINING_MODE_URL },
      { title: "practice.st.b.lcancel", minutes: 3, note: "practice.st.n.lcancel", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.ledgedash", minutes: 4, note: "practice.st.n.ledgedash", link: TRAINING_MODE_URL, count: true },
    ],
  },
  {
    key: "tech",
    name: "practice.st.tech.name",
    about: "practice.st.tech.about",
    blocks: [
      { title: "practice.st.b.lcancel", minutes: 5, note: "practice.st.n.lcancel", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.wavedash", minutes: 5, note: "practice.st.n.wavedash", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.ledgedash", minutes: 5, note: "practice.st.n.ledgedash", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.powershield", minutes: 5, note: "practice.st.n.powershield", link: TRAINING_MODE_URL, count: true },
    ],
  },
  {
    key: "reads",
    name: "practice.st.reads.name",
    about: "practice.st.reads.about",
    blocks: [
      { title: "history.arcade.react.title", minutes: 5, link: "/arcade/react" },
      { title: "history.arcade.exchange.title", minutes: 5, link: "/arcade/exchange" },
      { title: "history.arcade.punish.title", minutes: 5, link: "/arcade/punish" },
      { title: "history.arcade.tech.title", minutes: 5, link: "/arcade/tech-chase" },
    ],
  },
  {
    key: "defense",
    name: "practice.st.defense.name",
    about: "practice.st.defense.about",
    blocks: [
      { title: "history.arcade.di.title", minutes: 5, link: "/arcade/di" },
      { title: "practice.st.b.ledgeOptions", minutes: 5, note: "practice.st.n.ledge", link: topic("ledge") },
      { title: "practice.st.b.techchaseTm", minutes: 5, note: "practice.st.n.techchase", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.edgeguardTm", minutes: 5, note: "practice.st.n.edgeguard", link: TRAINING_MODE_URL },
    ],
  },
  {
    key: "review",
    name: "practice.st.review.name",
    about: "practice.st.review.about",
    blocks: [
      { title: "practice.st.b.watch", minutes: 10, note: "practice.st.n.watch", link: "/replays" },
      { title: "practice.st.b.stocks", minutes: 15, note: "practice.st.n.stocks" },
      { title: "practice.st.b.pickOne", minutes: 5, note: "practice.st.n.pickOne" },
    ],
  },
  {
    key: "matchup",
    name: "practice.st.matchup.name",
    about: "practice.st.matchup.about",
    blocks: [
      { title: "practice.st.b.muWatch", minutes: 10, note: "practice.st.n.muWatch", link: "/games/melee#matchups" },
      { title: "practice.st.b.muLab", minutes: 10, note: "practice.st.n.muLab", link: TRAINING_MODE_URL },
      { title: "practice.st.b.muPlay", minutes: 0, note: "practice.st.n.muPlay", link: "/play" },
    ],
  },
  {
    key: "pretourney",
    name: "practice.st.pretourney.name",
    about: "practice.st.pretourney.about",
    blocks: [
      { title: "practice.st.b.movement", minutes: 5, note: "practice.st.n.movement" },
      { title: "practice.st.b.cues", minutes: 2, note: "practice.st.n.cues" },
      { title: "practice.st.b.friendlies", minutes: 0, note: "practice.st.n.friendlies", link: "/play" },
    ],
  },
];

export type GoalIdea = { key: string; group: MessageKey; text: MessageKey; cue: MessageKey; link: string };

/** Goal ideas by area. Wording is a starting point; players change it to fit them. */
export const GOAL_IDEAS: GoalIdea[] = [
  { key: "lcancel", group: "practice.gi.g.tech", text: "practice.gi.lcancel", cue: "practice.gi.lcancelCue", link: TRAINING_MODE_URL },
  { key: "ledgedash", group: "practice.gi.g.tech", text: "practice.gi.ledgedash", cue: "practice.gi.ledgedashCue", link: TRAINING_MODE_URL },
  { key: "wavedash", group: "practice.gi.g.tech", text: "practice.gi.wavedash", cue: "practice.gi.wavedashCue", link: TRAINING_MODE_URL },
  { key: "neutral", group: "practice.gi.g.neutral", text: "practice.gi.neutral", cue: "practice.gi.neutralCue", link: topic("neutral") },
  { key: "patience", group: "practice.gi.g.neutral", text: "practice.gi.patience", cue: "practice.gi.patienceCue", link: "/arcade/exchange" },
  { key: "punish", group: "practice.gi.g.punish", text: "practice.gi.punish", cue: "practice.gi.punishCue", link: topic("punish") },
  { key: "kill", group: "practice.gi.g.punish", text: "practice.gi.kill", cue: "practice.gi.killCue", link: "/arcade/kill" },
  { key: "di", group: "practice.gi.g.defense", text: "practice.gi.di", cue: "practice.gi.diCue", link: "/arcade/di" },
  { key: "ledge", group: "practice.gi.g.defense", text: "practice.gi.ledge", cue: "practice.gi.ledgeCue", link: topic("ledge") },
  { key: "shield", group: "practice.gi.g.defense", text: "practice.gi.shield", cue: "practice.gi.shieldCue", link: topic("shields") },
  { key: "reset", group: "practice.gi.g.mind", text: "practice.gi.reset", cue: "practice.gi.resetCue", link: "" },
  { key: "notes", group: "practice.gi.g.mind", text: "practice.gi.notes", cue: "practice.gi.notesCue", link: "" },
  { key: "review", group: "practice.gi.g.mind", text: "practice.gi.review", cue: "practice.gi.reviewCue", link: "/replays" },
];

// ---- "How it's adding up" (round 1354): the player's own totals, so weeks of one-thing-at-a-time show as a whole. ----

export type AddingUp = {
  minutes: number;
  sessions: number;
  days: number;
  /** The first logged session, or "" when there are none. */
  since: string;
  /** Each counted drill practiced in two or more sessions: its hit rate in the first and in the latest. */
  drills: { title: string; first: number; latest: number; sessions: number }[];
  /** The blocks with the most minutes, most first. */
  time: { title: string; minutes: number }[];
};

/** Totals from the log. Numbers only: nothing here says whether they're good. */
export function addingUp(sessions: PracticeSession[]): AddingUp {
  const sorted = [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const time = new Map<string, { title: string; minutes: number }>();
  for (const s of sorted)
    for (const b of s.blocks) {
      if (!b.minutes) continue;
      const k = b.title.trim().toLowerCase();
      const e = time.get(k) ?? { title: b.title, minutes: 0 };
      e.minutes += b.minutes;
      time.set(k, e);
    }
  return {
    minutes: sorted.reduce((a, s) => a + s.minutes, 0),
    sessions: sorted.length,
    days: new Set(sorted.map((s) => dayKey(s.startedAt))).size,
    since: sorted[0]?.startedAt ?? "",
    drills: drills(sorted)
      .map((d) => {
        const runs = drillHistory(sorted, d.title);
        return { title: d.title, first: runs[0].hits / (runs[0].hits + runs[0].misses), latest: d.recentRate, sessions: runs.length };
      })
      .filter((d) => d.sessions >= 2)
      .slice(0, 6),
    time: [...time.values()].map((e) => ({ title: e.title, minutes: Math.round(e.minutes) })).filter((e) => e.minutes > 0).sort((a, b) => b.minutes - a.minutes).slice(0, 5),
  };
}
