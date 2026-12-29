// start.gg failing to answer for a finished event's Top 8 (getStartggTop8 in brackets/startgg.ts, query "T"), e.g.
// "start.gg didn't answer within 15 seconds (T)", is one warning in the log, not an error thrown inside the kept answer
// (round 1680); callers still get a failure and catch it as before.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const life = vi.hoisted(() => [] as unknown[]);
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (l: unknown) => life.push(l) }));

import { getStartggPodium, getStartggTop8 } from "@/lib/brackets/startgg";

const node = (placement: number, id: number, tag: string) => ({
  placement,
  entrant: { id, name: tag, initialSeedNum: placement, participants: [{ prefix: null, gamerTag: tag, player: { id: id * 10 } }] },
});
const done = {
  data: {
    event: {
      name: "Ultimate Singles",
      state: "COMPLETED",
      startAt: 1798000000,
      numEntrants: 48,
      teamRosterSize: null,
      videogame: { id: 1386 },
      tournament: { name: "Alamo Weekly", timezone: "America/Chicago" },
      standings: { nodes: [node(1, 1, "Fred"), node(2, 2, "Ann"), node(3, 3, "Bo")] },
    },
  },
};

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

describe("a finished event's Top 8 when start.gg can't answer", () => {
  it("warns once, logs no error, still fails, is kept only seconds, and a caller's catch still works", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getStartggTop8("1201")).rejects.toThrow("start.gg top 8 unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(life).toEqual(["seconds"]);
    expect(await getStartggTop8("1201").catch(() => null)).toBeNull();
    expect(await getStartggPodium("1201").catch(() => null)).toBeNull();
  });

  it("answers as before when start.gg answers, kept for hours", async () => {
    vi.stubGlobal("fetch", async () => Response.json(done));
    const top = await getStartggTop8("1202");
    expect(top).toMatchObject({ eventName: "Ultimate Singles", tournamentName: "Alamo Weekly", entrants: 48, teams: false });
    expect(top?.standings.map((s) => s.tag)).toEqual(["Fred", "Ann", "Bo"]);
    expect(life).toEqual([{ stale: 300, revalidate: 3600, expire: 86400 }]);
    expect((await getStartggPodium("1202"))?.first.name).toBe("Fred");
  });

  it("an unfinished event or a bad id is still nothing, kept minutes", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ data: { event: { ...done.data.event, state: "ACTIVE" } } }));
    expect(await getStartggTop8("1203")).toBeNull();
    expect(await getStartggTop8("not-a-number")).toBeNull();
    expect(life).toEqual([{ stale: 60, revalidate: 300, expire: 3600 }, { stale: 60, revalidate: 300, expire: 3600 }]);
  });
});
