import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/playerIndex", () => ({ rememberPlayers: async () => {}, hiddenPlayers: async () => new Set() }));
const startggQuery = vi.fn();
vi.mock("@/lib/startgg", () => ({ startggQuery: (...a: unknown[]) => startggQuery(...a), isTooComplex: () => false }));

const { getRecentSets } = await import("@/lib/playerStats");

const node = (id: number) => ({
  id, completedAt: 1, winnerId: 10, fullRoundText: "Winners Round 1",
  event: { name: "Singles", videogame: { id: 1 }, tournament: { name: "T", slug: "tournament/t" } },
  slots: [
    { entrant: { id: 10, participants: [{ player: { id: 1, gamerTag: "Me" } }] }, standing: { stats: { score: { value: 3 } } } },
    { entrant: { id: 20, participants: [{ player: { id: 2, gamerTag: "Opp" } }] }, standing: { stats: { score: { value: 1 } } } },
  ],
  games: [],
});
const withSets = { player: { sets: { nodes: [node(5)] } } };
const noSets = { player: { sets: null } };

describe("getRecentSets: start.gg answering without the sets (round 1549)", () => {
  beforeEach(() => {
    startggQuery.mockReset();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("asks for that page once more and uses the second answer", async () => {
    startggQuery.mockResolvedValueOnce(noSets).mockResolvedValueOnce(withSets);
    const result = getRecentSets("1");
    await vi.runAllTimersAsync();
    expect((await result).map((s) => s.id)).toEqual(["5"]);
    expect(startggQuery).toHaveBeenCalledTimes(2);
  });

  it("fails the lookup (nothing kept) when the second answer has no sets either", async () => {
    startggQuery.mockResolvedValue(noSets);
    const result = getRecentSets("1");
    const failed = expect(result).rejects.toThrow("no sets in the reply (PlayerSets, page 1)");
    await vi.runAllTimersAsync();
    await failed;
    expect(startggQuery).toHaveBeenCalledTimes(2);
  });

  it("logs the empty-handed answer as one warning, not an error (round 1568)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    startggQuery.mockResolvedValue(noSets);
    const result = getRecentSets("1");
    const failed = expect(result).rejects.toThrow(new Error("start.gg request failed: no sets in the reply (PlayerSets, page 1)"));
    await vi.runAllTimersAsync();
    await failed;
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    "start.gg didn't answer within 15 seconds (PlayerSets)",
    "start.gg is busy right now (rate limited): Rate limit exceeded",
  ])("turns %s into one warning and the same error outside the kept answer (round 1676)", async (message) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    startggQuery.mockRejectedValue(new Error(message));
    await expect(getRecentSets("1")).rejects.toThrow(new Error(message));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("still throws other start.gg failures as they are", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    startggQuery.mockRejectedValue(new Error("start.gg request failed: Something broke (PlayerSets)"));
    await expect(getRecentSets("1")).rejects.toThrow("Something broke");
    expect(warn).not.toHaveBeenCalled();
  });

  it("doesn't ask again for a player start.gg doesn't know", async () => {
    startggQuery.mockResolvedValue({ player: null });
    expect(await getRecentSets("1")).toEqual([]);
    expect(startggQuery).toHaveBeenCalledTimes(1);
  });
});
