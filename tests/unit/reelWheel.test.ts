import { describe, expect, it } from "vitest";
import { wheelStart, wheelStep } from "@/components/reels/wheelStep";

/** Plays wheel events ([pixels, ms]) and adds up the clips moved. */
const play = (events: [number, number][]) => {
  const s = wheelStart();
  return events.map(([dy, at]) => wheelStep(s, dy, at));
};
const total = (events: [number, number][]) => play(events).reduce<number>((a, b) => a + b, 0);

describe("the wheel in Reels", () => {
  it("moves one clip for one notch, either way", () => {
    expect(play([[100, 0]])).toEqual([1]);
    expect(play([[-100, 0]])).toEqual([-1]);
  });
  it("moves one clip for a whole trackpad flick, its long tail included", () => {
    const flick: [number, number][] = Array.from({ length: 90 }, (_, i) => [i < 8 ? 10 + i * 12 : 100 * 0.94 ** (i - 8), i * 16]);
    expect(total(flick)).toBe(1);
  });
  it("moves again for a second notch or flick", () => {
    expect(total([[100, 0], [100, 700]])).toBe(2);
    expect(total([[100, 0], [-100, 700]])).toBe(0); // and back
  });
  it("doesn't race ahead of the slide when the wheel spins fast", () => {
    expect(total(Array.from({ length: 6 }, (_, i): [number, number] => [100, i * 60]))).toBe(1);
  });
  it("ignores a brush of the trackpad", () => {
    expect(total([[4, 0], [6, 16], [5, 32]])).toBe(0);
  });
});
