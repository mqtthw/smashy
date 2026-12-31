// Wide videos of Smashy's pages for social posts (round 1635; Matthew: "I don't need to attach photos or videos
// myself"). Clicks through the live site in this computer's Chrome with a drawn mouse pointer, records it, and saves a
// 1920x1080 clip to public/social/<name>.mp4. Then add its line to SHOWCASE_VIDEOS in src/lib/personaRules.ts, and
// "video": "<name>" to its post in docs/persona/news.json or queue.json. Never film a page with real players' names.
//
//   node tools/social-clips/tour.mjs finder
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = process.env.SITE ?? "https://smashy.gg";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const out = join(dirname(fileURLToPath(import.meta.url)), "../../public/social");

/**
 * Each clip: the page, what happens on it, and `season: true` when the holiday look should show (it's off otherwise, so
 * a clip made in December works in January). `close` starts zoomed in on the top left, then pulls back.
 */
const CLIPS = {
  "new-look": {
    path: "/",
    warm: ["/events", "/play", "/profile", "/games"],
    async play({ nav, link, click, wait, page }) {
      await wait(900);
      await click(link("/events"), 1500);
      await click(nav.getByRole("button", { name: /^learn/i }).first(), 350);
      await click(link("/games"), 1500);
      await click(link("/play"), 1400);
      await click(link("/profile"), 1100);
      await click(page.getByText("Purple", { exact: true }).first(), 900);
      await click(page.getByText("Diamond", { exact: true }).first(), 3000);
    },
  },
  finder: {
    path: "/games",
    async play({ click, link, wait, page }) {
      const box = page.locator('main input[type="search"]:visible').first();
      for (const word of ["puff", "zss", "ddd"]) {
        await wait(400);
        await click(box, 200);
        await page.keyboard.press("Control+A");
        await page.keyboard.type(word, { delay: 170 });
        await wait(900);
        await page.keyboard.press("Enter");
        await page.waitForURL(/\/games\/.+/);
        await wait(1900);
        if (word === "ddd") break;
        await click(link("/games"), 100);
        await box.waitFor();
      }
    },
  },
  frames: {
    path: "/frame-data",
    warm: ["/frame-data/captain-falcon/fair", "/frame-data/captain-falcon"],
    async play({ click, wait, page }) {
      const box = page.locator('main input[type="search"]:visible').first();
      await wait(700);
      await click(box, 200);
      await page.keyboard.type("falcon knee", { delay: 130 });
      await wait(900);
      await page.keyboard.press("Enter");
      await page.waitForURL(/captain-falcon\/fair/);
      await wait(3200);
      const next = page.locator(".fr-keys button").nth(3);
      await page.locator(".fr-keys button").first().click();
      for (let i = 0; i < 16; i++) await click(next, 110);
      await wait(1500);
      await click(page.locator('main a[href="/frame-data/captain-falcon"]:visible').first(), 1500);
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, 90);
        await wait(120);
      }
      await wait(1200);
    },
  },
  "new-year": {
    path: "/?season=newyear",
    season: true,
    close: true,
    settle: 300,
    async play({ wait }) {
      await wait(10500);
    },
  },
  glossary: {
    path: "/glossary",
    async play({ click, wait, page }) {
      const box = page.getByPlaceholder(/Search a term/);
      for (const word of ["edgeguard", "neutral"]) {
        await wait(500);
        await click(box, 250);
        await page.keyboard.press("Control+A");
        await page.keyboard.type(word, { delay: 130 });
        await wait(3200);
      }
    },
  },
  "host-demo": {
    path: "/host/demo",
    async play({ click, wait, page }) {
      await wait(1200);
      await click(page.getByRole("button", { name: "Fountain of Dreams" }).first(), 1800);
      await click(page.getByRole("button", { name: "The TO's screen" }).first(), 3200);
      await click(page.getByRole("button", { name: "Sign-ups and seeding" }).first(), 3200);
    },
  },
  // Rounds 1663 and 1664: a full hold, pressed on the beat by the script; the game writes when its first click comes.
  wobble: {
    path: "/arcade/wobble",
    settle: 2500,
    async play({ click, wait, page }) {
      await wait(500);
      await click(page.locator(".arcade-start-play").first(), 0);
      await page.evaluate(() => {
        let i = 0;
        const tick = setInterval(() => {
          const start = Number(document.querySelector("canvas[data-start]")?.dataset.start);
          if (!start) return;
          if (i >= 110) return clearInterval(tick);
          if (performance.now() < start + (4 + i) * 300 + 8) return;
          i++;
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "j" }));
        }, 2);
      });
      await click(page.locator(".arcade-stage-toggle").first(), 0);
      await page.locator(".text-5xl.font-black.leading-none").waitFor({ timeout: 60000 }); // the end card
      await wait(1800);
    },
  },
  // Rounds 1663 to 1666: Falco's low, mid and two high lasers, the third pressed too early. The game writes when each shot arrives.
  powershield: {
    path: "/arcade/powershield",
    settle: 2500,
    init: () => {
      localStorage.setItem("arcade.delay", "0");
      const seen = new Set();
      setInterval(() => {
        const hit = document.querySelector("canvas[data-hit]")?.dataset.hit;
        if (!hit || seen.has(hit) || performance.now() < Number(hit) - window.__before) return;
        seen.add(hit);
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "j" }));
      }, 1);
    },
    async play({ click, wait, page }) {
      await wait(500);
      for (const [i, [r, before]] of [[0.1, 14], [0.5, 14], [0.9, 110], [0.7, 14]].entries()) {
        await page.evaluate(([r, before]) => {
          Math.random = () => r;
          window.__before = before;
        }, [r, before]);
        await click(i ? page.getByRole("button", { name: /^next/i }).first() : page.locator(".arcade-start-play").first(), 0);
        if (!i) await click(page.locator(".arcade-stage-toggle").first(), 0);
        await page.getByRole("button", { name: /^next/i }).first().waitFor();
        await wait(1700);
      }
    },
  },
};

const name = process.argv[2];
const clip = CLIPS[name];
if (!clip) {
  console.error(`Which clip? One of: ${Object.keys(CLIPS).join(", ")}`);
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "smashy-tour-"));
// Twice the pixels, so the picture is sharp and `close` can zoom in.
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--force-device-scale-factor=2", "--window-size=1776,1085", "--hide-scrollbars", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const ctx = await browser.newContext({ viewport: null });
  if (!clip.season) await ctx.addInitScript(() => localStorage.setItem("smashy-season", "off"));
  // Out of the picture: the parts of a page that name real players, and Next's badge on a local server.
  await ctx.addInitScript(() => {
    const tidy = () => {
      for (const h of document.querySelectorAll("h2, h3")) if (/^(recent upsets|top clips)$/i.test(h.textContent.trim())) (h.closest("section") ?? h.parentElement.parentElement).style.visibility = "hidden";
      for (const e of document.querySelectorAll("nextjs-portal")) e.style.display = "none";
    };
    new MutationObserver(tidy).observe(document, { subtree: true, childList: true });
  });
  if (clip.init) await ctx.addInitScript(clip.init);
  const page = await ctx.newPage();
  const wait = (ms) => page.waitForTimeout(ms);
  for (const path of clip.warm ?? []) {
    await page.goto(SITE + path, { waitUntil: "domcontentloaded" });
    await wait(1800);
  }
  await page.goto(SITE + clip.path, { waitUntil: "load" });
  await wait(clip.settle ?? 4500);
  if (!clip.close)
    await page.evaluate(() => {
      const d = document.createElement("div");
      d.id = "tour-pointer";
      d.style.cssText = "position:fixed;left:0;top:0;z-index:99999;pointer-events:none;transition:transform .55s cubic-bezier(.3,.1,.2,1);transform:translate(1200px,620px)";
      d.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" style="display:block;transition:transform .12s;transform-origin:4px 3px;filter:drop-shadow(0 2px 3px #0009)"><path d="M4 2l15 11.5-6.8.9 4 7-2.9 1.6-3.9-7.1L4 20z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg>';
      document.documentElement.appendChild(d);
    });
  const click = async (target, after) => {
    await target.scrollIntoViewIfNeeded();
    const b = await target.boundingBox();
    await page.evaluate(([x, y]) => (document.getElementById("tour-pointer").style.transform = `translate(${x}px,${y}px)`), [b.x + Math.min(b.width * 0.55, 90), b.y + b.height * 0.5]);
    await wait(650);
    await page.evaluate(() => {
      const v = document.querySelector("#tour-pointer svg");
      v.style.transform = "scale(.78)";
      setTimeout(() => (v.style.transform = ""), 140);
    });
    await wait(90);
    await target.click();
    await wait(after);
  };
  const nav = page.locator("nav[data-section]").first();
  const link = (href) => nav.locator(`a[href="${href}"]:visible`).first();

  // Chrome's own screen feed: real frames with their times, about 60 a second. Twice the size only for a
  // clip that zooms in.
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = `f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.data, "base64"));
    frames.push([file, f.metadata.timestamp]);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  // Something changing over the whole page on every frame, too faint to see: when the part that moves changes size,
  // the feed otherwise waits a quarter of a second (round 1664: it skipped the reflected lasers).
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99998;pointer-events:none";
    document.documentElement.appendChild(d);
    let odd = false;
    const flip = () => {
      d.style.background = (odd = !odd) ? "rgba(0,0,0,.002)" : "rgba(0,0,0,.001)";
      requestAnimationFrame(flip);
    };
    flip();
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: clip.close ? 92 : 96, maxWidth: clip.close ? 3600 : 1920, maxHeight: clip.close ? 2200 : 1080, everyNthFrame: 1 });
  await clip.play({ page, nav, link, click, wait });
  await cdp.send("Page.stopScreencast");
  await wait(300);

  writeFileSync(join(dir, "list.txt"), frames.map(([f, t], i) => `file ${f}\nduration ${((frames[i + 1]?.[1] ?? t + 0.04) - t).toFixed(4)}\n`).join(""));
  const e = "(clip((t-4)/3.5\\,0\\,1)*clip((t-4)/3.5\\,0\\,1)*(3-2*clip((t-4)/3.5\\,0\\,1)))";
  const w = `(1200*pow(3520/1200\\,${e}))`;
  const zoom = clip.close ? `scale=w='2*ceil(1920*3520/${w}/2)':h='2*ceil(1920*1980/${w}/2)':eval=frame:flags=bicubic,crop=1920:1080:0:0,` : "";
  mkdirSync(out, { recursive: true });
  const file = join(out, `${name}.mp4`);
  execFileSync(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-vf", `fps=30,${zoom}scale=1920:1080:flags=bicubic:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1`, "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", "-an", file],
    { cwd: dir },
  );
  console.log(`${file} (${(frames.at(-1)[1] - frames[0][1]).toFixed(1)}s, ${frames.length} frames)`);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
