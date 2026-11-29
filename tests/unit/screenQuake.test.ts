// The screen shaking on hard hits (round 1058): which launches shake it, and the camera's path.
import { describe, expect, it } from "vitest";
import { quakeOffset, quakeSize } from "@/lib/screenQuake";

describe("screen shake", () => {
  it("shakes only for launches, harder from 50 and 70 frames of hitstun", () => {
    expect(quakeSize(31)).toBe(0);
    expect(quakeSize(32)).toBe(1);
    expect(quakeSize(49.9)).toBe(1);
    expect(quakeSize(50)).toBe(2);
    expect(quakeSize(70)).toBe(3);
  });

  it("follows the newest shake for 22 frames, then stops", () => {
    const q: [number, number][] = [[100, 1], [110, 3]];
    expect(quakeOffset(q, 99)).toEqual([0, 0]);
    expect(quakeOffset(q, 100)).toEqual([0, 0]);
    expect(quakeOffset(q, 102)).toEqual([0, 0.65]);
    expect(quakeOffset(q, 112)).toEqual([-0.42, 2.34]);
    expect(quakeOffset(q, 131)).toEqual([0.14, -0.03]);
    expect(quakeOffset(q, 132)).toEqual([0, 0]);
    expect(quakeOffset([], 5)).toEqual([0, 0]);
  });
});
