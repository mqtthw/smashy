import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/base";
import { cleanRoutine, LIMITS, meleeName } from "@/lib/practice";
import { at, clockAt, GUIDES, guideRoutine, type GuideStep } from "@/lib/practiceGuides";

const walk = (steps: GuideStep[]): GuideStep[] => steps.flatMap((s) => [s, ...walk(s.next ?? [])]);

describe("guides from top players", () => {
  it("every guide is complete in every language, for real characters, with a YouTube link", () => {
    for (const g of GUIDES) {
      expect(meleeName(g.as), g.key).not.toBeNull();
      if (g.vs) expect(meleeName(g.vs), g.key).not.toBeNull();
      expect(g.url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
      expect(Number.isNaN(Date.parse(g.posted))).toBe(false);
      const texts = [g.title, g.about, g.routine.name, ...walk(g.steps).flatMap((s) => [s.when, s.then]), ...g.routine.blocks.flatMap((b) => [b.title, b.note])];
      for (const tx of texts) for (const l of LANGS) expect(tx[l]?.trim(), `${g.key} ${l}`).toBeTruthy();
    }
  });
  it("routines fit the limits and survive cleaning", () => {
    for (const g of GUIDES) for (const l of LANGS) {
      let n = 0;
      const r = guideRoutine(g, l, () => `id-${n++}-abcdef`);
      const clean = cleanRoutine(r)!;
      expect(clean.blocks).toHaveLength(r.blocks.length);
      for (const b of r.blocks) {
        expect(b.title.length, b.title).toBeLessThanOrEqual(LIMITS.name);
        expect(b.note.length, b.note).toBeLessThanOrEqual(LIMITS.note);
      }
    }
  });
  it("links to the moment in the video", () => {
    expect(at("https://www.youtube.com/watch?v=gGsxOlV8aBw", 230)).toBe("https://www.youtube.com/watch?v=gGsxOlV8aBw&t=230s");
    expect(clockAt(230)).toBe("3:50");
    expect(clockAt(92)).toBe("1:32");
  });
});
