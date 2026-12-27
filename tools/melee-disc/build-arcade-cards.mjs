// The Arcade cards' pictures (round 1170, Matthew's goal: "make quality thumbnail cards for every game using relevant
// in game visuals"). Until now most cards were a few plain shapes; this paints each one's scene from the disc the way
// the replay card is painted (build-replay-card.mjs): the characters' own models and textures posed on a real frame of
// a real move, on the stage's own picture (build-stages.mjs), with the game's hit spark (replay/effects/hits.webp) and
// move effects. Since round 1171 only for the games that show the game while you play (Matthew), plus Guess the major's
// lineup; the round 1170 HUD and hitbox helpers went with the scenes that used them (in git history). Writes
// public/outlines/melee/cards/<card>.webp (800 x 440, twice the cards' biggest size); disc-made, so it stays out of the
// public copy with the rest of public/outlines.
//
//   npx tsx tools/melee-disc/build-arcade-cards.mjs "<path to the Melee v1.02 disc image>" [card ...]
//
// Each scene below says what it shows. Game units: x right, y up, a fighter placed by where its feet are.
import fs from "node:fs";
import sharp from "sharp";
import { actions, openDisc } from "./disc.mjs";
import { allTracks } from "./figatree.mjs";
import { readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, clothChains, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { paintFrame } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";
import { STAGE_ART } from "../../src/lib/stageArt.data.ts";

const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const only = new Set(process.argv.slice(3));
const W = 800;
const H = 440;
const OUT = "public/outlines/melee/cards";
const CODES = { fox: "Fx", falco: "Fc", marth: "Ms", sheik: "Sk", "captain-falcon": "Ca", peach: "Pe", jigglypuff: "Pr", pikachu: "Pk", samus: "Ss", ganondorf: "Gn", luigi: "Lg", "dr-mario": "Dr", yoshi: "Ys", popo: "Pp", nana: "Pp" };
const MODELS = { nana: "PlNnNr.dat" }; // plays Popo's animations
const rad = (d) => (d * Math.PI) / 180;

const loaded = new Map();
function fighter(who) {
  if (!loaded.has(who)) {
    const code = CODES[who];
    const model = readModel(disc.bytes(MODELS[who] ?? `Pl${code}Nr.dat`));
    const pl = disc.dat(`Pl${code}.dat`);
    const parts = partTables(pl);
    const picked = DEFAULT_PARTS[who] ?? Object.fromEntries(parts.full.map((_, i) => [i, 0]));
    const standing = worldMatrices(model.joints);
    loaded.set(who, {
      model,
      mats: readMaterials(model.dat, model.dobjs),
      parts,
      hide: hiddenMeshes(parts, picked),
      hang: new Map(clothChains(pl).map(([b]) => [b, standing[b]])),
      acts: actions(disc, code),
    });
  }
  return loaded.get(who);
}

/** One fighter on one frame of one action, `ppu` pixels a game unit, facing right (dir 1) or left (-1). */
async function paintFighter({ who, act, frame, dir = 1, turn = 0, tilt = 0 }, ppu) {
  const f = fighter(who);
  const a = f.acts.get(act);
  if (!a) throw new Error(`${who} has no ${act}`);
  const p = paintFrame(f.model, f.mats, allTracks(a.anim), frame, f.hide, f.parts.scale, f.hang, ppu, rad(turn), rad(tilt));
  let img = sharp(Buffer.from(p.rgba.buffer), { raw: { width: p.w, height: p.h, channels: 4 } });
  if (dir < 0) img = img.flop();
  return { png: await img.png().toBuffer(), left: dir < 0 ? -(p.left + p.w) : p.left, top: p.top, w: p.w, h: p.h };
}

/** A painted fighter in one flat colour (its shape only). */
async function silhouette(png, [r, g, b, a = 255]) {
  const m = await sharp(png).metadata();
  return sharp({ create: { width: m.width, height: m.height, channels: 4, background: { r, g, b, alpha: a / 255 } } })
    .composite([{ input: png, blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** The stage's picture behind the view (`cx`, `cy` its middle in game units, `ppu` pixels a unit), its sky past its edges. */
async function stageBehind(key, { cx, cy, ppu }, { blur = 1.2, brightness = 0.6, saturation = 1.15 } = {}) {
  const art = STAGE_ART[key];
  const file = `public${art.url.split("?")[0]}`;
  const s = art.w / (art.right - art.left); // the picture's pixels a unit
  const [x0, x1] = [cx - W / 2 / ppu, cx + W / 2 / ppu];
  const [yTop, yBottom] = [cy + H / 2 / ppu, cy - H / 2 / ppu];
  const pad = 2000;
  const sky = art.sky[0];
  const hex = (c) => ({ r: parseInt(c.slice(1, 3), 16), g: parseInt(c.slice(3, 5), 16), b: parseInt(c.slice(5, 7), 16), alpha: 1 });
  const wide = await sharp(file).flatten({ background: hex(sky) }).extend({ top: pad, bottom: pad, left: pad, right: pad, background: hex(sky) }).png().toBuffer();
  let img = sharp(wide)
    .extract({ left: Math.round((x0 - art.left) * s) + pad, top: Math.round((art.top - yTop) * s) + pad, width: Math.round((x1 - x0) * s), height: Math.round((yTop - yBottom) * s) })
    .resize(W, H, { kernel: "lanczos3" });
  if (blur) img = img.blur(blur);
  return img.modulate({ brightness, saturation }).png().toBuffer();
}

const HITS = "public/outlines/melee/replay/effects/hits.webp";
/** The game's hit spark (the normal hit's big slash and its glow), `size` times, turned `angle` degrees, centred on (x, y). */
async function spark(x, y, size = 1, angle = 0) {
  const slash = await sharp(HITS).extract({ left: 2, top: 0, width: 238, height: 135 }).resize(Math.round(238 * size), Math.round(135 * size)).rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const sm = await sharp(slash).metadata();
  const glow = await sharp(HITS).extract({ left: 804, top: 0, width: 93, height: 88 }).resize(Math.round(130 * size), Math.round(123 * size)).png().toBuffer();
  const gm = await sharp(glow).metadata();
  return [
    { input: glow, left: Math.round(x - gm.width / 2), top: Math.round(y - gm.height / 2), blend: "screen" },
    { input: slash, left: Math.round(x - sm.width / 2), top: Math.round(y - sm.height / 2), blend: "screen" },
  ];
}

/**
 * A move's own effect (the replay player's, build-replay-effects.mjs: Fox's shine, the Falcon Punch's fire) for action
 * state `state` on frame `frame`, around the fighter's feet, added as light as the game adds it (lib/replayEffects.ts).
 */
async function moveEffect(who, state, frame, [fx0, fy], dir, ppu, ahead = 0) {
  const fx = fx0 + dir * ahead * ppu;
  const j = JSON.parse(fs.readFileSync(`public/outlines/melee/replay/effects/${who}.json`, "utf8"));
  const st = j.states[state];
  const [sx, sy, w, h, dx, dy] = st.frames[frame - 1];
  if (w <= 1 && h <= 1) return [];
  const s = ppu / j.unit;
  let img = sharp(`public/outlines/melee/replay/effects/${who}.webp`).extract({ left: sx, top: sy, width: w, height: h }).resize(Math.round(w * s), Math.round(h * s));
  if (dir < 0) img = img.flop();
  const [left, , , top] = st.box;
  const ox = (left * j.unit + dx) * s;
  return [{ input: await img.png().toBuffer(), left: Math.round(dir > 0 ? fx + ox : fx - ox - w * s), top: Math.round(fy + (-top * j.unit + dy) * s), blend: "add" }];
}

/** A picture from the power shield trainer's own small files (build-timing.mjs, build-replay-effects.mjs --timing): a fighter's
 *  frame with the Blaster in hand, or the shield's flash; `size`: units across for one of its own. */
const TIMING = "public/outlines/melee/timing/";
async function timingFighter(who, state, frame, [x, y], ppu) {
  const o = JSON.parse(fs.readFileSync(`${TIMING}${who}.json`, "utf8")).sprites;
  const [n, sx, sy, w, h, left, top] = o.frames[state][frame - 1];
  const k = ppu / o.cells;
  const input = await sharp(TIMING + o.sheets[n].split("?")[0]).extract({ left: sx, top: sy, width: w, height: h }).resize(Math.round(w * k), Math.round(h * k), { kernel: "lanczos3" }).png().toBuffer();
  return { input, left: Math.round(x + left * k), top: Math.round(y + top * k) };
}
async function timingEffect(name, frame, [x, y], ppu, size = 1) {
  const e = JSON.parse(fs.readFileSync(`${TIMING}effects.json`, "utf8")).states[name];
  const [sx, sy, w, h, dx, dy] = e.frames[frame];
  const k = (ppu * size) / e.unit;
  const input = await sharp(`${TIMING}effects.webp`).extract({ left: sx, top: sy, width: w, height: h }).resize(Math.round(w * k), Math.round(h * k), { kernel: "lanczos3" }).png().toBuffer();
  return { input, left: Math.round(x + e.box[0] * ppu * size + dx * k), top: Math.round(y - e.box[3] * ppu * size + dy * k) };
}
/** Falco's laser `age` frames out, its front at (x, y), flying left or right (lib/replayItems.ts). */
async function laser([x, y], dir, age, ppu) {
  const j = JSON.parse(fs.readFileSync("public/outlines/melee/replay/items/items.json", "utf8"));
  const it = j.items[55];
  const [sx, sy, w, h] = it.at;
  const k = ppu / j.unit;
  const along = Math.min(it.ray.limit, (age * 5) / it.ray.divisor);
  let img = sharp(`public${j.sheet.split("?")[0]}`).extract({ left: sx, top: sy, width: w, height: h }).resize(Math.round(w * k * along), Math.round(h * k), { fit: "fill" });
  if (dir < 0) img = img.flop();
  const left = it.from[0] * k * along;
  return { input: await img.png().toBuffer(), left: Math.round(dir > 0 ? x + left : x - left - w * k * along), top: Math.round(y + it.from[1] * k) };
}

const svg = (body) => ({ input: Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`), left: 0, top: 0 });
// The site's indigo over the stage and a dark fall-off at the edges, as on the replay card.
const VIGNETTE = svg(
  `<defs><radialGradient id="v" cx="50%" cy="45%" r="75%"><stop offset="50%" stop-color="#0a0820" stop-opacity="0"/><stop offset="100%" stop-color="#0a0820" stop-opacity="0.85"/></radialGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1442" stop-opacity="0.45"/><stop offset="1" stop-color="#1b1442" stop-opacity="0.15"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/><rect width="${W}" height="${H}" fill="url(#v)"/>`,
);

/**
 * A scene: a stage behind (or none), fighters at game positions, and extras on top. `view`: the picture's middle in
 * game units and pixels a unit. `extras(px, py, painted)` returns more layers, given the game-to-picture mapping.
 */
async function scene({ stage, view, look, fighters, extras, under }) {
  const px = (x) => W / 2 + (x - view.cx) * view.ppu;
  const py = (y) => H / 2 - (y - view.cy) * view.ppu;
  const back = stage
    ? await stageBehind(stage, view, look)
    : await sharp({ create: { width: W, height: H, channels: 4, background: { r: 16, g: 13, b: 46, alpha: 1 } } }).png().toBuffer();
  const painted = [];
  for (const f of fighters) {
    const p = await paintFighter(f, view.ppu);
    const png = f.shadow ? await silhouette(p.png, f.shadow) : p.png;
    painted.push({ ...p, png, f, left: Math.round(px(f.x) + p.left), top: Math.round(py(f.y) + p.top), feet: [px(f.x), py(f.y)] });
  }
  const layers = [VIGNETTE, ...((await under?.(px, py, painted)) ?? []), ...painted.map((p) => ({ input: p.png, left: p.left, top: p.top })), ...((await extras?.(px, py, painted)) ?? [])];
  // Layers past the picture's edge are cut to it first (sharp won't place a layer that sticks out).
  const fitted = [];
  for (const l of layers) {
    const m = await sharp(l.input).metadata();
    const [x0, y0] = [Math.max(0, l.left), Math.max(0, l.top)];
    const [x1, y1] = [Math.min(W, l.left + m.width), Math.min(H, l.top + m.height)];
    if (x1 <= x0 || y1 <= y0) continue;
    const input = x0 === l.left && y0 === l.top && x1 - x0 === m.width && y1 - y0 === m.height ? l.input : await sharp(l.input).extract({ left: x0 - l.left, top: y0 - l.top, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
    fitted.push({ ...l, input, left: x0, top: y0 });
  }
  return sharp(back).composite(fitted).modulate({ brightness: 1.04 }).webp({ quality: 82 });
}

// The scenes. Frames are the game's (1 the first), checked by eye on the pictures this writes.
const SCENES = {
  // Guess the major (Matthew, round 1171): a top 8's lineup, Peach, Fox, Marth, Captain Falcon, Sheik, Falco, Jigglypuff
  // and Yoshi, the last in shadow with one question mark on it (on it, not above: the daily stamp sits top right).
  major: {
    stage: "fd",
    view: { cx: 0, cy: 9.5, ppu: 8 },
    look: { brightness: 0.5 },
    fighters: [
      ["peach", "Wait1"], ["fox", "Wait1"], ["marth", "Wait1"], ["captain-falcon", "Wait1"],
      ["sheik", "Wait"], ["falco", "Wait1"], ["jigglypuff", "Wait"], ["yoshi", "Wait"],
    ].map(([who, act], i) => ({ who, act, frame: 20 + i * 7, x: -43 + i * 12.3, y: 0, dir: i < 4 ? 1 : -1, turn: -45, tilt: 6, ...(who === "yoshi" ? { shadow: [12, 10, 34, 245] } : {}) })),
    // A gold light behind Yoshi's shadow, so its shape shows against the dark.
    under: (px, py) => [svg(`<defs><radialGradient id="l"><stop offset="0" stop-color="#ffd447" stop-opacity="0.55"/><stop offset="1" stop-color="#ffd447" stop-opacity="0"/></radialGradient></defs><ellipse cx="${px(43.1)}" cy="${py(6)}" rx="95" ry="120" fill="url(#l)"/>`)],
    extras: (px, py, p) => {
      const y = p[7];
      const cx = y.left + y.w / 2;
      return [svg(`<text x="${cx}" y="${y.top + y.h / 2 + 30}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="84" fill="#ffd447" stroke="#12102e" stroke-width="8" paint-order="stroke">?</text>`)];
    },
  },
  // Call the punish: Captain Falcon's up air sends Fox up; the picture stops there.
  punish: {
    stage: "battlefield",
    view: { cx: 6, cy: 27, ppu: 8 },
    fighters: [
      { who: "captain-falcon", act: "AttackAirHi", frame: 8, x: 0, y: 10, dir: 1, turn: -20, tilt: 4 },
      { who: "fox", act: "DamageFlyHi", frame: 4, x: 8, y: 30, dir: -1, turn: -20, tilt: 4 },
    ],
    extras: (px, py) => spark(px(6), py(32), 1.1, -60),
  },
  // Who won the exchange?: Fox's and Marth's aerials meet in the air.
  exchange: {
    stage: "yoshis",
    view: { cx: 1, cy: 29, ppu: 11 },
    fighters: [
      { who: "fox", act: "AttackAirN", frame: 5, x: -12, y: 20, dir: 1, turn: -20, tilt: 4 },
      { who: "marth", act: "AttackAirF", frame: 6, x: 14, y: 22, dir: -1, turn: -20, tilt: 4 },
    ],
    extras: (px, py) => spark(px(0), py(32), 0.9, 0),
  },
  // Who's playing? (Name the player): Falco shining, a player known by the way they play, their name tag a question.
  name: {
    stage: "battlefield",
    view: { cx: 0, cy: 11, ppu: 9.5 },
    fighters: [{ who: "falco", act: "SpecialLwLoop", frame: 6, x: 0, y: 0, dir: 1, turn: -35, tilt: 6 }],
    extras: async (px, py, p) => [
      ...(await moveEffect("falco", 361, 6, p[0].feet, 1, 9.5)),
      svg(`<g transform="translate(${px(0)} ${py(19)})"><path d="M-70 -66h140v54h-56l-14 14-14-14h-56z" fill="#e3342f" stroke="#12102e" stroke-width="5"/><text y="-26" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="40" fill="#fff">???</text></g>`),
    ],
  },
  // React!: Captain Falcon's Falcon Punch, its fire out: the slowest punch to see coming. Seen straight from the side
  // (Matthew, round 1171) a few frames after the hit, when the game's fire bird has flown out in front of the fist.
  react: {
    stage: "battlefield",
    // Close in, so the fire runs the card's width; drawn behind him so he shows through it.
    view: { cx: -2, cy: 7.5, ppu: 16 },
    fighters: [{ who: "captain-falcon", act: "SpecialN", frame: 58, x: 0, y: 0, dir: 1 }],
    under: async (px, py) => moveEffect("captain-falcon", 347, 58, [px(0), py(0)], 1, 16),
  },
  // The short hop trainer (round 1380): Captain Falcon near the top of a short hop over Battlefield, and above him a
  // dashed line at the height his full hop reaches (about 37 units; the short hop's top is about 14).
  "short-hop": {
    stage: "battlefield",
    view: { cx: 0, cy: 20, ppu: 10 },
    fighters: [{ who: "captain-falcon", act: "JumpF", frame: 9, x: 0, y: 13.9, dir: 1, turn: -25, tilt: 4 }],
    extras: (px, py) => [svg(`<path d="M${px(-26)} ${py(37)}H${px(26)}" stroke="#ffffff" stroke-opacity="0.75" stroke-width="5" stroke-dasharray="18 12"/><path d="M${px(-26)} ${py(13.9)}H${px(-9)}M${px(9)} ${py(13.9)}H${px(26)}" stroke="#6fe3c1" stroke-width="5" stroke-dasharray="6 9"/>`)],
  },
  // The power shield trainer (round 1664): Marth's shield flashes as it sends Falco's laser back at him.
  powershield: {
    stage: "fd",
    view: { cx: -1.5, cy: 8.5, ppu: 13.5 },
    look: { brightness: 0.5 },
    fighters: [{ who: "marth", act: "GuardOn", frame: 8, x: 16, y: 0, dir: -1 }],
    extras: async (px, py) => [
      await timingFighter("falco", "SpecialNLoop", 16, [px(-22), py(0)], 13.5),
      await laser([px(-12.6), py(8.1)], -1, 4, 13.5) /* 4 frames at 5 units from the shield */,
      await timingEffect("reflect", 4, [px(15), py(8.35)], 13.5, 7.77),
    ],
  },
  // Wobble (round 1664): Popo holds Fox, Nana's hammer lands; above them the game's notes in the climbers' colours.
  wobble: {
    stage: "fd",
    view: { cx: 0.5, cy: 8.5, ppu: 17 },
    look: { brightness: 0.45 },
    fighters: [
      { who: "nana", act: "AttackS3S", frame: 9, x: 11, y: 0, dir: -1 },
      { who: "fox", act: "CaptureDamageLw", frame: 1, x: 0, y: 0, dir: -1 },
      { who: "popo", act: "CatchWait", frame: 1, x: -7.3, y: 0, dir: 1 },
    ],
    extras: async (px, py) => [
      ...(await spark(px(4), py(6), 0.9, 0)),
      svg(`<rect y="26" width="${W}" height="70" fill="#080520" fill-opacity="0.6"/>${Array.from({ length: 4 }, (_, i) => `<circle cx="${130 + i * 118}" cy="61" r="20" fill="${i % 2 ? "#8f86ff" : "#ff9ecb"}"/>`).join("")}<circle cx="130" cy="61" r="30" fill="none" stroke="#fff" stroke-width="7"/>`),
    ],
  },
  // The L-cancel trainer (round 1371): Marth's forward air a moment above the floor, and under it the trainer's own
  // strip of frames, the seven before the landing lit.
  "l-cancel": {
    stage: "battlefield",
    view: { cx: 2, cy: 8, ppu: 15 },
    fighters: [{ who: "marth", act: "AttackAirF", frame: 6, x: 0, y: 5, dir: 1, turn: -20, tilt: 4 }],
    extras: (px, py) => [svg(Array.from({ length: 12 }, (_, i) => `<rect x="${px(2) - 228 + i * 38}" y="${py(-3.2)}" width="34" height="22" rx="3" fill="${i >= 4 && i <= 10 ? "#ff9d5c" : "#ffffff"}" fill-opacity="${i >= 4 && i <= 10 ? 1 : 0.22}" stroke="#12102e" stroke-width="3"/>`).join("") + `<rect x="${px(2) - 228 + 10 * 38}" y="${py(-3.2) + 27}" width="34" height="5" fill="#ffffff"/>`)],
  },
};

// Stage quiz: five stages' own pictures in slanted slices side by side, as the quiz shows a slice of one.
async function stageCard() {
  const keys = ["battlefield", "yoshis", "fd", "dreamland", "fountain"];
  const n = keys.length;
  const slice = W / n;
  const skew = 40;
  const layers = [];
  for (let i = 0; i < n; i++) {
    const mid = i * slice + slice / 2;
    const ppu = 3;
    // Each stage drawn with its middle in its slice's middle.
    const img = await stageBehind(keys[i], { cx: -(mid - W / 2) / ppu, cy: 12, ppu }, { blur: 0, brightness: 0.95, saturation: 1.1 });
    const mask = Buffer.from(`<svg width="${W}" height="${H}"><path d="M${i * slice + skew} 0H${(i + 1) * slice + skew + 1}L${(i + 1) * slice - skew + 1} ${H}H${i * slice - skew}z" fill="#fff"/></svg>`);
    layers.push({ input: await sharp(img).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer(), left: 0, top: 0 });
  }
  const lines = svg(keys.map((_, i) => (i ? `<path d="M${i * slice + skew} 0L${i * slice - skew} ${H}" stroke="#12102e" stroke-width="8"/>` : "")).join(""));
  return sharp({ create: { width: W, height: H, channels: 4, background: { r: 16, g: 13, b: 46, alpha: 1 } } })
    .composite([...layers, lines, VIGNETTE])
    .webp({ quality: 82 });
}

fs.mkdirSync(OUT, { recursive: true });
for (const [name, s] of Object.entries(SCENES)) {
  if (only.size && !only.has(name)) continue;
  await (await scene(s)).toFile(`${OUT}/${name}.webp`);
  console.log("wrote", `${OUT}/${name}.webp`, fs.statSync(`${OUT}/${name}.webp`).size, "bytes");
}
if (!only.size || only.has("stage")) {
  await (await stageCard()).toFile(`${OUT}/stage.webp`);
  console.log("wrote", `${OUT}/stage.webp`, fs.statSync(`${OUT}/stage.webp`).size, "bytes");
}
