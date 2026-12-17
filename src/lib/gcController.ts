// GameCube controllers on Smashy (round 1395, Matthew: "full compatibility with gamecube controllers (Official
// nintendo adapter, mayflash adapter, input integrity lossless adapter, etc) both on games and to navigate the site
// itself"). Pure: turns what a browser gets from a controller into one GameCube reading (`GC`). The reading is used by
// the Arcade trainers (through `toPad`, lib/gamepad.ts) and by the site navigator (components/pad/PadNav.tsx);
// lib/controllerHub.ts does the reading itself.
//
// Three ways a controller reaches a web page:
// 1. The official Nintendo adapter (WUP-028, USB 057e:0337), and anything that copies it (a MAYFLASH adapter set to
//    Wii U mode): browsers don't list it as a controller (Chrome's own list has it as "known, not supported"). Chrome
//    and Edge can talk to it directly through WebHID while it has the computer's own driver. It sends nothing until
//    it gets 0x13, then 37-byte reports: 0x21, then nine bytes per port (status, two button bytes, main stick x y,
//    C-stick x y, L and R analog; the same order in Dolphin's GCAdapter.cpp and SDL's SDL_hidapi_gamecube.c).
//    `adapterPorts` reads them. Once Windows players give it the WinUSB driver for Slippi or Dolphin (Zadig), no
//    browser can read it: it isn't a HID device any more, and WebUSB refuses HID-class devices. Linux needs a udev
//    rule before the browser may open it.
// 2. A controller the browser lists (the Gamepad API, every browser): a MAYFLASH adapter in PC mode, an Input
//    Integrity adapter in XInput or DInput mode, a Raphnet adapter, box controllers, Xbox / PlayStation / Switch Pro
//    controllers. (The Switch 2's GameCube controller sends nothing until it is set up the way SDL does; browsers
//    don't do that yet.) `fromGamepad` reads them: the standard layout when the browser maps it, the known GameCube layouts
//    by id, and anything else either as set up by the player on /controller (`PadLayout`) or as a best guess.
// 3. Nothing else: Safari and Firefox have no WebHID or WebUSB, so there the official adapter can't be read at all.

/** One GameCube controller: sticks run -1 to 1 (x right, y up) with Melee's deadzone not yet applied; L and R analog 0 to 1. */
export type GC = {
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  z: boolean;
  l: boolean;
  r: boolean;
  start: boolean;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  la: number;
  ra: number;
};

export const GC_BUTTONS = ["a", "b", "x", "y", "z", "l", "r", "start", "up", "down", "left", "right"] as const;
export type GCButton = (typeof GC_BUTTONS)[number];

export const NO_GC: GC = { a: false, b: false, x: false, y: false, z: false, l: false, r: false, start: false, up: false, down: false, left: false, right: false, sx: 0, sy: 0, cx: 0, cy: 0, la: 0, ra: 0 };

/** Melee's stick deadzone: 22 of the 80 steps a stick reaches, 0.275 of full tilt. */
export const DEADZONE = 0.275;
/** How far L or R must be pressed to count as pressed without the click (Melee's light shield starts around here). */
// Round 1402: 0.25 (35 of 140 steps), so a light-shield press that stops early (Matthew's PhOB stops at 39-49) counts.
export const TRIGGER_PRESS = 0.25;
/** A GameCube stick reaches about 80 steps from its center on each side (Melee reads it that way). */
const STICK_REACH = 80;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const round = (v: number) => Math.round(v * 1000) / 1000;

/** Takes off the deadzone (Melee's by default) and keeps the rest as it is. */
export const deadzone = (v: number, dz = DEADZONE) => (Math.abs(v) < dz ? 0 : clamp(v));

// ---- 1. The official adapter's reports ------------------------------------------------------------------------------

/** Where each port's sticks sat when it was plugged in (Melee and Dolphin measure from there, not from 128). */
export type Origins = ({ sx: number; sy: number; cx: number; cy: number; la: number; ra: number } | null)[];

/**
 * Reads one report from the official adapter (or a copy of it) into four ports, null where nothing is plugged in.
 * `data` is the report with its 0x21 id byte (`withId`, 37 bytes as libusb reads it) or without (WebHID, which takes the
 * id off; Windows may pad what is left to 37 bytes, so the length can't tell).
 * `origins` holds each port's resting stick values, filled in from its first report (so sticks that rest off center
 * still read 0 at rest); pass the same array every time.
 */
export function adapterPorts(data: Uint8Array, origins: Origins = [], withId = false): (GC | null)[] {
  const at = withId ? (data[0] === 0x21 ? 1 : -1) : 0;
  if (at < 0 || data.length < at + 36) return [null, null, null, null];
  return [0, 1, 2, 3].map((port) => {
    const p = data.subarray(at + port * 9, at + port * 9 + 9);
    // Status: high bits 1 wired, 2 wireless (a WaveBird), 0 nothing plugged in.
    const kind = p[0] >> 4;
    if (kind !== 1 && kind !== 2) {
      origins[port] = null;
      return null;
    }
    const raw = { sx: p[3], sy: p[4], cx: p[5], cy: p[6], la: p[7], ra: p[8] };
    // A WaveBird's receiver sends zeros until the controller pairs (and its sticks would read as pushed hard down-left):
    // nothing is there yet.
    if (!raw.sx && !raw.sy && !raw.cx && !raw.cy) {
      origins[port] = null;
      return null;
    }
    if (!origins[port]) origins[port] = { ...raw };
    const o = origins[port] ?? { sx: 128, sy: 128, cx: 128, cy: 128, la: 0, ra: 0 };
    const stick = (v: number, from: number) => round(clamp((v - from) / STICK_REACH));
    // Triggers: Melee counts up to 140 steps from where the trigger rested at plug-in.
    const trigger = (v: number, from: number) => round(Math.max(0, Math.min(1, (v - Math.min(from, 80)) / 140)));
    const b1 = p[1];
    const b2 = p[2];
    return {
      a: !!(b1 & 0x01),
      b: !!(b1 & 0x02),
      x: !!(b1 & 0x04),
      y: !!(b1 & 0x08),
      left: !!(b1 & 0x10),
      right: !!(b1 & 0x20),
      down: !!(b1 & 0x40),
      up: !!(b1 & 0x80),
      start: !!(b2 & 0x01),
      z: !!(b2 & 0x02),
      r: !!(b2 & 0x04),
      l: !!(b2 & 0x08),
      sx: stick(raw.sx, o.sx),
      sy: stick(raw.sy, o.sy),
      cx: stick(raw.cx, o.cx),
      cy: stick(raw.cy, o.cy),
      la: trigger(raw.la, o.la),
      ra: trigger(raw.ra, o.ra),
    };
  });
}

/** The command that starts the official adapter sending reports. */
export const ADAPTER_START = 0x13;
/** The official adapter's USB ids (MAYFLASH and Input Integrity adapters in Wii U / Switch mode use the same). */
export const ADAPTER_IDS = { vendorId: 0x057e, productId: 0x0337 };

// ---- 2. Controllers the browser lists --------------------------------------------------------------------------------

/** As much of the browser's Gamepad as is read (so tests can make one). */
export type PadReading = { id: string; mapping: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value?: number }[] };

/** Where a stick or trigger is on a controller: an axis (flipped when `flip`), read raw. */
export type AxisAt = { axis: number; flip?: boolean };
/**
 * How to read a controller the browser lists: which button index each GameCube button is, and which axes the sticks
 * and analog triggers are. `scale` stretches the sticks (a GameCube stick only reaches about 0.6 of the browser's full
 * range through an adapter that passes on its raw steps). `hat` is an axis holding the d-pad as one number (some
 * adapters on some systems).
 */
export type PadLayout = {
  buttons: Partial<Record<GCButton, number>>;
  stick: [AxisAt, AxisAt];
  c?: [AxisAt, AxisAt];
  la?: AxisAt;
  ra?: AxisAt;
  scale?: number;
  hat?: number;
};

/** The browser's standard layout (Xbox, PlayStation, Switch Pro, 8BitDo...): A is the bottom face button. */
export const STANDARD: PadLayout = {
  buttons: { a: 0, b: 1, x: 2, y: 3, z: 5, l: 6, r: 7, start: 9, up: 12, down: 13, left: 14, right: 15 },
  stick: [{ axis: 0 }, { axis: 1, flip: true }],
  c: [{ axis: 2 }, { axis: 3, flip: true }],
};

/**
 * The MAYFLASH GameCube adapter in PC mode (USB 0079:1843, 1844 or 1846), one controller per port: SDL's controller
 * list gives a:b1, b:b2, x:b0, y:b3, l:b4, r:b5, z:b7, start:b9, d-pad b12-b15 (up, right, down, left), main stick
 * a0 a1, C-stick a5 a2, L and R analog a3 a4. Some firmware sends the d-pad as a hat instead, which Chrome puts on
 * axis 9. Tried on Matthew's (0079:1844, Chrome on Windows, round 1403): every button and the hat as above, and its
 * sticks reach the browser's full 1.0 at the rim, so they're stretched only as much as the official adapter's (rim at
 * about 100 steps, Melee's full tilt at 80). (One Linux list swaps A, B and X: the set-up on /controller fixes that.)
 */
export const MAYFLASH: PadLayout = {
  buttons: { x: 0, a: 1, b: 2, y: 3, l: 4, r: 5, z: 7, start: 9, up: 12, right: 13, down: 14, left: 15 },
  stick: [{ axis: 0 }, { axis: 1, flip: true }],
  c: [{ axis: 5 }, { axis: 2, flip: true }],
  la: { axis: 3 },
  ra: { axis: 4 },
  scale: 1.25,
  hat: 9,
};

/**
 * Raphnet's GameCube-to-USB adapters (USB 289b:0060 to 0065): main stick X/Y, C-stick Rx/Ry, L on Rz and R on Z
 * (axes 0 1, 3 4, 5 and 2 in Chrome's order); buttons from SDL's community list: a0, x1, z2, start3, l4, r5, b7, y8,
 * d-pad 10-13 (that order not confirmed).
 */
export const RAPHNET: PadLayout = {
  buttons: { a: 0, x: 1, z: 2, start: 3, l: 4, r: 5, b: 7, y: 8, up: 10, down: 11, left: 12, right: 13 },
  stick: [{ axis: 0 }, { axis: 1, flip: true }],
  c: [{ axis: 3 }, { axis: 4, flip: true }],
  la: { axis: 5 },
  ra: { axis: 2 },
};

/** Controllers with a known layout the browser doesn't map, by what their id contains. */
export const KNOWN_LAYOUTS: { test: RegExp; name: string; layout: PadLayout }[] = [
  { test: /vendor:\s*0079\s+product:\s*184[346]|0079-184[346]|mayflash.*gamecube/i, name: "MAYFLASH", layout: MAYFLASH },
  { test: /vendor:\s*289b\s+product:\s*006[0-5]|289b-006[0-5]|raphnet/i, name: "Raphnet", layout: RAPHNET },
];

/** A controller nobody has set up and the browser doesn't map: read as if it were laid out the standard way. */
const GUESS: PadLayout = { ...STANDARD, buttons: { a: 0, b: 1, x: 2, y: 3, z: 5, l: 4, r: 5, start: 9, up: 12, down: 13, left: 14, right: 15 } };

/** Which layout a controller is read with, and whether it is a guess (shown on /controller as "set it up"). */
export function layoutFor(p: Pick<PadReading, "id" | "mapping">, saved?: Record<string, PadLayout>): { layout: PadLayout; known: "saved" | "standard" | "known" | "guess"; name?: string } {
  const mine = saved?.[padKey(p.id)];
  if (mine) return { layout: mine, known: "saved" };
  const k = KNOWN_LAYOUTS.find((l) => l.test.test(p.id));
  if (k) return { layout: k.layout, known: "known", name: k.name };
  if (p.mapping === "standard") return { layout: STANDARD, known: "standard" };
  return { layout: GUESS, known: "guess" };
}

/** What a set-up layout is saved under: the controller's id without the browser's own words around it. */
export const padKey = (id: string) => id.replace(/\s*\(STANDARD GAMEPAD[^)]*\)/i, "").trim().toLowerCase();

/** The d-pad as one axis (a "hat"): eight directions spread from -1 (up) clockwise; anything past 1 is centered. */
function hatDirs(v: number) {
  if (v === undefined || Math.abs(v) > 1.01) return { up: false, right: false, down: false, left: false };
  const step = Math.round(((v + 1) / 2) * 7); // 0 up, 1 up-right, 2 right... 7 up-left
  return { up: step === 7 || step <= 1, right: step >= 1 && step <= 3, down: step >= 3 && step <= 5, left: step >= 5 && step <= 7 };
}

export function fromGamepad(p: PadReading, layout: PadLayout): GC {
  const btn = (i: number | undefined) => (i === undefined ? false : !!p.buttons[i]?.pressed);
  const s = layout.scale ?? 1;
  const ax = (a: AxisAt | undefined, scale = s) => (a ? round(clamp((p.axes[a.axis] ?? 0) * (a.flip ? -1 : 1) * scale)) || 0 : 0);
  // Analog triggers: an axis from -1 (let go) to 1 (all the way), or a button's value on standard pads.
  const trig = (a: AxisAt | undefined, i: number | undefined) => {
    if (a) {
      const v = (p.axes[a.axis] ?? (a.flip ? 1 : -1)) * (a.flip ? -1 : 1);
      return round(Math.max(0, Math.min(1, (v + 1) / 2)));
    }
    return i === undefined ? 0 : round(p.buttons[i]?.value ?? (btn(i) ? 1 : 0));
  };
  const b = layout.buttons;
  const hat = layout.hat !== undefined ? hatDirs(p.axes[layout.hat]) : null;
  return {
    a: btn(b.a),
    b: btn(b.b),
    x: btn(b.x),
    y: btn(b.y),
    z: btn(b.z),
    l: btn(b.l),
    r: btn(b.r),
    start: btn(b.start),
    up: btn(b.up) || !!hat?.up,
    down: btn(b.down) || !!hat?.down,
    left: btn(b.left) || !!hat?.left,
    right: btn(b.right) || !!hat?.right,
    sx: ax(layout.stick[0]),
    sy: ax(layout.stick[1]),
    cx: ax(layout.c?.[0]),
    cy: ax(layout.c?.[1]),
    la: trig(layout.la, b.l),
    ra: trig(layout.ra, b.r),
  };
}

// ---- Using a reading ------------------------------------------------------------------------------------------------

/** L or R counts as pressed when clicked or pushed past a light press. */
export const lDown = (g: GC) => g.l || g.la >= TRIGGER_PRESS;
export const rDown = (g: GC) => g.r || g.ra >= TRIGGER_PRESS;

/** Whether anything is being touched (a button, a stick out of its deadzone, a trigger pressed): which controller is in use. */
export function touched(g: GC): boolean {
  return GC_BUTTONS.some((k) => g[k]) || Math.abs(g.sx) >= DEADZONE || Math.abs(g.sy) >= DEADZONE || Math.abs(g.cx) >= DEADZONE || Math.abs(g.cy) >= DEADZONE || g.la >= TRIGGER_PRESS || g.ra >= TRIGGER_PRESS;
}

/** The main stick as a direction, the d-pad winning when pressed: one of eight, or null in the middle. */
export function direction(g: GC, push = 0.5): "up" | "down" | "left" | "right" | null {
  if (g.up) return "up";
  if (g.down) return "down";
  if (g.left) return "left";
  if (g.right) return "right";
  const { sx, sy } = g;
  if (Math.max(Math.abs(sx), Math.abs(sy)) < push) return null;
  return Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? "right" : "left") : sy > 0 ? "up" : "down";
}

/** Buttons that went down between two readings. */
export function pressed(now: GC, was: GC): Set<GCButton> {
  const out = new Set<GCButton>();
  for (const k of GC_BUTTONS) if (now[k] && !was[k]) out.add(k);
  if (lDown(now) && !lDown(was)) out.add("l");
  if (rDown(now) && !rDown(was)) out.add("r");
  return out;
}

/** Two readings are the same (nothing to pass on). */
export function sameGC(a: GC, b: GC): boolean {
  return GC_BUTTONS.every((k) => a[k] === b[k]) && a.sx === b.sx && a.sy === b.sy && a.cx === b.cx && a.cy === b.cy && a.la === b.la && a.ra === b.ra;
}
