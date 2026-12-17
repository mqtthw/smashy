// A week's plan as a link (round 1356, from a player asking "does anyone have a good practice routine I can
// follow?"): the routines planned for the week, which day each is on, and the focus, packed into the address after
// "#w=" so nothing is stored by Smashy. Whoever opens it sees it first and then makes their own copy.
import { cleanGoal, cleanRoutine, LIMITS, newId, type PracticeDoc, type Routine } from "./practice";
import { packJson, unpackJson } from "./practiceBoard";
import { focusGoal, setFocus } from "./practiceFocus";

/** `week`: for each weekday (Sunday first), the place in `routines` of that day's routine, or -1 for a free day. */
export type SharedWeek = { routines: Routine[]; week: number[]; focus: { text: string; cue: string } | null };

/** The week as it would be shared, or null when no day has a routine. */
export function weekToShare(d: PracticeDoc): SharedWeek | null {
  const used = d.routines.filter((r) => d.week.includes(r.id));
  if (!used.length) return null;
  const f = focusGoal(d);
  return { routines: used, week: d.week.map((id) => used.findIndex((r) => r.id === id)), focus: f ? { text: f.text, cue: f.cue } : null };
}

export async function encodeWeek(w: SharedWeek): Promise<string | null> {
  return packJson({ r: w.routines.map((r) => ({ n: r.name, b: r.blocks.map((b) => [b.title, b.minutes, b.count ? 1 : 0, b.note, b.link]) })), w: w.week, f: w.focus ? [w.focus.text, w.focus.cue] : undefined });
}
/** A shared week, cleaned like anything else from outside, or null for a broken link. */
export async function decodeWeek(code: string): Promise<SharedWeek | null> {
  const o = (await unpackJson(code)) as { r?: unknown; w?: unknown; f?: unknown } | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.r) || !Array.isArray(o.w)) return null;
  const made = o.r.slice(0, 7).map((x) => {
    const r = (x ?? {}) as { n?: unknown; b?: unknown };
    const blocks = (Array.isArray(r.b) ? r.b : []).flatMap((b) => (Array.isArray(b) ? [{ id: newId(), title: b[0], minutes: b[1], count: b[2] === 1, note: b[3], link: b[4] }] : []));
    return cleanRoutine({ id: newId(), name: r.n, blocks });
  });
  // A routine that didn't survive cleaning leaves its days free.
  const routines = made.filter((r): r is Routine => r !== null);
  const week = Array.from({ length: 7 }, (_, d) => {
    const i = (o.w as unknown[])[d];
    const r = typeof i === "number" && Number.isInteger(i) ? made[i] : null;
    return r ? routines.indexOf(r) : -1;
  });
  if (!week.some((i) => i >= 0)) return null;
  const goal = Array.isArray(o.f) ? cleanGoal({ text: o.f[0], cue: o.f[1] }) : null;
  // Only the routines some day uses travel on.
  const kept = routines.filter((_, i) => week.includes(i));
  return { routines: kept, week: week.map((i) => (i < 0 ? -1 : kept.indexOf(routines[i]))), focus: goal ? { text: goal.text, cue: goal.cue } : null };
}

const same = (a: Routine, b: Routine): boolean => a.name === b.name && a.blocks.length === b.blocks.length && a.blocks.every((x, i) => x.title === b.blocks[i].title && x.minutes === b.blocks[i].minutes);

/** How many routines a shared week would add to this plan (ones the player already has aren't added twice). */
export const weekAdds = (d: PracticeDoc, w: SharedWeek): number => w.routines.filter((r) => !d.routines.some((x) => same(x, r))).length;

/**
 * Makes the shared week the player's own: its routines are added (not doubled), its days are set (their other days
 * stay as they were), and its focus becomes theirs if they have none, or waits in Later if they do. Null when the
 * routines don't fit.
 */
export function takeWeek(d: PracticeDoc, w: SharedWeek, now = new Date()): PracticeDoc | null {
  if (d.routines.length + weekAdds(d, w) > LIMITS.routines) return null;
  let routines = d.routines;
  const ids = w.routines.map((r) => {
    const have = routines.find((x) => same(x, r));
    if (have) return have.id;
    const copy = { ...r, id: newId(), blocks: r.blocks.map((b) => ({ ...b, id: newId() })) };
    routines = [...routines, copy];
    return copy.id;
  });
  let doc: PracticeDoc = { ...d, routines, week: d.week.map((x, day) => (w.week[day] >= 0 ? ids[w.week[day]] : x)) };
  if (w.focus) {
    let goal = doc.goals.find((g) => g.text.trim().toLowerCase() === w.focus!.text.trim().toLowerCase());
    if (!goal && doc.goals.length < LIMITS.goals) {
      const made = cleanGoal({ ...w.focus, id: newId(), created: now.toISOString() });
      if (made) {
        goal = made;
        doc = { ...doc, goals: [...doc.goals, made] };
      }
    }
    if (goal && !goal.done && !focusGoal(doc)) doc = setFocus(doc, goal.id, now);
  }
  return doc;
}
