import { describe, expect, it } from "vitest";
import { seededStream } from "@/lib/arcadeChallenge";
import { heldFrames, hopFlight, judgeHop, nextHopper } from "@/lib/shortHop";
import { HOP_CHARS } from "@/lib/shortHop.data";

describe("the short hop trainer", () => {
  it("is a short hop when the button is let go before the jump squat ends", () => {
    expect(judgeHop(3, 2).short).toBe(true);
    expect(judgeHop(3, 0).short).toBe(true);
    expect(judgeHop(3, 3).short).toBe(false);
    expect(judgeHop(6, 5).short).toBe(true);
    expect(judgeHop(3, null).short).toBe(false);
  });

  it("counts a hold in whole frames", () => {
    expect(heldFrames(49)).toBe(2);
    expect(heldFrames(50.1)).toBe(3);
    expect(heldFrames(0)).toBe(0);
  });

  it("flies lower and shorter on a hop than on a jump, for every character", () => {
    for (const c of Object.values(HOP_CHARS)) {
      const hop = hopFlight(c, true);
      const jump = hopFlight(c, false);
      expect(Math.max(...hop)).toBeLessThan(Math.max(...jump));
      expect(hop.length).toBeLessThan(jump.length);
      expect(hop.at(-1)).toBe(0);
      expect(hop[0]).toBeCloseTo(c.hop);
    }
    // Fox's full jump: about 31 units up (3.68 a frame, less 0.23 each frame).
    expect(Math.max(...hopFlight(HOP_CHARS.fox, false))).toBeCloseTo(31.28, 1);
  });

  it("never picks the same character twice running", () => {
    const rand = seededStream(3);
    let last = null;
    for (let i = 0; i < 200; i++) {
      const who = nextHopper(rand, last);
      expect(who).not.toBe(last);
      last = who;
    }
  });
});
