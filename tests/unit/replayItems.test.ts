// Projectiles from the disc in the replay player (round 1102): how long a laser has been out, and how long it's drawn.
import { describe, expect, it } from "vitest";
import { itemAge, rayScale } from "@/lib/replayItems";
import type { WatchItem } from "@/lib/replayWatch";

const laser = (x: number, y = 10, vx = 7): WatchItem => ({ type: 54, x, y, vx, vy: 0, charge: 0 });

describe("replay projectiles from the disc", () => {
  it("counts the frames an item has been out by following it back along its path", () => {
    // A laser out on frames 2, 3 and 4, moving 7 a frame; another kind nearby doesn't count.
    const frames: WatchItem[][] = [[], [], [laser(0)], [laser(7), { ...laser(0), type: 79 }], [laser(14)]];
    expect(itemAge(frames, 2, frames[2][0])).toBe(1);
    expect(itemAge(frames, 3, frames[3][0])).toBe(2);
    expect(itemAge(frames, 4, frames[4][0])).toBe(3);
    // A second laser fired later isn't taken for the first.
    const two: WatchItem[][] = [[laser(0)], [laser(7)], [laser(14), laser(0)]];
    expect(itemAge(two, 2, two[2][1])).toBe(1);
    expect(itemAge(two, 2, two[2][0], 2)).toBe(2); // stops at the most asked for
  });

  it("stretches a ray as the game does: speed / 11.25 a frame, up to its limit", () => {
    const ray = { limit: 3, divisor: 11.25 };
    expect(rayScale(1, 7, ray)).toBeCloseTo(7 / 11.25);
    expect(rayScale(2, -7, ray)).toBeCloseTo(14 / 11.25);
    expect(rayScale(10, 7, ray)).toBe(3);
    expect(rayScale(1, 0, ray)).toBeGreaterThan(0);
  });
});
