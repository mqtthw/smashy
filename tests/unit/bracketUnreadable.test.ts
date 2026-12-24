// start.gg failing to answer for a bracket (brackets/startgg.ts: the event "E" or a pool's sets "S"), e.g. "start.gg
// didn't answer within 15 seconds (E)", is one warning in the log, not an error thrown inside the kept answers; the
// bracket pages still get the same failure and show their "couldn't load" note (round 1642, as round 1638 did for
// one tournament).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getStartggBracket } from "@/lib/brackets/startgg";

const reply = (body: unknown) => Response.json(body);
const event = {
  id: 555,
  name: "Ultimate Singles",
  slug: "tournament/alamo/event/ultimate-singles",
  state: "COMPLETED",
  startAt: 1_798_000_000,
  videogame: { id: 1386 },
  tournament: { name: "Alamo Weekly", slug: "tournament/alamo", timezone: "America/Chicago", startAt: 1_798_000_000, endAt: 1_798_020_000 },
  phases: [{ id: 10, name: "Bracket", bracketType: "DOUBLE_ELIMINATION", phaseOrder: 1, phaseGroups: { pageInfo: { totalPages: 1 }, nodes: [{ id: 101, displayIdentifier: "1", state: 3 }] } }],
};
const noSets = { data: { phaseGroup: { startAt: null, sets: { pageInfo: { totalPages: 1 }, nodes: [] } } } };

beforeEach(() => {
  vi.stubEnv("STARTGG_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a start.gg bracket when start.gg can't answer", () => {
  it("the event: warns once, logs no error, and still fails as before", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getStartggBracket("555", "101")).rejects.toThrow("start.gg event unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("the pool's sets: warns once, logs no error, still fails, and a caller's catch still works", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
      String(init.body).includes("query E(") ? reply({ data: { event } }) : reply({}),
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getStartggBracket("556", "101")).rejects.toThrow("start.gg pool unreadable: start.gg request failed: no data in the reply (S)");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(await getStartggBracket("556", "101").catch(() => null)).toBeNull();
  });

  it("answers the bracket, or null when there's no event, as before", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => reply(String(init.body).includes("query E(") ? { data: { event } } : noSets));
    const bracket = await getStartggBracket("557", "101");
    expect(bracket?.groupId).toBe("101");
    expect(bracket?.event.eventName).toBe("Ultimate Singles");
    vi.stubGlobal("fetch", async () => reply({ data: { event: null } }));
    expect(await getStartggBracket("558")).toBeNull();
  });
});
