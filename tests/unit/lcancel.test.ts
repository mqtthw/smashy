import { describe, expect, it } from "vitest";
import { LCANCEL_CHARS, LCANCEL_WINDOW } from "@/lib/lcancel.data";
import { FALL_MAX, FALL_MIN, fall, heightFor, judgeCancel, lagAfter, nextDrop, pressFrame } from "@/lib/lcancel";
import { seededStream } from "@/lib/arcadeChallenge";

describe("the L-cancel trainer", () => {
  it("falls by the character's gravity up to their falling speed, or at their fast-fall speed", () => {
    const fox = LCANCEL_CHARS.fox;
    const slow = fall(fox, 20, false);
    expect(slow[0]).toBeCloseTo(20 - 0.23);
    expect(slow[1]).toBeCloseTo(20 - 0.23 - 0.46);
    expect(slow.at(-1)).toBe(0);
    const fast = fall(fox, 20, true);
    expect(fast[0]).toBeCloseTo(20 - 3.4);
    expect(fast).toHaveLength(6); // 3.4 a frame: on the floor on the sixth
    expect(fast.length).toBeLessThan(slow.length);
    // Never faster than the falling speed.
    const long = fall(fox, 200, false);
    for (let i = 1; i < long.length - 1; i++) expect(long[i - 1] - long[i]).toBeLessThanOrEqual(fox.fall + 1e-9);
  });

  it("counts a press on the landing frame or the six before it", () => {
    expect(LCANCEL_WINDOW).toBe(7);
    expect(judgeCancel(30, 30)).toEqual({ kind: "in", before: 0 });
    expect(judgeCancel(30, 24)).toEqual({ kind: "in", before: 6 });
    expect(judgeCancel(30, 23)).toEqual({ kind: "early", by: 1 });
    expect(judgeCancel(30, 10)).toEqual({ kind: "early", by: 14 });
    expect(judgeCancel(30, 31)).toEqual({ kind: "late", by: 1 });
    expect(judgeCancel(30, null)).toEqual({ kind: "missed" });
  });

  it("halves the landing lag, rounded down", () => {
    expect(lagAfter(15, true)).toBe(7);
    expect(lagAfter(22, true)).toBe(11);
    expect(lagAfter(22, false)).toBe(22);
    expect(lagAfter(1, true)).toBe(1);
  });

  it("deals falls long enough to time, never the same aerial twice running", () => {
    const rand = seededStream(7);
    let last = null;
    for (let i = 0; i < 300; i++) {
      const d = nextDrop(rand, last);
      expect(d.land).toBe(d.ys.length);
      expect(d.land).toBeGreaterThanOrEqual(FALL_MIN);
      expect(d.land).toBeLessThanOrEqual(FALL_MAX);
      expect(d.lag).toBe(LCANCEL_CHARS[d.who].lag[d.move]);
      if (last) expect(d.who === last.who && d.move === last.move).toBe(false);
      last = d;
    }
  });

  it("starts a fall from the height that makes it last the frames asked for", () => {
    for (const c of Object.values(LCANCEL_CHARS)) for (const fast of [true, false]) for (const n of [20, 27, 34]) expect(fall(c, heightFor(c, n, fast), fast)).toHaveLength(n);
  });

  it("counts a press in frames of the fall, less the screen's delay", () => {
    expect(pressFrame(1000, 1000)).toBe(1);
    expect(pressFrame(1000, 1000 + (1000 / 60) * 13.5)).toBe(11); // on its 14th frame, three taken off
  });
});
