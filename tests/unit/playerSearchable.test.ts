// Step S5 of docs/searchable-player-pages-plan.md: which players the site map lists.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("not in unit tests");
  },
}));

import { top8PlayerIds } from "@/lib/playerSearchable";

describe("player ids from saved top 8s", () => {
  it("takes each player once, and only real ids", () => {
    const rows = [
      { top8: [{ playerId: "1000", name: "Mang0" }, { playerId: "16104", name: "Nairo" }, { name: "Ken" }] },
      { top8: [{ playerId: "1000", name: "Mang0" }, { playerId: "abc" }, { playerId: 42 }, null] },
      { top8: null },
    ];
    expect(top8PlayerIds(rows).sort()).toEqual(["1000", "16104"]);
  });
});

// Round 1569: a failed read of the saved player is logged as one warning, not thrown inside the kept answer.
describe("playerSearchFacts when the saved player can't be read", () => {
  it("warns once and fails the call with the database's message", async () => {
    vi.resetModules();
    vi.doMock("@/lib/playerIndex", () => ({
      getSavedPlayer: async () => {
        throw { message: "AbortError: TimeoutError: the database took longer than 10 s", details: "", hint: "", code: "" };
      },
    }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { playerSearchFacts } = await import("@/lib/playerSearchable");
    await expect(playerSearchFacts("1000")).rejects.toThrow("Couldn't read a saved player for the page's title: AbortError: TimeoutError: the database took longer than 10 s");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
    error.mockRestore();
    vi.doUnmock("@/lib/playerIndex");
  });

  it("answers null for players Smashy hasn't saved, as before", async () => {
    vi.resetModules();
    vi.doMock("@/lib/playerIndex", () => ({ getSavedPlayer: async () => null }));
    const { playerSearchFacts } = await import("@/lib/playerSearchable");
    await expect(playerSearchFacts("1000")).resolves.toBeNull();
    await expect(playerSearchFacts("not-an-id")).resolves.toBeNull();
    vi.doUnmock("@/lib/playerIndex");
  });
});

describe("errorText", () => {
  it("reads Errors, database error objects and anything else", async () => {
    const { errorText } = await import("@/lib/playerSearchable");
    expect(errorText(new Error("boom"))).toBe("boom");
    expect(errorText({ message: "timeout", code: "" })).toBe("timeout");
    expect(errorText("plain")).toBe("plain");
    expect(errorText(null)).toBe("null");
  });
});
