import { describe, expect, it } from "vitest";
import { CITY_MIN, busyCities, citiesIn, cityPage, cityPath, cityPlace, citySlugFor, cityText } from "@/lib/cityEvents";
import type { SmashyTournament } from "@/lib/startgg";

const DAY = 86400;
const NOW = Date.UTC(2026, 11, 30, 18) / 1000; // a Wednesday, noon in Texas
const TZ = "America/Chicago";
let id = 0;
function event(name: string, city: string | null, startAt: number, more: Partial<SmashyTournament> = {}): SmashyTournament {
  id++;
  return {
    id: String(id), slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id}`, name, city, venueName: "The Shop", venueAddress: null, startAt, endAt: startAt + 5 * 3600, timezone: TZ,
    numAttendees: 30, isRegistrationOpen: true, imageUrl: null, bannerUrl: null, startggUrl: "", registerUrl: "", streams: [], lat: 29.76, lng: -95.37,
    events: [{ id: String(id), name: "Melee Singles", game: "melee", startAt, numEntrants: 24, state: "COMPLETED", isOnline: false } as unknown as SmashyTournament["events"][number]],
    ...more,
  };
}
/** Six Mondays at 7 PM in Texas, the last one two days ago. */
const mondays = (city = "Houston") => [6, 5, 4, 3, 2, 1].map((back, i) => event(`Bayou Smash ${40 + i}`, city, Date.UTC(2026, 11, 29, 1) / 1000 - (back - 1) * 7 * DAY));

describe("city addresses and names (round 1684)", () => {
  it("makes one address per city however it's written", () => {
    expect(citySlugFor("San Antonio, TX")).toBe("san-antonio");
    expect(citySlugFor("SATX")).toBe("san-antonio");
    expect(citySlugFor("Ciudad de México")).toBe("ciudad-de-mexico");
    expect(citySlugFor("St. Louis")).toBe("st-louis");
    expect(citySlugFor("台東区")).toBe("台東区");
    expect(citySlugFor(null)).toBe("");
    expect(cityPath("US-TX", "san-antonio")).toBe("/events/in/us-tx/san-antonio");
    expect(cityPath("JP", "台東区")).toBe(`/events/in/jp/${encodeURIComponent("台東区")}`);
  });

  it("names the region after the city, once", () => {
    expect(cityPlace("Houston", "US-TX")).toBe("Houston, Texas");
    expect(cityPlace("Singapore", "SG")).toBe("Singapore");
    expect(cityPlace("Washington", "US-DC")).toBe("Washington, D.C.");
  });

  it("keeps the usual spelling and tidies all-small and all-capital ones", () => {
    const names = (cities: string[]) => citiesIn({ recent: cities.map((c) => event("x", c, NOW - DAY)), tournaments: [] })[0].name;
    expect(names(["McAllen", "McAllen, TX", "mcallen"])).toBe("McAllen");
    expect(names(["houston"])).toBe("Houston");
    expect(names(["HOUSTON"])).toBe("Houston");
    expect(names(["SATX"])).toBe("San Antonio");
  });
});

describe("which cities get a page search engines hear about", () => {
  it("needs a few real tournaments, each counted once", () => {
    const four = mondays().slice(0, CITY_MIN);
    const lists = { recent: [...four, event("One-off", "Katy", NOW - 9 * DAY)], tournaments: [four[0]] };
    expect(citiesIn(lists).map((c) => [c.slug, c.total])).toEqual([["houston", 4], ["katy", 1]]);
    expect(busyCities(lists).map((c) => c.slug)).toEqual(["houston"]);
  });
});

describe("a city's page", () => {
  it("shows a weekly before its sign-up page is posted, and after", () => {
    const recent = mondays();
    const before = cityPage({ recent, tournaments: [] }, "houston", NOW)!;
    expect(before.weeklies).toHaveLength(1);
    expect(before.weeklies[0]).toMatchObject({ name: "Bayou Smash", intervalDays: 7, players: 24, href: "/events/weekly/bayou-smash--houston" });
    expect(before.coming.map((e) => e.expected)).toEqual([true]);

    const next = event("Bayou Smash 46", "Houston", Date.UTC(2027, 0, 5, 1) / 1000);
    const after = cityPage({ recent, tournaments: [next] }, "houston", NOW)!;
    expect(after.weeklies[0].href).toBe(`/events/${next.slug}`);
    expect(after.coming.map((e) => [e.name, e.expected])).toEqual([["Bayou Smash 46", false]]);
  });

  it("never links to a weekly's own page when that page wouldn't exist (more than 8 days off)", () => {
    const biweekly = [4, 3, 2, 1].map((back, i) => event(`Second Sunday ${i}`, "Houston", Date.UTC(2026, 11, 27, 20) / 1000 - (back - 1) * 14 * DAY));
    const page = cityPage({ recent: biweekly, tournaments: [] }, "houston", NOW)!;
    expect(page.weeklies[0]).toMatchObject({ intervalDays: 14, href: `/events/${biweekly[3].slug}` });
    expect(page.coming).toEqual([]);
  });

  it("still knows a weekly from a list saved before its last edition", () => {
    const all = mondays();
    const later = NOW + 13 * DAY; // the list's last finished edition is 20 days back, the posted one 15
    const next = event("Bayou Smash 46", "Houston", Date.UTC(2027, 0, 5, 1) / 1000);
    const page = cityPage({ recent: all, tournaments: [next] }, "houston", later)!;
    expect(page.weeklies.map((w) => [w.name, w.href])).toEqual([["Bayou Smash", `/events/${next.slug}`]]);
    expect(page.results[0].name).toBe("Bayou Smash 46");
  });

  it("keeps a weekly listed while tonight's is being played", () => {
    const tonight = event("Bayou Smash 46", "Houston", Date.UTC(2027, 0, 5, 1) / 1000, { endAt: Date.UTC(2027, 0, 5, 7) / 1000 });
    const page = cityPage({ recent: mondays(), tournaments: [tonight] }, "houston", tonight.startAt + 4 * 3600)!;
    expect(page.weeklies.map((w) => w.href)).toEqual([`/events/${tonight.slug}`]);
    expect(page.coming[0].live).toBe(true);
  });

  it("moves a finished tournament from coming up to results, once", () => {
    const over = event("Big Monthly", "Houston", NOW - 2 * DAY);
    const page = cityPage({ recent: [over], tournaments: [over] }, "houston", NOW)!;
    expect(page.coming).toEqual([]);
    expect(page.results.map((r) => r.name)).toEqual(["Big Monthly"]);
  });

  it("lists busy cities within a drive, nearest first", () => {
    const at = (city: string, lat: number, lng: number, n = CITY_MIN) => Array.from({ length: n }, (_, i) => event(`${city} ${i}`, city, NOW - (i + 1) * DAY, { lat, lng }));
    const recent = [...at("Houston", 29.76, -95.37), ...at("Pasadena", 29.69, -95.21), ...at("Katy", 29.79, -95.82), ...at("Dallas", 32.78, -96.8), ...at("Humble", 29.99, -95.26, 1)];
    expect(cityPage({ recent, tournaments: [] }, "houston", NOW)!.nearby.map((c) => c.name)).toEqual(["Pasadena", "Katy"]);
  });

  it("is nothing for a city the list doesn't have", () => {
    expect(cityPage({ recent: mondays(), tournaments: [] }, "atlantis", NOW)).toBeNull();
  });

  it("says the city, region and nights in its title and description, not which locals", () => {
    const { title, description } = cityText(cityPage({ recent: mondays(), tournaments: [] }, "houston", NOW)!, "US-TX");
    expect(title).toBe("Smash Bros. locals and tournaments in Houston, Texas");
    expect(description).toBe("Regular Super Smash Bros. locals in Houston, Texas on Monday. 1 coming up, with dates, venues and sign-ups for Ultimate, Melee and more.");
    expect(description).not.toContain("Bayou");
  });
});
