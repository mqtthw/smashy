// Short vertical videos of the Arcade for social posts (round 1597; Matthew: "even draft up videos or showcases").
// Plays a game on the live site in this computer's Chrome, records it, and cuts a 1080x1920 clip with a caption to
// public/social/<name>.mp4. The list the daily post writer picks from is SHOWCASE_VIDEOS in src/lib/personaRules.ts:
// add a line there for each new clip.
//
//   node tools/social-clips/record.mjs parry
//   node tools/social-clips/record.mjs kill
//
// Remade in round 1641 for the new look: the phone page itself, filmed sharp through Chrome's screen feed (as tour.mjs
// does), with the holiday look off so a clip made in December works in January. The kill quiz's questions are random:
// SEED=3 picks another set (the same number asks the same ones), OUT=folder saves a take somewhere else.
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = process.env.SITE ?? "https://smashy.gg";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT ?? join(here, "../../public/social");

/** Each clip: where to go, how to play it, the words drawn above and below the game, and how much of the page shows
 *  above and below the game's picture (`target`). */
const CLIPS = {
  parry: {
    path: "/arcade/parry",
    title: "Can you parry this?",
    sub: "Let go of shield just before the hit",
    foot: "Hit frames from Ultimate Hitboxes’ data",
    target: "button[data-phase]",
    above: 6,
    below: 6,
    seed: 7,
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
        await page.waitForTimeout(1100);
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
    above: 108,
    below: 222,
    seed: 2, // Fox's up smash on Jigglypuff first
    keys: ["1", "2", "2"], // right, wrong, right
    async play(page) {
      for (const key of process.env.SEED ? ["1", "2", "1"] : clip.keys) {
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
const BACK = "#090b20";
// A phone-width window at twice the pixels.
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--force-device-scale-factor=2", "--window-size=540,1100", "--hide-scrollbars", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const ctx = await browser.newContext({ viewport: null });
  await ctx.addInitScript((seed) => {
    localStorage.setItem("smashy-season", "off");
    localStorage.setItem("smashy.fighterDetail", "1");
    localStorage.setItem("smashy.stageDetail", "1");
    if (!seed) return;
    let a = seed;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, Number(process.env.SEED ?? clip.seed ?? 0));
  const page = await ctx.newPage();
  await page.goto(SITE + clip.path, { waitUntil: "load" });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: /^Play/ }).first().click();
  const target = page.locator(clip.target).first();
  await target.waitFor({ timeout: 30000 });
  // The game's picture stays put while questions of one, two or three lines come and go above it, and only the game
  // shows: no header, bottom bar or title.
  const TOP = 180;
  await page.addStyleTag({ content: `nav, header, nextjs-portal, h1, h1 ~ *, .arcade-quiz > div:first-child { visibility: hidden !important } main { padding-bottom: 1200px !important } html, body, body *:has(main), main { background: ${BACK} !important } body::before, body::after { display: none !important }` });
  await page.evaluate(([sel, top]) => {
    const pin = () => {
      const el = document.querySelector(sel);
      const off = el ? el.getBoundingClientRect().top - top : 0;
      if (Math.abs(off) > 0.5) window.scrollBy({ top: off, behavior: "instant" });
      requestAnimationFrame(pin);
    };
    pin();
  }, [clip.target, TOP]);
  await page.waitForTimeout(600);
  const box = await target.boundingBox();

  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = `f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.data, "base64"));
    frames.push([file, f.metadata.timestamp]);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1200, maxHeight: 2400, everyNthFrame: 1 });
  await clip.play(page);
  await page.waitForTimeout(600);
  await cdp.send("Page.stopScreencast");
  await page.waitForTimeout(300);
  writeFileSync(join(dir, "list.txt"), frames.map(([f, t], i) => `file ${f}\nduration ${((frames[i + 1]?.[1] ?? t + 0.04) - t).toFixed(4)}\n`).join(""));

  // Crop to the game, put it on the site's dark background, and draw the words.
  const width = await page.evaluate(() => innerWidth);
  const top = Math.max(0, Math.round(box.y - clip.above));
  const height = Math.round(box.height + clip.above + clip.below);
  const tall = Math.round((height * 1080) / width);
  const y0 = Math.round((1920 - tall) / 2) + 20;
  const face = (family, file) => `@font-face { font-family: ${family}; src: url(data:font/woff;base64,${readFileSync(join(here, "../../assets/fonts", file)).toString("base64")}) }`;
  const line = (words, font, size, color, top) => `<p style="font: ${size}px ${font}; color: ${color}; top: ${top}px">${words}</p>`;
  const words = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await words.setContent(`<style>${face("Title", "Tomorrow-BoldItalic.woff")} ${face("Text", "InstrumentSans-Bold.woff")}
    body { margin: 0; background: ${BACK} } p { position: absolute; margin: 0; width: 1080px; text-align: center; line-height: 1 !important }</style>
    ${line(clip.title.toUpperCase(), "Title", Math.min(92, Math.round(1500 / clip.title.length)), "#ffd447", y0 - 230)}${line(clip.sub, "Text", 46, "#fff", y0 - 105)}${line("Free on smashy.gg/arcade", "Text", 62, "#fff", y0 + tall + 65)}${line(clip.foot, "Text", 36, "#b8b4e8", y0 + tall + 155)}`);
  await words.evaluate(() => document.fonts.ready);
  await words.screenshot({ path: join(dir, "words.png") });
  const filter = `[0:v]fps=30,scale=${width * 2}:-2,crop=iw:${height * 2}:0:${top * 2},scale=1080:-2:flags=lanczos[g];[1:v]scale=1080:1920[bg];[bg][g]overlay=0:${y0}:shortest=1,format=yuv420p[v]`;
  mkdirSync(out, { recursive: true });
  const file = join(out, `${name}${process.env.OUT && process.env.SEED ? `-${process.env.SEED}` : ""}.mp4`);
  execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", "list.txt", "-loop", "1", "-framerate", "30", "-i", "words.png", "-filter_complex", filter, "-map", "[v]", "-c:v", "libx264", "-crf", "22", "-preset", "medium", "-movflags", "+faststart", "-an", file], { cwd: dir });
  console.log(`${file} (${(frames.at(-1)[1] - frames[0][1]).toFixed(1)}s, ${frames.length} frames)`);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
