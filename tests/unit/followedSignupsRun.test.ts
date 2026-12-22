// The daily followed-player check (round 799): one player whose start.gg lookup fails is skipped, not the
// end of the run; only several failures in a row (start.gg busy) stop it (round 1252). A failure pauses the run briefly (round 1616).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const lookup = vi.fn<(id: string) => Promise<{ slug: string; name: string }[]>>();
vi.mock("@/lib/startggPlayers", () => ({ getPlayerUpcoming: (id: string) => lookup(id) }));
vi.mock("@/lib/playerStats", () => ({ playersHidingStats: async () => new Set<string>() }));
vi.mock("@/lib/i18n/recipients", () => ({ translatorsFor: async () => () => () => "alert" }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

let follows: { user_id: string; player_id: string; tag: string }[] = [];
const upserts: string[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "player_follows") return { select: () => ({ limit: async () => ({ data: follows, error: null }) }) };
      if (table === "followed_player_checks") {
        return {
          // Every player already looked at once, so a success only remembers (no alerts needed here).
          select: () => ({ in: async (_c: string, ids: string[]) => ({ data: ids.map((player_id) => ({ player_id, checked_at: "2026-12-01", known_slugs: [] })), error: null }) }),
          upsert: async (row: { player_id: string }) => (upserts.push(row.player_id), { error: null }),
        };
      }
      return { insert: async () => ({ error: null }) };
    },
  }),
}));

const { sendFollowedSignups, FAILURES_TO_STOP, FAILURE_PAUSE_MS } = await import("@/lib/playerFollows");

beforeEach(() => {
  lookup.mockReset();
  upserts.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const run = () => sendFollowedSignups({ until: Date.now() + 60_000, pauseMs: 0 });

describe("the daily followed-player check", () => {
  it("skips a player whose lookup fails and checks the rest", async () => {
    follows = ["1", "2", "3"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    lookup.mockImplementation(async (id) => {
      if (id === "1") throw new Error("start.gg request failed: no data in the reply");
      return [];
    });
    const result = await run();
    expect(result.players).toBe(2);
    expect(upserts.sort()).toEqual(["2", "3"]);
  });

  it("stops after several failures in a row", async () => {
    follows = ["1", "2", "3", "4", "5"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    lookup.mockRejectedValue(new Error("start.gg is busy right now"));
    const result = await run();
    expect(result.players).toBe(0);
    expect(lookup).toHaveBeenCalledTimes(FAILURES_TO_STOP);
  });

  it("starts counting again after a lookup works", async () => {
    follows = ["1", "2", "3", "4", "5"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    let calls = 0;
    lookup.mockImplementation(async () => {
      calls++;
      if (calls === 3) return [];
      throw new Error("timeout");
    });
    const result = await run();
    // fail, fail, ok, fail, fail: never three in a row, so all five are tried.
    expect(lookup).toHaveBeenCalledTimes(5);
    expect(result.players).toBe(1);
  });

  it("pauses after a failure so start.gg's minute can free up (round 1616)", async () => {
    follows = ["1", "2", "3"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    let calls = 0;
    lookup.mockImplementation(async () => {
      calls++;
      if (calls === 1) throw new Error("start.gg is busy right now");
      return [];
    });
    const started = Date.now();
    const result = await sendFollowedSignups({ until: Date.now() + 60_000, pauseMs: 50 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
    expect(result.players).toBe(2);
  });

  it("stops instead of pausing past the run's end", async () => {
    follows = ["1", "2", "3"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    lookup.mockRejectedValue(new Error("start.gg is busy right now"));
    const started = Date.now();
    const result = await sendFollowedSignups({ until: Date.now() + 1_000 });
    expect(Date.now() - started).toBeLessThan(FAILURE_PAUSE_MS);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(result.players).toBe(0);
  });
});
