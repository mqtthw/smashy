// The background behind every page: the saved choice, the script that applies it before the page is drawn, and the solids.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROOM_COLORS, ROOM_DEFAULT, ROOM_SCRIPT, ROOM_SHAPES, applyRoom, readRoom, roomSpeed, sectionShape, writeRoom } from "@/lib/room";
import { ROOM_SOLIDS } from "@/lib/roomSolids";

const fakeRoot = () => {
  const marks: Record<string, string> = {};
  return { marks, setAttribute: (k: string, v: string) => void (marks[k] = v), removeAttribute: (k: string) => void delete marks[k] };
};

describe("the saved choice", () => {
  it("comes back as it was saved", () => {
    const room = { color: "teal", shape: "star", motion: "slow", view: "grid" } as const;
    expect(readRoom(writeRoom(room))).toEqual(room);
  });
  it("reads nothing, junk and old words as the usual background", () => {
    for (const saved of [null, "", "nope", "red blob fast all", "auto auto auto full extra"]) expect(readRoom(saved)).toEqual(ROOM_DEFAULT);
    expect(readRoom("teal blob slow")).toEqual({ ...ROOM_DEFAULT, color: "teal", motion: "slow" });
  });
  it("marks the page the same way before and after it wakes up", () => {
    for (const saved of ["", "auto auto auto full", "teal auto off plain", "pink cut on grid"]) {
      const early = fakeRoot();
      new Function("localStorage", "document", ROOM_SCRIPT)({ getItem: () => saved }, { documentElement: early });
      const late = fakeRoot();
      applyRoom(readRoom(saved), late as unknown as HTMLElement);
      expect(early.marks).toEqual(late.marks);
    }
  });
});

describe("motion", () => {
  it("follows the device until the player chooses", () => {
    expect(roomSpeed("auto", false)).toBe(1);
    expect(roomSpeed("auto", true)).toBe(0);
    expect(roomSpeed("on", true)).toBe(1);
    expect(roomSpeed("off", false)).toBe(0);
  });
});

describe("the solids", () => {
  it.each(ROOM_SHAPES)("%s is a whole solid with straight, shared edges", (shape) => {
    const { v, e, p } = ROOM_SOLIDS[shape];
    for (const corner of v) expect(Math.hypot(...corner)).toBeCloseTo(1, 2);
    for (const i of [...e.flat(), ...p.flat()]) expect(v[i]).toBeDefined();
    // Every corner is used by at least three edges.
    for (let i = 0; i < v.length; i++) expect(e.filter((edge) => edge.includes(i)).length).toBeGreaterThanOrEqual(3);
  });
  it("gives every section one", () => {
    expect(new Set(["feed", "discuss", "events", "play", "learn", "watch", "history"].map(sectionShape)).size).toBe(7);
    expect(sectionShape("other")).toBe("globe");
    expect(sectionShape(null)).toBe("globe");
  });
});

it("has a style for every color a player can pick", () => {
  const css = readFileSync("src/app/look/background.css", "utf8");
  for (const color of ROOM_COLORS) {
    expect(css).toContain(`[data-room="${color}"]`);
    expect(css).toContain(`[data-color="${color}"]`);
  }
});
