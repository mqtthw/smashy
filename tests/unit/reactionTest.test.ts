import { describe, expect, it } from "vitest";
import { REACT_MIN, SCREEN_FRAMES, WAIT_MAX, WAIT_MIN, judge, medianFrames, nextRound, reactableMoves } from "@/lib/reactionTest";
import type { MoveData } from "@/lib/meleeMoves.data";

const move = (start: number): MoveData => ({ start, end: start + 3, total: start + 30, damage: 10, hits: [[start, start + 3, 10]], kill: null });
// A moment safely inside that frame of the player's own time (the screen's delay is taken off what was measured).
const at = (frames: number) => ((frames + SCREEN_FRAMES) * 1000) / 60 + 1;

describe("react", () => {
  it("only uses moves you can react to, never grabs", () => {
    const list = reactableMoves();
    expect(list.length).toBeGreaterThan(5);
    for (const m of list) {
      expect(m.data.start).toBeGreaterThanOrEqual(REACT_MIN);
      expect(["grab", "dashGrab"]).not.toContain(m.move);
    }
    expect(list.some((m) => m.who === "ganondorf" && m.move === "usmash")).toBe(true);
    const fake = reactableMoves({ fox: { usmash: move(7), fsmash: move(15), grab: move(20), dair: move(16) } });
    expect(fake.map((m) => [m.move, m.air])).toEqual([["fsmash", false], ["dair", true]]);
  });

  it("waits a random time and doesn't repeat the last move", () => {
    const list = reactableMoves();
    expect(nextRound(list, () => 0).wait).toBe(WAIT_MIN);
    expect(nextRound(list, () => 0.9999).wait).toBeLessThanOrEqual(WAIT_MAX);
    const first = nextRound(list, () => 0).move;
    expect(nextRound(list, () => 0, first).move).not.toBe(first);
  });

  it("judges a press by the frame it came on", () => {
    const m = move(15);
    expect(judge(m, null, 500)).toEqual({ kind: "early" });
    expect(judge(m, 1000, 900)).toEqual({ kind: "early" });
    expect(judge(m, 1000, null)).toEqual({ kind: "missed" });
    // On the move's 14th frame (13 frames after its first), the hit isn't out yet; on its 15th it is.
    expect(judge(m, 1000, 1000 + at(13))).toEqual({ kind: "in", frames: 13 });
    expect(judge(m, 1000, 1000 + at(14))).toEqual({ kind: "late", frames: 14 });
    // Round 1348: a press right as it shows counts as frame 0, never less.
    expect(judge(m, 1000, 1010)).toEqual({ kind: "in", frames: 0 });
  });

  it("gives the middle reaction time of the rounds pressed after the move started", () => {
    expect(medianFrames([{ kind: "early" }, { kind: "missed" }])).toBeNull();
    expect(medianFrames([{ kind: "in", frames: 12 }, { kind: "late", frames: 20 }, { kind: "in", frames: 14 }, { kind: "early" }])).toBe(14);
    expect(medianFrames([{ kind: "in", frames: 12 }, { kind: "in", frames: 15 }])).toBe(14);
  });
});
