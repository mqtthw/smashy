// Steadier replay playback (round 1134): paints that come a little early or late still move whole game frames evenly.
import { describe, expect, it } from "vitest";
import { framePacer } from "@/lib/framePacer";

/** Game frames moved on each paint, as the replay player counts them (60 a second, whole frames, the rest carried). */
function framesPerPaint(dts: number[], speed = 1): number[] {
  const pace = framePacer();
  let carry = 0;
  return dts.map((dt) => {
    carry += (pace(dt) / 1000) * 60 * speed;
    const whole = Math.floor(carry + 1e-6);
    carry -= whole;
    return whole;
  });
}
// A 60 Hz screen's paints, each up to 1.2 ms early or late (a fixed pattern, so the test is the same every run).
const jitter = (hz: number, n: number) => Array.from({ length: n }, (_, i) => 1000 / hz + 1.2 * Math.sin(i * 2.7));

describe("frame pacing", () => {
  it("moves exactly one game frame a paint on a 60 Hz screen, however uneven the paints", () => {
    const moved = framesPerPaint(jitter(60, 600));
    expect(moved.slice(1).every((n) => n === 1)).toBe(true);
  });

  it("moves one game frame every second paint on a 120 Hz screen", () => {
    const moved = framesPerPaint(jitter(120, 600)).slice(10);
    expect(moved.every((n) => n === 0 || n === 1)).toBe(true);
    for (let i = 1; i < moved.length; i++) expect(moved[i] + moved[i - 1]).toBe(1);
  });

  it("catches up after a late paint (a dropped refresh) and plays half and double speed evenly", () => {
    const dts = jitter(60, 120);
    dts[60] = 1000 / 30;
    expect(framesPerPaint(dts)[60]).toBe(2);
    const half = framesPerPaint(jitter(60, 200), 0.5).slice(4);
    for (let i = 1; i < half.length; i++) expect(half[i] + half[i - 1]).toBe(1);
    expect(framesPerPaint(jitter(60, 200), 2).slice(1).every((n) => n === 2)).toBe(true);
  });

  it("doesn't jump far ahead after the tab was in the background", () => {
    const pace = framePacer();
    expect(pace(5000)).toBeLessThanOrEqual(260);
  });
});

describe("frame pacing's start", () => {
  it("isn't thrown by one slow first paint", () => {
    const dts = jitter(60, 120);
    dts[0] = 48;
    expect(framesPerPaint(dts).slice(2).every((n) => n === 1)).toBe(true);
  });
});
