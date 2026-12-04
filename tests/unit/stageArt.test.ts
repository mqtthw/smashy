// The stages as the game draws them (round 1044): one picture for each of the six stages the games and the replay
// player use, lined up round the stage (its blast lines inside the picture), at 4 pixels a game unit. The pictures
// aren't in the public copy, so the file checks are skipped there.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGES } from "@/lib/diSurvival";
import { STAGE_ART } from "@/lib/stageArt.data";
import { STAGE_SHAPES } from "@/lib/stageShapes.data";
import { WATCH_STAGES } from "@/lib/replayWatch";

describe("stage pictures (round 1044)", () => {
  it("has one for every stage the replay player and the games draw", () => {
    const keys = Object.keys(STAGE_ART).sort();
    expect(keys).toEqual(Object.keys(STAGE_SHAPES).sort());
    expect(keys).toEqual([...new Set(Object.values(WATCH_STAGES))].sort());
  });

  it("covers each stage out past its blast lines, at 4 pixels a unit", () => {
    for (const [key, art] of Object.entries(STAGE_ART)) {
      const blast = STAGES[key as keyof typeof STAGES];
      expect(art.left).toBeLessThanOrEqual(blast.left);
      expect(art.right).toBeGreaterThanOrEqual(blast.right);
      expect(art.bottom).toBeLessThanOrEqual(blast.bottom);
      expect(art.top).toBeGreaterThanOrEqual(blast.top);
      expect(art.w).toBe((art.right - art.left) * 4);
      expect(art.h).toBe((art.top - art.bottom) * 4);
      expect(art.sky.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    }
  });

  it.skipIf(!existsSync("public/outlines/melee/stages"))("has each picture", () => {
    for (const art of Object.values(STAGE_ART)) expect(existsSync(`public${art.url.split("?")[0]}`)).toBe(true);
  });
});
