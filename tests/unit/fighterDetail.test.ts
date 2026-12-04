// The plain fighter look (round 1154): outlines unless this browser switched "Fighter details" on.
import { afterEach, describe, expect, it } from "vitest";
import { alwaysFighterDetail, fighterDetail, picturesReady, spriteReady, type Outlines } from "@/lib/outlines";

afterEach(() => alwaysFighterDetail(false));

describe("fighter details", () => {
  it("is off where there's no browser, and on for the link-preview page", () => {
    expect(fighterDetail()).toBe(false);
    alwaysFighterDetail(true);
    expect(fighterDetail()).toBe(true);
  });

  it("the plain look waits for no pictures and has no in-between poses", () => {
    const o = { base: "/x/", sprites: { sheets: ["a.webp"], frames: { "anim~1": [[0, 0, 0, 1, 1, 0, 0]], wait: [[0, 0, 0, 1, 1, 0, 0]] } }, states: {} } as unknown as Outlines;
    expect(picturesReady(o, "wait")).toBe(true);
    expect(spriteReady(o, "anim~1", 0)).toBe(false);
  });
});
