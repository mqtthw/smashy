import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));
vi.mock("@/lib/playerStats", () => ({ playersHidingStats: async () => new Set() }));
import { withoutHidden, type Rivalry } from "@/lib/rivalries";

const pair = (a: string, b: string, sets: number): Rivalry => ({ a: { id: a, name: a, wins: 1 }, b: { id: b, name: b, wins: sets - 1 }, sets, majors: 1, firstAt: null, lastAt: null });

describe("withoutHidden (round 1531)", () => {
  it("leaves out every pair with a player who hides their stats, keeping the order", () => {
    const list = [pair("1", "2", 9), pair("1", "3", 8), pair("4", "5", 7)];
    expect(withoutHidden(list, new Set(["2"])).map((p) => p.sets)).toEqual([8, 7]);
  });
  it("keeps only as many as shown", () => {
    const list = Array.from({ length: 50 }, (_, i) => pair(String(i), String(i + 100), 50 - i));
    expect(withoutHidden(list, new Set(), 30)).toHaveLength(30);
  });
});
