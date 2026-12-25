// Round 1657: a game's saved sets, kept in pages across releases and read again only when there are more of them.
import { beforeEach, describe, expect, it, vi } from "vitest";

let ids: string[]; // the game's set ids
let failAfter: string | null; // the page after this id can't be read
let pageReads: number;
const kept = new Map<string, unknown>();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/acrossReleases", () => ({
  acrossReleases: async (key: string, read: () => Promise<unknown>) => {
    if (!kept.has(key)) kept.set(key, await read());
    return kept.get(key);
  },
}));
vi.mock("@/lib/supabase/guest", () => ({
  createGuestClient: () => ({
    from: () => {
      let after: string | null = null; // set by a page read; the version read never calls gt
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        gt: (_: string, id: string) => ((after = id), q),
        limit: async (n: number) => {
          if (after === null) return { data: [{ completed_at: "2026-12-01" }], count: ids.length, error: null };
          pageReads++;
          if (after === failAfter) return { data: null, error: new Error("timeout") };
          return { data: ids.filter((id) => id > after!).slice(0, n).map((set_id) => ({ set_id })), error: null };
        },
      };
      return q;
    },
  }),
}));

import { gameSets } from "@/lib/gameSets";

const numbered = (n: number) => Array.from({ length: n }, (_, i) => String(i).padStart(6, "0"));
beforeEach(() => {
  kept.clear();
  pageReads = 0;
  failAfter = null;
  ids = numbered(2500);
});

describe("gameSets", () => {
  it("reads every set, a thousand at a time", async () => {
    expect((await gameSets("melee")).map((s) => s.set_id)).toEqual(ids);
    expect(pageReads).toBe(3);
  });
  it("reads no set again until the game has more of them", async () => {
    await gameSets("melee");
    await gameSets("melee");
    expect(pageReads).toBe(3);
    ids = numbered(2501);
    expect(await gameSets("melee")).toHaveLength(2501);
    expect(pageReads).toBe(6);
  });
  it("throws instead of giving part of the sets, and asks for the missing page next time", async () => {
    failAfter = "000999";
    await expect(gameSets("melee")).rejects.toThrow("timeout");
    failAfter = null;
    expect(await gameSets("melee")).toHaveLength(2500);
  });
});
