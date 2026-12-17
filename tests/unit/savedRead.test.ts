import { afterEach, describe, expect, it, vi } from "vitest";
import { isUnreadable, orThrow, unreadable } from "@/lib/savedRead";

describe("saved-list reads that fail (round 1550)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs one warning, not an error, and keeps the message", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const marker = unreadable("Saved region events unreadable: the database took longer than 10 s");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(isUnreadable(marker)).toBe(true);
    expect(JSON.parse(JSON.stringify(marker))).toEqual(marker); // survives being kept
  });

  it("turns the marker back into the same error callers got before", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => orThrow(unreadable("Saved events unreadable: timeout"))).toThrow(new Error("Saved events unreadable: timeout"));
  });

  it("passes real answers through, empty lists included", () => {
    const events = { tournaments: [], expected: [], recent: [] };
    expect(orThrow(events)).toBe(events);
    expect(orThrow([])).toEqual([]);
    expect(isUnreadable(null)).toBe(false);
    expect(isUnreadable({ tournaments: [] })).toBe(false);
  });
});
