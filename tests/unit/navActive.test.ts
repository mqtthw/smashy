import { describe, expect, it } from "vitest";
import { isMenuActive, isTabActive, navSection } from "@/lib/navActive";
import { isGroup, SIDE_MENU } from "@/lib/navTabs";

describe("isTabActive", () => {
  it("lights the feed only on the home page", () => {
    expect(isTabActive("/", "/")).toBe(true);
    expect(isTabActive("/events", "/")).toBe(false);
  });
  it("lights a tab on its own page and the pages under it", () => {
    expect(isTabActive("/play", "/play")).toBe(true);
    expect(isTabActive("/play/lobby/1", "/play")).toBe(true);
    expect(isTabActive("/events/genesis-x4", "/events")).toBe(true);
  });
  it("doesn't light a tab for a path that only shares its first letters", () => {
    expect(isTabActive("/players/16105", "/play")).toBe(false);
    expect(isTabActive("/players/compare", "/play")).toBe(false);
  });
  it("lights nothing before the address is known", () => {
    expect(isTabActive(null, "/play")).toBe(false);
  });
});

describe("navSection", () => {
  it("knows each part of the site by its pages and the ones under them", () => {
    expect(navSection("/")).toBe("feed");
    expect(navSection("/discuss")).toBe("discuss");
    expect(navSection("/events/genesis-x4")).toBe("events");
    expect(navSection("/brackets/startgg/1")).toBe("events");
    expect(navSection("/host/new")).toBe("events");
    expect(navSection("/ladder")).toBe("play");
    expect(navSection("/online")).toBe("play");
    expect(navSection("/rankings")).toBe("history");
  });
  it("counts the menu's group pages as their group", () => {
    for (const entry of SIDE_MENU) {
      if (!isGroup(entry)) continue;
      const want = entry.label === "nav.learn" ? "learn" : "watch";
      for (const c of entry.children) expect(navSection(c.href)).toBe(want);
    }
  });
  it("tells /play from /players, and leaves the rest as other", () => {
    expect(navSection("/players/16105")).toBe("history");
    expect(navSection("/profile")).toBe("other");
    expect(navSection("/search")).toBe("other");
  });
});

describe("isMenuActive", () => {
  it("lights the part of the site a page belongs to", () => {
    expect(isMenuActive("/brackets/startgg/1", "/events")).toBe(true);
    expect(isMenuActive("/ladder", "/play")).toBe(true);
    expect(isMenuActive("/rankings", "/history")).toBe(true);
    expect(isMenuActive("/events/genesis-x4", "/play")).toBe(false);
  });
  it("lights Feed for a post and Discuss for a thread, once the page has said which", () => {
    expect(isMenuActive("/post/1", "/", "feed")).toBe(true);
    expect(isMenuActive("/post/1", "/", "discuss")).toBe(false);
    expect(isMenuActive("/post/1", "/discuss", "discuss")).toBe(true);
    expect(isMenuActive("/post/1", "/")).toBe(false);
  });
});
