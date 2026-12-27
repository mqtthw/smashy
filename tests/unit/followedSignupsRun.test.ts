// The daily followed-player check (round 799): one player whose start.gg lookup fails is skipped, not the
// end of the run; only several failures in a row (start.gg busy) stop it (round 1252). A failure pauses the run briefly (round 1616).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const lookup = vi.fn<(id: string) => Promise<{ slug: string; name: string }[]>>();
vi.mock("@/lib/startggPlayers", () => ({ fetchPlayerUpcoming: (id: string) => lookup(id) }));
vi.mock("@/lib/startgg", () => ({ startggWait: () => 0 }));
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

const { sendFollowedSignups, lookupWasBusy, FAILURES_TO_STOP, OTHER_FAILURES_TO_STOP, FAILURE_PAUSE_MS } = await import("@/lib/playerFollows");

beforeEach(() => {
  lookup.mockReset();
  upserts.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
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
    // round 1662: the player start.gg had no room for is asked about again, not skipped.
    expect(lookup.mock.calls.map((c) => c[0])).toEqual(["1", "1", "2", "3"]);
    expect(result.players).toBe(3);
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

  // round 1662: "no room" kept skipping the first player in line, every day for a week.
  it("keeps asking about the same player while start.gg has no room, then stops", async () => {
    follows = ["1", "2", "3"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    lookup.mockRejectedValue(new Error("start.gg is busy right now (rate limited): too many requests waiting"));
    await run();
    expect(lookup.mock.calls.map((c) => c[0])).toEqual(Array(FAILURES_TO_STOP).fill("1"));
  });

  it("waits for start.gg to have room before asking", async () => {
    follows = [{ user_id: "u", player_id: "1", tag: "P1" }];
    lookup.mockResolvedValue([]);
    const waits = [40, 0];
    const started = Date.now();
    const result = await sendFollowedSignups({ until: Date.now() + 60_000, pauseMs: 0, roomIn: () => waits.shift() ?? 0 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(35);
    expect(result.players).toBe(1);
  });

  it("stops when the wait for room would pass the run's end", async () => {
    follows = [{ user_id: "u", player_id: "1", tag: "P1" }];
    lookup.mockResolvedValue([]);
    const result = await sendFollowedSignups({ until: Date.now() + 1_000, roomIn: () => 5_000 });
    expect(lookup).not.toHaveBeenCalled();
    expect(result.players).toBe(0);
  });

  it("players start.gg can't answer for don't end the run for the others", async () => {
    follows = ["1", "2", "3", "4", "5"].map((id) => ({ user_id: "u", player_id: id, tag: `P${id}` }));
    lookup.mockImplementation(async (id) => {
      if (Number(id) <= 3) throw new Error("start.gg request failed: no data in the reply");
      return [];
    });
    const result = await run();
    expect(result.players).toBe(2);
    expect(upserts.sort()).toEqual(["4", "5"]);
  });

  it("gives up when lookup after lookup fails for another reason", async () => {
    follows = Array.from({ length: 12 }, (_, i) => ({ user_id: "u", player_id: String(i + 1), tag: `P${i + 1}` }));
    lookup.mockRejectedValue(new Error("start.gg didn't answer within 15 seconds"));
    await run();
    expect(lookup).toHaveBeenCalledTimes(OTHER_FAILURES_TO_STOP);
    expect(new Set(lookup.mock.calls.map((c) => c[0])).size).toBe(OTHER_FAILURES_TO_STOP);
  });

  it("tells 'no room' from other failures", () => {
    expect(lookupWasBusy(new Error("start.gg is busy right now (rate limited): too many requests waiting"))).toBe(true);
    expect(lookupWasBusy(new Error("start.gg request failed: no data in the reply"))).toBe(false);
    expect(lookupWasBusy(new Error("start.gg didn't answer within 15 seconds"))).toBe(false);
  });
});
