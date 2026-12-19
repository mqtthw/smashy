// Short vertical videos of the Arcade for social posts (round 1597; Matthew: "even draft up videos or showcases").
// Plays a game on the live site in this computer's Chrome, records it, and cuts a 1080x1920 clip with a caption to
// public/social/<name>.mp4. The list the daily post writer picks from is SHOWCASE_VIDEOS in src/lib/personaRules.ts:
// add a line there for each new clip.
//
//   node tools/social-clips/record.mjs parry
//   node tools/social-clips/record.mjs kill
//
// Needs Chrome installed and (once) Playwright's video encoder: npx playwright-core install ffmpeg
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = process.env.SITE ?? "https://smashy.gg";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FONT = "C\\:/Windows/Fonts/arialbd.ttf";
const out = join(dirname(fileURLToPath(import.meta.url)), "../../public/social");

/** Each clip: where to go, how to play it, and the words drawn above and below the game. */
const CLIPS = {
  parry: {
    path: "/arcade/parry",
    title: "Can you parry this?",
    sub: "Let go of shield just before the hit",
    foot: "Moves and timing from Ultimate’s own files",
    target: "button[data-phase]",
    async play(page) {
      // Let go of shield a set number of frames before the hit, timed inside the page.
      await page.evaluate(() => {
        window.__early = 2;
        new MutationObserver(() => {
          const b = document.querySelector("button[data-phase]");
          if (b?.dataset.phase !== "attack") return;
          const m = b.textContent.match(/hits on frame (\d+)/);
          const hit = m ? Number(m[1]) : 12;
          setTimeout(() => window.dispatchEvent(new KeyboardEvent("keyup", { key: "s", bubbles: true })), Math.max(0, ((hit - 1 - window.__early) * 1000) / 60));
        }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-phase"] });
      });
      for (const early of [2, 2, -4, 2]) { // one late on purpose, so a miss shows
        await page.waitForSelector('button[data-phase="ready"]', { timeout: 30000 });
        await page.waitForTimeout(350);
        await page.evaluate((e) => (window.__early = e), early);
        await page.keyboard.down("s");
        await page.waitForSelector('button[data-phase="done"]', { timeout: 30000 });
        await page.keyboard.up("s");
        await page.waitForTimeout(700);
        const next = page.getByRole("button", { name: /Next/ });
        if (await next.count()) await next.click();
      }
    },
  },
  kill: {
    path: "/arcade/kill",
    title: "Does it kill?",
    sub: "Call it before the launch plays",
    foot: "Flown with Melee’s own knockback math",
    target: "main canvas",
    async play(page) {
      for (const key of ["1", "2", "1"]) {
        await page.getByRole("button", { name: /It kills/ }).waitFor({ timeout: 30000 });
        await page.waitForTimeout(2600); // time to read the question
        await page.keyboard.press(key);
        await page.waitForTimeout(4200); // the launch
        const next = page.getByRole("button", { name: /Next/ });
        if (await next.count()) await next.click();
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

const dir = mkdtempSync(join(tmpdir(), "smashy-clip-"));
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 720, height: 900 }, recordVideo: { dir, size: { width: 720, height: 900 } } });
await ctx.addInitScript(() => {
  localStorage.setItem("smashy.fighterDetail", "1");
  localStorage.setItem("smashy.stageDetail", "1");
});
const page = await ctx.newPage();
const t0 = Date.now();
await page.goto(SITE + clip.path, { waitUntil: "networkidle" });
const play = page.getByRole("button", { name: /^Play/ }).first();
if (await play.count()) await play.click();
const target = page.locator(clip.target).first();
await target.waitFor({ timeout: 30000 });
// The game's picture at the top of the window, with its question or label line above it.
await page.evaluate((sel) => {
  const el = document.querySelector(sel);
  window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 130);
}, clip.target);
await page.waitForTimeout(300);
const box = await target.boundingBox();
const start = (Date.now() - t0) / 1000 + 0.4;
await clip.play(page);
await page.waitForTimeout(600);
const length = (Date.now() - t0) / 1000 - start;
await ctx.close();
await browser.close();

// Crop to the game (its lines above, nothing below), put it on Smashy's dark indigo, and draw the words.
const raw = join(dir, readdirSync(dir).find((f) => f.endsWith(".webm")));
const top = Math.max(0, Math.round(box.y - 115));
const height = Math.min(900 - top, Math.round(box.height + 125));
const esc = (s) => s.replace(/:/g, "\\:").replace(/'/g, "’");
const text = (s, size, color, y) => `drawtext=fontfile='${FONT}':text='${esc(s)}':fontsize=${size}:fontcolor=${color}:x=(w-tw)/2:y=${y}`;
const filter = [
  `[0:v]crop=704:${height}:8:${top},scale=1080:-2:flags=lanczos[g]`,
  "color=c=0x0d0b2a:s=1080x1920:r=30[bg]",
  `[bg][g]overlay=0:(H-h)/2+20:shortest=1,${text(clip.title, 96, "0xffd23f", 250)},${text(clip.sub, 46, "white", 385)},${text("Free on smashy.gg/arcade", 64, "white", 1560)},${text(clip.foot, 38, "0xb8b4e8", 1660)}[v]`,
].join(";");
mkdirSync(out, { recursive: true });
const file = join(out, `${name}.mp4`);
execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-ss", start.toFixed(2), "-i", raw, "-t", Math.min(length, 20).toFixed(2), "-filter_complex", filter, "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-preset", "slow", "-movflags", "+faststart", file]);
rmSync(dir, { recursive: true, force: true });
console.log(`${file} (${Math.min(length, 20).toFixed(1)}s)`);
