// parry.gg brackets carry their start time (round 1659): for the "Starts Sat · 2 PM" note, and so an open page
// only keeps asking for news while there can be some (lib/brackets/refreshWindow.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { getParryggBracket } from "@/lib/brackets/parrygg";
import { refreshWindow } from "@/lib/brackets/refreshWindow";

const EVENT = "11111111-1111-4111-8111-111111111111";
const POOLS = "22222222-2222-4222-8222-222222222222";
const TOP8 = "33333333-3333-4333-8333-333333333333";
const HOUR = 3600;
const START = Date.UTC(2027, 0, 9, 19) / 1000; // Saturday 2 PM in New York

type Shape = { eventStart?: string; start?: string; end?: string; matchState?: string; endedAt?: string };

/** parry.gg's three answers for one event with Pools, then a Top 8 (as its API sends them: no field when not set). */
function parrygg({ eventStart, start = new Date(START * 1000).toISOString(), end, matchState = "MATCH_STATE_PENDING", endedAt }: Shape) {
  const event = {
    id: EVENT, tournamentId: "t1", name: "Melee Singles", slug: "melee-singles", game: { name: "Super Smash Bros. Melee" }, startDate: eventStart,
    phases: [
      { id: "p1", name: "Pools", slug: "pools", brackets: [{ id: POOLS, slug: "a", state: "BRACKET_STATE_PENDING" }] },
      { id: "p2", name: "Top 8", slug: "top-8", brackets: [{ id: TOP8, slug: "top-8", state: "BRACKET_STATE_PENDING" }] },
    ],
  };
  const tournament = { id: "t1", name: "Blitz Box", slugs: [{ slug: "blitz-box-01a1c611", type: "SLUG_TYPE_PRIMARY" }], startDate: start, endDate: end, timeZone: "America/New_York" };
  const bracket = (id: string) => ({
    id, state: "BRACKET_STATE_PENDING", type: "BRACKET_TYPE_DOUBLE_ELIMINATION",
    seeds: [{ id: "s1", seed: 1, eventEntrant: { name: "Ann" } }, { id: "s2", seed: 2, eventEntrant: { name: "Bo" } }],
    matches: [{ id: "m1", identifier: "A", round: 1, winnersSide: true, state: matchState, endedAt, slots: [{ slot: 0, seedId: "s1" }, { slot: 1, seedId: "s2", placement: 1 }] }],
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: { body: string }) => {
    const asked = JSON.parse(init.body) as { id: string };
    const data = url.endsWith("EventService/GetEvent") ? { event } : url.endsWith("TournamentService/GetTournament") ? { tournament } : url.endsWith("BracketService/GetBracket") ? { bracket: bracket(asked.id) } : {};
    return new Response(JSON.stringify(data), { status: 200 });
  }));
}

beforeEach(() => vi.stubEnv("PARRYGG_API_KEY", "not-a-real-key"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("a parry.gg bracket's times", () => {
  it("has its tournament's start and time zone, and no end when parry.gg gives none", async () => {
    parrygg({});
    const b = await getParryggBracket(EVENT);
    expect(b?.groupId).toBe(POOLS);
    expect(b?.event).toMatchObject({ startAt: START, timezone: "America/New_York", endAt: null });
    expect(b?.poolStartAt).toBe(START);
  });

  it("takes the event's own time when it's later (the second day), never one before its tournament starts", async () => {
    parrygg({ eventStart: new Date((START + 24 * HOUR) * 1000).toISOString() });
    expect((await getParryggBracket(EVENT))?.event.startAt).toBe(START + 24 * HOUR);
    parrygg({ eventStart: new Date((START - 30 * 24 * HOUR) * 1000).toISOString() });
    expect((await getParryggBracket(EVENT))?.event.startAt).toBe(START);
    parrygg({ eventStart: "1970-01-01T00:00:00Z" }); // parry.gg's "not set"
    expect((await getParryggBracket(EVENT))?.event.startAt).toBe(START);
  });

  it("gives a later pool no start of its own: it starts when its players are known", async () => {
    parrygg({});
    const top8 = await getParryggBracket(EVENT, TOP8);
    expect(top8?.groupId).toBe(TOP8);
    expect(top8?.poolStartAt).toBeNull();
    expect(top8?.event.startAt).toBe(START);
  });

  it("is asked again from 2 hours before it starts until 3 days after, not for as long as the page is open", async () => {
    parrygg({});
    expect(refreshWindow((await getParryggBracket(EVENT))!)).toEqual({ from: START - 2 * HOUR, until: START + 72 * HOUR });
    // With an end date: until 12 hours after it.
    parrygg({ end: new Date((START + 10 * HOUR) * 1000).toISOString() });
    expect(refreshWindow((await getParryggBracket(EVENT))!)).toEqual({ from: START - 2 * HOUR, until: START + 22 * HOUR });
  });

  it("keeps going while results come in, whatever the schedule said", async () => {
    parrygg({ matchState: "MATCH_STATE_COMPLETED", endedAt: new Date((START + 80 * HOUR) * 1000).toISOString() });
    expect(refreshWindow((await getParryggBracket(EVENT))!)).toEqual({ from: null, until: START + 152 * HOUR });
  });

  it("still has no limits when parry.gg gives no times at all", async () => {
    parrygg({ start: "1970-01-01T00:00:00Z" });
    const b = await getParryggBracket(EVENT);
    expect(b?.event.startAt).toBeNull();
    expect(refreshWindow(b!)).toEqual({ from: null, until: null });
  });
});
