import { describe, expect, it } from "vitest";
import { FLOOR_OPTIONS, nextFloor, optionState } from "@/lib/floorRead";

describe("the getup and dodge trainers (round 1387)", () => {
  it("rolls toward the side named, whichever way the fighter faces", () => {
    expect(optionState("getup", "right", false)).toBe("GetupF");
    expect(optionState("getup", "right", true)).toBe("GetupB");
    expect(optionState("dodge", "left", false)).toBe("RollB");
    expect(optionState("dodge", "left", true)).toBe("RollF");
    expect(optionState("dodge", "spot", true)).toBe("Spot");
    expect(optionState("getup", "attack", false)).toBe("GetupAttack");
  });
  it("only picks a mode's own options, never the same fighter twice in a row", () => {
    for (const mode of ["getup", "dodge"] as const) {
      let last = nextFloor(mode, Math.random);
      for (let i = 0; i < 200; i++) {
        const next = nextFloor(mode, Math.random, last);
        expect(next.who).not.toBe(last.who);
        expect(FLOOR_OPTIONS[mode]).toContain(next.option);
        last = next;
      }
    }
  });
});
