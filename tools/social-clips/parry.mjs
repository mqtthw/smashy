// The parry trainer's video (round 1673), drawn rather than filmed: the filmed one had fighters an inch tall in a mostly
// empty picture, their white outlines flashing before the art loaded, and two of its four "parries" missed. This plays
// four attacks by the trainer's own numbers (src/lib/parry.data.ts: hitting frames, reach, where the bubble and the
// parry's flash sit) with parry-art.mjs's large art, one picture for every 60th of a second, and joins them.
//
//   node tools/social-clips/parry.mjs <art folder> [first frame] [last frame] [step]   (with frames: stills to <art>/../stills)
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PARRY_CAST, PARRY_WINDOW } from "../../src/lib/parry.data.ts";
import { ultScale } from "../../src/lib/ultScale.data.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const [art, ...range] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

/** `early`: frames before the hit that shield is let go (null: held too long). `slow`: how fast the let-go and the flash
 *  play. `x`: where on Battlefield, in game units from its middle. `k`: pixels a game unit. `lean`: how
 *  much closer the camera comes for the hit. */
const ROUNDS = [
  { who: "captain", as: "captain-falcon", name: "Captain Falcon", move: "fsmash", vs: "mario", early: 2, slow: 0.22, x: -34, k: 24, lean: 0.2, before: 62, after: 40 },
  { who: "fox", as: "fox", name: "Fox", move: "fsmash", vs: "samus", early: 1, slow: 1, x: 30, k: 23, lean: 0.12, before: 52, after: 34 },
  { who: "dedede", as: "king-dedede", name: "King Dedede", move: "dsmash", vs: "kirby", early: null, slow: 1, x: -4, k: 20, lean: 0.12, before: 58, after: 48 },
  { who: "ganon", as: "ganondorf", name: "Ganondorf", move: "usmash", vs: "link", early: 3, slow: 0.4, x: 36, k: 21, lean: 0.2, before: 56, after: 46 },
].map((r) => {
  const [a, d] = [PARRY_CAST[r.as], PARRY_CAST[r.vs]];
  const m = a.moves[r.move];
  return { ...r, state: m.state, hit: m.hit, sA: ultScale(r.as), sD: ultScale(r.vs), apart: m.reach * ultScale(r.as) + d.guard * ultScale(r.vs) - 1.5, shield: d.shield, frames: d.frames };
});
const MOVES = { fsmash: "forward smash", usmash: "up smash", dsmash: "down smash" };

function scene({ ROUNDS, MOVES, PARRY_WINDOW }) {
  const [W, H, FLOOR] = [1080, 1920, 1200];
  const [GOLD, BLUE, RED] = ["#ffd447", "#58b8ff", "#ff5a4f"];
  const c = document.querySelector("canvas");
  const ctx = c.getContext("2d");
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const pop = (x) => (x <= 0 ? 0 : 1 + 0.45 * Math.exp(-7 * x) * Math.cos(9 * x) - Math.exp(-14 * x));
  const metas = {};
  const meta = async (n) => (metas[n] ??= await (await fetch(`/art/${n}.json`)).json());
  const kept = new Map();
  const picture = async (path) => {
    if (!kept.has(path)) {
      if (kept.size > 90) kept.delete(kept.keys().next().value);
      kept.set(path, await createImageBitmap(await (await fetch(path)).blob()));
    }
    return kept.get(path);
  };

  // Every video frame as a moment of the game: `g` is the attack's frame (1: its first; below 1 it hasn't started).
  const times = [];
  ROUNDS.forEach((r, i) => {
    const slowFrom = r.hit - (r.early ?? 0) - 5;
    for (let g = 1 - r.before; g < r.hit; g += r.slow < 1 && g >= slowFrom ? r.slow : 1) times.push({ r, i, g, after: -1 });
    r.hitAt = times.length;
    const flash = r.early === null ? 0 : 11; // the parry's flash, both fighters held still as the game holds them
    for (let n = 0; n < r.after + flash / r.slow; n++) times.push({ r, i, g: r.hit, after: n });
  });
  const END = 150;
  const total = times.length + END;
  // How a round's fighters move on after the hit: held while the flash plays, then on at full speed.
  const past = (r, after) => (r.early === null ? after : Math.max(0, after - 11 / r.slow));

  const text = (words, x, y, size, font, color, { edge = size * 0.16, align = "center", alpha = 1 } = {}) => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = edge;
    ctx.strokeStyle = "rgba(6,8,28,.88)";
    if (edge) ctx.strokeText(words, x, y);
    ctx.fillStyle = color;
    ctx.fillText(words, x, y);
    ctx.restore();
  };
  const figure = async (who, state, frame, x, k, flip, rim) => {
    const m = await meta(who);
    const list = m.frames[state];
    const n = clamp(Math.floor(frame), 1, list.length);
    const img = await picture(`/art/${who}/${state}-${n}.webp`);
    const [w, h, left, top] = list[n - 1];
    const s = k / m.cells;
    ctx.save();
    ctx.translate(x, FLOOR);
    if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingQuality = "high";
    ctx.shadowColor = rim ?? "rgba(4,6,24,.85)";
    ctx.shadowBlur = rim ? 26 : 20;
    for (let i = 0; i < (rim ? 3 : 1); i++) ctx.drawImage(img, left * s, top * s, w * s, h * s);
    ctx.restore();
  };
  // An effect's cell with its edges faded out, so a streak that runs past the cell doesn't end in a straight cut.
  const soft = document.createElement("canvas");
  const faded = (img, sx, sy, w, h) => {
    soft.width = w;
    soft.height = h;
    const s = soft.getContext("2d");
    s.drawImage(img, sx, sy, w, h, 0, 0, w, h);
    s.globalCompositeOperation = "destination-out";
    for (const [x, y] of [[w, 0], [-w, 0], [0, h], [0, -h]]) {
      const from = [x < 0 ? w : 0, y < 0 ? h : 0];
      const g = s.createLinearGradient(...from, from[0] + x * 0.16, from[1] + y * 0.22);
      g.addColorStop(0, "#000");
      g.addColorStop(1, "rgba(0,0,0,0)");
      s.fillStyle = g;
      s.fillRect(0, 0, w, h);
    }
    return soft;
  };
  const effect = async (name, frame, k) => {
    const m = await meta(`fx/${name}`);
    const cell = m.at[Math.floor(frame) - 1] ?? -1;
    if (cell < 0) return;
    const img = await picture(`/art/fx/${name}.webp`);
    const [sx, sy, s] = [(cell % m.cols) * m.w, Math.floor(cell / m.cols) * 2 * m.h, k / m.px];
    ctx.save();
    ctx.scale(s, s);
    const cut = name === "common.parry" ? faded : null;
    if (cut) ctx.drawImage(cut(img, sx, sy, m.w, m.h), -m.x, -m.y);
    else ctx.drawImage(img, sx, sy, m.w, m.h, -m.x, -m.y, m.w, m.h);
    ctx.globalCompositeOperation = "lighter";
    if (cut) ctx.drawImage(cut(img, sx, sy + m.h, m.w, m.h), -m.x, -m.y);
    else ctx.drawImage(img, sx, sy + m.h, m.w, m.h, -m.x, -m.y, m.w, m.h);
    ctx.restore();
  };

  async function world({ r, g, after }) {
    const hit = after >= 0;
    const parried = hit && r.early !== null;
    const drop = r.early === null ? Infinity : r.hit - r.early;
    const start = 1 - r.before;
    const on = past(r, after);
    // The camera leans in as the hit comes, and back out.
    const lean = r.slow < 1 ? ease((g - (r.hit - 12)) / 9) * (1 - ease((on - 4) / 22)) : ease((g - (r.hit - 8)) / 8) * (1 - ease((on - 2) / 18));
    const zoom = 1 + r.lean * lean;
    const kick = hit ? Math.exp(-after / 7) * (parried ? 15 : 9) : 0;
    const k = r.k;
    const mid = W / 2 + 30;
    const ax = mid - (r.apart / 2) * k;
    const dx = ax + r.apart * k;
    ctx.save();
    const [fx, fy] = [W / 2, FLOOR - 7 * k];
    ctx.translate(fx + Math.sin(after * 2.3) * kick, fy + Math.cos(after * 2.9) * kick);
    ctx.scale(zoom, zoom);
    ctx.translate(-fx, -fy);

    const st = await meta("battlefield");
    const pic = await picture("/art/battlefield/Stage-1.webp");
    const [, , left, top] = st.frames.Stage[0];
    const s = (k * 0.94) / st.cells;
    ctx.save();
    ctx.filter = "brightness(.62) saturate(.92)";
    ctx.drawImage(pic, W / 2 - r.x * k * 0.94 + left * s, FLOOR + top * s, pic.width * s, pic.height * s);
    ctx.restore();
    for (const [x, w] of [[ax, 8], [dx, 7]]) {
      ctx.save();
      ctx.translate(x, FLOOR + 6);
      ctx.scale(1, 0.13);
      const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, w * k);
      sh.addColorStop(0, "rgba(0,0,10,.7)");
      sh.addColorStop(1, "rgba(0,0,10,0)");
      ctx.fillStyle = sh;
      ctx.fillRect(-w * k, -w * k, 2 * w * k, 2 * w * k);
      ctx.restore();
    }

    // The attacker.
    const aFrame = hit ? r.hit + on : g;
    if (g < 1) await figure(r.who, "Wait", ((Math.floor(g) + 600) % 40) + 1, ax, k * r.sA, false);
    else {
      await figure(r.who, r.state, aFrame, ax, k * r.sA, false);
      ctx.save();
      ctx.translate(ax, FLOOR);
      await effect(`${r.as}.${r.move}`, aFrame, k * r.sA);
      ctx.restore();
    }
    // The defender: up goes the shield, down it goes when let go, or it takes the hit.
    const held = g - start - 8;
    const up = held >= 0 && g < drop;
    let d = ["Wait", ((Math.floor(g) + 600) % 40) + 1];
    if (hit && !parried) d = after < r.frames.GuardDamage ? ["GuardDamage", after + 1] : ["Guard", 1];
    else if (g >= drop) d = ["GuardOff", (hit ? r.hit + on : g) - drop + 1];
    else if (up) d = held < r.frames.GuardOn ? ["GuardOn", held + 1] : ["Guard", ((held - r.frames.GuardOn) % r.frames.Guard) + 1];
    if (d[0] === "GuardOff" && d[1] > r.frames.GuardOff) d = ["Wait", ((d[1] - r.frames.GuardOff) % 40) + 1];
    await figure(r.vs, d[0], d[1], dx, k * r.sD, true, parried ? GOLD : null);
    if (up || (hit && !parried)) {
      const img = await picture("/fx/bubble.webp");
      const size = 2 * r.shield.r * k * Math.min(1, 0.5 + held / 8);
      const [bx, by] = [dx - r.shield.x * r.sD * k, FLOOR - r.shield.y * r.sD * k];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.imageSmoothingQuality = "high";
      const w = img.width;
      for (let n = 0; n < (hit && after < 6 ? 2 : 1); n++) ctx.drawImage(img, 0, w, w, w, bx - size / 2, by - size / 2, size, size);
      ctx.restore();
    }
    if (parried) {
      ctx.save();
      ctx.translate(dx - r.shield.fx * r.sD * k, FLOOR - r.shield.fy * r.sD * k);
      ctx.scale(-1, 1);
      await effect("common.parry", after * r.slow + 1, k * r.sD);
      ctx.restore();
    }
    ctx.restore();
    if (parried && after < 5) {
      ctx.fillStyle = `rgba(215,232,255,${0.5 * (1 - after / 5)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function backdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#0a0d2e");
    sky.addColorStop(0.45, "#26398c");
    sky.addColorStop(0.62, "#5b7fd6");
    sky.addColorStop(0.75, "#1a2560");
    sky.addColorStop(1, "#070920");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
  }
  function shades() {
    for (const [y0, y1, a] of [[0, 560, 0.86], [H, 1200, 0.94]]) {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(6,8,28,${a})`);
      g.addColorStop(0.45, `rgba(6,8,28,${a * 0.72})`);
      g.addColorStop(1, "rgba(6,8,28,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
    }
  }

  function words(at) {
    const { r, g, after } = times[at];
    const hit = after >= 0;
    const parried = hit && r.early !== null;
    const drop = r.early === null ? Infinity : r.hit - r.early;
    text("CAN YOU PARRY THIS?", W / 2, 215, 82, "Title", GOLD);
    text(`${r.name} · ${MOVES[r.move]}`, W / 2, 312, 46, "Text", "#fff");
    // How it went.
    if (hit) {
      const t = after / 60;
      ctx.save();
      ctx.translate(W / 2, 505);
      ctx.scale(pop(t * 1.6), pop(t * 1.6));
      if (parried) ctx.rotate(-0.045);
      text(parried ? "PARRY!" : "TOO LATE", 0, 0, parried ? 190 : 150, "Title", parried ? GOLD : RED);
      ctx.restore();
      text(parried ? `Let go ${r.early} frame${r.early === 1 ? "" : "s"} before the hit` : "Still holding shield", W / 2, 635, 46, "Text", "#fff", { alpha: ease(t * 6) });
    }
    if (r.slow < 1 && (hit ? past(r, after) === 0 : g >= r.hit - (r.early ?? 0) - 5)) text("SLOW MOTION", W / 2, 1282, 34, "Text", "#c9d4ff");
    // The shield button.
    const holding = g >= 1 - r.before + 8 && g < drop;
    const letGo = g >= drop;
    const label = letGo ? "LET GO!" : holding ? "HOLDING SHIELD" : "";
    if (label) {
      const y = 1380;
      const since = letGo ? (hit ? 99 : (g - drop) / r.slow) : 99;
      const grow = 1 + 0.12 * Math.max(0, 1 - since / 8);
      ctx.save();
      ctx.translate(W / 2, y);
      ctx.scale(grow, grow);
      ctx.beginPath();
      ctx.roundRect(-250, -48, 500, 96, 48);
      ctx.fillStyle = letGo ? GOLD : "#2446ff";
      ctx.shadowColor = letGo ? "rgba(255,212,71,.7)" : "rgba(60,100,255,.8)";
      ctx.shadowBlur = 40;
      ctx.fill();
      ctx.restore();
      text(label, W / 2, y + 3, 50, "Text", letGo ? "#17103a" : "#fff", { edge: 0 });
    }
    // The trainer's strip: the frames up to the hit, the parry window in blue, the hit in white.
    const [cells, cw, y0] = [11, 86, 1478];
    const x0 = (W - cells * cw) / 2;
    const first = r.hit - 9;
    const now = Math.min(Math.floor(g), r.hit);
    for (let n = 0; n < cells; n++) {
      const f = first + n;
      const inside = f <= r.hit && r.hit - f < PARRY_WINDOW;
      ctx.globalAlpha = f === now ? 1 : f === r.hit || inside ? 0.8 : 1;
      ctx.fillStyle = f === r.hit ? "#fff" : inside ? BLUE : "rgba(140,150,200,.32)";
      ctx.beginPath();
      ctx.roundRect(x0 + n * cw + 3, y0, cw - 6, 44, 6);
      ctx.fill();
      if (f === now && !hit) {
        ctx.lineWidth = 7;
        ctx.strokeStyle = GOLD;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (letGo) {
      const x = x0 + (drop - first + 0.5) * cw;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 52);
      ctx.lineTo(x - 20, y0 + 84);
      ctx.lineTo(x + 20, y0 + 84);
      ctx.fill();
    } else {
      text("parry window", x0 + 7 * cw, y0 + 76, 32, "Text", BLUE, { edge: 6 });
      text("hit", x0 + 9.5 * cw, y0 + 76, 32, "Text", "#fff", { edge: 6 });
    }
  }

  async function end(n) {
    const last = times.at(-1);
    await world(last);
    shades();
    ctx.fillStyle = `rgba(6,8,28,${0.8 * ease(n / 12)})`;
    ctx.fillRect(0, 0, W, H);
    const line = (at, draw) => {
      const p = ease((n - at) / 14);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(0, 40 * (1 - p));
      draw();
      ctx.restore();
    };
    line(4, () => text("10 ATTACKS.", W / 2, 640, 132, "Title", "#fff"));
    line(12, () => text("HOW MANY CAN", W / 2, 800, 112, "Title", GOLD));
    line(12, () => text("YOU PARRY?", W / 2, 925, 132, "Title", GOLD));
    line(28, () => {
      ctx.beginPath();
      ctx.roundRect(110, 1065, 860, 136, 68);
      ctx.fillStyle = GOLD;
      ctx.fill();
      text("smashy.gg/arcade/parry", W / 2, 1136, 66, "Text", "#17103a", { edge: 0 });
    });
    line(36, () => text("Free in your browser. No sign-in.", W / 2, 1275, 48, "Text", "#fff"));
    line(36, () => text("Hit frames from Ultimate Hitboxes’ data", W / 2, 1352, 32, "Text", "#b8b4e8"));
  }

  window.total = total;
  window.marks = ROUNDS.map((r) => r.hitAt);
  window.paint = async (at, kind = "image/jpeg") => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    backdrop();
    if (at >= times.length) await end(at - times.length);
    else {
      await world(times[at]);
      shades();
      words(at);
      const lead = at - (times[at].i ? ROUNDS[times[at].i - 1].hitAt : -99);
      if (times[at].i && times[at].g < 1 - times[at].r.before + 5 && lead > 0) {
        ctx.fillStyle = `rgba(6,8,28,${1 - (times[at].g - 1 + times[at].r.before) / 5})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    return c.toDataURL(kind, 0.96);
  };
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page:", e.message));
  const face = (family, file) => `@font-face { font-family: ${family}; src: url(data:font/woff;base64,${readFileSync(join(root, "assets/fonts", file)).toString("base64")}) }`;
  await page.route("http://clip.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><style>${face("Title", "Tomorrow-BoldItalic.woff")} ${face("Text", "InstrumentSans-Bold.woff")}</style><p style="font-family:Title">A</p><p style="font-family:Text">A</p><canvas width="1080" height="1920"></canvas>` });
    try {
      return route.fulfill({ body: readFileSync(path.startsWith("/art/") ? join(art, path.slice(5)) : join(root, "public/outlines/ultimate", path)) });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  await page.goto("http://clip.test/");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(scene, { ROUNDS, MOVES, PARRY_WINDOW });
  const [total, marks] = await page.evaluate(() => [window.total, window.marks]);
  console.log(`${total} frames, ${(total / 60).toFixed(1)}s, hits at ${marks.join(", ")}`);
  const still = (url) => Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  if (range.length) {
    const [from, to = from, step = 1] = range.map(Number);
    const dir = join(art, "../stills");
    mkdirSync(dir, { recursive: true });
    for (let f = from; f <= Math.min(to, total - 1); f += step) writeFileSync(join(dir, `${String(f).padStart(4, "0")}.jpg`), still(await page.evaluate((n) => window.paint(n), f)));
  } else {
    const out = join(process.env.OUT ?? join(root, "public/social"), "parry.mp4");
    const film = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "60", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", "-an", out], { stdio: ["pipe", "inherit", "inherit"] });
    for (let f = 0; f < total; f++) if (!film.stdin.write(still(await page.evaluate((n) => window.paint(n), f)))) await new Promise((ok) => film.stdin.once("drain", ok));
    film.stdin.end();
    await new Promise((ok, no) => film.on("close", (code) => (code ? no(new Error(`ffmpeg ${code}`)) : ok())));
    console.log(out);
  }
} finally {
  await browser.close();
}
