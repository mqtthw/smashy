import { describe, expect, it } from "vitest";
import { sharpScale } from "@/lib/sharpCanvas";

describe("sharpScale", () => {
  it("gives a phone's 3x screen a canvas as fine as the screen shows it", () => {
    // Tech chase: 640 units across, shown about 371 page pixels wide = 1,113 real pixels.
    expect(sharpScale(371, 3, 640, 280)).toBe(1.75);
    expect(640 * sharpScale(371, 3, 640, 280)).toBeGreaterThanOrEqual(371 * 3);
    expect(sharpScale(371, 3, 480, 300)).toBe(2.5);
  });
  it("leaves the picture as it was where that's already enough, or the size isn't known", () => {
    expect(sharpScale(400, 1, 640, 280)).toBe(1);
    expect(sharpScale(0, 3, 640, 280)).toBe(1);
    expect(sharpScale(371, Number.NaN, 640, 280)).toBe(1);
  });
  it("stops at 3 times, and at two million pixels", () => {
    expect(sharpScale(900, 3, 320, 240)).toBe(3);
    expect(sharpScale(900, 3, 640, 440)).toBe(2.5);
    expect(640 * 2.5 * 440 * 2.5).toBeLessThanOrEqual(2_000_000);
  });
  it("moves in quarter steps", () => {
    expect(sharpScale(371, 3, 640, 280)).toBe(sharpScale(372, 3, 640, 280));
  });
});
