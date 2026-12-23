import { describe, expect, it } from "vitest";
import { bareTime, weekdayLabel } from "@/components/events/EventTimes";

// Round 1625: in Japanese and French the events list showed the whole date where the weekday goes, and French times
// kept their "UTC−6".
const at = Date.UTC(2026, 11, 24, 1) / 1000; // Wed, Dec 23, 7:00 PM in Texas
const tz = "America/Chicago";

describe("event weekdays and times in every language", () => {
  it("gives only the weekday, on the venue's own day", () => {
    expect(weekdayLabel(at, tz, "en")).toBe("Wed");
    expect(weekdayLabel(at, tz, "fr")).toBe("mer.");
    expect(weekdayLabel(at, tz, "ja")).toBe("水");
  });
  it("drops the zone from the time", () => {
    for (const lang of ["en", "es", "fr", "ja"]) expect(bareTime(at, tz, lang)).not.toMatch(/UTC|GMT|CST/);
    expect(bareTime(at, tz, "en")).toMatch(/^7:00\sPM$/);
  });
});
