import { describe, expect, it } from "vitest";
import { stadiumCycles, stadiumForms, stadiumScreen } from "@/lib/stadiumForms";

// The sample replay's events (Game_20261122T234356, frames counted from its first frame): to fire at 3602, back to
// normal at 5985.
const events = [
  { frame: 3600, event: 1, transformation: 3 },
  { frame: 3601, event: 2, transformation: 3 },
  { frame: 3602, event: 3, transformation: 3 },
  { frame: 3904, event: 4, transformation: 3 },
  { frame: 4085, event: 5, transformation: 3 },
  { frame: 4206, event: 6, transformation: 3 },
  { frame: 4207, event: 0, transformation: 3 },
  { frame: 5984, event: 2, transformation: 5 },
  { frame: 5985, event: 3, transformation: 5 },
];

describe("Pokémon Stadium forms", () => {
  const cycles = stadiumCycles(events);

  it("reads the cycles, filling missing event frames by the game's fixed gaps", () => {
    expect(cycles).toEqual([
      { from: 5, to: 3, f4: 3904, f5: 4085, f6: 4206 },
      { from: 3, to: 5, f4: 5985 + 302, f5: 5985 + 302 + 181, f6: 5985 + 302 + 181 + 121 },
    ]);
  });

  it("shows the normal terrain whole before anything changes", () => {
    expect(stadiumForms(cycles, 100)).toEqual([{ key: "stadiumNormal", sy: 1, ty: 0, frame: 100 }]);
  });

  it("squashes the old terrain from event 4, and holds it at 0.05", () => {
    const [a] = stadiumForms(cycles, 3904 + 60);
    expect(a.key).toBe("stadiumNormal");
    expect(a.sy).toBeCloseTo(1 - (60 * 0.95) / 120);
    expect(stadiumForms(cycles, 3904 + 150)[0].sy).toBe(0.05);
  });

  it("rises the new form from event 5 while the old one sinks", () => {
    const [old, next] = stadiumForms(cycles, 4085 + 90);
    expect(old).toMatchObject({ key: "stadiumNormal", sy: 0.05, ty: -5 });
    expect(next.key).toBe("stadiumFire");
    expect(next.sy).toBeCloseTo(0.05 + (0.95 * 90) / 120);
    expect(next.ty).toBe(0);
    expect(next.frame).toBe(90);
    expect(stadiumForms(cycles, 4085 + 30)[1].ty).toBeCloseTo(-5);
  });

  it("keeps only the new form from event 6, its animation counted from event 5", () => {
    expect(stadiumForms(cycles, 5000)).toEqual([{ key: "stadiumFire", sy: 1, ty: 0, frame: 5000 - 4085 }]);
  });

  it("puts the next form on the big screen from the frame before event 3, for 600 frames", () => {
    expect(stadiumScreen(cycles, 3600)).toBeNull();
    expect(stadiumScreen(cycles, 3601)).toBe(3);
    expect(stadiumScreen(cycles, 3601 + 599)).toBe(3);
    expect(stadiumScreen(cycles, 3601 + 600)).toBeNull();
    expect(stadiumScreen(cycles, 5984)).toBe(5);
  });
});
