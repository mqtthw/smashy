// start.gg failing to answer for a linked player's events and sets (getMySets in brackets/startgg.ts, queries "MyEvents"
// and "MySets"), e.g. "start.gg didn't answer within 15 seconds (MySets)", is one warning in the log, not an error thrown
// inside the kept answer (round 1678); callers still get a failure and catch it as before.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getMySets } from "@/lib/brackets/startgg";

const reply = (body: unknown) => Response.json(body);
const now = Math.floor(Date.now() / 1000);
const myEvent = {
  id: 777,
  name: "Ultimate Singles",
  startAt: now + 3600,
  state: "CREATED",
  videogame: { id: 1386 },
  tournament: { name: "Alamo Weekly", slug: "tournament/alamo" },
  userEntrant: { id: 9001, name: "Fred", standing: null },
};
const myEvents = { data: { user: { events: { nodes: [myEvent] }, tournaments: { nodes: [] } } } };
const noSets = { data: { entrant: { paginatedSets: { nodes: [] } } } };

beforeEach(() => {
  vi.stubEnv("STARTGG_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a player's events and sets when start.gg can't answer", () => {
  it("the events: warns once, logs no error, and still fails", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getMySets(101)).rejects.toThrow("start.gg my sets unreadable: fetch failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("an event's sets: warns once, logs no error, still fails, and a caller's catch still works", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
      String(init.body).includes("query MyEvents(") ? reply(myEvents) : reply({}),
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getMySets(102)).rejects.toThrow(/^start\.gg my sets unreadable: .*\(MySets\)/);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(await getMySets(102).catch(() => [])).toEqual([]);
  });

  it("answers the events as before when start.gg answers", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
      reply(String(init.body).includes("query MyEvents(") ? myEvents : noSets),
    );
    const events = await getMySets(103);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ eventId: "777", eventName: "Ultimate Singles", tournamentSlug: "alamo", state: "upcoming", entrantId: "9001", sets: [] });
  });
});
