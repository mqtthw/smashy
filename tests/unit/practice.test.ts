import { describe, expect, it } from "vitest";
import { addingUp, calendar, cleanDoc, cleanLink, cleanSession, dayKey, daysToMask, drills, lastSevenDays, LIMITS, maskToDays, reminderLine, STARTERS, GOAL_IDEAS, streak, type PracticeSession } from "@/lib/practice";
import { en } from "@/lib/i18n/enFull";

const session = (day: string, minutes = 20, blocks: PracticeSession["blocks"] = []): PracticeSession => ({
  id: `s-${day}-${minutes}`,
  startedAt: new Date(`${day}T15:00:00`).toISOString(),
  minutes,
  routine: null,
  blocks,
  note: "",
});

describe("cleanDoc", () => {
  it("keeps what's valid, drops the rest, and holds the limits", () => {
    const doc = cleanDoc({
      goals: [{ id: "g-1234", text: "  DI better  ", cue: "Hold DI", link: "javascript:alert(1)" }, { text: "" }, "nope", ...Array.from({ length: 20 }, (_, i) => ({ text: `goal ${i}` }))],
      routines: [{ name: "Warm-up", blocks: [{ title: "L-cancel", minutes: 999, count: true }, { title: "" }] }, { name: "Empty", blocks: [] }],
      scratch: 42,
      evil: "x",
    });
    expect(doc.goals[0]).toMatchObject({ id: "g-1234", text: "DI better", cue: "Hold DI", link: "", done: false });
    expect(doc.goals).toHaveLength(LIMITS.goals);
    expect(doc.routines).toHaveLength(1);
    expect(doc.routines[0].blocks).toEqual([expect.objectContaining({ title: "L-cancel", minutes: LIMITS.minutes, count: true })]);
    expect(doc.scratch).toBe("");
    expect(Object.keys(doc)).toEqual(["goals", "routines", "scratch", "week", "board", "focus", "focusLog", "breaks", "tree"]);
  });
  it("survives anything", () => {
    for (const v of [null, undefined, 1, "x", [], { goals: "x" }]) expect(cleanDoc(v)).toEqual({ goals: [], routines: [], scratch: "", week: ["", "", "", "", "", "", ""], board: { items: [], strokes: [], links: [] }, focus: null, focusLog: [], breaks: [], tree: [] });
  });
});

describe("cleanLink", () => {
  it("allows Smashy pages and web addresses only", () => {
    expect(cleanLink("/arcade/di")).toBe("/arcade/di");
    expect(cleanLink("//evil.com")).toBe("");
    expect(cleanLink("youtube.com/watch?v=x")).toBe("https://youtube.com/watch?v=x");
    expect(cleanLink("javascript:alert(1)")).toBe("");
    expect(cleanLink("data:text/html,hi")).toBe("");
  });
});

describe("cleanSession", () => {
  it("reads the database's row shape too", () => {
    const s = cleanSession({ id: "abcd-1234", started_at: "2026-12-01T10:00:00Z", minutes: 30.4, routine: "", blocks: [{ title: "Wavedash", minutes: 5, hits: 20, misses: 5 }], note: null });
    expect(s).toMatchObject({ minutes: 30, routine: null, blocks: [{ title: "Wavedash", hits: 20, misses: 5 }], note: "" });
    expect(cleanSession({ startedAt: "not a date" })).toBeNull();
  });
});

describe("streak", () => {
  const today = new Date("2026-12-09T20:00:00");
  it("counts days in a row up to today, or up to yesterday until today is over", () => {
    const run = ["2026-12-06", "2026-12-07", "2026-12-08"].map((d) => session(d));
    expect(streak(run, today)).toEqual({ current: 3, best: 3, today: false });
    expect(streak([...run, session("2026-12-09")], today)).toMatchObject({ current: 4, today: true });
    expect(streak([session("2026-12-01"), session("2026-12-02"), session("2026-12-03"), session("2026-12-07")], today)).toEqual({ current: 0, best: 3, today: false });
  });
  it("counts two sessions on one day once", () => {
    expect(streak([session("2026-12-09", 10), session("2026-12-09", 30)], today).current).toBe(1);
  });
});

describe("week and calendar", () => {
  const today = new Date("2026-12-09T20:00:00"); // a Wednesday
  it("adds up the last 7 days", () => {
    const s = [session("2026-12-09", 30), session("2026-12-03", 15), session("2026-12-02", 99)];
    expect(lastSevenDays(s, today)).toEqual({ minutes: 45, sessions: 2, days: 2 });
  });
  it("lays out weeks Monday first, ending this week", () => {
    const weeks = calendar([session("2026-12-08", 40)], 12, today);
    expect(weeks).toHaveLength(12);
    const last = weeks[11];
    expect(last[0].key).toBe("2026-12-07");
    expect(last[1]).toMatchObject({ key: "2026-12-08", minutes: 40, future: false });
    expect(last[3].future).toBe(true);
    expect(dayKey(new Date("2026-12-09T23:30:00"))).toBe("2026-12-09");
  });
});

describe("drills", () => {
  it("adds counted reps by block name and shows the latest session", () => {
    const s = [session("2026-12-01", 10, [{ title: "L-cancel", minutes: 5, hits: 6, misses: 4 }]), session("2026-12-05", 10, [{ title: "l-cancel ", minutes: 5, hits: 9, misses: 1 }, { title: "Movement", minutes: 5, hits: 0, misses: 0 }])];
    expect(drills(s)).toEqual([{ title: "L-cancel", reps: 20, rate: 0.75, recentRate: 0.9, sessions: 2 }]);
  });
});

describe("reminders", () => {
  it("turns weekdays into the database's bits and back", () => {
    expect(daysToMask([0, 6])).toBe(65);
    expect(maskToDays(daysToMask([1, 2, 3, 4, 5]))).toEqual([1, 2, 3, 4, 5]);
  });
  it("names the first unfinished goal's cue", () => {
    const doc = cleanDoc({ goals: [{ text: "Done one", done: true }, { text: "Ledge", cue: "Wait, then pick" }] });
    expect(reminderLine(doc)).toBe("Wait, then pick");
    expect(reminderLine(cleanDoc({}))).toBe("");
  });
});

describe("starting points", () => {
  it("only use phrases that exist", () => {
    const keys = new Set(Object.keys(en));
    for (const s of STARTERS) for (const k of [s.name, s.about, ...s.blocks.flatMap((b) => [b.title, ...(b.note ? [b.note] : [])])]) expect(keys.has(k), k).toBe(true);
    for (const g of GOAL_IDEAS) for (const k of [g.group, g.text, g.cue]) expect(keys.has(k), k).toBe(true);
  });
});

describe("the week", () => {
  it("keeps only routines that exist, and finds today's", async () => {
    const { plannedFor } = await import("@/lib/practice");
    const doc = cleanDoc({ routines: [{ id: "r-1234", name: "Tech", blocks: [{ title: "L-cancel" }] }], week: ["", "r-1234", "gone-1234", 5] });
    expect(doc.week).toEqual(["", "r-1234", "", "", "", "", ""]);
    expect(plannedFor(doc, new Date("2026-12-07T12:00:00"))?.name).toBe("Tech"); // a Monday
    expect(plannedFor(doc, new Date("2026-12-08T12:00:00"))).toBeNull();
  });
});

describe("games in the log", () => {
  it("keeps the games mark and leaves games out of drills", async () => {
    const { drills } = await import("@/lib/practice");
    const s = cleanSession({ id: "s-1234", startedAt: "2026-12-09T10:00:00Z", minutes: 30, blocks: [{ title: "L-cancel", hits: 8, misses: 2 }, { title: "Games", hits: 3, misses: 2, games: true }] })!;
    expect(s.blocks[1].games).toBe(true);
    expect(s.blocks[0].games).toBeUndefined();
    expect(drills([s]).map((d) => d.title)).toEqual(["L-cancel"]);
  });
  it("keeps the opponent character and adds up matchups", async () => {
    const { matchups } = await import("@/lib/practice");
    const one = cleanSession({ id: "s-1", startedAt: "2026-12-09T10:00:00Z", minutes: 30, blocks: [{ title: "Games · Marth", hits: 1, misses: 3, games: true, vs: "marth" }, { title: "Games", hits: 2, misses: 0, games: true, vs: "not-a-character" }] })!;
    const two = cleanSession({ id: "s-2", startedAt: "2026-12-10T10:00:00Z", minutes: 30, blocks: [{ title: "Games · Marth", hits: 2, misses: 1, games: true, vs: "marth" }, { title: "Games · Fox", hits: 1, misses: 0, games: true, vs: "fox" }, { title: "Drill", hits: 5, misses: 5, vs: "fox" }] })!;
    expect(one.blocks[1].vs).toBeUndefined();
    expect(two.blocks[2].vs).toBeUndefined();
    expect(matchups([one, two])).toEqual([{ vs: "marth", wins: 3, losses: 4 }, { vs: "fox", wins: 1, losses: 0 }]);
  });
});

describe("sharing a routine by link", () => {
  it("survives the round trip, accents and all, and rejects a broken link", async () => {
    const { encodeRoutine, decodeRoutine, drillTrend } = await import("@/lib/practice");
    const r = { id: "r-1234", name: "Défense ✓", blocks: [{ id: "b-1234", title: "SDI", minutes: 5, note: "Hold away", link: "/learn", count: true }] };
    const back = decodeRoutine(encodeRoutine(r))!;
    expect(back.name).toBe("Défense ✓");
    expect(back.blocks[0]).toMatchObject({ title: "SDI", minutes: 5, note: "Hold away", link: "/learn", count: true });
    expect(back.id).not.toBe("r-1234");
    expect(decodeRoutine("not-a-routine")).toBeNull();
    expect(drillTrend([], "x")).toEqual([]);
  });
});

describe("how it's adding up", () => {
  const s = (day: number, blocks: { title: string; minutes: number; hits?: number; misses?: number }[]) => cleanSession({ id: `sum-${day}`, startedAt: new Date(2026, 11, day, 12).toISOString(), minutes: blocks.reduce((a, b) => a + b.minutes, 0), blocks })!;
  it("totals the log, compares each drill's first session with its latest, and ranks where the time went", () => {
    const sum = addingUp([
      s(3, [{ title: "L-cancel", minutes: 5, hits: 9, misses: 1 }, { title: "Movement", minutes: 20 }]),
      s(1, [{ title: "L-cancel", minutes: 5, hits: 6, misses: 4 }, { title: "Wavedash", minutes: 5, hits: 1, misses: 1 }]),
      s(1, [{ title: "l-cancel ", minutes: 10, hits: 7, misses: 3 }]),
    ]);
    expect(sum).toMatchObject({ minutes: 45, sessions: 3, days: 2 });
    expect(new Date(sum.since).getDate()).toBe(1);
    expect(sum.drills).toEqual([{ title: "L-cancel", first: 0.6, latest: 0.9, sessions: 3 }]); // Wavedash has one session: nothing to compare
    expect(sum.time.map((x) => [x.title, x.minutes])).toEqual([["L-cancel", 20], ["Movement", 20], ["Wavedash", 5]]);
  });
  it("is empty for an empty log", () => {
    expect(addingUp([])).toEqual({ minutes: 0, sessions: 0, days: 0, since: "", drills: [], time: [] });
  });
});
