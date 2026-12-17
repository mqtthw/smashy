// One focus at a time (lib/practiceFocus.ts): picking, keeping and finishing the focus, and the after-a-tournament
// plan (one focus, the rest parked, a short routine on the free days).
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import type { MessageKey } from "@/lib/i18n/core";
import { cleanDoc, EMPTY_DOC, GOAL_IDEAS, LIMITS, type PracticeDoc } from "@/lib/practice";
import { finishFocus, focusCheckDue, focusDay, focusGoal, keepFocus, laterGoals, planAfterTournament, setFocus, TROUBLES, troubleGoal } from "@/lib/practiceFocus";

const say = (key: MessageKey, values?: Record<string, string | number>) => Object.entries(values ?? {}).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), en[key] as string);
const goal = (id: string, text: string, done = false) => ({ id, text, cue: "", link: "", done, created: "2026-12-01T00:00:00.000Z" });
const doc = (over: Partial<PracticeDoc> = {}): PracticeDoc => ({ ...EMPTY_DOC, goals: [goal("goal-a", "Neutral"), goal("goal-b", "DI"), goal("goal-c", "Old", true)], ...over });
const at = (day: number) => new Date(2026, 11, day, 12);

describe("the focus", () => {
  it("is nothing until picked, then leads the list, with the rest waiting", () => {
    expect(focusGoal(doc())).toBeNull();
    expect(laterGoals(doc()).map((g) => g.id)).toEqual(["goal-a", "goal-b"]);
    const d = setFocus(doc(), "goal-b", at(1));
    expect(focusGoal(d)?.id).toBe("goal-b");
    expect(d.goals[0].id).toBe("goal-b");
    expect(laterGoals(d).map((g) => g.id)).toEqual(["goal-a"]);
    expect(setFocus(d, "goal-c", at(2))).toBe(d); // a finished goal can't be the focus
    expect(setFocus(d, "nope", at(2))).toBe(d);
  });
  it("counts its days and asks after a week, again a week after 'keep going'", () => {
    const d = setFocus(doc(), "goal-a", at(1));
    expect(focusDay(d, at(1))).toBe(1);
    expect(focusDay(d, at(4))).toBe(4);
    expect(focusCheckDue(d, at(7))).toBe(false);
    expect(focusCheckDue(d, at(8))).toBe(true);
    const kept = keepFocus(d, at(8));
    expect(focusCheckDue(kept, at(14))).toBe(false);
    expect(focusCheckDue(kept, at(15))).toBe(true);
    expect(focusDay(kept, at(15))).toBe(15);
  });
  it("remembers a finished focus and a swapped one, but not a change of mind the same day", () => {
    const a = setFocus(doc(), "goal-a", at(1));
    const mind = setFocus(a, "goal-b", at(1));
    expect(mind.focusLog).toEqual([]);
    const swapped = setFocus(mind, "goal-a", at(5));
    expect(swapped.focusLog.map((x) => [x.text, x.done])).toEqual([["DI", false]]);
    const done = finishFocus(swapped, at(9));
    expect(done.focus).toBeNull();
    expect(done.goals.find((g) => g.id === "goal-a")?.done).toBe(true);
    expect(done.focusLog.map((x) => [x.text, x.done])).toEqual([["DI", false], ["Neutral", true]]);
  });
  it("survives storage, and is dropped when its goal is gone or done", () => {
    const d = setFocus(doc(), "goal-a", at(1));
    expect(cleanDoc(JSON.parse(JSON.stringify(d))).focus).toEqual(d.focus);
    expect(cleanDoc({ ...d, goals: d.goals.filter((g) => g.id !== "goal-a") }).focus).toBeNull();
    expect(cleanDoc({ ...d, goals: d.goals.map((g) => ({ ...g, done: true })) }).focus).toBeNull();
    expect(cleanDoc({ focusLog: [{ text: "x", from: "2026-12-01", to: "2026-12-08", done: true }, { text: "", from: "a", to: "b" }, "junk"] }).focusLog).toHaveLength(1);
  });
});

describe("after a tournament", () => {
  it("every trouble has a goal and a short routine that exist in the wording", () => {
    for (const tr of TROUBLES) {
      expect(en[tr.name], tr.key).toBeTruthy();
      const g = troubleGoal(tr, say);
      expect(g.text && g.cue, tr.key).toBeTruthy();
      expect(tr.blocks.length, tr.key).toBeGreaterThanOrEqual(3);
      for (const b of tr.blocks) expect(en[b.title], `${tr.key} ${b.title}`).toBeTruthy();
      expect(tr.blocks.reduce((a, b) => a + b.minutes, 0), tr.key).toBeLessThanOrEqual(20);
    }
    expect(new Set(TROUBLES.map((x) => x.key)).size).toBe(TROUBLES.length);
    for (const tr of TROUBLES) if ("idea" in tr.goal) expect(GOAL_IDEAS.some((i) => i.key === (tr.goal as { idea: string }).idea)).toBe(true);
  });
  it("makes one focus, parks the rest, and puts a short routine on the free days", () => {
    const start = cleanDoc({ routines: [{ id: "mine-1", name: "Mine", blocks: [{ title: "x", minutes: 5 }] }], week: ["mine-1", "", "", "", "", "", ""] });
    const plan = planAfterTournament(start, ["techchase", "di", "neutral"], "stop rolling in", "di", say, at(3))!;
    expect(plan.focus).toBe(en["practice.gi.di"]);
    expect(focusGoal(plan.doc)?.text).toBe(en["practice.gi.di"]);
    expect(laterGoals(plan.doc).map((g) => g.text).sort()).toEqual([en["practice.after.g.techchase"], en["practice.gi.neutral"], "stop rolling in"].sort());
    expect(plan.parked).toBe(3);
    expect(plan.routine?.name).toBe("Focus: DI and surviving");
    expect(plan.doc.week[0]).toBe("mine-1");
    expect(plan.doc.week.slice(1).every((x) => x === plan.routine!.id)).toBe(true);
    expect(plan.days).toBe(6);
    expect(cleanDoc(JSON.parse(JSON.stringify(plan.doc))).routines).toHaveLength(2);
  });
  it("reuses goals the player already has, and their own words can be the focus (no routine)", () => {
    const start = cleanDoc({ goals: [{ id: "have-1", text: en["practice.gi.di"], done: true }] });
    const plan = planAfterTournament(start, ["di"], "my own thing", "own", say, at(3))!;
    expect(plan.doc.goals).toHaveLength(2);
    expect(plan.doc.goals.find((g) => g.id === "have-1")?.done).toBe(false);
    expect(focusGoal(plan.doc)?.text).toBe("my own thing");
    expect(plan.routine).toBeNull();
    expect(planAfterTournament(start, [], "  ", "", say)).toBeNull();
  });
  it("never passes the goal limit: the focus fits first, the rest are counted as skipped", () => {
    const full = cleanDoc({ goals: Array.from({ length: LIMITS.goals - 1 }, (_, i) => ({ id: `goal-${i}`, text: `Goal ${i}` })) });
    const plan = planAfterTournament(full, ["di", "neutral", "punish"], "", "punish", say, at(3))!;
    expect(plan.doc.goals).toHaveLength(LIMITS.goals);
    expect(focusGoal(plan.doc)?.text).toBe(en["practice.gi.punish"]);
    expect(plan.skipped).toBe(2);
    const none = cleanDoc({ goals: Array.from({ length: LIMITS.goals }, (_, i) => ({ id: `goal-${i}`, text: `Goal ${i}` })) });
    expect(planAfterTournament(none, ["di"], "", "di", say, at(3))).toBeNull();
  });
});
