// Raw store screenshots of the Arcade games mid-play, plus the main pages (round for the 2026-12 store refresh).
// Like shoot.mjs, but each job can press buttons and take a burst of pictures while the game runs, so the best
// moment can be picked by eye afterwards.
// node assets/store/source/shoot-games.mjs <outDir> <width> <height> <scale> [job ...]
//   phone: 440 956 3   iPad: 1032 1376 2   (no job names = every job)
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { platform } from "node:os";

const [outDir, w, h, scale, ...only] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const CHROME = platform() === "win32"
  ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
  : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SITE = process.env.SITE || "https://smashy.gg";

// detail: "1" = Detailed graphics (the game's own drawings), "0" = Plain (outlines).
// clicks: button texts to press in order (case-insensitive, exact after trimming arrows).
// after: a line of script run after the clicks (e.g. pick the first answer).
// burst: [count, every ms] pictures after the last click. focus: CSS selector scrolled to the middle first.
const JOBS = {
  "arcade": { url: "/arcade" },
  "di-plain": { url: "/arcade/di", detail: "0", clicks: ["Ultimate", "Play"], focus: "canvas", lead: 50, burst: [14, 120] },
  "di-detail": { url: "/arcade/di", detail: "1", clicks: ["Ultimate", "Play"], focus: "canvas", lead: 50, burst: [14, 120] },
  "di-long": { url: "/arcade/di", detail: "1", clicks: ["Ultimate", "Play"], focus: "canvas", lead: 50, burst: [36, 150] },
  "di-melee-detail": { url: "/arcade/di", detail: "1", clicks: ["Play"], focus: "canvas", burst: [14, 350] },
  "parry-plain": { url: "/arcade/parry", detail: "0", clicks: ["Play"], focus: "canvas", burst: [12, 300] },
  "parry-detail": { url: "/arcade/parry", detail: "1", clicks: ["Play"], focus: "canvas", burst: [12, 300] },
  "techchase-detail": { url: "/arcade/tech-chase", detail: "1", clicks: ["Play"], focus: "canvas", burst: [10, 400] },
  "lcancel-detail": { url: "/arcade/l-cancel", detail: "1", clicks: ["Play"], focus: "canvas", burst: [8, 400] },
  "frames": { url: "/arcade/frames", clicks: ["Ultimate", "Play"], after: "[...document.querySelectorAll(\"main button\")].find((b) => /'s /.test(b.textContent))?.click()", burst: [4, 700] },
  "shield": { url: "/arcade/shield", clicks: ["Ultimate", "Play"], after: "[...document.querySelectorAll(\"main button\")].find((b) => /'s /.test(b.textContent))?.click()", burst: [4, 700] },
  "kill": { url: "/arcade/kill", detail: "1", clicks: ["Play"], burst: [3, 1500] },
  // Reels playing real game footage: full-screen, no face, no player's tag (2026-12-23).
  "reels": { url: "/reels?q=Ganon%20seconds&game=ultimate", burst: [14, 600] },
  "feed": { url: "/" },
  "events": { url: "/events" },
  "events-list": { url: "/events", after: "document.querySelector('main select')?.closest('label, form, div')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -330)" },
  "di-page": { url: "/arcade/di", detail: "1", clicks: ["Ultimate"], after: "[...document.querySelectorAll('main button')].find((b) => (b.textContent + (b.getAttribute('aria-label') || '')).toLowerCase().includes('kirby'))?.click(); window.scrollTo(0, 0)" },
  "parry-page": { url: "/arcade/parry", detail: "1" },
  // The question Matthew chose: its words here, its picture is pasted in from raw/moment-4-kill.png by render.py.
  "kill-page": { url: "/arcade/kill", detail: "1", clicks: ["Play"], after: "[...document.querySelectorAll('main *')].filter((e) => !e.children.length && /hits .*does it kill/i.test(e.textContent)).forEach((e) => { e.textContent = 'Sheik\u2019s down smash hits Fox at 120%. With no DI, does it kill?'; })" },
  "history": { url: "/history" },
  "new": { url: "/new" },
  "practice": { url: "/practice" },
};

const profile = mkdtempSync(join(tmpdir(), "shot-"));
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", /* or YouTube's player is drawn at a third of its size */ "--disable-site-isolation-trials", "--disable-features=IsolateOrigins,site-per-process", "--remote-debugging-port=9334", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let list;
for (let i = 0; i < 50 && !list; i++) {
  await sleep(300);
  list = await fetch("http://127.0.0.1:9334/json/list").then((r) => r.json()).catch(() => null);
}
const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const waiting = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
});
const send = (method, params = {}) => new Promise((r) => {
  const n = ++id;
  waiting.set(n, r);
  ws.send(JSON.stringify({ id: n, method, params }));
});
const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

const W = Number(w), H = Number(h), S = Number(scale);
const tablet = W / H > 0.6;
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: S, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Emulation.setUserAgentOverride", {
  userAgent: tablet
    ? "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  acceptLanguage: "en-US,en",
});
await send("Page.enable");
await send("Runtime.enable");
// Look like the store app (apps/mobile): the site hides its "get the app" buttons there.
// No captions over the footage.
await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (/youtube/.test(location.host)) document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".ytp-caption-window-container,.caption-window{display:none!important}"; document.head.append(s); })` });
// No holiday touches: the pictures stay up all year.
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.setItem('smashy-season', 'off'); } catch {}" });
await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} };" });

const shoot = async (name) => {
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(shot.result.data, "base64"));
  console.log("saved", name);
};

for (const [name, job] of Object.entries(JOBS)) {
  if (only.length && !only.includes(name)) continue;
  // Set the graphics choice for this origin before the page reads it.
  await send("Page.navigate", { url: SITE + "/robots.txt" });
  await sleep(800);
  const d = job.detail ?? "";
  await run(`localStorage.setItem("smashy.fighterDetail", "${d}"); localStorage.setItem("smashy.stageDetail", "${d}"); 1`);
  await send("Page.navigate", { url: SITE + job.url });
  await sleep(9000);
  await run("window.scrollTo(0, 400); setTimeout(() => window.scrollTo(0, 0), 300); 1");
  await sleep(1500);
  for (const text of job.clicks ?? []) {
    const ok = await run(`(() => {
      const want = ${JSON.stringify(text.toLowerCase())};
      const b = [...document.querySelectorAll("main button")].find((x) => x.textContent.replace(/[→›]/g, "").trim().toLowerCase() === want);
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!ok) console.log(`  ${name}: no button "${text}"`);
    await sleep(text === job.clicks.at(-1) && job.burst ? (job.lead ?? 1200) : 1200);
  }
  if (job.after) {
    await run(job.after + "; 1");
    await sleep(job.lead ?? 1200);
  }
  if (job.focus) {
    await run(`(() => { const el = document.querySelector("main ${job.focus}"); if (el) el.scrollIntoView({ block: "center" }); return !!el; })()`);
    await sleep(200);
  }
  if (job.burst) {
    const [count, every] = job.burst;
    for (let i = 0; i < count; i++) {
      await shoot(`${name}-${String(i).padStart(2, "0")}`);
      await sleep(every);
    }
  } else {
    await shoot(name);
  }
}
ws.close();
chrome.kill();
