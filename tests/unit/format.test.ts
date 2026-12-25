import { describe, expect, it } from "vitest";
import { yearIn } from "@/lib/format";
import { resultsTitle } from "@/lib/siteMeta";

describe("yearIn", () => {
  const at = (iso: string) => Date.parse(iso) / 1000;
  it("is the venue's year, not UTC's", () => {
    const eve = at("2027-01-01T01:00:00Z"); // 7 PM on Dec 31 in Texas
    expect(yearIn(eve, "America/Chicago")).toBe(2026);
    expect(yearIn(eve, null)).toBe(2026); // no zone given: Texas time
    expect(yearIn(eve, "Europe/Paris")).toBe(2027);
    expect(yearIn(at("2026-12-31T16:00:00Z"), "Asia/Tokyo")).toBe(2027);
    expect(resultsTitle("New Year's Eve 2026", yearIn(eve, "America/Chicago"))).toBe("New Year's Eve 2026 results and top 8");
  });
});
