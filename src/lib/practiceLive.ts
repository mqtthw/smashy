"use client";
// The session running now (docs/practice-tool-plan.md): which routine, which block, the clock and the counts. Kept
// in this browser's storage, so the timer on a second monitor, the small glance window and the main page all show
// the same session, and a reload doesn't lose it. Times are stored as moments, not ticks, so every window agrees.
import { useSyncExternalStore } from "react";
import { meleeName, newId, type Block, type PracticeSession, type Routine } from "./practice";

export type Live = {
  id: string;
  name: string | null;
  blocks: Block[];
  index: number;
  startedAt: number;
  /** Milliseconds spent in each block so far, not counting the stretch running now. */
  spent: number[];
  /** When the current stretch began; null while paused. */
  since: number | null;
  /** Hits and misses per block; `run` is hits in a row now, `best` the longest run. */
  counts: { hits: number; misses: number; run?: number; best?: number }[];
  /** The routine it came from, so "start this routine" can tell a different one is already open. */
  routineId?: string | null;
  /** When the player last did anything: a session left open overnight ends there, not now. */
  touched?: number;
  /** Games played during the session (netplay, friendlies): won or lost, and one line about each. */
  games?: { won: boolean; note: string; vs?: string; cue?: boolean }[];
  /** The goal cue the player was asked about after games ("did you use it?"), as shown to them. */
  cue?: string;
  /** The opponent's character for the next games (a Melee slug), kept until changed: sets are usually one opponent. */
  vs?: string;
};

const KEY = "smashy.practice.live";
let cached: Live | null | undefined;
/** The last write didn't reach storage: the session lives only in this window. */
let blocked = false;
const listeners = new Set<() => void>();

function read(): Live | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Live | null;
    return v && Array.isArray(v.blocks) && v.blocks.length && Array.isArray(v.spent) ? v : null;
  } catch {
    return null;
  }
}
function write(v: Live | null) {
  cached = v;
  try {
    if (v) window.localStorage.setItem(KEY, JSON.stringify(v));
    else window.localStorage.removeItem(KEY);
    blocked = false;
  } catch {
    blocked = true;
    /* storage blocked: the session still runs in this window */
  }
  for (const l of listeners) l();
}
const get = (): Live | null => {
  if (cached === undefined) cached = typeof window === "undefined" ? null : read();
  return cached;
};
const change = (f: (v: Live) => Live) => {
  const v = get();
  if (!v) return;
  const next = f(v);
  if (next !== v) write({ ...next, touched: Date.now() });
};
/** A session nobody has touched for this long was left open: it's treated as ended when last touched. */
export const STALE_MS = 3 * 60 * 60 * 1000;
export const isStale = (v: Live, now = Date.now()): boolean => now - (v.touched ?? v.startedAt) > STALE_MS;
/** The moment the session really stopped: now, or when last touched for one left open. */
const endAt = (v: Live, now: number): number => (isStale(v, now) ? (v.touched ?? v.startedAt) : now);

/** What a key does in the running session; null leaves it to the browser, so Tab and Enter still work the buttons. */
export function timerKey(key: string, counts: boolean): "pause" | "next" | "back" | "hits" | "misses" | null {
  if (key === " ") return "pause";
  if (key === "ArrowRight") return "next";
  if (key === "ArrowLeft") return "back";
  // J and K count only in blocks that count, so a stray press elsewhere isn't logged.
  if (counts && (key === "j" || key === "J")) return "hits";
  if (counts && (key === "k" || key === "K")) return "misses";
  return null;
}

/** Milliseconds in block `i` up to `now`. */
export function blockMs(v: Live, i: number, now = Date.now()): number {
  return (v.spent[i] ?? 0) + (i === v.index && v.since !== null ? Math.max(0, now - v.since) : 0);
}
export const totalMs = (v: Live, now = Date.now()): number => v.blocks.reduce((a, _, i) => a + blockMs(v, i, now), 0);

/** Starts a routine, or "just practise" (one open block with a counter) when there's none. */
export function startLive(routine: Routine | null, freeTitle: string) {
  const blocks: Block[] = routine?.blocks.length ? routine.blocks : [{ id: newId(), title: freeTitle, minutes: 0, note: "", link: "", count: true }];
  const now = Date.now();
  write({ id: newId(), name: routine?.name ?? null, routineId: routine?.id ?? null, blocks, index: 0, startedAt: now, touched: now, spent: blocks.map(() => 0), since: now, counts: blocks.map(() => ({ hits: 0, misses: 0 })) });
}
/** Pauses (for the end screen); a session left open stops when it was last touched. */
export function pauseLive() {
  const v = get();
  if (!v || v.since === null) return;
  const at = endAt(v, Date.now());
  const spent = [...v.spent];
  spent[v.index] = blockMs(v, v.index, at);
  write({ ...v, spent, since: null });
}
/** When a block's time is up: on to the next one from the exact moment it ended (only if still on block `i`). */
export function advanceFrom(i: number, at: number) {
  change((v) => {
    if (v.index !== i || i + 1 >= v.blocks.length) return v;
    const spent = [...v.spent];
    spent[i] = blockMs(v, i, at);
    return { ...v, spent, index: i + 1, since: v.since === null ? null : at };
  });
}
/** One more minute for the block running now. */
export function addMinute() {
  change((v) => ({ ...v, blocks: v.blocks.map((b, i) => (i === v.index ? { ...b, minutes: Math.min(120, b.minutes + 1) } : b)) }));
}
export function togglePause() {
  change((v) => {
    const now = Date.now();
    if (v.since === null) return { ...v, since: now };
    const spent = [...v.spent];
    spent[v.index] = blockMs(v, v.index, now);
    return { ...v, spent, since: null };
  });
}
/** Moves to another block; the clock keeps running (or stays paused). */
export function goTo(index: number) {
  change((v) => {
    if (index < 0 || index >= v.blocks.length || index === v.index) return v;
    const now = Date.now();
    const spent = [...v.spent];
    spent[v.index] = blockMs(v, v.index, now);
    return { ...v, spent, index, since: v.since === null ? null : now };
  });
}
export function count(kind: "hits" | "misses", by: 1 | -1 = 1) {
  change((v) => {
    const counts = v.counts.map((c, i) => {
      if (i !== v.index) return c;
      const run = kind === "hits" ? Math.max(0, (c.run ?? 0) + by) : by > 0 ? 0 : (c.run ?? 0);
      return { ...c, [kind]: Math.max(0, c[kind] + by), run, best: Math.max(c.best ?? 0, run) };
    });
    return { ...v, counts };
  });
}
/** Adds a game (starting "just practise" first when nothing is running). */
export function addGame(won: boolean, freeTitle: string) {
  if (!get()) startLive(null, freeTitle);
  change((v) => ({ ...v, games: [...(v.games ?? []), v.vs ? { won, note: "", vs: v.vs } : { won, note: "" }].slice(-200) }));
}
/** Sets the opponent's character for the next games (and the latest game, if it has none yet). */
export function setOpponent(vs: string, freeTitle: string) {
  if (!get()) startLive(null, freeTitle);
  change((v) => {
    const games = [...(v.games ?? [])];
    const last = games.at(-1);
    if (last && !last.vs && vs) games[games.length - 1] = { ...last, vs };
    return { ...v, vs: vs || undefined, games };
  });
}
/** The one line about the latest game. */
export function noteLastGame(note: string) {
  change((v) => {
    const games = [...(v.games ?? [])];
    if (!games.length) return v;
    games[games.length - 1] = { ...games[games.length - 1], note: note.slice(0, 120) };
    return { ...v, games };
  });
}
/** After a game: did the player use their cue? Answers the latest game. */
export function answerCue(used: boolean, cue: string) {
  change((v) => {
    const games = [...(v.games ?? [])];
    if (!games.length) return v;
    games[games.length - 1] = { ...games[games.length - 1], cue: used };
    return { ...v, games, cue: cue.slice(0, 120) };
  });
}
export function undoGame() {
  change((v) => ({ ...v, games: (v.games ?? []).slice(0, -1) }));
}

/**
 * Ends the session: what to save in the log (blocks never reached are left out). Games become one counted line
 * (wins as hits) and their notes go under the player's own note.
 */
export function endLive(note: string, gamesTitle = "Games", cueTitle: (cue: string) => string = (c) => `Cue: ${c}`): PracticeSession | null {
  const v = get();
  if (!v) return null;
  const now = endAt(v, Date.now());
  const blocks: PracticeSession["blocks"] = v.blocks
    .map((b, i) => ({ title: b.title, minutes: Math.round((blockMs(v, i, now) / 60000) * 10) / 10, hits: v.counts[i]?.hits ?? 0, misses: v.counts[i]?.misses ?? 0 }))
    .filter((b) => b.minutes >= 0.1 || b.hits + b.misses > 0);
  const games = v.games ?? [];
  // One counted line per opponent character (in the order first played), so the log can add up matchups.
  for (const vs of [...new Set(games.map((g) => g.vs ?? ""))]) {
    const some = games.filter((g) => (g.vs ?? "") === vs);
    const name = meleeName(vs);
    blocks.push({ title: name ? `${gamesTitle} · ${name}` : gamesTitle, minutes: 0, hits: some.filter((g) => g.won).length, misses: some.filter((g) => !g.won).length, games: true, ...(name ? { vs } : {}) });
  }
  // "Did you use your cue?" answers become a counted line, so the log shows a rate and a trend like any drill.
  const asked = games.filter((g) => typeof g.cue === "boolean");
  if (asked.length && v.cue) blocks.push({ title: cueTitle(v.cue), minutes: 0, hits: asked.filter((g) => g.cue).length, misses: asked.filter((g) => !g.cue).length });
  const lines = games.map((g, i) => (g.note ? `${i + 1}. ${g.won ? "W" : "L"}${meleeName(g.vs) ? ` (${meleeName(g.vs)})` : ""}: ${g.note}` : "")).filter(Boolean);
  const full = [note.trim(), lines.join("\n")].filter(Boolean).join("\n\n").slice(0, 1000);
  return { id: v.id, startedAt: new Date(v.startedAt).toISOString(), minutes: Math.round(totalMs(v, now) / 60000), routine: v.name, blocks, note: full };
}
export function clearLive() {
  write(null);
}

const subscribe = (l: () => void) => {
  const first = !listeners.size;
  listeners.add(l);
  // While nothing here was showing it, another window may have moved the session on or ended it.
  if (first && !blocked) {
    const v = read();
    if (JSON.stringify(v) !== JSON.stringify(cached ?? null)) {
      cached = v;
      l();
    }
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cached = read();
    for (const x of listeners) x();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};
export function useLive(): Live | null {
  return useSyncExternalStore(subscribe, get, () => null);
}
