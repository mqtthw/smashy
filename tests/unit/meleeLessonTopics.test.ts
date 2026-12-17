// Round 1258: every Melee game-wide lesson sits in exactly one topic, and every trainer link is a real Arcade game.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { gameGuideLessons } from "@/lib/essentials";
import { MELEE_LESSON_TOPICS } from "@/lib/meleeLessonTopics";

describe("Melee lesson topics", () => {
  it("puts every game-wide lesson in exactly one topic", () => {
    const ids = MELEE_LESSON_TOPICS.flatMap((t) => t.videos);
    expect(new Set(ids).size).toBe(ids.length);
    const lessons = gameGuideLessons("melee").filter((v) => v.channel === "SSBM Tutorials").map((v) => v.id);
    expect(new Set(ids)).toEqual(new Set(lessons));
  });

  it("links only to Arcade games that exist", () => {
    for (const t of MELEE_LESSON_TOPICS) for (const tr of t.trainers) expect(fs.existsSync(`src/app${tr.href}/page.tsx`), tr.href).toBe(true);
  });
});
