import { describe, expect, it } from "vitest";
import { TECH_WINDOW } from "@/lib/tech.data";
import { frameAt, judgeTech, nextFall, wayState } from "@/lib/techUlt";

describe("the Ultimate tech trainers (round 1385)", () => {
  it("techs a press within the window before landing, or on the landing frame", () => {
    expect(judgeTech(50, 50)).toEqual({ result: "tech", gap: 0 });
    expect(judgeTech(50, 50 - (TECH_WINDOW - 1))).toEqual({ result: "tech", gap: TECH_WINDOW - 1 });
    expect(judgeTech(50, 50 - TECH_WINDOW)).toEqual({ result: "early", gap: TECH_WINDOW });
    expect(judgeTech(50, null)).toEqual({ result: "none", gap: null });
    expect(judgeTech(50, 51)).toEqual({ result: "none", gap: null });
  });
  it("counts frames from 1", () => {
    expect(frameAt(0)).toBe(1);
    expect(frameAt(16.7)).toBe(2);
  });
  it("rolls toward the side pressed, whichever way the fighter faces", () => {
    expect(wayState("right", false)).toBe("TechF");
    expect(wayState("right", true)).toBe("TechB");
    expect(wayState("left", false)).toBe("TechB");
    expect(wayState("in", true)).toBe("Tech");
    expect(wayState("miss", false)).toBe("Bounce");
  });
  it("never falls with the same fighter twice in a row, and lands on frame 40 to 79", () => {
    let last = nextFall(Math.random);
    for (let i = 0; i < 200; i++) {
      const next = nextFall(Math.random, last);
      expect(next.who).not.toBe(last.who);
      expect(next.land).toBeGreaterThanOrEqual(40);
      expect(next.land).toBeLessThan(80);
      last = next;
    }
  });
});
