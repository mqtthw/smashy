// start.gg failing to answer for the online tournaments list (startgg.ts getOnlineTournaments), e.g. "start.gg didn't
// answer within 15 seconds (OnlineTournaments)", is one warning in the log, not an error thrown inside the kept answer;
// callers still get the same failure (round 1647, as rounds 1629, 1638 and 1642).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getOnlineTournaments } from "@/lib/startgg";

const page = {
  data: {
    tournaments: {
      pageInfo: { totalPages: 1 },
      nodes: [
        {
          id: 9, name: "Online Weekly 30", slug: "tournament/online-weekly-30", city: null, venueName: null, venueAddress: null,
          startAt: 1798000000, endAt: 1798020000, timezone: "America/Chicago", numAttendees: 24, isRegistrationOpen: true,
          images: [], streams: [],
          events: [
            { id: 21, name: "Ultimate Singles (online)", state: "CREATED", startAt: 1798000000, numEntrants: 24, isOnline: true, videogame: { id: 1386 } },
            { id: 22, name: "Ultimate Singles (LAN)", state: "CREATED", startAt: 1798000000, numEntrants: 8, isOnline: false, videogame: { id: 1386 } },
          ],
        },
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

describe("online tournaments when start.gg can't answer", () => {
  it("warns once, logs no error, and still fails as before", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getOnlineTournaments()).rejects.toThrow("start.gg online tournaments unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("a reply with no data fails the same way, and callers' catch still gives an empty list", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => Response.json({}));
    await expect(getOnlineTournaments()).rejects.toThrow("no data in the reply (OnlineTournaments)");
    expect(await getOnlineTournaments().catch(() => [])).toEqual([]);
  });

  it("answers the list, keeping only online brackets, as before", async () => {
    vi.stubGlobal("fetch", async () => Response.json(page));
    const list = await getOnlineTournaments();
    expect(list.map((t) => t.slug)).toEqual(["online-weekly-30"]);
    expect(list[0].events.map((e) => e.id)).toEqual(["21"]);
  });
});
