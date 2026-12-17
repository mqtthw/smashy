import { describe, expect, it } from "vitest";
import { airY, jumpSpeed, nextLedge } from "@/lib/ledge";

describe("the ledge trainer (round 1386)", () => {
  it("rises to the jump's height, then comes down no faster than the top fall speed", () => {
    const g = 0.1;
    const v = jumpSpeed(30, g);
    const peak = Math.max(...Array.from({ length: 200 }, (_, t) => airY(t, v, g, 2)));
    expect(peak).toBeGreaterThan(29);
    expect(peak).toBeLessThan(31.5);
    expect(airY(300, v, g, 2) - airY(301, v, g, 2)).toBeCloseTo(2, 5);
  });
  it("lets go from still: falling only", () => {
    expect(airY(0, 0, 0.1, 2)).toBe(0);
    expect(airY(10, 0, 0.1, 2)).toBeLessThan(0);
    expect(airY(10.5, 0, 0.1, 2)).toBeLessThan(airY(10, 0, 0.1, 2));
  });
  it("never hangs with the same fighter twice in a row", () => {
    let last = nextLedge(Math.random);
    for (let i = 0; i < 200; i++) {
      const next = nextLedge(Math.random, last);
      expect(next.who).not.toBe(last.who);
      expect(next.hangMs).toBeGreaterThanOrEqual(500);
      last = next;
    }
  });
});
