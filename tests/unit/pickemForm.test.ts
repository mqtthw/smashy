import { describe, expect, it } from "vitest";
import { samePicks, usablePicks } from "@/lib/pickemForm";

describe("pick'em form", () => {
  it("drops saved players who can't be picked anymore, champion included", () => {
    const pickable = new Set(["1", "2", "3"]);
    expect(usablePicks({ champion: "9", top8: ["9", "1", "2"] }, pickable)).toEqual({ champion: null, top8: ["1", "2"] });
    expect(usablePicks({ champion: "1", top8: ["1", "2"] }, pickable)).toEqual({ champion: "1", top8: ["1", "2"] });
    expect(usablePicks(null, pickable)).toEqual({ champion: null, top8: [] });
  });

  it("compares picks whatever their order", () => {
    expect(samePicks({ champion: "1", top8: ["2", "1"] }, { champion: "1", top8: ["1", "2"] })).toBe(true);
    expect(samePicks({ champion: "2", top8: ["1", "2"] }, { champion: "1", top8: ["1", "2"] })).toBe(false);
    expect(samePicks({ champion: "1", top8: ["1"] }, { champion: "1", top8: ["1", "2"] })).toBe(false);
    expect(samePicks({ champion: "1", top8: ["1", "3"] }, { champion: "1", top8: ["1", "2"] })).toBe(false);
  });
});
