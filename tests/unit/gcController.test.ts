import { describe, expect, it } from "vitest";
import { adapterPorts, direction, fromGamepad, layoutFor, MAYFLASH, NO_GC, pressed, RAPHNET, STANDARD, touched, type Origins, type PadReading, lDown } from "@/lib/gcController";
import { toPad } from "@/lib/gamepad";
import { firstOnScreen, nextBox, repeatStep } from "@/lib/padNav";
import { addToLayout, atRest, EMPTY_LAYOUT, SETUP_STEPS, seen } from "@/lib/padSetup";

/** One port's nine bytes: status, buttons, buttons, stick x y, C x y, L R. */
const port = (status: number, b1 = 0, b2 = 0, sx = 128, sy = 128, cx = 128, cy = 128, l = 30, r = 30) => [status, b1, b2, sx, sy, cx, cy, l, r];
const empty = () => port(0, 0, 0, 0, 0, 0, 0, 0, 0);

describe("the official adapter's reports", () => {
  it("reads ports with and without the report id, nothing where nothing is plugged in", () => {
    const body = [...port(0x14), ...empty(), ...port(0x10, 0x01), ...empty()];
    const viaHid = adapterPorts(new Uint8Array(body));
    expect(viaHid.map((p) => !!p)).toEqual([true, false, true, false]);
    expect(viaHid[2]!.a).toBe(true);
    // libusb gives the id byte first; WebHID on Windows may pad to 37 bytes, which must not shift the ports.
    expect(adapterPorts(new Uint8Array([0x21, ...body]), [], true)[2]!.a).toBe(true);
    expect(adapterPorts(new Uint8Array([...body, 0]))[2]!.a).toBe(true);
    expect(adapterPorts(new Uint8Array([0x22, ...body]), [], true)).toEqual([null, null, null, null]);
    expect(adapterPorts(new Uint8Array(10))).toEqual([null, null, null, null]);
  });

  it("reads a report from Matthew's own adapter (WUP-028, WinUSB driver, read with libusb on 2026-12-10)", () => {
    // Port 1: a wired controller with the adapter's second cable in (0x14), at rest; ports 2-4: power only, empty.
    const hex = "21 14 00 00 7f 7f 7f 7f 00 00 04 00 00 00 00 00 00 00 00 04 00 00 00 00 00 00 00 00 04 00 00 00 00 00 00 00 00";
    const ports = adapterPorts(new Uint8Array(hex.split(" ").map((h) => parseInt(h, 16))), [], true);
    expect(ports.map((p) => !!p)).toEqual([true, false, false, false]);
    expect(ports[0]).toEqual(NO_GC);
  });

  it("reads Matthew's controller while he pressed through the buttons (2026-12-10, logged over libusb)", () => {
    // Resting at 127 on every stick axis; A held, main stick pushed up 100 steps, L clicked in (255).
    const report = (b1: number, b2: number, sx: number, sy: number, l: number) =>
      new Uint8Array([0x21, 0x14, b1, b2, sx, sy, 127, 127, l, 0, ...Array(27).fill(0).map((_, i) => (i % 9 === 0 ? 4 : 0))]);
    const origins: Origins = [];
    adapterPorts(report(0, 0, 127, 127, 0), origins, true);
    const a = adapterPorts(report(0b00000001, 0, 127, 227, 0), origins, true)[0]!;
    expect(a).toMatchObject({ a: true, b: false, sx: 0, sy: 1 });
    const l = adapterPorts(report(0, 0b00001000, 27, 127, 255), origins, true)[0]!;
    expect(l).toMatchObject({ l: true, la: 1, sx: -1 });
    expect(adapterPorts(report(0b10000000, 0b00000001, 127, 127, 0), origins, true)[0]).toMatchObject({ up: true, start: true });
    // His light press stops at 39 at the lowest: that still counts as L held.
    expect(lDown(adapterPorts(report(0, 0, 127, 127, 39), origins, true)[0]!)).toBe(true);
    expect(lDown(adapterPorts(report(0, 0, 127, 127, 20), origins, true)[0]!)).toBe(false);
  });

  it("reads every button bit in Dolphin's order", () => {
    const [p] = adapterPorts(new Uint8Array([...port(0x10, 0xff, 0x0f), ...empty(), ...empty(), ...empty()]));
    expect(p).toMatchObject({ a: true, b: true, x: true, y: true, left: true, right: true, down: true, up: true, start: true, z: true, r: true, l: true });
    const [q] = adapterPorts(new Uint8Array([...port(0x10, 0x80, 0x02), ...empty(), ...empty(), ...empty()]));
    expect(q).toMatchObject({ up: true, z: true, a: false, start: false, l: false });
  });

  it("measures the sticks from where they rested at plug-in, 80 steps to full", () => {
    const origins: Origins = [];
    const report = (sx: number, sy: number, l = 30) => new Uint8Array([...port(0x10, 0, 0, sx, sy, 128, 128, l), ...empty(), ...empty(), ...empty()]);
    expect(adapterPorts(report(131, 125), origins)[0]).toMatchObject({ sx: 0, sy: 0 });
    expect(adapterPorts(report(211, 45), origins)[0]).toMatchObject({ sx: 1, sy: -1 });
    expect(adapterPorts(report(171, 125), origins)[0]!.sx).toBe(0.5);
    expect(adapterPorts(report(131, 125, 170), origins)[0]!.la).toBe(1);
    // A WaveBird sends zeros until it pairs: nothing is there yet, and no resting point is taken.
    const wb: Origins = [];
    expect(adapterPorts(new Uint8Array([...port(0x20, 0, 0, 0, 0, 0, 0, 0, 0), ...empty(), ...empty(), ...empty()]), wb)[0]).toBeNull();
    expect(wb[0]).toBeNull();
    expect(adapterPorts(new Uint8Array([...port(0x20), ...empty(), ...empty(), ...empty()]), wb)[0]).toMatchObject({ sx: 0, sy: 0 });
  });
});

const reading = (over: Partial<PadReading> & { down?: number[]; values?: Record<number, number> } = {}): PadReading => ({
  id: "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)",
  mapping: "standard",
  axes: [0, 0, 0, 0],
  ...over,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (over.down ?? []).includes(i), value: over.values?.[i] ?? ((over.down ?? []).includes(i) ? 1 : 0) })),
});

describe("controllers the browser lists", () => {
  it("picks the layout: saved, known by id, standard, or a guess", () => {
    const may = { id: "MAYFLASH GameCube Controller Adapter (Vendor: 0079 Product: 1843)", mapping: "" };
    expect(layoutFor(may)).toMatchObject({ layout: MAYFLASH, known: "known", name: "MAYFLASH" });
    expect(layoutFor({ id: "0079-1844-USB GamePad", mapping: "" }).name).toBe("MAYFLASH");
    expect(layoutFor({ id: "GC/N64 to USB v3.6 (Vendor: 289b Product: 0062)", mapping: "" })).toMatchObject({ layout: RAPHNET });
    expect(layoutFor(reading())).toMatchObject({ layout: STANDARD, known: "standard" });
    expect(layoutFor({ id: "Some pad (Vendor: 1234 Product: 5678)", mapping: "" }).known).toBe("guess");
    const saved = { "some pad (vendor: 1234 product: 5678)": STANDARD };
    expect(layoutFor({ id: "Some pad (Vendor: 1234 Product: 5678)", mapping: "" }, saved).known).toBe("saved");
  });

  it("reads a MAYFLASH port: its button order, the C-stick on axes 5 and 2, the d-pad as a hat (Matthew's, round 1403)", () => {
    // Read in Chrome from Matthew's MAYFLASH (0079:1844) while he pressed: X is button 0, Z button 7; stick up is
    // axis 1 at -1; the rim reads 1.0.
    const g = fromGamepad({ id: "x", mapping: "", axes: [0.4, -1, 0.3, -1, 1, -0.5, 0, 0, 0, 3.29], buttons: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0].map((v) => ({ pressed: !!v })) }, MAYFLASH);
    expect(g).toMatchObject({ x: true, a: false, z: true, sx: 0.5, sy: 1, la: 0, ra: 1, up: false, left: false });
    expect(g.cx).toBeCloseTo(-0.625, 2);
    expect(g.cy).toBeCloseTo(-0.375, 2);
    // Halfway out on the stick is about halfway in Melee's terms, not full tilt.
    expect(fromGamepad({ id: "x", mapping: "", axes: [0.5, 0, 0, -1, -1, 0, 0, 0, 0, 3.29], buttons: [] }, MAYFLASH).sx).toBeLessThan(0.7);
    const hat = (v: number) => fromGamepad({ id: "x", mapping: "", axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, v], buttons: [] }, MAYFLASH);
    expect(hat(-1)).toMatchObject({ up: true, right: false });
    expect(hat(-3 / 7)).toMatchObject({ right: true, up: false });
    expect(hat(1 / 7)).toMatchObject({ down: true });
    expect(hat(1)).toMatchObject({ up: true, left: true });
  });

  it("reads a standard controller, its triggers from their values", () => {
    const g = fromGamepad(reading({ down: [0, 9, 14], values: { 6: 0.5 }, axes: [0.5, -1, 0, 1] }), STANDARD);
    expect(g).toMatchObject({ a: true, start: true, left: true, sx: 0.5, sy: 1, cy: -1, la: 0.5, l: false });
  });
});

describe("using a reading", () => {
  it("gives the trainers A, any other action button (L and R by a light press), and the stick with Melee's deadzone", () => {
    expect(toPad({ ...NO_GC, sx: 0.2, sy: 0.9, a: true })).toEqual({ x: 0, y: 0.9, a: true, other: false, any: true });
    expect(toPad({ ...NO_GC, la: 0.35 }).other).toBe(true);
    expect(toPad({ ...NO_GC, la: 0.2 }).other).toBe(false);
    expect(toPad({ ...NO_GC, z: true, left: true })).toMatchObject({ other: true, x: -1 });
    expect(toPad({ ...NO_GC, start: true })).toMatchObject({ other: false, any: true });
  });

  it("finds what was touched, the direction held and the buttons pressed", () => {
    expect(touched(NO_GC)).toBe(false);
    expect(touched({ ...NO_GC, cy: 0.5 })).toBe(true);
    expect(direction({ ...NO_GC, sx: 0.3, sy: -0.8 })).toBe("down");
    expect(direction({ ...NO_GC, sx: 0.3 })).toBe(null);
    expect(direction({ ...NO_GC, sx: -0.9, up: true })).toBe("up");
    expect([...pressed({ ...NO_GC, a: true, ra: 0.5 }, { ...NO_GC, ra: 0.1 })]).toEqual(["a", "r"]);
  });
});

describe("moving around a page", () => {
  const b = (left: number, top: number, w = 100, h = 30) => ({ left, top, right: left + w, bottom: top + h });
  it("goes to what is straight that way before what is nearer off to the side", () => {
    const from = b(0, 0);
    const boxes = [b(0, 80), b(150, 40), b(0, -80), b(150, 0), b(400, 0)];
    expect(nextBox(from, boxes, "down")).toBe(0);
    expect(nextBox(from, boxes, "up")).toBe(2);
    expect(nextBox(from, boxes, "right")).toBe(3);
    expect(nextBox(from, boxes, "left")).toBe(-1);
    // A button further down in the page beats a nearer one in the sidebar off to the left.
    expect(nextBox(b(244, 258, 116, 26), [b(70, 300, 130, 18), b(244, 433, 156, 27)], "down")).toBe(1);
  });
  it("starts from the first thing on the screen", () => {
    expect(firstOnScreen([b(0, -100), b(200, 10), b(10, 12), b(0, 900)], 800)).toBe(2);
    expect(firstOnScreen([b(0, -100)], 800)).toBe(-1);
  });
  it("repeats a held direction after a pause", () => {
    let s = repeatStep("down", null, 0, 0, 1000);
    expect(s.go).toBe(true);
    s = repeatStep("down", "down", s.since, s.last, 1200);
    expect(s.go).toBe(false);
    s = repeatStep("down", "down", s.since, s.last, 1400);
    expect(s.go).toBe(true);
    s = repeatStep("down", "down", s.since, s.last, 1450);
    expect(s.go).toBe(false);
    expect(repeatStep(null, "down", 1, 1, 2000).go).toBe(false);
  });
});

describe("setting up a controller", () => {
  const raw = (buttons: number[], axes: number[]) => ({ buttons, axes });
  it("takes the button pressed, an analog trigger's axis, a d-pad hat, and a stick's axis and reach", () => {
    const base = raw([0, 0, 0, 0], [0, 0, 0, 0, -1, 3.29]);
    const a = SETUP_STEPS[0];
    expect(seen(a, base, base)).toBeNull();
    expect(seen(a, base, raw([0, 0, 1, 0], base.axes))).toEqual({ button: 2 });
    const l = SETUP_STEPS.find((s) => s.kind === "button" && s.button === "l")!;
    expect(seen(l, base, raw(base.buttons, [0, 0, 0, 0, 0.9, 3.29]))).toEqual({ axis: 4, by: 1.9 });
    const up = SETUP_STEPS.find((s) => s.kind === "button" && s.button === "up")!;
    expect(seen(up, base, raw(base.buttons, [0, 0, 0, 0, -1, -1]))).toEqual({ hat: 5 });
    const sr = SETUP_STEPS.find((s) => s.kind === "axis" && s.what === "stick" && s.way === "right")!;
    const su = SETUP_STEPS.find((s) => s.kind === "axis" && s.what === "stick" && s.way === "up")!;
    expect(seen(sr, base, raw(base.buttons, [0.62, 0, 0, 0, -1, 3.29]))).toEqual({ axis: 0, by: 0.62 });
    let layout = addToLayout(EMPTY_LAYOUT, a, { button: 2 });
    layout = addToLayout(layout, l, { axis: 4, by: 1.9 });
    layout = addToLayout(layout, up, { hat: 5 });
    layout = addToLayout(layout, sr, { axis: 0, by: 0.62 }, 0.62);
    layout = addToLayout(layout, su, { axis: 1, by: -0.6 }, 0.6);
    expect(layout).toMatchObject({ buttons: { a: 2 }, la: { axis: 4, flip: false }, hat: 5, stick: [{ axis: 0, flip: false }, { axis: 1, flip: true }] });
    expect(layout.scale).toBeCloseTo(1.53, 2);
    // Read back with what was saved: the pushed stick reaches nearly full, up is up.
    const g = fromGamepad({ id: "x", mapping: "", axes: [0.62, -0.6, 0, 0, 0.9, -1], buttons: [0, 0, 1].map((v) => ({ pressed: !!v })) }, layout);
    expect(g).toMatchObject({ a: true, up: true, la: 0.95 });
    expect(g.sx).toBeCloseTo(0.95, 2);
    expect(g.sy).toBeCloseTo(0.92, 2);
  });
  it("waits for everything to be let go", () => {
    const base = raw([0, 0], [0, 3.29]);
    expect(atRest(base, raw([0, 0], [0.1, 3.29]))).toBe(true);
    expect(atRest(base, raw([1, 0], [0, 3.29]))).toBe(false);
    expect(atRest(base, raw([0, 0], [0.6, 3.29]))).toBe(false);
    // A d-pad read as a hat is at rest only when it's back outside -1..1.
    expect(atRest(base, raw([0, 0], [0, -1]))).toBe(false);
  });
});
