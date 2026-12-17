// One thing at a time (round 1352, from a player's post: "I can only intently practice one thing at a time, and this
// game has so many layers that it feels hard to move forward without feeling doomed"). The practice plan has one
// focus: a goal the player picked, since when, and the rest of their goals wait under "Later". After a tournament a
// helper turns "I was bad at x, y and z" into that: one focus, the others parked, and a short routine for the focus
// built from Smashy's lesson topics and Arcade trainers. Nothing here says what a player is bad at: they tick it.
import type { MessageKey } from "./i18n/core";
import { cleanGoal, cleanRoutine, GOAL_IDEAS, LIMITS, newId, TRAINING_MODE_URL, type Goal, type PastFocus, type PracticeDoc, type Routine, type StarterBlock } from "./practice";

const DAY = 86_400_000;
const topic = (key: string) => `/games/melee?topic=${key}#topic-${key}`;

/** The goal being worked on now, or null when none is picked. */
export function focusGoal(d: PracticeDoc): Goal | null {
  return d.focus ? (d.goals.find((g) => g.id === d.focus!.goal && !g.done) ?? null) : null;
}
/** The other goals still open, in the player's order. */
export function laterGoals(d: PracticeDoc): Goal[] {
  const f = focusGoal(d);
  return d.goals.filter((g) => !g.done && g.id !== f?.id);
}
/** Whole days on the current focus (day 1 is the day it was picked). */
export function focusDay(d: PracticeDoc, now = new Date()): number {
  return d.focus ? Math.max(1, Math.floor((now.getTime() - Date.parse(d.focus.since)) / DAY) + 1) : 0;
}
/** A week since the player picked it or last chose to keep it: time to ask "keep going, or swap?". */
export function focusCheckDue(d: PracticeDoc, now = new Date()): boolean {
  return !!focusGoal(d) && now.getTime() - Date.parse(d.focus!.checked) >= 7 * DAY;
}

const past = (d: PracticeDoc, done: boolean, now: Date): PastFocus[] => {
  const f = focusGoal(d);
  // A focus swapped within the day it was picked was a change of mind, not time spent.
  if (!f || (!done && now.getTime() - Date.parse(d.focus!.since) < DAY)) return d.focusLog;
  return [...d.focusLog, { text: f.text, from: d.focus!.since, to: now.toISOString(), done }].slice(-LIMITS.focusLog);
};

/** Makes a goal the focus: it moves to the top (so the reminder and the cues lead with it) and the old one waits in Later. */
export function setFocus(d: PracticeDoc, goalId: string, now = new Date()): PracticeDoc {
  const g = d.goals.find((x) => x.id === goalId && !x.done);
  if (!g || d.focus?.goal === goalId) return d;
  const at = now.toISOString();
  return { ...d, goals: [g, ...d.goals.filter((x) => x.id !== goalId)], focus: { goal: goalId, since: at, checked: at }, focusLog: past(d, false, now) };
}
/** "Keep going": asks again in a week. */
export function keepFocus(d: PracticeDoc, now = new Date()): PracticeDoc {
  return d.focus ? { ...d, focus: { ...d.focus, checked: now.toISOString() } } : d;
}
/** The focus is done: it's ticked off and remembered, and the next one is the player's to pick. */
export function finishFocus(d: PracticeDoc, now = new Date()): PracticeDoc {
  const f = focusGoal(d);
  if (!f) return d;
  return { ...d, goals: d.goals.map((g) => (g.id === f.id ? { ...g, done: true } : g)), focus: null, focusLog: past(d, true, now) };
}

// ---- After a tournament ----

/** `goal`: a goal idea's key (lib/practice.ts GOAL_IDEAS) or this trouble's own words. `blocks`: a short routine for it. */
export type Trouble = { key: string; name: MessageKey; goal: { idea: string } | { text: MessageKey; cue: MessageKey; link: string }; blocks: StarterBlock[] };

const lesson = (key: string, minutes = 5): StarterBlock => ({ title: "practice.st.b.lesson", minutes, note: "practice.st.n.lesson", link: topic(key) });
const games: StarterBlock = { title: "practice.st.b.games", minutes: 0, note: "practice.st.n.oneCue", link: "/play" };

export const TROUBLES: Trouble[] = [
  {
    key: "neutral",
    name: "practice.after.t.neutral",
    goal: { idea: "neutral" },
    blocks: [lesson("neutral"), { title: "history.arcade.react.title", minutes: 5, link: "/arcade/react" }, { title: "history.arcade.exchange.title", minutes: 5, link: "/arcade/exchange" }, games],
  },
  {
    key: "punish",
    name: "practice.after.t.punish",
    goal: { idea: "punish" },
    blocks: [lesson("punish"), { title: "history.arcade.punish.title", minutes: 5, link: "/arcade/punish" }, games],
  },
  {
    key: "techchase",
    name: "practice.after.t.techchase",
    goal: { text: "practice.after.g.techchase", cue: "practice.after.g.techchaseCue", link: "/arcade/tech-chase" },
    blocks: [lesson("punish"), { title: "history.arcade.tech.title", minutes: 5, link: "/arcade/tech-chase" }, games],
  },
  {
    // Round 1388: teching your own knockdowns (the tech check on the Replays page counts it).
    key: "teching",
    name: "practice.after.t.teching",
    goal: { text: "practice.after.g.teching", cue: "practice.after.g.techingCue", link: "/arcade/tech-chase" },
    blocks: [
      { title: "practice.st.b.techDrill", minutes: 5, note: "practice.st.n.techDrill", count: true },
      { title: "history.arcade.tech.title", minutes: 5, note: "practice.st.n.techSide", link: "/arcade/tech-chase" },
      games,
    ],
  },
  {
    key: "edgeguard",
    name: "practice.after.t.edgeguard",
    goal: { text: "practice.after.g.edgeguard", cue: "practice.after.g.edgeguardCue", link: topic("ledge") },
    blocks: [lesson("ledge"), { title: "practice.st.b.edgeguardTm", minutes: 5, note: "practice.st.n.edgeguard", link: TRAINING_MODE_URL }, games],
  },
  {
    key: "di",
    name: "practice.after.t.di",
    goal: { idea: "di" },
    blocks: [lesson("di"), { title: "history.arcade.di.title", minutes: 5, link: "/arcade/di" }, games],
  },
  {
    key: "recovery",
    name: "practice.after.t.recovery",
    goal: { text: "practice.after.g.recovery", cue: "practice.after.g.recoveryCue", link: topic("ledge") },
    blocks: [lesson("ledge"), { title: "practice.st.b.recover", minutes: 5, note: "practice.st.n.recover" }, games],
  },
  {
    key: "ledge",
    name: "practice.after.t.ledge",
    goal: { idea: "ledge" },
    blocks: [lesson("ledge"), { title: "practice.st.b.ledgeOptions", minutes: 5, note: "practice.st.n.ledge", link: topic("ledge") }, { title: "practice.st.b.ledgedash", minutes: 5, note: "practice.st.n.ledgedash", link: TRAINING_MODE_URL, count: true }],
  },
  {
    key: "shield",
    name: "practice.after.t.shield",
    goal: { idea: "shield" },
    blocks: [lesson("shields"), { title: "history.arcade.fq.shield.title", minutes: 5, link: "/arcade/shield" }, games],
  },
  {
    key: "tech",
    name: "practice.after.t.tech",
    goal: { idea: "lcancel" },
    blocks: [
      { title: "practice.st.b.movement", minutes: 5, note: "practice.st.n.movement", link: TRAINING_MODE_URL },
      { title: "practice.st.b.lcancel", minutes: 5, note: "practice.st.n.lcancel", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.wavedash", minutes: 5, note: "practice.st.n.wavedash", link: TRAINING_MODE_URL, count: true },
    ],
  },
  {
    // Round 1389: Fox's and Falco's shine tech (the tech check counts waveshines and multishines).
    key: "shine",
    name: "practice.after.t.shine",
    goal: { text: "practice.after.g.shine", cue: "practice.after.g.shineCue", link: TRAINING_MODE_URL },
    blocks: [
      { title: "practice.st.b.multishine", minutes: 5, note: "practice.st.n.multishine", link: TRAINING_MODE_URL, count: true },
      { title: "practice.st.b.waveshine", minutes: 5, note: "practice.st.n.waveshine", link: TRAINING_MODE_URL, count: true },
      games,
    ],
  },
  {
    key: "nerves",
    name: "practice.after.t.nerves",
    goal: { idea: "reset" },
    blocks: [lesson("improving", 10), { title: "practice.st.b.cues", minutes: 2, note: "practice.st.n.cues" }, { title: "practice.st.b.friendlies", minutes: 0, note: "practice.st.n.friendlies", link: "/play" }],
  },
];

type Say = (key: MessageKey, values?: Record<string, string | number>) => string;

/** A trouble's goal in the player's language: the words they'll then make their own. */
export function troubleGoal(tr: Trouble, say: Say): { text: string; cue: string; link: string } {
  if ("idea" in tr.goal) {
    const idea = GOAL_IDEAS.find((i) => i.key === (tr.goal as { idea: string }).idea)!;
    return { text: say(idea.text), cue: say(idea.cue), link: idea.link };
  }
  return { text: say(tr.goal.text), cue: say(tr.goal.cue), link: tr.goal.link };
}

export type AfterPlan = { doc: PracticeDoc; focus: string; parked: number; skipped: number; routine: Routine | null; days: number };

/**
 * What the player ticked after a tournament, as a plan: `focus` (a trouble's key, or "own" for their own words)
 * becomes the focus, the rest wait in Later, and the focus gets a short routine on the week's free days. Goals they
 * already have are reused, not doubled. `skipped`: parked goals that didn't fit under the goal limit.
 */
export function planAfterTournament(d: PracticeDoc, picks: string[], own: string, focus: string, say: Say, now = new Date()): AfterPlan | null {
  const wanted: { key: string; text: string; cue: string; link: string }[] = TROUBLES.filter((tr) => picks.includes(tr.key)).map((tr) => ({ key: tr.key, ...troubleGoal(tr, say) }));
  if (own.trim()) wanted.push({ key: "own", text: own.trim(), cue: "", link: "" });
  const first = wanted.find((w) => w.key === focus) ?? wanted[0];
  if (!first) return null;
  let goals = d.goals;
  let skipped = 0;
  let parked = 0;
  let focusId = "";
  // The focus first, so it always fits.
  for (const w of [first, ...wanted.filter((x) => x !== first)]) {
    const have = goals.find((g) => g.text.trim().toLowerCase() === w.text.trim().toLowerCase());
    if (have) {
      if (have.done) goals = goals.map((g) => (g.id === have.id ? { ...g, done: false } : g));
      if (w === first) focusId = have.id;
      else parked++;
      continue;
    }
    const goal = goals.length < LIMITS.goals ? cleanGoal({ ...w, id: newId(), created: now.toISOString() }) : null;
    if (!goal) {
      if (w === first) return null;
      skipped++;
      continue;
    }
    goals = [...goals, goal];
    if (w === first) focusId = goal.id;
    else parked++;
  }
  let doc = setFocus({ ...d, goals }, focusId, now);
  // A short routine for the focus, on the days that have no routine yet.
  const tr = TROUBLES.find((x) => x.key === first.key);
  let routine: Routine | null = null;
  let days = 0;
  if (tr) {
    const name = say("practice.after.routine", { what: say(tr.name) }).slice(0, LIMITS.name);
    routine = doc.routines.find((r) => r.name === name) ?? null;
    if (!routine && doc.routines.length < LIMITS.routines) {
      routine = cleanRoutine({ id: newId(), name, blocks: tr.blocks.map((b) => ({ id: newId(), title: say(b.title), minutes: b.minutes, note: b.note ? say(b.note) : "", link: b.link ?? "", count: b.count === true })) });
      if (routine) doc = { ...doc, routines: [...doc.routines, routine] };
    }
    if (routine) {
      const id = routine.id;
      days = doc.week.filter((x) => !x).length;
      doc = { ...doc, week: doc.week.map((x) => x || id) };
    }
  }
  return { doc, focus: first.text, parked, skipped, routine, days };
}
