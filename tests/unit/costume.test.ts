// Costume colours (round 1047): a costume's table turns into a lookup that recolours the first costume's pictures.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookupFor } from "@/lib/costume";
import { REPLAY_CHARACTERS } from "@/lib/replayFigures";

const BINS: [number, number, number] = [24, 4, 4];
const at = (lut: Uint8Array, r: number, g: number, b: number) => {
  const k = ((r >> 3) << 10 | (g >> 3) << 5 | (b >> 3)) * 3;
  return [lut[k], lut[k + 1], lut[k + 2]];
};

describe("costume colours", () => {
  it("leaves colours alone that the table doesn't change", () => {
    const lut = lookupFor([], BINS);
    const [r, g, b] = at(lut, 200, 40, 40);
    expect(Math.abs(r - 200)).toBeLessThan(10);
    expect(Math.abs(g - 40)).toBeLessThan(10);
    expect(Math.abs(b - 40)).toBeLessThan(10);
    expect(at(lut, 0, 0, 0)).toEqual([0, 0, 0]);
  });

  it("turns a bin's colours to the bin's new hue and brightness", () => {
    // Pure strong green (hue 1/3, saturation 1, bright): bin = 8 * 16 + 3 * 4 + 3. To red (hue 0), full saturation, as bright.
    const bin = 8 * 16 + 3 * 4 + 3;
    const lut = lookupFor([bin, 0, 255, 64], BINS);
    const [r, g, b] = at(lut, 0, 248, 0);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(20);
    expect(b).toBeLessThan(20);
    // Black stays black.
    expect(at(lut, 0, 0, 0)).toEqual([0, 0, 0]);
  });

  it.skipIf(!existsSync("public/outlines/melee/replay/costumes.json"))("has every replay character's costumes", () => {
    const data = JSON.parse(readFileSync("public/outlines/melee/replay/costumes.json", "utf8")) as { costumes: Record<string, unknown[]> };
    for (const who of new Set([...REPLAY_CHARACTERS, "nana"])) if (who !== "game-and-watch") expect(data.costumes[who]?.length, who).toBeGreaterThanOrEqual(3);
  });
});
