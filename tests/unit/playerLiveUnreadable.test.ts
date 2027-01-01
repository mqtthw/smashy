// start.gg failing to answer for the bracket a player is in right now (getPlayerLive in playerLive.ts, query "R"), e.g.
// "start.gg didn't answer within 15 seconds (R)", is one warning in the log, not an error thrown inside the kept answer
// (round 1702); the caller still gets a failure and catches it as before.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const life = vi.hoisted(() => [] as unknown[]);
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: (l: unknown) => life.push(l) }));

import { getPlayerLive } from "@/lib/playerLive";

const reply = (body: unknown) => Response.json(body);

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

describe("the bracket a player is in right now when start.gg can't answer", () => {
  it("warns once, logs no error, is kept only seconds, and still fails; the card's catch still works", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getPlayerLive("4242")).rejects.toThrow("start.gg player live unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(life).toEqual(["seconds"]);
    expect(await getPlayerLive("4242").catch(() => null)).toBeNull();
  });

  it("a player in no active event is still nothing, kept as before", async () => {
    vi.stubGlobal("fetch", async () => reply({ data: { player: { sets: { nodes: [] } } } }));
    expect(await getPlayerLive("4243")).toBeNull();
    expect(life).toEqual([{ stale: 15, revalidate: 30, expire: 300 }]);
  });

  it("a player in an active event gets their run as before", async () => {
    const event = { id: 777, name: "Ultimate Singles", state: "ACTIVE", videogame: { id: 1386 }, tournament: { name: "Alamo Weekly", slug: "tournament/alamo" } };
    const me = { id: 9001, name: "Fred", participants: [{ gamerTag: "Fred", player: { id: 4244 } }] };
    const opp = { id: 9002, name: "Ann", participants: [{ gamerTag: "Ann", player: { id: 5555 } }] };
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = String(init.body);
      if (body.includes("query R(")) return reply({ data: { player: { sets: { nodes: [{ event, slots: [{ entrant: me }, { entrant: opp }] }] } } } });
      return reply({
        data: {
          event: {
            sets: {
              nodes: [{
                id: 1, identifier: "A", fullRoundText: "Winners Round 1", state: 2, winnerId: null, completedAt: null, phaseGroup: { id: 3 },
                slots: [
                  { prereqType: null, prereqId: null, prereqPlacement: null, entrant: me, standing: null },
                  { prereqType: null, prereqId: null, prereqPlacement: null, entrant: opp, standing: null },
                ],
              }],
            },
          },
        },
      });
    });
    const live = await getPlayerLive("4244");
    expect(live).toMatchObject({ eventId: "777", eventName: "Ultimate Singles", tournamentSlug: "alamo", status: "playing" });
    expect(live?.sets).toHaveLength(1);
    expect(life).toEqual([{ stale: 15, revalidate: 30, expire: 300 }]);
  });
});
