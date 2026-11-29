// Characters at majors (round 1066): shares, players, win rates (mirrors left out) and the recent share.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));

const { usageByCharacter, MIN_DECIDED } = await import("@/lib/characterUsage");

const set = (c1: string, c2: string, winner: 1 | 2, year = 2024, p1 = "a", p2 = "b") => ({ p1, p2, c1, c2, winner, year });

describe("characters at majors", () => {
  it("counts each player's character, shares of all appearances, and players", () => {
    const list = usageByCharacter("melee", [set("fox", "marth", 1, 2024, "a", "b"), set("fox", "fox", 2, 2024, "c", "d"), set("sheik", "fox", 1, 2024, "e", "a")]);
    const fox = list.find((c) => c.key === "fox")!;
    expect(fox.sets).toBe(4);
    expect(fox.share).toBeCloseTo(4 / 6);
    expect(fox.players).toBe(3); // a, c, d
    // The mirror counts as played, not as decided: fox beat marth, lost to sheik.
    expect(fox.decided).toBe(2);
    expect(fox.wins).toBe(1);
    expect(list[0].key).toBe("fox");
    expect(list.every((c) => c.name)).toBe(true);
  });

  it("shows a win rate only with enough sets against other characters", () => {
    const few = usageByCharacter("melee", [set("fox", "marth", 1)]);
    expect(few.find((c) => c.key === "fox")!.winRate).toBeNull();
    const many = usageByCharacter("melee", Array.from({ length: MIN_DECIDED }, (_, i) => set("fox", "marth", i % 4 === 0 ? 2 : 1)));
    expect(many.find((c) => c.key === "fox")!.winRate).toBeCloseTo(0.75);
    expect(many.find((c) => c.key === "marth")!.winRate).toBeCloseTo(0.25);
  });

  it("works out the share in the last two years of the data", () => {
    const list = usageByCharacter("melee", [set("fox", "marth", 1, 2016), set("fox", "marth", 1, 2017), set("puff", "marth", 1, 2025), set("puff", "fox", 1, 2026)]);
    const puff = list.find((c) => c.key === "jigglypuff" || c.key === "puff");
    const fox = list.find((c) => c.key === "fox")!;
    expect(fox.recentShare).toBeCloseTo(1 / 4);
    if (puff) expect(puff.recentShare).toBeCloseTo(2 / 4);
  });

  it("leaves out names it doesn't know", () => {
    expect(usageByCharacter("melee", [set("not-a-character", "fox", 1)]).map((c) => c.key)).toEqual(["fox"]);
  });
});
