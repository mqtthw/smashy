import { describe, expect, it } from "vitest";
import { toForget } from "@/lib/decodedImage";
import { frameAt } from "@/lib/frameLoop";

describe("toForget", () => {
  const e = (used: number, pixels: number) => ({ used, pixels });
  it("frees nothing while under the cap", () => {
    expect(toForget([["a", e(0, 10)], ["b", e(0, 10)]], 100_000, 30, 10_000)).toEqual([]);
  });
  it("frees the longest unused first, only as many as needed", () => {
    const list: [string, { used: number; pixels: number }][] = [["new", e(90_000, 20)], ["old", e(1_000, 20)], ["mid", e(50_000, 20)]];
    expect(toForget(list, 100_000, 40, 10_000)).toEqual(["old"]);
    expect(toForget(list, 100_000, 10, 10_000)).toEqual(["old", "mid", "new"]);
  });
  it("never frees a picture drawn in the last few seconds, even over the cap", () => {
    expect(toForget([["a", e(95_000, 50)], ["b", e(99_000, 50)]], 100_000, 10, 10_000)).toEqual([]);
  });
});

describe("frameAt", () => {
  it("counts the game's 60 frames a second", () => {
    expect(frameAt(0)).toBe(0);
    expect(frameAt(16)).toBe(0);
    expect(frameAt(17)).toBe(1);
    expect(frameAt(1000)).toBe(60);
  });
});

describe("recolourPixels (round 1063)", () => {
  it("swaps each colour through the table and leaves see-through pixels alone", async () => {
    const { recolourPixels } = await import("@/lib/costume");
    const lut = new Uint8Array(32768 * 3);
    const k = ((255 >> 3) << 10) * 3; // pure red's entry
    lut.set([1, 2, 3], k);
    const d = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 0]);
    recolourPixels(d, lut);
    expect([...d]).toEqual([1, 2, 3, 255, 255, 0, 0, 0]);
  });
  it("runs from its own source, as the worker runs it", async () => {
    const { recolourPixels } = await import("@/lib/costume");
    const again = new Function(`return (${recolourPixels.toString()})`)() as typeof recolourPixels;
    const d = new Uint8ClampedArray([8, 8, 8, 255]);
    const lut = new Uint8Array(32768 * 3).fill(9);
    again(d, lut);
    expect([...d]).toEqual([9, 9, 9, 255]);
  });
});

describe("strips (round 1069)", () => {
  it("leaves a picture that fits in one strip whole", async () => {
    const { strips } = await import("@/lib/decodedImage");
    expect(strips(1344)).toEqual([{ y: 0, h: 1344 }]);
  });
  it("covers a tall sheet, and every frame up to the overlap tall lies whole in the strip stripFor picks", async () => {
    const { strips, stripFor, STRIP, OVERLAP } = await import("@/lib/decodedImage");
    for (const height of [1345, 2578, 7326, 8159, 8192]) {
      const s = strips(height);
      expect(s[0].y).toBe(0);
      expect(s.at(-1)!.y + s.at(-1)!.h).toBe(height);
      for (let y = 0; y + 1 <= height; y += 7) {
        const h = Math.min(OVERLAP, height - y);
        const k = stripFor(y, STRIP, s.length);
        expect(y >= s[k].y && y + h <= s[k].y + s[k].h).toBe(true);
      }
    }
  });
});

describe("anyInk (round 1144)", () => {
  it("is false only when every pixel is fully see-through", async () => {
    const { anyInk } = await import("@/lib/decodedImage");
    expect(anyInk([0, 0, 0, 0, 255, 255, 255, 0])).toBe(false);
    expect(anyInk([0, 0, 0, 0, 0, 0, 0, 1])).toBe(true);
    expect(anyInk([])).toBe(false);
  });
});
