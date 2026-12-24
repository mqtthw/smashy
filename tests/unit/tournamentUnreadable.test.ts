// start.gg failing to answer for one tournament (startgg.ts getTournament), e.g. "start.gg didn't answer within 15
// seconds (Tournament)", is one warning in the log, not an error thrown inside the kept answer; callers still get the
// same failure (round 1638, as round 1629 did for the winners).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getTournament } from "@/lib/startgg";

const reply = {
  data: {
    tournament: {
      id: 7, name: "The Alamo Weekly 12", slug: "tournament/the-alamo-weekly-12", city: "San Antonio", venueName: null, venueAddress: null,
      startAt: 1798000000, endAt: 1798020000, timezone: "America/Chicago", numAttendees: 40, isRegistrationOpen: false,
      images: [{ type: "profile", url: "https://images.start.gg/p.png" }], streams: [],
      events: [{ id: 11, name: "Ultimate Singles", state: "COMPLETED", startAt: 1798000000, numEntrants: 40, isOnline: false, videogame: { id: 1386 } }],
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

describe("one tournament when start.gg can't answer", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getTournament("the-alamo-weekly-12")).rejects.toThrow("start.gg tournament unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("a reply with no data fails the same way, and callers' catch still works", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => Response.json({}));
    await expect(getTournament("the-alamo-weekly-12")).rejects.toThrow("no data in the reply (Tournament)");
    expect(await getTournament("the-alamo-weekly-12").catch(() => null)).toBeNull();
  });

  it("answers the tournament, or null when there isn't one, as before", async () => {
    vi.stubGlobal("fetch", async () => Response.json(reply));
    const t = await getTournament("the-alamo-weekly-12");
    expect(t?.slug).toBe("the-alamo-weekly-12");
    expect(t?.events.map((e) => e.game)).toEqual(["ultimate"]);
    expect(t?.imageUrl).toBe("https://images.start.gg/p.png");
    vi.stubGlobal("fetch", async () => Response.json({ data: { tournament: null } }));
    expect(await getTournament("nothing-here")).toBeNull();
  });
});
