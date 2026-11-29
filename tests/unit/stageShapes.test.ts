// The stages as drawn (round 1034): read from each stage's collision in the game, at the stage's own scale
// (grGroundParam), their ledges must sit where the DI and kill maths put the stage's edges (IKneeData's numbers,
// lib/diSurvival.ts STAGES). Before round 1034 Battlefield, Yoshi's Story and Fountain of Dreams were drawn unscaled
// (a quarter to nearly half too wide).
import { describe, expect, it } from "vitest";
import { STAGES, STAGE_KEYS } from "@/lib/diSurvival";
import { STAGE_SHAPES } from "@/lib/stageShapes.data";

describe("the stages' shapes", () => {
  it("have their ledges at the stage's edges, one on each side", () => {
    for (const k of STAGE_KEYS) {
      const ledges = STAGE_SHAPES[k].ledges;
      expect(ledges.length, k).toBe(2);
      for (const [x] of ledges) expect(Math.abs(Math.abs(x) - STAGES[k].edge), k).toBeLessThan(0.1);
    }
  });
  it("fit inside their blast lines", () => {
    for (const k of STAGE_KEYS) {
      const xs = STAGE_SHAPES[k].body.map(([x]) => x);
      expect(Math.max(...xs), k).toBeLessThan(STAGES[k].right);
      expect(Math.min(...xs), k).toBeGreaterThan(STAGES[k].left);
    }
  });
});
