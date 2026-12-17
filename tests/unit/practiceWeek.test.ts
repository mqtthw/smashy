// A week's plan as a link (lib/practiceWeek.ts): what travels, what a broken link gives, and making it one's own.
import { describe, expect, it } from "vitest";
import { cleanDoc, LIMITS, type PracticeDoc } from "@/lib/practice";
import { focusGoal, laterGoals, setFocus } from "@/lib/practiceFocus";
import { decodeWeek, encodeWeek, takeWeek as applyWeek, weekAdds, weekToShare } from "@/lib/practiceWeek";

const routine = (id: string, name: string) => ({ id, name, blocks: [{ id: `${id}-b1`, title: "L-cancel", minutes: 5, count: true, note: "J hit, K miss", link: "/arcade/react" }, { id: `${id}-b2`, title: "Games", minutes: 0 }] });
const mine = (): PracticeDoc => {
  const d = cleanDoc({
    goals: [{ id: "goal-a", text: "Tech chase better", cue: "Watch, then move" }],
    routines: [routine("rout-a", "Focus: Tech chasing"), routine("rout-b", "Warm-up"), routine("rout-c", "Unused")],
    week: ["", "rout-a", "rout-b", "rout-a", "", "rout-a", ""],
  });
  return setFocus(d, "goal-a", new Date(2026, 11, 1));
};

describe("sharing a week", () => {
  it("shares the routines the week uses, their days and the focus; nothing when no day is planned", () => {
    const w = weekToShare(mine())!;
    expect(w.routines.map((r) => r.name)).toEqual(["Focus: Tech chasing", "Warm-up"]);
    expect(w.week).toEqual([-1, 0, 1, 0, -1, 0, -1]);
    expect(w.focus).toEqual({ text: "Tech chase better", cue: "Watch, then move" });
    expect(weekToShare(cleanDoc({ routines: [routine("rout-a", "A")] }))).toBeNull();
  });
  it("travels through a link and comes back the same, short enough to paste in a chat", async () => {
    const w = weekToShare(mine())!;
    const code = (await encodeWeek(w))!;
    expect(code.length).toBeLessThan(600);
    const back = (await decodeWeek(code))!;
    expect(back.week).toEqual(w.week);
    expect(back.focus).toEqual(w.focus);
    expect(back.routines.map((r) => [r.name, r.blocks.map((b) => [b.title, b.minutes, b.count, b.note, b.link])])).toEqual(w.routines.map((r) => [r.name, r.blocks.map((b) => [b.title, b.minutes, b.count, b.note, b.link])]));
  });
  it("gives nothing for a broken link", async () => {
    const code = (await encodeWeek(weekToShare(mine())!))!;
    expect(await decodeWeek(code.slice(0, 40))).toBeNull();
    expect(await decodeWeek("not a link")).toBeNull();
    expect(await decodeWeek("")).toBeNull();
  });
});

describe("using a shared week", () => {
  it("adds its routines, sets its days and leaves the player's other days alone", () => {
    const w = weekToShare(mine())!;
    const theirs = cleanDoc({ routines: [routine("own-1", "My own")], week: ["own-1", "own-1", "", "", "", "", ""] });
    expect(weekAdds(theirs, w)).toBe(2);
    const d = applyWeek(theirs, w, new Date(2026, 11, 3))!;
    expect(d.routines.map((r) => r.name)).toEqual(["My own", "Focus: Tech chasing", "Warm-up"]);
    const name = (id: string) => d.routines.find((r) => r.id === id)?.name ?? "";
    expect(d.week.map(name)).toEqual(["My own", "Focus: Tech chasing", "Warm-up", "Focus: Tech chasing", "", "Focus: Tech chasing", ""]);
    expect(focusGoal(d)?.text).toBe("Tech chase better");
    expect(cleanDoc(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
  it("doesn't double routines the player has, and parks the shared focus when they have their own", () => {
    const w = weekToShare(mine())!;
    const once = applyWeek(mine(), w)!;
    expect(once.routines).toHaveLength(3);
    const own = setFocus(cleanDoc({ goals: [{ id: "goal-z", text: "My thing" }] }), "goal-z", new Date(2026, 11, 1));
    const d = applyWeek(own, w)!;
    expect(focusGoal(d)?.text).toBe("My thing");
    expect(laterGoals(d).map((g) => g.text)).toEqual(["Tech chase better"]);
  });
  it("says no when the routines don't fit", () => {
    const full = cleanDoc({ routines: Array.from({ length: LIMITS.routines - 1 }, (_, i) => routine(`full-${i}`, `R${i}`)) });
    expect(applyWeek(full, weekToShare(mine())!)).toBeNull();
  });
});
