import { describe, expect, it } from "vitest";
import { openOfficial, signupsOpen, type OfficialNext } from "@/lib/onlineSeriesPick";

const now = Date.parse("2027-01-10T20:00:00Z");
const at = (hours: number, id = String(hours)): OfficialNext => ({ id, name: id, game: "melee", startsAt: new Date(now + hours * 3600_000).toISOString(), entrants: 0 });

describe("the home page's online bracket", () => {
  it("is the soonest one, whatever order they come in", () => {
    expect(openOfficial([at(200), at(24), at(48)], now)?.id).toBe("24");
  });
  it("stays a while after the listed start (people can still sign up), then goes", () => {
    expect(openOfficial([at(-2)], now)?.id).toBe("-2");
    expect(openOfficial([at(-4)], now)).toBeNull();
    expect(openOfficial([at(-4), at(30)], now)?.id).toBe("30");
  });
  it("isn't shown more than three weeks ahead, or when there is none", () => {
    expect(openOfficial([at(22 * 24)], now)).toBeNull();
    expect(openOfficial([], now)).toBeNull();
  });
});

describe("whether an event still takes sign-ups", () => {
  const event = (hours: number, over: Partial<Parameters<typeof signupsOpen>[0]> = {}) => ({ status: "open", startsAt: at(hours).startsAt, extra: false, ...over });
  it("does until 3 hours after the listed start, as its own page and the database say", () => {
    expect(signupsOpen(event(5), now)).toBe(true);
    expect(signupsOpen(event(-0.1), now)).toBe(true);
    expect(signupsOpen(event(-2.9), now)).toBe(true);
    expect(signupsOpen(event(-3), now)).toBe(false);
  });
  it("does for an extra bracket until its host closes or starts it", () => {
    expect(signupsOpen(event(-9, { extra: true }), now)).toBe(true);
    expect(signupsOpen(event(-9, { extra: true, status: "in_progress" }), now)).toBe(false);
  });
  it("doesn't once sign-ups are closed", () => {
    expect(signupsOpen(event(5, { status: "closed" }), now)).toBe(false);
  });
});
