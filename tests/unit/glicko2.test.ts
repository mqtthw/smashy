// Glicko-2 (round 1055): the paper's worked example, and the behaviour the ratings rely on.
import { describe, expect, it } from "vitest";
import { NEW_PLAYER, RD_MAX, RD_MIN, idle, update, winChance } from "@/lib/glicko2";

describe("Glicko-2", () => {
  it("matches Glickman's worked example (glicko2.pdf)", () => {
    const p = { rating: 1500, rd: 200, vol: 0.06 };
    const out = update(p, [
      { opp: { rating: 1400, rd: 30, vol: 0.06 }, score: 1 },
      { opp: { rating: 1550, rd: 100, vol: 0.06 }, score: 0 },
      { opp: { rating: 1700, rd: 300, vol: 0.06 }, score: 0 },
    ]);
    expect(out.rating).toBeCloseTo(1464.06, 1);
    expect(out.rd).toBeCloseTo(151.52, 1);
    expect(out.vol).toBeCloseTo(0.05999, 4);
  });

  it("moves a winner up and a loser down, more when the result is a surprise", () => {
    const strong = { rating: 2000, rd: 60, vol: 0.06 };
    const weak = { rating: 1500, rd: 60, vol: 0.06 };
    const upset = update(weak, [{ opp: strong, score: 1 }]);
    const expectedWin = update(strong, [{ opp: weak, score: 1 }]);
    expect(upset.rating - weak.rating).toBeGreaterThan(expectedWin.rating - strong.rating);
    expect(update(strong, [{ opp: weak, score: 0 }]).rating).toBeLessThan(strong.rating);
  });

  it("grows a sitting-out player's deviation, within its limits", () => {
    const p = { rating: 1800, rd: 50, vol: 0.06 };
    expect(idle(p, 0)).toEqual(p);
    expect(idle(p, 10).rd).toBeGreaterThan(p.rd);
    expect(idle(p, 10).rating).toBe(1800);
    expect(idle(p, 100000).rd).toBe(RD_MAX);
    expect(update({ rating: 1800, rd: 46, vol: 0.06 }, Array.from({ length: 200 }, () => ({ opp: NEW_PLAYER, score: 1 }))).rd).toBeGreaterThanOrEqual(RD_MIN);
  });

  it("gives even odds between equals and favours the higher rating", () => {
    expect(winChance(NEW_PLAYER, NEW_PLAYER)).toBeCloseTo(0.5);
    const a = { rating: 2100, rd: 50, vol: 0.06 };
    const b = { rating: 1700, rd: 50, vol: 0.06 };
    expect(winChance(a, b)).toBeGreaterThan(0.85);
    expect(winChance(a, b) + winChance(b, a)).toBeCloseTo(1);
  });
});
