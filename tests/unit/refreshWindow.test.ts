// When an open start.gg bracket keeps asking for news (lib/brackets/refreshWindow.ts).
import { describe, expect, it } from "vitest";
import { movesOn, refreshWindow } from "@/lib/brackets/refreshWindow";
import type { Bracket } from "@/lib/brackets/types";

const HOUR = 3600;
const START = 1_800_000_000;
const bracket = (over: { startAt?: number; endAt?: number; pool?: number; sets?: { state: string; completedAt: number | null }[]; finished?: boolean; groups?: number }) =>
  ({
    event: { startAt: over.startAt ?? null, endAt: over.endAt ?? null, groups: Array.from({ length: over.groups ?? 1 }, (_, i) => ({ id: String(i + 1) })) },
    poolStartAt: over.pool ?? null,
    groupId: "1",
    finished: over.finished ?? false,
    rounds: [{ sets: over.sets ?? [{ state: "pending", completedAt: null }] }],
  }) as unknown as Bracket;

describe("refreshWindow", () => {
  it("waits until 2 hours before the start, and stops 12 hours after the end", () => {
    expect(refreshWindow(bracket({ startAt: START, endAt: START + 48 * HOUR }))).toEqual({ from: START - 2 * HOUR, until: START + 60 * HOUR });
  });
  it("opens a later pool with the event (its players come from the pools before it), and closes it by its own start", () => {
    expect(refreshWindow(bracket({ startAt: START, pool: START + 24 * HOUR }))).toEqual({ from: START - 2 * HOUR, until: START + 96 * HOUR });
  });
  it("stops 3 days after the start when nobody says when it ends", () => {
    expect(refreshWindow(bracket({ startAt: START })).until).toBe(START + 72 * HOUR);
  });
  it("starts at once when sets are already being played, and late results keep it going", () => {
    const early = bracket({ startAt: START, endAt: START + HOUR, sets: [{ state: "completed", completedAt: START + 5 * HOUR }, { state: "pending", completedAt: null }] });
    expect(refreshWindow(early)).toEqual({ from: null, until: START + 17 * HOUR });
  });
  it("has no limits when no times are known", () => {
    expect(refreshWindow(bracket({}))).toEqual({ from: null, until: null });
  });
});

describe("movesOn", () => {
  it("only for a finished pool the link didn't name, in an event with others", () => {
    expect(movesOn(bracket({ finished: true, groups: 3 }), null)).toBe(true);
    expect(movesOn(bracket({ finished: true, groups: 3 }), "1")).toBe(false);
    expect(movesOn(bracket({ finished: true, groups: 1 }), null)).toBe(false);
    expect(movesOn(bracket({ finished: false, groups: 3 }), null)).toBe(false);
  });
});
