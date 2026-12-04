// The replay player's picture (round 1135, Matthew: "update the thumbnail/card for the replay viewer with something
// like falco spiking fox from a cool perspective"). Until now it was a frame saved from the player itself. This paints
// it from the disc instead: Falco's down air (PlFc.dat AttackAirLw, the frame his leg is straight down) stomping Fox
// (DamageFlyLw, head first) off Battlefield's right ledge, both turned three-quarters toward the camera and seen a
// little from below, close up, with the game's own hit spark (effects/hits.webp) where the foot lands and the stage's
// picture (build-stages.mjs) dimmed behind them. Writes public/outlines/melee/cards/replay.webp, which the Arcade's
// replay card shows and the link preview (tools/arcade-cards, step 4) is made from. Disc-made, so it stays out of the
// public copy with the rest of public/outlines.
//
//   npx tsx tools/melee-disc/build-replay-card.mjs "<path to the Melee v1.02 disc image>"
// TURN and TILT (degrees) try other angles; OUT=<file> writes somewhere else.
import sharp from "sharp";
import { actions, openDisc } from "./disc.mjs";
import { allTracks } from "./figatree.mjs";
import { readModel, worldMatrices } from "./model.mjs";
import { DEFAULT_PARTS, clothChains, hiddenMeshes, partTables } from "./outlineLib.mjs";
import { paintFrame } from "./paint.mjs";
import { readMaterials } from "./texture.mjs";

const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const W = 1200;
const H = 630;
const TURN = (Number(process.env.TURN ?? -50) * Math.PI) / 180;
const TILT = (Number(process.env.TILT ?? 30) * Math.PI) / 180;
const CELLS = 15; // pixels a game unit: a close-up, about three times the stage behind

/** One character on one frame of one move, painted (and mirrored, to face left toward the stage). */
async function paint(code, who, act, frame) {
  const model = readModel(disc.bytes(`Pl${code}Nr.dat`));
  const mats = readMaterials(model.dat, model.dobjs);
  const pl = disc.dat(`Pl${code}.dat`);
  const parts = partTables(pl);
  const picked = DEFAULT_PARTS[who] ?? Object.fromEntries(parts.full.map((_, i) => [i, 0]));
  const standing = worldMatrices(model.joints);
  const hang = new Map(clothChains(pl).map(([b]) => [b, standing[b]]));
  const tracks = allTracks(actions(disc, code).get(act).anim);
  const p = paintFrame(model, mats, tracks, frame, hiddenMeshes(parts, picked), parts.scale, hang, CELLS, TURN, TILT);
  const png = await sharp(Buffer.from(p.rgba.buffer), { raw: { width: p.w, height: p.h, channels: 4 } }).flop().png().toBuffer();
  return { png, w: p.w, h: p.h, rgba: p.rgba };
}

// Where the foot is: the middle of the lowest solid pixels (mirrored, as drawn).
function lowest({ w, h, rgba }) {
  for (let y = h - 1; y >= 0; y--) {
    const xs = [];
    for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 128) xs.push(w - 1 - x);
    if (xs.length >= 3) return [xs.reduce((a, b) => a + b, 0) / xs.length, y];
  }
  return [w / 2, h];
}

// Battlefield behind: game x -20..180, y 95..-10 (its right ledge at x 68.4), from the stage picture (4 pixels a unit,
// box x -230.., y ..205), dimmed and softened so the two in front stand out.
const PPU = 4;
const [gx0, gx1, gy0, gy1] = [-20, 180, 95, -10];
const stage = await sharp("public/outlines/melee/stages/battlefield.webp")
  .extract({ left: (gx0 + 230) * PPU, top: (205 - gy0) * PPU, width: (gx1 - gx0) * PPU, height: (gy0 - gy1) * PPU })
  .resize(W, H, { kernel: "lanczos3" })
  .blur(2.2)
  .modulate({ brightness: 0.38, saturation: 1.3 })
  .png()
  .toBuffer();

const falco = await paint("Fc", "falco", "AttackAirLw", 7);
const fox = await paint("Fx", "fox", "DamageFlyLw", 6);

// Laid out with the hit in the picture's middle (Falco above, Fox just under his foot), then rolled about it and moved
// so the hit lands at (TX, TY): up and right, clear of the link preview's title band and its corner badge.
const [TX, TY] = [JSON.parse(process.env.AT ?? "[840, 262]")].flat();
const [footX, footY] = lowest(falco);
const fx = Math.round(W / 2 - footX);
const fy = Math.round(H / 2 - footY + 14);
const hitX = fx + footX;
const hitY = fy + footY - 14;
const ox = Math.round(hitX - fox.w * 0.42);
const oy = Math.round(hitY - fox.h * 0.08);

// Fox's fall: fading copies of him just above, where he was a moment ago.
const trail = [];
for (const [k, a] of [[2, 0.14], [1, 0.26]]) {
  const faded = await sharp(fox.png).ensureAlpha().composite([{ input: Buffer.from([255, 255, 255, Math.round(255 * a)]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: "dest-in" }]).png().toBuffer();
  trail.push({ input: faded, left: ox + k * 6, top: oy - k * 22 });
}

// The game's hit spark (the normal hit's big slash), twice its size, turned down the way Fox is sent, added on top.
const hits = "public/outlines/melee/replay/effects/hits.webp";
const spark = await sharp(hits).extract({ left: 2, top: 0, width: 238, height: 135 }).resize(476, 270).rotate(Number(process.env.SPARK ?? 40), { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
const sm = await sharp(spark).metadata();
const glow = await sharp(hits).extract({ left: 804, top: 0, width: 93, height: 88 }).resize(260, 246).png().toBuffer();

// A dark fall-off round the edges and the site's indigo over the stage (under the two in front).
const vignette = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><radialGradient id="v" cx="62%" cy="40%" r="75%"><stop offset="45%" stop-color="#0a0820" stop-opacity="0"/><stop offset="100%" stop-color="#0a0820" stop-opacity="0.9"/></radialGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1442" stop-opacity="0.55"/><stop offset="1" stop-color="#1b1442" stop-opacity="0.2"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/><rect width="${W}" height="${H}" fill="url(#v)"/></svg>`,
);

// The two on a layer of their own, rolled (ROLL degrees) so the stomp sends Fox down and away across the picture.
const ROLL = Number(process.env.ROLL ?? -38);
const P = 320; // room round the layer so nothing is cut off as it turns
const layer = await sharp({ create: { width: W + 2 * P, height: H + 2 * P, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    ...trail.map((t) => ({ ...t, left: t.left + P, top: t.top + P })),
    { input: fox.png, left: ox + P, top: oy + P },
    { input: falco.png, left: fx + P, top: fy + P },
  ])
  .png()
  .toBuffer();
const rolled = await sharp(layer).rotate(ROLL, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
const rm = await sharp(rolled).metadata();
const fighters = await sharp(rolled).extract({ left: Math.round((rm.width - W) / 2 + W / 2 - TX), top: Math.round((rm.height - H) / 2 + H / 2 - TY), width: W, height: H }).modulate({ brightness: 1.08, saturation: 1.1 }).png().toBuffer();
const [hx, hy] = [TX, TY];

const out = process.env.OUT ?? "public/outlines/melee/cards/replay.webp";
await sharp(stage)
  .composite([
    { input: vignette, left: 0, top: 0 },
    { input: fighters, left: 0, top: 0 },
    { input: glow, left: Math.round(hx - 130), top: Math.round(hy - 123), blend: "screen" },
    { input: spark, left: Math.round(hx - sm.width / 2), top: Math.round(hy - sm.height / 2), blend: "screen" },
  ])
  .webp({ quality: 86 })
  .toFile(out);
console.log("wrote", out);
