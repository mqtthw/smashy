// The glossary's demonstrations from real games (round 1185): each belongs to a term on the page and names a
// stretch of a Lunar Melee game short enough to loop.
import { describe, expect, it } from "vitest";
import { GLOSSARY } from "@/lib/glossary";
import { TERM_DEMOS } from "@/lib/glossaryDemos.data";
import { TERM_MOVES } from "@/lib/glossaryMoves";
import { MELEE_MOVES } from "@/lib/meleeMoves.data";

describe("glossary demonstrations", () => {
  const ids = new Set(GLOSSARY.flatMap((g) => g.terms.map((t) => t.id)));
  const demos = Object.entries(TERM_DEMOS);
  it("has some, each for a term in the glossary", () => {
    expect(demos.length).toBeGreaterThan(5);
    for (const [term] of demos) expect(ids.has(term), term).toBe(true);
  });
  it("names a Lunar game, a player's port and a short stretch of frames", () => {
    for (const [term, d] of demos) {
      expect(d!.replay, term).toMatch(/^[0-9a-f]{24}$/);
      expect([1, 2, 3, 4], term).toContain(d!.port);
      expect(d!.from, term).toBeGreaterThanOrEqual(0);
      expect(d!.to - d!.from, term).toBeGreaterThanOrEqual(40);
      expect(d!.to - d!.from, term).toBeLessThanOrEqual(600);
    }
  });
  it("shows a move's property on a move the game data has, with its source", () => {
    for (const [term, m] of Object.entries(TERM_MOVES)) {
      expect(ids.has(term), term).toBe(true);
      expect(MELEE_MOVES[m!.who][m!.move], term).toBeTruthy();
      expect(m!.source, term).toContain("https://www.ssbwiki.com/");
    }
  });
});
