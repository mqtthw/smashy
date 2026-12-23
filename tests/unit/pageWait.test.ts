import { describe, expect, it } from "vitest";
import { startsPageChange } from "@/lib/pageWait";

const HERE = "https://smashy.gg/events?view=online";
const tap = (href: string, more = {}) => startsPageChange({ href, handled: true, ...more }, HERE);

describe("the page-change bar (round 1625)", () => {
  it("shows for another page, or the same page with another choice", () => {
    expect(tap("/games")).toBe(true);
    expect(tap("https://smashy.gg/events")).toBe(true);
  });
  it("stays away when the page doesn't change", () => {
    expect(tap("/events?view=online")).toBe(false);
    expect(tap("/events?view=online#majors")).toBe(false);
  });
  it("stays away when the browser opens the link itself or somewhere else", () => {
    expect(tap("/games", { handled: false })).toBe(false);
    expect(tap("/games", { modified: true })).toBe(false);
    expect(tap("/games", { target: "_blank" })).toBe(false);
    expect(tap("/file.zip", { download: true })).toBe(false);
    expect(tap("https://start.gg/")).toBe(false);
    expect(tap("mailto:hi@smashy.gg")).toBe(false);
  });
});
