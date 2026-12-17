import { describe, expect, it } from "vitest";
import { DOCK_CHOICES, DOCK_DEFAULT, DOCK_MAX, NAV_TABS, SIDE_MENU, SIDE_TOP, isGroup, readDock, toggleDock } from "@/lib/navTabs";

describe("the phone's bottom bar (round 1039)", () => {
  it("starts with Feed, Events, Reels, Play and Arcade, and Profile is never a choice", () => {
    expect(DOCK_DEFAULT).toEqual(["/", "/events", "/reels", "/play", "/arcade"]);
    expect(DOCK_CHOICES).not.toContain("/profile");
    expect(NAV_TABS.at(-1)?.href).toBe("/profile");
    expect(DOCK_DEFAULT.every((h) => DOCK_CHOICES.includes(h))).toBe(true);
  });

  it("cleans a saved pick: known tabs, no repeats, the bar's order, at most five", () => {
    expect(readDock(null)).toEqual(DOCK_DEFAULT);
    expect(readDock("not json")).toEqual(DOCK_DEFAULT);
    expect(readDock("[]")).toEqual(DOCK_DEFAULT);
    expect(readDock('["/profile","/nowhere"]')).toEqual(DOCK_DEFAULT);
    expect(readDock('["/arcade","/","/arcade","/history"]')).toEqual(["/", "/arcade", "/history"]);
    expect(readDock(JSON.stringify(DOCK_CHOICES))).toHaveLength(DOCK_MAX);
  });

  it("adds a tab when there's room, takes one out, and never empties the bar", () => {
    expect(toggleDock(["/", "/arcade"], "/discuss")).toEqual(["/", "/discuss", "/arcade"]);
    expect(toggleDock(["/", "/arcade"], "/arcade")).toEqual(["/"]);
    expect(toggleDock(["/"], "/")).toEqual(["/"]);
    expect(toggleDock(DOCK_DEFAULT, "/history")).toEqual(DOCK_DEFAULT);
    expect(toggleDock(DOCK_DEFAULT, "/profile")).toEqual(DOCK_DEFAULT);
  });
});

describe("the side bar on bigger screens (round 1311)", () => {
  const flat = SIDE_MENU.flatMap((e) => (isGroup(e) ? e.children : [e]));
  it("is a short list: five pages and the two groups, Learn and Watch", () => {
    expect(SIDE_MENU.map((e) => (isGroup(e) ? e.label : e.href))).toEqual(["/", "/discuss", "/events", "/play", "nav.learn", "nav.watch", "/history"]);
    expect(SIDE_TOP.map((t) => t.href)).toEqual(["/search", "/messages", "/profile"]);
  });

  it("still reaches every tab the phone's bar can hold, each once", () => {
    const hrefs = [...SIDE_TOP, ...flat].map((t) => t.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const tab of NAV_TABS) expect(hrefs).toContain(tab.href);
  });
});
