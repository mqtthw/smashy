import { describe, expect, it } from "vitest";
import { regionEventsText, upcomingText, upcomingTitle, weeklyTitle } from "@/lib/eventTitles";

describe("event page titles in the words people search (round 1640)", () => {
  it("adds the game and the city to a tournament's name", () => {
    expect(upcomingTitle({ name: "SF Showdown #4", city: "San Francisco", online: false, games: ["ultimate", "ultimate"] })).toBe("SF Showdown #4: Smash Ultimate tournament in San Francisco");
    expect(upcomingTitle({ name: "Genesis X4", city: "San Jose", online: false, games: ["melee", "ultimate"] })).toBe("Genesis X4: Melee and Smash Ultimate tournament in San Jose");
    expect(upcomingTitle({ name: "Big One", city: null, online: false, games: ["melee", "ultimate", "smash64"] })).toBe("Big One: Smash Bros. tournament");
  });

  it("doesn't repeat a city the name has, and says online", () => {
    expect(upcomingTitle({ name: "Brooklyn Brawl 9", city: "Brooklyn", online: false, games: ["melee"] })).toBe("Brooklyn Brawl 9: Melee tournament");
    expect(upcomingTitle({ name: "Net 5", city: null, online: true, games: ["pplus"] })).toBe("Net 5: online Project+ tournament");
    expect(upcomingTitle({ name: "Game Night SSBU tournament", city: "Brooklyn", online: false, games: ["ultimate"] })).toBe("Game Night SSBU tournament: Smash Ultimate in Brooklyn");
  });

  it("names a weekly's schedule, game and city", () => {
    expect(weeklyTitle({ name: "TGC WANTED #64", city: "Brooklyn", intervalDays: 7, games: [{ game: "ultimate" }] })).toBe("TGC WANTED #64: weekly Smash Ultimate local in Brooklyn");
    expect(weeklyTitle({ name: "The Contract", city: "San Antonio", intervalDays: 14, games: [{ game: "melee" }] })).toBe("The Contract: biweekly Melee local in San Antonio");
  });

  it("gives each region its own title", () => {
    expect(regionEventsText("US-AZ").title).toBe("Smash tournaments in Arizona: locals and weeklies");
    expect(regionEventsText("NL").title).toBe("Smash tournaments in the Netherlands: locals and weeklies");
  });
});

describe("an upcoming tournament's description (round 1698)", () => {
  const base = { date: "Sun, Jan 3", time: "2:30 PM CST", venue: "Spider House", address: "2908 Fruth St, Austin, TX", city: "Austin", games: "Melee, P+", signedUp: 23, open: true };
  it("answers when, where, what and whether you can still get in", () => {
    expect(upcomingText(base)).toBe("Sun, Jan 3 at 2:30 PM CST · Spider House, 2908 Fruth St, Austin, TX · Melee, P+ · 23 signed up, sign-ups open");
  });
  it("leaves out what isn't known, and never says sign-ups are closed", () => {
    expect(upcomingText({ ...base, venue: null, address: null, signedUp: 0, open: false })).toBe("Sun, Jan 3 at 2:30 PM CST · Austin · Melee, P+");
    expect(upcomingText({ ...base, venue: null, address: null, city: null, signedUp: null })).toBe("Sun, Jan 3 at 2:30 PM CST · Location TBA · Melee, P+ · sign-ups open");
    expect(upcomingText({ ...base, address: "Spider House, Austin" })).toContain(" · Spider House, Austin · ");
  });
});
