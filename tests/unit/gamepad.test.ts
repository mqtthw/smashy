import { describe, expect, it } from "vitest";
import { NO_PAD, padEdges, readPad, type PadReading } from "@/lib/gamepad";

const pad = (over: Partial<PadReading> & { down?: number[] } = {}): PadReading => ({
  id: "Xbox Wireless Controller (STANDARD GAMEPAD)",
  mapping: "standard",
  axes: [0, 0, 0, 0],
  ...over,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (over.down ?? []).includes(i) })),
});

describe("a controller in the trainers", () => {
  it("reads the stick with Melee's deadzone, y up", () => {
    expect(readPad(pad({ axes: [0.2, -0.2] }))).toMatchObject({ x: 0, y: 0 });
    expect(readPad(pad({ axes: [0.6, -0.9] }))).toMatchObject({ x: 0.6, y: 0.9 });
    expect(readPad(pad({ axes: [-1.2, 1] }))).toMatchObject({ x: -1, y: -1 });
  });

  it("reads A, any other action button, and the d-pad on a standard controller", () => {
    expect(readPad(pad({ down: [0] }))).toMatchObject({ a: true, other: false, any: true });
    expect(readPad(pad({ down: [5] }))).toMatchObject({ a: false, other: true });
    // Start and the d-pad are not actions; the d-pad is a direction.
    expect(readPad(pad({ down: [9, 14] }))).toMatchObject({ a: false, other: false, any: true, x: -1 });
    expect(readPad(pad({ down: [13] })).y).toBe(-1);
  });

  it("knows the MAYFLASH GameCube adapter's order (A is its second button)", () => {
    // Its L and R analog axes rest at -1 (let go).
    const gc = { id: "MAYFLASH GameCube Controller Adapter (Vendor: 0079 Product: 1843)", mapping: "", axes: [0, 0, 0, -1, -1, 0] };
    expect(readPad(pad({ ...gc, down: [1] }))).toMatchObject({ a: true, other: false });
    expect(readPad(pad({ ...gc, down: [7] }))).toMatchObject({ a: false, other: true });
    expect(readPad(pad({ ...gc, down: [9] }))).toMatchObject({ a: false, other: false, any: true });
    // An unmapped controller it doesn't know: button 0 is taken as A.
    expect(readPad(pad({ id: "Some pad", mapping: "", down: [0] })).a).toBe(true);
  });

  it("finds presses and stick pushes between two readings", () => {
    const held = readPad(pad({ down: [0], axes: [-0.8, 0.9] }));
    expect(padEdges(held, NO_PAD)).toMatchObject({ a: true, any: true, left: true, right: false, down: true, wasDown: false });
    expect(padEdges(held, held)).toMatchObject({ a: false, any: false, left: false, down: true, wasDown: true });
    expect(padEdges(NO_PAD, held)).toMatchObject({ a: false, down: false, wasDown: true });
  });
});
