// Step S5 of docs/searchable-player-pages-plan.md: which players the site map lists.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, unstable_cache: (f: unknown) => f }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("not in unit tests");
  },
}));

import { top8Ids, top8PlayerIds } from "@/lib/playerSearchable";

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

// Round 1662: the site map's list is kept until the saved top 8s change.
describe("top8Ids", () => {
  const kept = () => {
    const store = new Map<string, unknown>();
    return async <T,>(key: string, read: () => Promise<T>): Promise<T> => {
      if (!store.has(key)) store.set(key, await read());
      return store.get(key) as T;
    };
  };
  it("reads once per version, and again when the top 8s change", async () => {
    const read = vi.fn(async () => ({ ids: ["1000"], failed: false }));
    const keep = kept() as never;
    let version = "10:a";
    for (let i = 0; i < 3; i++) expect(await top8Ids(async () => version, read, keep)).toEqual({ ids: ["1000"], failed: false });
    expect(read).toHaveBeenCalledTimes(1);
    version = "11:b";
    await top8Ids(async () => version, read, keep);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("reads directly when the version can't be told", async () => {
    const read = vi.fn(async () => ({ ids: ["1000"], failed: false }));
    const keep = vi.fn();
    expect((await top8Ids(async () => null, read, keep as never)).ids).toEqual(["1000"]);
    expect((await top8Ids(async () => { throw new Error("down"); }, read, keep as never)).ids).toEqual(["1000"]);
    expect(keep).not.toHaveBeenCalled();
  });
  it("hands on part of the list without keeping it", async () => {
    const read = vi.fn(async () => ({ ids: ["1000"], failed: true }));
    const keep = kept() as never;
    expect(await top8Ids(async () => "v", read, keep)).toEqual({ ids: ["1000"], failed: true });
    await top8Ids(async () => "v", read, keep);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
