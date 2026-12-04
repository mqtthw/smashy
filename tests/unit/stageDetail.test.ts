import { describe, expect, it } from "vitest";
import { movingPlatforms, stageDetail } from "@/lib/stageDraw";

describe("the plain stage look (round 1150)", () => {
  it("is what's drawn unless details were switched on (and always on the server)", () => {
    expect(stageDetail()).toBe(false);
  });
  it("adds Fountain's three platforms, the side ones at the replay's heights", () => {
    expect(movingPlatforms("fd")).toEqual([]);
    const rest = movingPlatforms("fountain");
    expect(rest[0]).toEqual([[-14.25, 42.75], [14.25, 42.75]]);
    expect(rest[1]).toEqual([[-49.5, 16.125], [-21, 16.125]]);
    expect(rest[2]).toEqual([[21, 22.125], [49.5, 22.125]]);
    // A fighter on the right platform at its height 35 stands at 27.375 (measured in a replay).
    expect(movingPlatforms("fountain", { fodLeft: 0, fodRight: 35 })).toEqual([[[-14.25, 42.75], [14.25, 42.75]], [[21, 27.375], [49.5, 27.375]]]);
  });
});

describe("what moves in the plain look (round 1151)", () => {
  it("puts Yoshi's Story's cloud where a fighter stood on it in a replay", async () => {
    const { randallAt } = await import("@/lib/stageDraw");
    // Lunar replay, frame 5266: a fighter standing at (93.53, -16.26) on the cloud's climb.
    const [[x1, y], [x2, y2]] = randallAt(5266 + 123);
    expect(y).toBe(y2);
    expect(Math.abs(y - -16.26)).toBeLessThan(0.15);
    expect(x1).toBeLessThan(93.53);
    expect(x2).toBeGreaterThan(93.53);
    // It comes round every 1,200 frames.
    expect(randallAt(5266 + 123 + 1200)).toEqual(randallAt(5266 + 123));
    expect(movingPlatforms("yoshis")).toEqual([]);
    expect(movingPlatforms("yoshis", undefined, 300)).toEqual([randallAt(300)]);
  });
  it("draws Pokémon Stadium's form on the frame, squashed and lifted as the game does", async () => {
    const { stadiumPlain } = await import("@/lib/stageDraw");
    const { STAGE_SHAPES } = await import("@/lib/stageShapes.data");
    const normal = stadiumPlain(STAGE_SHAPES.stadium, [{ key: "stadiumNormal", sy: 1, ty: 0 }]);
    expect(normal.floor).toBe(true);
    expect(normal.shape.platforms).toEqual([]);
    expect(normal.lines).toEqual([[[-55, 25], [-25, 25]], [[25, 25], [55, 25]]]);
    const sinking = stadiumPlain(STAGE_SHAPES.stadium, [{ key: "stadiumNormal", sy: 0.5, ty: -2 }, { key: "stadiumFire", sy: 0.05, ty: -10 }]);
    expect(sinking.floor).toBe(false);
    expect(sinking.lines[0]).toEqual([[-55, 10.5], [-25, 10.5]]);
    expect(sinking.lines.length).toBeGreaterThan(30);
  });
});
