// Break mode (lib/practiceBreak.ts): the streak waits through a break, and the reminder that was on is remembered.
import { describe, expect, it } from "vitest";
import { cleanDoc, EMPTY_DOC, streak, type PracticeSession } from "@/lib/practice";
import { breakDays, endBreak, onBreak, startBreak } from "@/lib/practiceBreak";

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour);
const session = (day: number): PracticeSession => ({ id: `sess-${day}`, startedAt: at(day).toISOString(), minutes: 10, routine: null, blocks: [], note: "" });

describe("a break", () => {
  it("starts once, remembers the reminder, and ends", () => {
    const on = startBreak(EMPTY_DOC, { days: [1, 3], at: "18:30" }, at(4));
    expect(onBreak(on)).toMatchObject({ days: [1, 3], at: "18:30", to: "" });
    expect(startBreak(on, { days: [], at: "18:00" }, at(5))).toBe(on);
    const off = endBreak(on, at(9));
    expect(onBreak(off)).toBeNull();
    expect(off.breaks).toHaveLength(1);
    expect(endBreak(off, at(10))).toBe(off);
    expect(onBreak(startBreak(EMPTY_DOC, { days: [], at: "18:00" }, at(4)))?.at).toBe(""); // no reminder was on
  });
  it("covers its days, up to today while it's open", () => {
    const on = startBreak(EMPTY_DOC, { days: [], at: "" }, at(4, 23));
    expect([...breakDays(on, at(6, 1))]).toEqual(["2026-12-04", "2026-12-05", "2026-12-06"]);
    expect([...breakDays(endBreak(on, at(5)), at(20))]).toEqual(["2026-12-04", "2026-12-05"]);
  });
  it("makes the streak wait instead of resetting", () => {
    const sessions = [1, 2, 3].map(session);
    expect(streak(sessions, at(8)).current).toBe(0);
    const on = startBreak(EMPTY_DOC, { days: [], at: "" }, at(4));
    expect(streak(sessions, at(8), breakDays(on, at(8))).current).toBe(3);
    // Back on the 9th and practicing: the run carries on from 3.
    const back = endBreak(on, at(9));
    expect(streak([...sessions, session(9), session(10)], at(10), breakDays(back, at(10)))).toMatchObject({ current: 5, best: 5, today: true });
    // A gap that isn't a break still ends it.
    expect(streak([...sessions, session(12)], at(12), breakDays(back, at(12))).current).toBe(1);
  });
  it("survives storage: junk dropped, and only the last break can be open", () => {
    const d = cleanDoc({ breaks: [{ from: "2026-12-01T10:00:00Z", to: "" }, { from: "nope" }, { from: "2026-12-05T10:00:00Z", to: "", days: [1, 1, 9, "x"], at: "25:00" }] });
    expect(d.breaks).toEqual([{ from: "2026-12-05T10:00:00.000Z", to: "", days: [1], at: "" }]);
    const on = startBreak(EMPTY_DOC, { days: [2], at: "07:15" }, at(4));
    expect(cleanDoc(JSON.parse(JSON.stringify(on))).breaks).toEqual(on.breaks);
  });
});
