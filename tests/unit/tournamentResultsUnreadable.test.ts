// start.gg failing to answer for a tournament's winners (startgg.ts getTournamentResults), e.g. "start.gg didn't answer
// within 15 seconds (Winners)", is one warning in the log, not an error thrown inside the kept answer; callers still
// get the same failure (round 1629, as round 1617 did for tweet cards).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getTournamentResults, getTournamentWinners } from "@/lib/startgg";

const reply = {
  data: {
    tournament: {
      events: [
        { id: 1, name: "Ultimate Singles", state: "COMPLETED", standings: { nodes: [{ placement: 1, entrant: { name: "Sonix" } }, { placement: 2, entrant: { name: "Azel" } }] } },
        { id: 2, name: "Melee Singles", state: "ACTIVE", standings: { nodes: [] } },
      ],
    },
  },
};

beforeEach(() => {
  vi.stubEnv("STARTGG_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("tournament winners when start.gg can't answer", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getTournamentResults("the-alamo-weekly-12")).rejects.toThrow("start.gg winners unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("a reply with no data fails the same way, and callers' catch still works", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => Response.json({}));
    await expect(getTournamentWinners("the-alamo-weekly-12")).rejects.toThrow("no data in the reply (Winners)");
    expect(await getTournamentWinners("the-alamo-weekly-12").catch(() => ({}))).toEqual({});
  });

  it("answers the winners and the events still being played, as before", async () => {
    vi.stubGlobal("fetch", async () => Response.json(reply));
    expect(await getTournamentResults("the-alamo-weekly-12")).toEqual({
      winners: { "1": { first: "Sonix", second: "Azel", eventName: "Ultimate Singles" } },
      pending: ["2"],
    });
  });
});
