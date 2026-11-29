// Live stages' moving joints (round 1065): keyframes played and joint matrices built as the disc tools do.
import { describe, expect, it } from "vitest";
import { boneMatrices } from "@/lib/liveStage";

describe("live stage bones", () => {
  // One part: a root that slides right 10 units over 100 frames (linear), a child turning a quarter turn about Z.
  const meta = {
    parts: {
      "1": {
        loop: 100,
        joints: [
          { p: -1, r: [0, 0, 0], t: [0, 0, 0], s: [1, 1, 1], k: { "5": [[0, 0, 0, 0, 2], [100, 10, 0, 0, 2]] } },
          { p: 0, r: [0, 0, Math.PI / 2], t: [0, 5, 0], s: [1, 1, 1] },
        ],
      },
    },
    bones: [[1, 1]] as [number, number][],
  };

  it("leaves bone 0 still and moves a bone by its joint and its parent's track", () => {
    const m = boneMatrices(meta, 50);
    expect(Array.from(m.slice(0, 16))).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const b = m.slice(16, 32);
    // Moved: x 5 (halfway along the root's slide), y 5 (the child's own place).
    expect(b[12]).toBeCloseTo(5);
    expect(b[13]).toBeCloseTo(5);
    // Turned a quarter: its x axis now points up.
    expect(b[0]).toBeCloseTo(0);
    expect(b[1]).toBeCloseTo(1);
  });

  it("loops", () => {
    expect(boneMatrices(meta, 150)[28]).toBeCloseTo(5);
    expect(boneMatrices(meta, 100)[28]).toBeCloseTo(0);
  });
});
