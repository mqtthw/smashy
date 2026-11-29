// Melee's HUD (round 1045): the damage colour and the stock icon picked as the game picks them.
import { describe, expect, it } from "vitest";
import { damageColour, EXTERNAL_OF, stockCell } from "@/lib/meleeHud";
import { REPLAY_CHARACTERS } from "@/lib/replayFigures";

describe("Melee's HUD", () => {
  it("tints the damage from white to dark red by 300%, as main.dol's two colours say", () => {
    expect(damageColour(0)).toEqual([255, 255, 255]);
    expect(damageColour(150)).toEqual([168, 128, 128]);
    expect(damageColour(300)).toEqual([80, 0, 0]);
    expect(damageColour(999)).toEqual([80, 0, 0]);
    expect(damageColour(-5)).toEqual([255, 255, 255]);
    expect(damageColour(84.9)).toEqual(damageColour(84));
  });

  it("picks the stock icon by the game's frame rule (decomp gm_80168B34)", () => {
    expect(stockCell(2, 1, 0)).toEqual([2, 0]); // Fox, first costume
    expect(stockCell(2, 1, 3)).toEqual([2, 3]); // Fox, fourth costume
    expect(stockCell(20, 22, 1)).toEqual([19, 1]); // Falco: one less after Sheik
    expect(stockCell(25, 25, 0)).toEqual([24, 0]); // Ganondorf
    expect(stockCell(18, 19, 0)).toEqual([18, 0]); // Zelda as Zelda
    expect(stockCell(18, 7, 2)).toEqual([25, 2]); // Zelda turned into Sheik
    expect(stockCell(19, 7, 0)).toEqual([25, 0]); // Sheik
    expect(stockCell(19, 19, 0)).toEqual([18, 0]); // Sheik turned into Zelda
    expect(stockCell(14, 10, 1)).toEqual([14, 1]); // Ice Climbers
  });

  it("knows each character's external number from the replay's internal one (older clips)", () => {
    expect(EXTERNAL_OF).toHaveLength(REPLAY_CHARACTERS.length);
    const at = (name: string) => EXTERNAL_OF[REPLAY_CHARACTERS.indexOf(name as (typeof REPLAY_CHARACTERS)[number])];
    expect(at("mario")).toBe(8);
    expect(at("fox")).toBe(2);
    expect(at("captain-falcon")).toBe(0);
    expect(at("sheik")).toBe(19);
    expect(at("roy")).toBe(23);
    expect(stockCell(-1, 1, 0)).toEqual([2, 0]); // a clip saved before round 1045: Fox from the drawn character
  });
});

import { clockParts } from "@/lib/meleeHud";

describe("the game's clock (round 1050)", () => {
  it("counts down in minutes, seconds and hundredths, the hundredths 0-99 across each second's 60 frames", () => {
    expect(clockParts(480, -50)).toEqual({ m: 8, s: 0, cs: 0 });
    expect(clockParts(480, 0)).toEqual({ m: 8, s: 0, cs: 0 });
    expect(clockParts(480, 1)).toEqual({ m: 7, s: 59, cs: 99 });
    expect(clockParts(480, 30)).toEqual({ m: 7, s: 59, cs: 50 });
    expect(clockParts(480, 1187)).toEqual({ m: 7, s: 40, cs: 22 });
    expect(clockParts(480, 99999)).toEqual({ m: 0, s: 0, cs: 0 });
    expect(clockParts(null, 10)).toBeNull();
  });
});

import { damageLayout, damageOffset } from "@/lib/meleeHud";

describe("the damage's layout and motion (round 1056)", () => {
  it("puts the pieces where the game's HUD model has them, a 1 pulling its neighbours in", () => {
    expect(damageLayout(0)).toEqual([[0, 1.62, 0], [10, 5.041, -0.667]]);
    expect(damageLayout(47)).toEqual([[4, -1.53, 0], [7, 1.62, 0], [10, 5.041, -0.667]]);
    const l = damageLayout(111);
    expect(l.map((p) => p[0])).toEqual([1, 1, 1, 10]);
    expect(l[0][1]).toBeCloseTo(-4.68 + 3 * 0.5069);
    expect(l[1][1]).toBeCloseTo(-1.53 + 2 * 0.5069);
    expect(l[3][1]).toBeCloseTo(5.041 - 0.5069);
    expect(damageLayout(105).map((p) => p[0])).toEqual([1, 0, 5, 10]);
  });

  it("shakes for 9 frames after a hit, harder for more damage, never less than 0.2028 off", () => {
    for (const age of [0, 4, 8]) {
      const [x, y] = damageOffset({ shake: { age, damage: 3 }, seed: 5 }, 1);
      expect(Math.abs(x)).toBeGreaterThanOrEqual(0.2028);
      expect(Math.abs(x)).toBeLessThanOrEqual(0.2028 + 0.3042);
      expect(Math.abs(y)).toBeGreaterThanOrEqual(0.2028);
    }
    expect(damageOffset({ shake: { age: 9, damage: 30 }, seed: 5 }, 1)).toEqual([0, 0]);
    const big = damageOffset({ shake: { age: 2, damage: 40 }, seed: 5 }, 0);
    expect(Math.abs(big[0])).toBeLessThanOrEqual(1.5207 + 0.2028);
    expect(damageOffset({ shake: { age: 2, damage: 3 }, seed: 9 }, 0)).toEqual(damageOffset({ shake: { age: 2, damage: 3 }, seed: 9 }, 0));
  });

  it("sends the digits flying up then falling when KO'd, starting the frame after", () => {
    const p = (age: number) => damageOffset({ ko: { age, percent: 80 }, seed: 3 }, 0);
    expect(p(0)).toEqual([0, 0]);
    expect(p(1)).toEqual([0, 0]);
    const [x5, y5] = p(5);
    expect(Math.abs(x5)).toBeGreaterThan(4 * 0.3);
    expect(y5).toBeGreaterThan(4 * 1.2 - 0.2028 * 6);
    expect(p(60)[1]).toBeLessThan(0);
  });
});
