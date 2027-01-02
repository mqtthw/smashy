// start.gg failing to answer for a player's latest placements (getPlayerResults in startggPlayers.ts, query
// "PlayerResults"), e.g. "start.gg didn't answer within 15 seconds (PlayerResults)", is one warning in the log, not an
// error thrown inside the kept answer (round 1704); the callers still get a failure and catch it as before.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const life = vi.hoisted(() => [] as unknown[]);
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (l: unknown) => life.push(l) }));
vi.mock("@/lib/playerIndex", () => ({ rememberPlayers: async () => {} }));

import { getPlayerResults } from "@/lib/startggPlayers";

const HOURS = { stale: 300, revalidate: 3600, expire: 86400 };

beforeEach(() => {
  life.length = 0;
  vi.stubEnv("STARTGG_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a player's start.gg placements when start.gg can't answer", () => {
  it("warns once, logs no error, is kept only seconds, and still fails; the callers' catch still works", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getPlayerResults("4242")).rejects.toThrow("start.gg player results unreadable (player 4242): fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(life).toEqual(["seconds"]);
    expect(await getPlayerResults("4242").catch(() => null)).toBeNull();
  });

  it("a player id that isn't a number is still nothing, kept for hours, without asking start.gg", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await getPlayerResults("abc")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(life).toEqual([HOURS]);
  });

  it("a player's placements come back as before, kept for hours", async () => {
    const event = { id: 777, name: "Ultimate Singles", numEntrants: 48, startAt: 1790000000, videogame: { id: 1386 }, teamRosterSize: null, tournament: { name: "Alamo Weekly", slug: "tournament/alamo" } };
    vi.stubGlobal("fetch", async () => Response.json({ data: { player: { recentStandings: [{ placement: 5, entrant: { event } }, { placement: null, entrant: { event } }] } } }));
    const results = await getPlayerResults("4244");
    expect(results).toEqual([{ eventId: "777", eventName: "Ultimate Singles", tournament: "Alamo Weekly", tournamentSlug: "alamo", entrants: 48, startAt: 1790000000, game: "ultimate", placement: 5, doubles: false }]);
    expect(life).toEqual([HOURS]);
  });
});
