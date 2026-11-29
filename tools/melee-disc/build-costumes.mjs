// Costume colours for the replay player's painted characters (round 1047, Matthew OK'd "costume colours from the
// replay" from his disc on 2026-11-28). The painted frames (build-replay.mjs) are each character's first costume. In
// Melee a costume is the same model with its own textures (each character's file list: decomp ft/kinds/*, e.g. ftfox.c
// PlFxNr, PlFxOr, PlFxLa, PlFxGr, in the order a replay's characterColor counts them), so a costume can be drawn by
// recolouring the first one: for each costume, every texel of every texture (and each material's colour) is paired with
// the same texel in the costume's file, and the pairs are gathered by the first costume's colour (in bins of hue,
// saturation and brightness) into the colour each bin becomes: its hue, its saturation and how much brighter or darker.
// The browser turns that into a lookup and recolours a character's pictures once (lib/costume.ts).
//
// Nana uses Popo's pictures, so her costumes (her first one is pink) are mapped from Popo's first.
// Mr. Game & Watch has one costume file (the game tints him in code), so he isn't recoloured.
//
//   npx tsx tools/melee-disc/build-costumes.mjs "<path to the Melee v1.02 disc image>"
import { writeFileSync } from "node:fs";
import { openDisc, parseDat } from "./disc.mjs";
import { readModel } from "./model.mjs";
import { readMaterials } from "./texture.mjs";

// The replay player's characters (lib/replayFigures.ts REPLAY_CHARACTERS order), their file codes and costumes in order.
const COSTUMES = {
  mario: ["Mr", "Nr Ye Bk Bu Gr"], fox: ["Fx", "Nr Or La Gr"], "captain-falcon": ["Ca", "Nr Gy Re Wh Gr Bu"], "donkey-kong": ["Dk", "Nr Bk Re Bu Gr"],
  kirby: ["Kb", "Nr Ye Bu Re Gr Wh"], bowser: ["Kp", "Nr Re Bu Bk"], link: ["Lk", "Nr Re Bu Bk Wh"], sheik: ["Sk", "Nr Re Bu Gr Wh"],
  ness: ["Ns", "Nr Ye Bu Gr"], peach: ["Pe", "Nr Ye Wh Bu Gr"], popo: ["Pp", "Nr Gr Or Re"], nana: ["Nn", "Nr Ye Aq Wh"],
  pikachu: ["Pk", "Nr Re Bu Gr"], samus: ["Ss", "Nr Pi Bk Gr La"], yoshi: ["Ys", "Nr Re Bu Ye Pi Aq"], jigglypuff: ["Pr", "Nr Re Bu Gr Ye"],
  mewtwo: ["Mt", "Nr Re Bu Gr"], luigi: ["Lg", "Nr Wh Aq Pi"], marth: ["Ms", "Nr Re Gr Bk Wh"], zelda: ["Zd", "Nr Re Bu Gr Wh"],
  "young-link": ["Cl", "Nr Re Bu Wh Bk"], "dr-mario": ["Dr", "Nr Re Bu Gr Bk"], falco: ["Fc", "Nr Re Bu Gr"], pichu: ["Pc", "Nr Re Bu Gr"],
  ganondorf: ["Gn", "Nr Re Bu Gr La"], roy: ["Fe", "Nr Re Bu Gr Ye"],
};
/** Bins of the first costume's colour: hue (24 steps), saturation (4) and brightness (4). */
const HB = 24;
const SB = 4;
const VB = 4;

function hsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, mx ? d / mx : 0, mx / 255];
}
const binOf = ([h, s, v]) => Math.min(HB - 1, Math.floor(h * HB)) * SB * VB + Math.min(SB - 1, Math.floor(s * SB)) * VB + Math.min(VB - 1, Math.floor(v * VB));

/** Every texture (and material colour) of a model file, in order. */
function looks(bytes) {
  const model = readModel(bytes);
  return readMaterials(parseDat(bytes), model.dobjs);
}

const disc = openDisc(process.argv[2] ?? (() => { throw new Error("Give the path to the Melee v1.02 disc image."); })());
const out = {};
for (const [who, [code, list]] of Object.entries(COSTUMES)) {
  const names = list.split(" ");
  // Nana's are mapped from Popo's first costume (her pictures are his).
  const base = looks(disc.bytes(who === "nana" ? "PlPpNr.dat" : `Pl${code}Nr.dat`));
  const tables = [];
  for (const [ci, suffix] of names.entries()) {
    if (ci === 0 && who !== "nana") {
      tables.push(null); // the pictures are this costume
      continue;
    }
    const other = looks(disc.bytes(`Pl${code}${suffix}.dat`));
    // Per bin: sums of the target's hue (as a unit vector), saturation, and brightness ratio, and a count.
    const acc = new Map();
    const add = (a, b, weight = 1) => {
      const ha = hsv(a[0], a[1], a[2]);
      const hb = hsv(b[0], b[1], b[2]);
      if (ha[2] < 0.04) return; // black stays black
      const k = binOf(ha);
      const e = acc.get(k) ?? { x: 0, y: 0, s: 0, v: 0, n: 0 };
      e.x += Math.cos(hb[0] * 2 * Math.PI) * hb[1] * weight;
      e.y += Math.sin(hb[0] * 2 * Math.PI) * hb[1] * weight;
      e.s += hb[1] * weight;
      e.v += Math.min(4, hb[2] / ha[2]) * weight;
      e.n += weight;
      acc.set(k, e);
    };
    for (let m = 0; m < Math.min(base.length, other.length); m++) {
      const A = base[m];
      const B = other[m];
      add(A.diffuse.map((c) => c * 255), B.diffuse.map((c) => c * 255), 50);
      for (let t = 0; t < Math.min(A.textures.length, B.textures.length); t++) {
        const ta = A.textures[t];
        const tb = B.textures[t];
        if (ta.w !== tb.w || ta.h !== tb.h || !ta.rgba || !tb.rgba) continue;
        for (let i = 0; i < ta.rgba.length; i += 8) if (ta.rgba[i + 3] > 128) add([ta.rgba[i], ta.rgba[i + 1], ta.rgba[i + 2]], [tb.rgba[i], tb.rgba[i + 1], tb.rgba[i + 2]]);
      }
    }
    // Each bin seen: [bin, hue 0-255, saturation 0-255, brightness ratio x 64]; bins that don't change are left out.
    const table = [];
    for (const [k, e] of acc) {
      if (e.n < 3) continue;
      const hue = ((Math.atan2(e.y, e.x) / (2 * Math.PI) + 1) % 1) * 255;
      const sat = (e.s / e.n) * 255;
      const ratio = (e.v / e.n) * 64;
      // The bin's own middle, to leave out bins the costume doesn't change.
      const h0 = (Math.floor(k / (SB * VB)) + 0.5) / HB;
      const s0 = ((Math.floor(k / VB) % SB) + 0.5) / SB;
      const dh = Math.min(Math.abs(hue / 255 - h0), 1 - Math.abs(hue / 255 - h0));
      if (dh < 0.02 && Math.abs(sat / 255 - s0) < 0.08 && Math.abs(ratio / 64 - 1) < 0.06) continue;
      table.push([k, Math.round(hue), Math.round(sat), Math.round(Math.min(255, ratio))]);
    }
    tables.push(table.sort((a, b) => a[0] - b[0]).flat());
  }
  out[who] = tables;
  console.log(who, tables.map((t) => (t ? t.length / 4 : "-")).join(" "));
}
writeFileSync("public/outlines/melee/replay/costumes.json", JSON.stringify({ bins: [HB, SB, VB], costumes: out }));
