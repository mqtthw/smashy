import { describe, expect, it } from "vitest";
import { compilationText } from "@/lib/clipsOfWeekPost";
import { probablyLong } from "@/lib/longText";

describe("probablyLong", () => {
  it("is false for a short text", () => {
    expect(probablyLong("")).toBe(false);
    expect(probablyLong("One line.\nAnother.")).toBe(false);
    expect(probablyLong("a\nb\nc\nd")).toBe(false);
  });
  it("counts blank lines and lines that wrap", () => {
    expect(probablyLong("a\n\nb\n\nc")).toBe(true);
    expect(probablyLong("x".repeat(160))).toBe(false);
    expect(probablyLong("x".repeat(161))).toBe(true);
  });
  it("is true for a week's clips, even with one clip", () => {
    const clip = { handle: null, tag: "Channel", words: "a clip", smashyUrl: "https://smashy.gg/reels/x", videoUrl: null };
    expect(probablyLong(compilationText([clip], new Date("2026-12-28T11:00:00Z")).body)).toBe(true);
  });
});
