import { describe, expect, it } from "vitest";
import { drawFrameAt, frameAt } from "@/lib/frameLoop";

/** How many frames are shown twice and how many are skipped over a run of paints. */
function hitches(paints: number[], at: (ms: number) => number) {
  let repeated = 0;
  let skipped = 0;
  for (let i = 1; i < paints.length; i++) {
    const d = at(paints[i]) - at(paints[i - 1]);
    if (d === 0) repeated++;
    else if (d > 1) skipped += d - 1;
  }
  return { repeated, skipped };
}

describe("drawFrameAt", () => {
  it("draws one new frame a paint on a 60 Hz screen whose paints come a hair early or late", () => {
    // Paints every 1/60 s from the start, each up to 0.3 ms off (a fixed pattern, so the test is repeatable).
    const paints = Array.from({ length: 600 }, (_, i) => (i * 1000) / 60 + (i === 0 ? 0 : ((i * 7) % 5 - 2) * 0.15));
    expect(hitches(paints, drawFrameAt)).toEqual({ repeated: 0, skipped: 0 });
    // The plain count is what stuttered.
    expect(hitches(paints, frameAt).repeated).toBeGreaterThan(50);
  });

  it("is steady on 90, 120 and 144 Hz screens too: no frame skipped, each shown for its share of paints", () => {
    for (const hz of [90, 120, 144]) {
      const paints = Array.from({ length: 720 }, (_, i) => (i * 1000) / hz + (i === 0 ? 0 : ((i * 7) % 5 - 2) * 0.15));
      const exact = Array.from({ length: 720 }, (_, i) => (i * 1000) / hz + 0.01);
      expect(hitches(paints, drawFrameAt)).toEqual(hitches(exact, frameAt));
    }
  });

  it("starts on frame 0 and is never ahead by a whole frame", () => {
    expect(drawFrameAt(0)).toBe(0);
    expect(drawFrameAt(12)).toBe(0);
    expect(drawFrameAt(1000 / 60)).toBe(1);
    expect(drawFrameAt(1000)).toBe(60);
  });
});
