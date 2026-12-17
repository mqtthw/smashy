"use client";
// Every controller on the page, read in one place (round 1395; what is read is explained at the top of
// lib/gcController.ts). Browser only.
//
// - Controllers the browser lists are read once per screen frame; they show up after a button is pressed on them.
// - The official Nintendo adapter (and adapters in its mode) is read through WebHID in Chrome and Edge: the player
//   picks it once on /controller (the browser asks), and after that it is opened again by itself on every visit while
//   it is plugged in.
// - The controller in use is the one last touched. Each screen frame its reading goes to whoever listens: the Arcade
//   trainers (`claim`ed while one is on the page) or the site navigator (everything else). While a trainer holds the
//   controller, Start hands it to the navigator and back (`menu`), so the page can still be used.
import { ADAPTER_IDS, ADAPTER_START, adapterPorts, fromGamepad, layoutFor, NO_GC, padKey, sameGC, touched, type GC, type Origins, type PadLayout } from "@/lib/gcController";

// Just the parts of WebHID used here (TypeScript's own DOM types don't have it).
type HIDInputReportEvent = Event & { reportId: number; data: DataView };
type HIDCollection = { inputReports?: { reportId: number }[]; children?: HIDCollection[] };
type HIDDev = EventTarget & { opened: boolean; productName: string; vendorId: number; productId: number; collections?: HIDCollection[]; open(): Promise<void>; close(): Promise<void>; sendReport(id: number, data: BufferSource): Promise<void> };
type HIDApi = EventTarget & { getDevices(): Promise<HIDDev[]>; requestDevice(o: { filters: { vendorId: number; productId?: number }[] }): Promise<HIDDev[]> };
const hidApi = (): HIDApi | null => (typeof navigator !== "undefined" && (navigator as unknown as { hid?: HIDApi }).hid) || null;

export type Source = "browser" | "hid" | "helper";
/** One controller: a port on an adapter, or one the browser lists. */
export type Controller = { key: string; name: string; source: Source; port: number; gc: GC; known: "adapter" | "saved" | "standard" | "known" | "guess"; id?: string; mapping?: string; raw?: { axes: number[]; buttons: number[] }; used?: boolean };

type Listener = (now: GC, was: GC, at: number) => void;

const pads = new Map<string, Controller>();
let current: string | null = null;
const lastTouch = new Map<string, number>();
const gameListeners = new Set<Listener>();
const navListeners = new Set<Listener>();
const changeListeners = new Set<() => void>();
let claims = 0;
let startClaims = 0;
let menu = false;
let version = 0;
let frame = 0;
let lastSent = NO_GC;
let lastStart = false;
let started = false;

// ---- What the page asks ---------------------------------------------------------------------------------------------

/** For useSyncExternalStore: a number that changes whenever the list of controllers or who has the controller changes. */
export const hubVersion = () => version;
export function onHubChange(fn: () => void) {
  start();
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}
const changed = () => {
  version++;
  changeListeners.forEach((fn) => fn());
};

/** The controllers to show. A multi-port adapter in PC mode (MAYFLASH) lists all four ports even when they're empty,
 * so of several with the same name only the ones used so far are shown (or the first, until one is). */
export const controllers = (): Controller[] => {
  const all = [...pads.values()];
  return all.filter((c) => {
    if (c.source !== "browser" || c.used) return true;
    const twins = all.filter((o) => o.source === "browser" && o.id === c.id);
    return twins.length < 2 || (!twins.some((o) => o.used) && twins[0] === c);
  });
};
export const currentController = (): Controller | null => (current ? (pads.get(current) ?? null) : null);
/** Whether a trainer has the controller right now (Start gives it to the page while one does). */
export const gameHasIt = () => claims > 0 && !menu;
export const inMenu = () => claims > 0 && menu;

/**
 * A trainer takes the controller while it is on the page; call what this returns when it leaves. With `start`, Start
 * goes to it too instead of handing the controller to the page (the set-up on /controller, which asks for Start).
 */
export function claim(start = false): () => void {
  claims++;
  if (start) startClaims++;
  menu = false;
  changed();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    claims--;
    if (start) startClaims--;
    if (!claims) menu = false;
    changed();
  };
}

/** Gets each screen frame's reading of the controller in use: games get it while they have it, the navigator otherwise. */
export function listen(role: "game" | "nav", fn: Listener): () => void {
  start();
  (role === "game" ? gameListeners : navListeners).add(fn);
  wake();
  return () => {
    (role === "game" ? gameListeners : navListeners).delete(fn);
  };
}

// ---- Controllers the browser lists ----------------------------------------------------------------------------------

const LAYOUTS_KEY = "smashy.pad.layouts";
let saved: Record<string, PadLayout> | null = null;
export function savedLayouts(): Record<string, PadLayout> {
  if (saved) return saved;
  try {
    saved = JSON.parse(localStorage.getItem(LAYOUTS_KEY) ?? "{}") as Record<string, PadLayout>;
  } catch {
    saved = {};
  }
  return saved;
}
/** Saves how a controller is laid out (from /controller's set-up), or forgets it with null. */
export function saveLayout(id: string, layout: PadLayout | null) {
  const all = { ...savedLayouts() };
  if (layout) all[padKey(id)] = layout;
  else delete all[padKey(id)];
  saved = all;
  try {
    localStorage.setItem(LAYOUTS_KEY, JSON.stringify(all));
  } catch {
    // private browsing: kept for this visit
  }
  changed();
}

function readBrowser(at: number) {
  let list: (Gamepad | null)[] = [];
  try {
    list = typeof navigator !== "undefined" && navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch {
    list = []; // blocked by the page's permissions
  }
  const seen = new Set<string>();
  let listChanged = false;
  for (const p of list) {
    if (!p || !p.connected) continue;
    const key = `browser:${p.index}`;
    seen.add(key);
    const { layout, known, name } = layoutFor(p, savedLayouts());
    const gc = fromGamepad(p, layout);
    const before = pads.get(key);
    const used = !!before?.used || touched(gc);
    if (!before || before.id !== p.id || before.known !== known || used !== !!before.used) listChanged = true;
    pads.set(key, {
      key,
      name: name ? `${name} (${p.index + 1})` : p.id.replace(/\s*\((?:STANDARD GAMEPAD|Vendor:)[^)]*\)/gi, "").trim() || `Controller ${p.index + 1}`,
      source: "browser",
      port: p.index,
      gc,
      known,
      id: p.id,
      mapping: p.mapping,
      raw: { axes: [...p.axes], buttons: p.buttons.map((b) => (b.pressed ? Math.max(b.value, 0.01) : b.value)) },
      used,
    });
    note(key, gc, before?.gc, at);
  }
  for (const k of [...pads.keys()]) {
    if (k.startsWith("browser:") && !seen.has(k)) {
      pads.delete(k);
      listChanged = true;
      if (current === k) current = null;
    }
  }
  if (listChanged) changed();
}

/** Keeps track of which controller was touched last. */
function note(key: string, gc: GC, before: GC | undefined, at: number) {
  if (touched(gc) && (!before || !sameGC(gc, before))) {
    lastTouch.set(key, at);
    if (current !== key) {
      current = key;
      changed();
    }
  }
  if (!current) current = key;
}

// ---- The official adapter: WebHID ------------------------------------------------------------------------

type Adapter = { source: "hid" | "helper"; name: string; close: () => void; rumble?: (port: number, on: boolean) => void };
const adapters = new Map<object, Adapter>();

function adapterReport(dev: object, source: "hid" | "helper", name: string, data: Uint8Array, origins: Origins, withId = false) {
  const ports = adapterPorts(data, origins, withId);
  const at = performance.now();
  let listChanged = false;
  ports.forEach((gc, i) => {
    const key = `${source}:${adapterIndex(dev)}:${i}`;
    const before = pads.get(key);
    if (!gc) {
      if (before) {
        pads.delete(key);
        listChanged = true;
        if (current === key) current = null;
      }
      return;
    }
    if (!before) listChanged = true;
    pads.set(key, { key, name: `${name}: port ${i + 1}`, source, port: i, gc, known: "adapter" });
    note(key, gc, before?.gc, at);
  });
  if (listChanged) changed();
  wake();
}
const order = new WeakMap<object, number>();
let nextAdapter = 0;
const adapterIndex = (dev: object) => {
  if (!order.has(dev)) order.set(dev, nextAdapter++);
  return order.get(dev)!;
};
function dropAdapter(dev: object) {
  const a = adapters.get(dev);
  if (!a) return;
  adapters.delete(dev);
  const prefix = `${a.source}:${adapterIndex(dev)}:`;
  for (const k of [...pads.keys()]) if (k.startsWith(prefix)) pads.delete(k);
  if (current?.startsWith(prefix)) current = null;
  changed();
}
/** Rumbles a controller for a moment (the adapter's report 0x11 holds one on/off byte per port; other controllers use
 * the browser's own vibration, where it has one). Says whether it could. */
export function rumble(key: string, ms = 400): boolean {
  const [source, a, b] = key.split(":");
  if (source === "browser") {
    try {
      const p = navigator.getGamepads?.()[Number(a)] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
      if (!p?.vibrationActuator?.playEffect) return false;
      p.vibrationActuator.playEffect("dual-rumble", { duration: ms, strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }
  for (const [dev, ad] of adapters) {
    if (ad.source !== source || String(adapterIndex(dev)) !== a || !ad.rumble) continue;
    ad.rumble(Number(b), true);
    setTimeout(() => ad.rumble?.(Number(b), false), ms);
    return true;
  }
  return false;
}

export const openAdapters = () => [...adapters.values()].map((a) => ({ source: a.source, name: a.name }));

/** Whether a device sends the adapter's input report (a system may list one adapter as several devices). */
const sendsInputs = (dev: HIDDev) => {
  const has = (c: HIDCollection): boolean => !!c.inputReports?.some((r) => r.reportId === 0x21) || !!c.children?.some(has);
  return !dev.collections?.length || dev.collections.some(has);
};

async function openHid(dev: HIDDev) {
  if (adapters.has(dev) || !sendsInputs(dev)) return;
  if (!dev.opened) await dev.open();
  const origins: Origins = [];
  const name = "GameCube adapter";
  const motors = new Uint8Array(4);
  const setMotor = (port: number, on: boolean) => {
    motors[port] = on ? 1 : 0;
    dev.sendReport(0x11, motors.slice()).catch(() => {});
  };
  const onReport = (e: Event) => {
    const r = e as HIDInputReportEvent;
    if (r.reportId !== 0x21) return;
    adapterReport(dev, "hid", name, new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength), origins);
  };
  dev.addEventListener("inputreport", onReport);
  adapters.set(dev, {
    source: "hid",
    name,
    rumble: setMotor,
    close: () => {
      dev.removeEventListener("inputreport", onReport);
      dev.close().catch(() => {});
    },
  });
  changed();
  // The start command: its report holds one byte (the adapter's own description says so); if a system won't send
  // that, try it empty.
  try {
    await dev.sendReport(ADAPTER_START, new Uint8Array(1));
  } catch {
    await dev.sendReport(ADAPTER_START, new Uint8Array(0)).catch(() => {});
  }
}

// ---- The Smashy pad helper (round 1418) ---------------------------------------------------------------
// A small program on the player's own computer (tools/pad-helper) that reads an adapter with the WinUSB driver Slippi
// and Dolphin need, which browsers can't open, and passes its reports here over a WebSocket on 127.0.0.1. Only tried
// once the player turns it on at /controller: connecting to their computer from every page would make Chrome ask
// every visitor about their local network.

export const HELPER_PORT = 41593;
const HELPER_KEY = "smashy.pad.helper";
export type HelperState = "off" | "looking" | "ok" | "none" | "busy" | "slippi";
let helperState: HelperState = "off";
let helperSocket: WebSocket | null = null;
let helperRetry: ReturnType<typeof setTimeout> | null = null;
export const helperStatus = () => helperState;
/** Whether Turn on was pressed a while ago and the helper still hasn't answered (it's probably not installed). */
export const helperMissing = () => helperState === "looking" && helperAsked > 0 && Date.now() - helperAsked > 6000;
const helperWanted = () => {
  try {
    return localStorage.getItem(HELPER_KEY) === "1";
  } catch {
    return false;
  }
};
const setHelper = (s: HelperState) => {
  if (helperState !== s) {
    helperState = s;
    changed();
  }
};

/** Where players get the helper (round 1421: a release on the public GitHub repo, Matthew's choice). */
export const HELPER_DOWNLOAD = "https://github.com/mqtthw/smashy/releases/download/pad-helper-v1/smashy-helper-windows.zip";
let helperAsked = 0;

/** Turns the helper on or off (round 1421: from the page, never with Windows). On starts the program through the
 * smashy-helper:// link it registered when the player first opened it (Chrome asks once); off asks it to quit. Call
 * from a click: browsers open such links only then. */
export function setHelperOn(on: boolean) {
  if (on) {
    helperAsked = Date.now();
    if (helperState === "off" || helperState === "looking") window.location.href = "smashy-helper://on";
  } else if (helperSocket?.readyState === WebSocket.OPEN) helperSocket.send(JSON.stringify({ quit: true }));
  try {
    if (on) localStorage.setItem(HELPER_KEY, "1");
    else localStorage.removeItem(HELPER_KEY);
  } catch {
    // private browsing: for this visit only
  }
  if (on) connectHelper();
  else {
    if (helperRetry) clearTimeout(helperRetry);
    helperRetry = null;
    const ws = helperSocket;
    helperSocket = null;
    ws?.close();
    setHelper("off");
  }
}

function connectHelper() {
  if (helperSocket || typeof WebSocket === "undefined") return;
  if (helperRetry) clearTimeout(helperRetry);
  helperRetry = null;
  if (helperState === "off") setHelper("looking");
  const ws = new WebSocket(`ws://127.0.0.1:${HELPER_PORT}`);
  ws.binaryType = "arraybuffer";
  helperSocket = ws;
  const dev = ws as object;
  const origins: Origins = [];
  ws.onmessage = (e) => {
    if (typeof e.data === "string") {
      try {
        const m = JSON.parse(e.data) as { status?: HelperState };
        if (m.status === "ok" || m.status === "none" || m.status === "busy" || m.status === "slippi") {
          setHelper(m.status);
          if (m.status === "ok" && !adapters.has(dev)) {
            adapters.set(dev, {
              source: "helper",
              name: "GameCube adapter",
              close: () => ws.close(),
              rumble: (port, on) => {
                motors[port] = on ? 1 : 0;
                if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ rumble: motors }));
              },
            });
            changed();
          }
          if (m.status !== "ok" && adapters.has(dev)) dropAdapter(dev);
        }
      } catch {
        // not ours
      }
      return;
    }
    adapterReport(dev, "helper", "GameCube adapter", new Uint8Array(e.data as ArrayBuffer), origins, true);
  };
  const motors = [0, 0, 0, 0];
  ws.onclose = () => {
    if (helperSocket !== ws) return;
    helperSocket = null;
    dropAdapter(dev);
    if (!helperWanted()) return setHelper("off");
    setHelper("looking");
    // Not running yet (or closed): look again soon, quickly just after Turn on.
    helperRetry = setTimeout(connectHelper, Date.now() - helperAsked < 20000 ? 1000 : 5000);
  };
}

/** What happened when the player asked to connect the adapter. */
export type ConnectResult = "connected" | "none" | "unsupported" | "busy";

/** Asks the browser for the official adapter (must run from a click). */
export async function connectAdapter(): Promise<ConnectResult> {
  try {
    const api = hidApi();
    if (!api) return "unsupported";
    const devs = await api.requestDevice({ filters: [ADAPTER_IDS] });
    if (!devs.length) return "none";
    for (const d of devs) await openHid(d);
    return "connected";
  } catch (e) {
    // The player closed the browser's list without picking (NotFoundError), or another program has the adapter open.
    const n = (e as { name?: string })?.name;
    return n === "NotFoundError" ? "none" : "busy";
  }
}

export const canHid = () => !!hidApi();

/** Opens adapters this site was allowed before, now and whenever one is plugged in. */
async function reopenAllowed() {
  const hid = hidApi();
  if (hid) {
    hid.addEventListener("connect", (e) => {
      const d = (e as Event & { device: HIDDev }).device;
      if (d.vendorId === ADAPTER_IDS.vendorId && d.productId === ADAPTER_IDS.productId) void openHid(d).catch(() => {});
    });
    hid.addEventListener("disconnect", (e) => dropAdapter((e as Event & { device: HIDDev }).device));
    for (const d of await hid.getDevices().catch(() => [] as HIDDev[])) if (d.vendorId === ADAPTER_IDS.vendorId && d.productId === ADAPTER_IDS.productId) void openHid(d).catch(() => {});
  }
}

// ---- The screen-frame loop ------------------------------------------------------------------------------------------

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (helperWanted()) connectHelper();
  window.addEventListener("gamepadconnected", wake);
  window.addEventListener("gamepaddisconnected", () => {
    readBrowser(performance.now());
    wake();
  });
  void reopenAllowed();
}

/** Starts the loop if anyone listens and there is a controller to read. */
function wake() {
  if (frame || (!gameListeners.size && !navListeners.size)) return;
  const any = pads.size > 0 || adapters.size > 0 || browserHasPads();
  if (!any) return;
  frame = requestAnimationFrame(tick);
}
const browserHasPads = () => {
  try {
    return typeof navigator !== "undefined" && !!navigator.getGamepads && [...navigator.getGamepads()].some((p) => p && p.connected);
  } catch {
    return false;
  }
};

function tick(at: number) {
  frame = 0;
  readBrowser(at);
  const cur = currentController();
  const now = cur?.gc ?? NO_GC;
  // Start hands the controller between a trainer and the page; that press does nothing else.
  let handed = false;
  if (claims && !startClaims && now.start && !lastStart) {
    handed = true;
    menu = !menu;
    // The trainer lets go of everything it was holding.
    if (menu) gameListeners.forEach((fn) => fn(NO_GC, { ...lastSent, start: false }, at));
    changed();
  }
  lastStart = now.start;
  const was = lastSent;
  lastSent = now;
  if (!document.hidden && !handed) {
    if (gameHasIt()) gameListeners.forEach((fn) => (startClaims ? fn(now, was, at) : fn({ ...now, start: false }, { ...was, start: false }, at)));
    else navListeners.forEach((fn) => fn(now, was, at));
  }
  if ((gameListeners.size || navListeners.size) && (pads.size || adapters.size)) frame = requestAnimationFrame(tick);
}
