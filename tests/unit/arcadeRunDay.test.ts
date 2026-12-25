import { describe, expect, it } from "vitest";
import { runDay, savedRun } from "@/lib/arcade";

describe("the day a gauntlet run is on", () => {
  it("is today before a run starts", () => {
    expect(runDay("", 0, 28)).toEqual({ day: 28, archived: 0 });
  });
  it("stays the day the run started on when the day changes part way through", () => {
    const { day } = runDay("", 28, 29);
    expect(day).toBe(28);
    // ... so the answers given so far are still this run's.
    expect(savedRun(JSON.stringify({ day: 28, answers: [true, false, true] }), day)).toEqual([true, false, true]);
  });
  it("is an earlier day when the address asks for one", () => {
    expect(runDay("?day=7", 0, 28)).toEqual({ day: 7, archived: 7 });
    expect(runDay("?day=7", 0, 29)).toEqual({ day: 7, archived: 7 });
  });
  it("doesn't turn today's run into an old day's when its own number is in the address", () => {
    expect(runDay("?day=28", 28, 29)).toEqual({ day: 28, archived: 0 });
  });
});
