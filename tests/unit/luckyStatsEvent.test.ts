// Reading Lucky Stats' event answers (round 1116): only checked fields, nothing odd from another site.
import { describe, expect, it } from "vitest";
import { biggestGains, luckyEventHasStats, luckyEventQuery, parseLuckyEvent, tierName } from "@/lib/luckyStatsEvent";

const row = (placement: number, gamerTag: string, elo: number, eloDelta: number, tpr: number) => ({
  placement, gamerTag, entrantName: gamerTag, playerUrl: `https://luckystats.gg/player/${placement}`, elo, eloDelta, performance: { tpr, performanceScore: 50 },
});

// The example from luckystats.gg/api-docs (events/resolve), cut down, with a few more rows.
const example = {
  event: {
    id: "48210",
    url: "https://luckystats.gg/event/48210",
    numEntrants: 1024,
    rankingTier: { tier: "SUPERMAJOR", avgGlickoScore: 1642 },
    stats: { setCount: 2046, upsetCount: 19 },
    standings: { rows: [row(2, "Zain", 2300, -4, 2280), row(1, "Cody Schwab", 2385.4, 12.1, 2410.2), row(13, "Newcomer", 1700, 85, 2050), row(9, "Riser", 1900, 40, 2100)] },
  },
};

describe("parseLuckyEvent", () => {
  it("reads the documented example, standings in place order", () => {
    const e = parseLuckyEvent(example)!;
    expect(e).toMatchObject({ url: "https://luckystats.gg/event/48210", entrants: 1024, tier: "Supermajor", avgRating: 1642, sets: 2046, upsets: 19 });
    expect(e.standings.map((s) => s.tag)).toEqual(["Cody Schwab", "Zain", "Riser", "Newcomer"]);
    expect(e.standings[0]).toEqual({ place: 1, tag: "Cody Schwab", url: "https://luckystats.gg/player/1", elo: 2385.4, delta: 12.1, tpr: 2410.2 });
  });

  it("drops rows and fields of the wrong shape, and links to Lucky Stats only", () => {
    const e = parseLuckyEvent({
      event: {
        id: "7",
        url: "https://evil.example/e",
        standings: { rows: [{ placement: 0, gamerTag: "x" }, { placement: 1, gamerTag: "<b>" }, { placement: 2, gamerTag: "ok", playerUrl: "javascript:x", elo: "1", eloDelta: 5000 }] },
      },
    })!;
    expect(e.url).toBe("https://luckystats.gg/event/7");
    expect(e.standings).toEqual([{ place: 2, tag: "ok", url: null, elo: null, delta: null, tpr: null }]);
    expect(luckyEventHasStats(e)).toBe(false);
  });

  it("is not an event without an event object or a usable id", () => {
    expect(parseLuckyEvent(null)).toBeNull();
    expect(parseLuckyEvent({ event: { id: "../x" } })).toBeNull();
  });
});

describe("biggestGains", () => {
  it("lists only gains, biggest first", () => {
    expect(biggestGains(parseLuckyEvent(example)!).map((s) => s.tag)).toEqual(["Newcomer", "Riser", "Cody Schwab"]);
    expect(biggestGains(parseLuckyEvent(example)!, 1).map((s) => s.tag)).toEqual(["Newcomer"]);
  });
});

describe("tierName", () => {
  it("makes Lucky Stats' tier names readable", () => {
    expect(tierName("SUPERMAJOR")).toBe("Supermajor");
    expect(tierName("SUPER_REGIONAL")).toBe("Super regional");
    expect(tierName("<script>")).toBeNull();
    expect(tierName(3)).toBeNull();
  });
});

describe("luckyEventQuery", () => {
  it("asks by start.gg or parry.gg event id only", () => {
    expect(luckyEventQuery("startgg", "1049210")).toBe("startgg_event_id=1049210");
    expect(luckyEventQuery("parrygg", "0F8A1C2D-1111-2222-3333-444455556666")).toBe("parrygg_event_id=0f8a1c2d-1111-2222-3333-444455556666");
    expect(luckyEventQuery("startgg", "1&x=1")).toBeNull();
    expect(luckyEventQuery("hosted", "12")).toBeNull();
  });
});
