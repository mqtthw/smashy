// Smashy pad helper (round 1418). Lets smashy.gg read a GameCube adapter that has the WinUSB driver Slippi and
// Dolphin need (browsers can't open an adapter set up that way). It reads the adapter over USB and passes each report
// to the open Smashy page through a WebSocket on this computer only (127.0.0.1). It holds the adapter only while a
// Smashy page is connected, and never while Slippi or Dolphin is running.
//
// Players turn it on and off from smashy.gg/controller (round 1421): the first time they open the program it registers
// a smashy-helper:// link with Windows, so the page's Turn on button can start it, and Turn off asks it to quit. It
// never starts with Windows. Packaged by build.mjs into a single program for the GitHub release.
//
//   SmashyHelper.exe                      set up the link, start in the background, open the controller page
//   SmashyHelper.exe smashy-helper://on   what the page's Turn on opens: start in the background
//   SmashyHelper.exe --serve              the helper itself (no window)
//   SmashyHelper.exe --remove             remove the link and stop the helper
//   node helper.mjs                       while developing: the helper itself, logging here
import { WebSocketServer } from "ws";
import usb from "usb";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PORT = 41593;
// Only Smashy's own pages may connect (any other site could otherwise read the controller).
const ALLOWED = [/^https:\/\/(www\.)?smashy\.gg$/, /^http:\/\/(p2\.)?localhost(:\d+)?$/];
const VID = 0x057e, PID = 0x0337;

// Packaged, the helper has no window: it logs to %LOCALAPPDATA%\Smashy\helper.log instead.
const PACKAGED = !/^node(\.exe)?$/i.test(path.basename(process.execPath));
const LOG_FILE = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "Smashy", "helper.log");
const log = (...a) => {
  const line = [new Date().toISOString().slice(11, 19), ...a].join(" ");
  if (!PACKAGED) return console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {}
};
const clients = new Set();
let adapter = null; // { dev, iface, out, inp, reading }
let motors = [0, 0, 0, 0];
let slippi = false; // Slippi or Dolphin is running, or was in the last 10 seconds (see checkSlippi)
let slippiSeen = 0;

function openAdapter() {
  if (adapter) return "ok";
  if (slippi) return "slippi";
  const dev = usb.findByIds(VID, PID);
  if (!dev) return "none";
  try {
    dev.open();
    const iface = dev.interface(0);
    iface.claim();
    const out = iface.endpoints.find((e) => e.direction === "out");
    const inp = iface.endpoints.find((e) => e.direction === "in");
    adapter = { dev, iface, out, inp, reading: true };
    out.transfer(Buffer.from([0x13]), () => {}); // start reporting
    const read = () => {
      if (!adapter || adapter.dev !== dev || !adapter.reading) return;
      inp.transfer(37, (err, data) => {
        if (err) {
          log("adapter read stopped:", err.message);
          closeAdapter();
          broadcast(JSON.stringify({ status: "none" }));
          return;
        }
        for (const c of clients) if (c.readyState === 1 && c.bufferedAmount < 4096) c.send(data);
        read();
      });
    };
    read();
    log("adapter open");
    return "ok";
  } catch (e) {
    try { dev.close(); } catch {}
    log("couldn't open the adapter:", e.message);
    return "busy"; // most often Slippi or Dolphin has it
  }
}

function closeAdapter() {
  if (!adapter) return;
  const a = adapter;
  adapter = null;
  a.reading = false;
  try { a.out.transfer(Buffer.from([0x11, 0, 0, 0, 0]), () => {}); } catch {}
  setTimeout(() => {
    try { a.iface.release(true, () => { try { a.dev.close(); } catch {} }); } catch { try { a.dev.close(); } catch {} }
  }, 50);
  log("adapter let go");
}

const broadcast = (msg) => { for (const c of clients) if (c.readyState === 1) c.send(msg); };
const tryOpen = () => { const s = openAdapter(); broadcast(JSON.stringify({ status: s })); return s; };

function serve() {
if (PACKAGED) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.writeFileSync(LOG_FILE, "");
  } catch {}
}
// Plugged in again while a page is open: pick it back up.
usb.usb.on("attach", (d) => {
  if (d.deviceDescriptor.idVendor === VID && d.deviceDescriptor.idProduct === PID && clients.size) setTimeout(tryOpen, 300);
});
usb.usb.on("detach", (d) => {
  if (adapter && d === adapter.dev) { adapter = null; broadcast(JSON.stringify({ status: "none" })); log("adapter unplugged"); }
});
// Slippi always comes first (Matthew: players keep Smashy open on a second monitor while they play). While Slippi or
// Dolphin is running the helper never takes the adapter, and lets go of it within about 2 seconds of one starting;
// Dolphin keeps looking for the adapter until it's free, so it picks it up.
const checkSlippi = () =>
  execFile("tasklist", ["/fo", "csv", "/nh"], { windowsHide: true }, (err, out) => {
    // Dolphin can vanish for a moment while Slippi starts it: count it as running for 10 seconds after it was seen.
    if (!err && /dolphin/i.test(out)) slippiSeen = Date.now();
    const now = Date.now() - slippiSeen < 10000;
    if (now !== slippi) log(now ? "Slippi/Dolphin is running: leaving the adapter to it" : "Slippi/Dolphin closed");
    slippi = now;
    if (slippi && adapter) closeAdapter();
    if (slippi) broadcast(JSON.stringify({ status: "slippi" }));
    else if (clients.size && !adapter) tryOpen(); // a page is waiting: pick the adapter up
  });
checkSlippi();
setInterval(checkSlippi, 2000);

const wss = new WebSocketServer({ host: "127.0.0.1", port: PORT, verifyClient: ({ origin }) => ALLOWED.some((r) => r.test(origin ?? "")) });
wss.on("connection", (ws, req) => {
  clients.add(ws);
  log("page connected:", req.headers.origin, `(${clients.size})`);
  ws.send(JSON.stringify({ hello: "smashy-pad-helper", version: 1, status: openAdapter() }));
  ws.on("message", (m, binary) => {
    if (binary) return;
    try {
      const msg = JSON.parse(String(m));
      if (msg.quit) {
        // The page's Turn off.
        log("turned off from", req.headers.origin);
        closeAdapter();
        broadcast(JSON.stringify({ status: "off" }));
        setTimeout(() => process.exit(0), 200);
        return;
      }
      if (Array.isArray(msg.rumble) && adapter) {
        motors = [0, 1, 2, 3].map((i) => (msg.rumble[i] ? 1 : 0));
        adapter.out.transfer(Buffer.from([0x11, ...motors]), () => {});
      }
    } catch {}
  });
  ws.on("close", () => {
    clients.delete(ws);
    log("page closed", `(${clients.size})`);
    if (!clients.size) closeAdapter();
  });
});
wss.on("error", (e) => { log(e.code === "EADDRINUSE" ? "already running" : e.message); process.exit(1); });
log(`Smashy pad helper on 127.0.0.1:${PORT}. Open smashy.gg; Ctrl+C to stop.`);
}

// ---- Starting and setting up --------------------------------------------------------------------------------------

const EXE = process.execPath;
const KEY = "HKCU\\Software\\Classes\\smashy-helper";
const reg = (args) => new Promise((ok) => execFile("reg", args, { windowsHide: true }, () => ok()));

/** Lets the page's Turn on button start the helper (a link Windows opens with this program). */
async function register() {
  await reg(["add", KEY, "/ve", "/d", "URL:Smashy helper", "/f"]);
  await reg(["add", KEY, "/v", "URL Protocol", "/d", "", "/f"]);
  await reg(["add", KEY + "\\DefaultIcon", "/ve", "/d", `"${EXE}",0`, "/f"]);
  await reg(["add", KEY + "\\shell\\open\\command", "/ve", "/d", `"${EXE}" "%1"`, "/f"]);
}

/** Whether a helper is already listening. */
const running = () =>
  new Promise((ok) => {
    const sock = new (globalThis.WebSocket)(`ws://127.0.0.1:${PORT}`);
    sock.onopen = () => {
      sock.close();
      ok(true);
    };
    sock.onerror = () => ok(false);
  });

async function launch(openPage) {
  if (!(await running())) spawn(EXE, ["--serve"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  if (openPage) spawn("explorer", ["https://smashy.gg/controller#helper"], { detached: true, stdio: "ignore" }).unref();
}

// No top-level await: the packaged program loads this file with require().
const args = process.argv.slice(1).filter((a) => a !== EXE);
(async () => {
  if (!PACKAGED || args.includes("--serve")) serve();
  else if (args.includes("--remove")) {
    await reg(["delete", KEY, "/f"]);
    execFile("taskkill", ["/F", "/IM", path.basename(EXE)], { windowsHide: true });
  } else if (args.some((a) => /^smashy-helper:/i.test(a))) await launch(false);
  else {
    await register();
    await launch(true);
  }
})();
