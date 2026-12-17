import { describe, expect, it } from "vitest";
import { MIN_GAP, QUIZ_STAGES, newStageQuestion, quizPlatforms, stageWidth } from "@/lib/stageQuiz";

/** A steady stand-in for Math.random. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

describe("stage quiz", () => {
  it("reads the platforms from the game's stage shapes", () => {
    const by = Object.fromEntries(quizPlatforms().map((p) => [`${p.stage}.${p.which}`, p.y]));
    expect(by).toEqual({
      "battlefield.top": 54.4,
      "battlefield.side": 27.2,
      "yoshis.top": 42,
      "yoshis.side": 23.45,
      "dreamland.top": 51.43,
      "dreamland.left": 30.14,
      "dreamland.right": 30.24,
      "stadium.side": 25,
    });
  });

  it("measures stages ledge to ledge", () => {
    expect(stageWidth("fd")).toBe(171.14);
    expect(stageWidth("battlefield")).toBe(136.8);
    expect(stageWidth("stadium")).toBe(175.5);
  });

  it("asks only answerable questions", () => {
    const rand = seeded(7);
    let last = null;
    const kinds = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const q = newStageQuestion(rand, last);
      kinds.add(q.kind);
      if (q.kind === "slice") {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.stage);
        expect(Math.abs(q.cx)).toBeLessThanOrEqual(stageWidth(q.stage) / 2);
        if (last?.kind === "slice") expect(q.stage).not.toBe(last.stage);
      } else if (q.kind === "higher") {
        expect(q.a.stage).not.toBe(q.b.stage);
        expect(Math.abs(q.a.y - q.b.y)).toBeGreaterThanOrEqual(MIN_GAP);
        expect(q.answer).toBe(q.a.y > q.b.y ? "a" : "b");
      } else {
        expect(QUIZ_STAGES).toContain(q.a);
        expect(Math.abs(stageWidth(q.a) - stageWidth(q.b))).toBeGreaterThanOrEqual(MIN_GAP);
        expect(q.answer).toBe(stageWidth(q.a) > stageWidth(q.b) ? "a" : "b");
      }
      last = q;
    }
    expect(kinds).toEqual(new Set(["slice", "higher", "wider"]));
  });
});

// Round 1350.
import { stageQuestionKey } from "@/lib/stageQuiz";
import { askedBefore } from "@/lib/frameGames";
describe("no question twice in a round", () => {
  it("knows the same question whichever way round it is put", () => {
    expect(stageQuestionKey({ kind: "wider", a: "fd", b: "battlefield", answer: "a" })).toBe(stageQuestionKey({ kind: "wider", a: "battlefield", b: "fd", answer: "b" }));
    expect(stageQuestionKey({ kind: "slice", stage: "fd", cx: 1, cy: 2, options: [] })).toBe(stageQuestionKey({ kind: "slice", stage: "fd", cx: 9, cy: 0, options: [] }));
    const asked = new Set<string>();
    expect(askedBefore(asked, "a")).toBe(false);
    expect(askedBefore(asked, "a")).toBe(true);
    expect(askedBefore(asked, "b")).toBe(false);
  });
});
