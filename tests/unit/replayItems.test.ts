// Projectiles from the disc in the replay player (round 1102): how long a laser has been out, and how long it's drawn.
import { describe, expect, it } from "vitest";
import { angleToNearest, grownSize, hopTurn, itemAge, itemFrame, onceFrame, rayScale } from "@/lib/replayItems";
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

  // Round 1114: animated kinds, charged shots and PK Thunder's tail.
  it("steps an animated kind's frames round and round, before the game's first frame too", () => {
    expect([0, 1, 2, 3, 4].map((f) => itemFrame(f, 3))).toEqual([0, 1, 2, 0, 1]);
    expect(itemFrame(-1, 3)).toBe(2);
    expect(itemFrame(-123, 16)).toBe(5);
    expect(itemFrame(7, 0)).toBe(0);
  });

  it("plays a blast's frames once, by how long it has been out, and holds the last", () => {
    expect([1, 2, 3, 24, 25, 90].map((age) => onceFrame(age, 24))).toEqual([0, 1, 2, 23, 23, 23]);
    expect(onceFrame(0, 24)).toBe(0);
    // A blast stays where it is: its age is counted with no speed.
    const blast: WatchItem = { type: 109, x: 5, y: 5, vx: 0, vy: 0, charge: 0 };
    const frames: WatchItem[][] = [[], [blast], [blast], [blast]];
    expect(onceFrame(itemAge(frames, 3, blast, 24), 24)).toBe(2);
  });

  it("sizes a charged shot between its two sizes", () => {
    expect(grownSize([0.5, 2], 0)).toBe(0.5);
    expect(grownSize([0.5, 2], 1)).toBe(2);
    expect(grownSize([0.5, 2], 0.5)).toBeCloseTo(1.25);
    expect(grownSize([0.5, 2], 3)).toBe(2);
    expect(grownSize([0.5, 2], -1)).toBe(0.5);
  });

  it("turns a tail piece toward the nearest other piece of the bolt", () => {
    const piece = (type: number, x: number, y: number): WatchItem => ({ type, x, y, vx: 0, vy: 0, charge: 0 });
    const me = piece(70, 0, 0);
    // The nearest is straight up (the game's y runs up, the canvas's down): a quarter turn anticlockwise on the canvas.
    const now = [me, piece(69, 0, 4), piece(71, 10, 0), piece(54, 1, 0)];
    expect(angleToNearest(now, me, [69, 70, 71, 72, 73])).toBeCloseTo(-Math.PI / 2);
    expect(angleToNearest([me, piece(71, 5, 0)], me, [69, 70, 71])).toBeCloseTo(0);
    expect(angleToNearest([me, piece(54, 1, 0)], me, [69, 70, 71])).toBeNull();
  });

  it("turns what a Thunder Jolt hops along by where the jolt goes (round 1120)", () => {
    // The hop model stays put from frame 10; the jolt rides a circle of 10 units that starts along the ground.
    const run = (side: 1 | -1, slope = 0): WatchItem[][] => {
      const frames: WatchItem[][] = Array.from({ length: 10 }, () => []);
      for (let k = 0; k <= 12; k++) {
        const a = (2 * Math.PI * k) / 24;
        const [px, py] = [10 * (1 - Math.cos(a)), 10 * Math.sin(a)];
        const [x, y] = [px * Math.cos(slope) - py * Math.sin(slope), px * Math.sin(slope) + py * Math.cos(slope)];
        frames.push([{ type: 90, x: 5, y: 0, vx: 0, vy: 0, charge: 0 }, { type: 89, x: 5 + side * x, y, vx: 0, vy: 0, charge: 0 }]);
      }
      return frames;
    };
    const right = run(1);
    expect(hopTurn(right, 10, right[10][0], [89, 91])).toMatchObject({ age: 0, mirror: false });
    expect(hopTurn(right, 10, right[10][0], [89, 91]).turn).toBeCloseTo(0);
    expect(hopTurn(right, 19, right[19][0], [89, 91]).age).toBe(9);
    const left = run(-1);
    expect(hopTurn(left, 14, left[14][0], [89, 91]).mirror).toBe(true);
    expect(hopTurn(left, 14, left[14][0], [89, 91]).turn).toBeCloseTo(0);
    const uphill = run(1, 0.3);
    expect(hopTurn(uphill, 12, uphill[12][0], [89, 91]).turn).toBeCloseTo(0.3);
    // No jolt to read it from: flat ground, heading right.
    const alone: WatchItem[][] = [[{ type: 90, x: 0, y: 0, vx: 0, vy: 0, charge: 0 }]];
    expect(hopTurn(alone, 0, alone[0][0], [89, 91])).toEqual({ age: 0, mirror: false, turn: 0 });
  });
});
