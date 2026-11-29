// Smashy Rankings (round 1081): points, the best results counted, the 365-day window, ties and movers.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));

const { RESULTS_COUNTED, rankAt, rankingWithMovers, resultPoints, sizeWeight } = await import("@/lib/majorRankings");

const r = (playerId: string, place: number, at: string, entrants = 1000, majorSlug = `m-${at}`) => ({ playerId, name: playerId.toUpperCase(), place, entrants, majorSlug, majorName: majorSlug, at });

describe("Smashy Rankings", () => {
  it("scores a placing by its band and the bracket's size", () => {
    expect(resultPoints(1, 1000)).toBe(900);
    expect(resultPoints(5, 100)).toBe(90); // 5th and 6th share
    expect(resultPoints(6, 100)).toBe(90);
    expect(resultPoints(65, 1000)).toBe(0);
    expect(sizeWeight(1200)).toBeGreaterThan(sizeWeight(300));
  });

  it("counts only the best results in the window, and ties share a rank", () => {
    const now = "2026-11-28T00:00:00Z";
    const many = Array.from({ length: RESULTS_COUNTED + 3 }, (_, i) => r("a", i < 3 ? 1 : 64, `2026-0${(i % 9) + 1}-10T00:00:00Z`));
    const ranked = rankAt([...many, r("b", 1, "2026-06-01T00:00:00Z"), r("c", 1, "2026-06-02T00:00:00Z"), r("old", 1, "2025-01-01T00:00:00Z")], now);
    const a = ranked.find((x) => x.playerId === "a")!;
    expect(a.results).toHaveLength(RESULTS_COUNTED);
    expect(a.points).toBe(3 * 900 + (RESULTS_COUNTED - 3) * 12);
    expect(ranked.find((x) => x.playerId === "old")).toBeUndefined(); // outside the 365 days
    const b = ranked.find((x) => x.playerId === "b")!;
    const c = ranked.find((x) => x.playerId === "c")!;
    expect(b.rank).toBe(c.rank);
    expect(a.rank).toBe(1);
  });

  it("shows who moved in the last 30 days, and who's new", () => {
    const now = "2026-11-28T00:00:00Z";
    const list = rankingWithMovers([r("a", 1, "2026-06-01T00:00:00Z"), r("b", 2, "2026-06-01T00:00:00Z"), r("b", 1, "2026-11-20T00:00:00Z"), r("n", 3, "2026-11-25T00:00:00Z")], now);
    const b = list.find((x) => x.playerId === "b")!;
    expect(b.rank).toBe(1);
    expect(b.was).toBe(2);
    expect(list.find((x) => x.playerId === "n")!.was).toBeNull();
  });
});
