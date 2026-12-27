// The colours the game lays over a fighter who can't be hit, from the disc (round 1195, Matthew: "In the replay player,
// we need visual representation for states like invulnerability, invincibility, etc."). Melee tints a fighter with a
// "colour animation" (ft/ftcolanimlist.c ftCo_800BFFD0): a small script from PlCo.dat (ftLoadCommonData +0x18, a
// table of 8-byte rows: the script, its priority, which of the fighter's two slots it plays in) that sets a colour and
// its strength, fades it over some frames, waits, and loops (lb/lb_013B.c lb_80014258 runs one step a frame). The
// ones the replay player shows:
// - 9: a timed spell of invincibility or intangibility (ftcoll.c ftColl_8007B760 / 8007B7A4): after respawning, on
//   grabbing the ledge, while throwing, on a wall tech or a bounce off a wall.
// - 2 and 3: intangible or invincible because the move's own script says so (ftAction_80071A14 -> ftColl_8007B62C):
//   rolls, dodges, getups, ledge getups.
// - 10: on the respawn platform (ft_0D4D.c, the Rebirth state's start), in the second slot.
// - 120: a tech (ftCo_Passive.c, ftCo_PassiveWall.c, ftCo_PassiveCeil.c), in the second slot.
// - 4 and 12: struck, by an ordinary hit or a fiery one (ftCo_Damage.c ftCo_8008DA4C); 71: a fiery move's flicker, asked for
//   by the move's own script; 118: an attack power shielded (ftcoll.c). Round 1666, for the power shield trainer and Wobble.
// This runs each script as the game does and writes the colour it leaves on every frame (red, green, blue, strength
// 0-255, or null for none) for one turn of its loop, and the spells' lengths (PlCo.dat's common numbers), to
// src/lib/colourAnims.data.ts: numbers only, so it stays in the public copy.
//
//   node tools/melee-disc/build-colour-anims.mjs "<disc image>"
import fs from "node:fs";
import { openDisc } from "./disc.mjs";

const iso = process.argv[2];
if (!iso) throw new Error("Give the path to the disc image.");
const disc = openDisc(iso);
if (disc.id !== "GALE01" || disc.version !== 2) throw new Error(`This is ${disc.id} version byte ${disc.version}; expected NTSC 1.02.`);
const d = disc.dat("PlCo.dat");
const table = d.u32(d.roots.ftLoadCommonData + 0x18);
const common = d.u32(d.roots.ftLoadCommonData);

/**
 * One colour animation run frame by frame (lb_80014258 and the commands it calls: lbcommand.c 0-9, lb_013B.c 10-20).
 * Each frame: count the wait down, run commands while there's no wait, then move a fading colour one step. The words
 * are a 6-bit command and a 26-bit number; colours follow in the next word. Returns one turn of the loop: the colour
 * (or null) on each frame from the one it starts, and whether it loops back to its start or ends.
 */
function run(id) {
  const start = d.u32(table + id * 8);
  const out = [];
  let ptr = start;
  let timer = 0;
  const loops = [];
  const calls = [];
  let on = false;
  let col = [0, 0, 0, 0];
  let step = [0, 0, 0, 0];
  // A colored light shone on them as well (round 1666: a fiery move's wind-up): its color, strength and fade.
  let [lit, light, lightStep] = [false, [0, 0, 0, 0], [0, 0, 0, 0]];
  const lights = [];
  const rgba = (p) => [d.data[p], d.data[p + 1], d.data[p + 2], d.data[p + 3]];
  for (let frame = 0; frame < 400; frame++) {
    if (ptr !== null && timer !== 0) timer--;
    let looped = false;
    while (ptr !== null && timer === 0) {
      const w = d.u32(ptr);
      const op = w >>> 26;
      const val = w & 0x3ffffff;
      if (op === 0 || op === 10) {
        ptr = null; // the end: the colour goes and the slot is free again
        on = false;
      } else if (op === 1 || op === 11) {
        timer += val;
        ptr += 4;
      } else if (op === 3) {
        loops.push({ at: ptr + 4, left: val }); // round 1666: run what follows this many times
        ptr += 4;
      } else if (op === 4) {
        const loop = loops.at(-1);
        if (--loop.left > 0) ptr = loop.at;
        else {
          loops.pop();
          ptr += 4;
        }
      } else if (op === 5) {
        calls.push(ptr + 8);
        ptr = d.u32(ptr + 4);
      } else if (op === 6) {
        ptr = calls.pop();
      } else if (op === 21) {
        ptr += 20; // an effect on the fighter (sparks, puffs): not a colour
      } else if (op === 22) {
        ptr += 12; // a sound
      } else if (op === 7) {
        const to = d.u32(ptr + 4);
        if (to === start) looped = true;
        ptr = to;
        if (looped) break;
      } else if (op === 12 || op === 20) {
        on = false;
        if (op === 12) lit = false;
        ptr += 4;
      } else if (op === 18) {
        on = true;
        col = rgba(ptr + 4);
        step = [0, 0, 0, 0];
        ptr += 8;
      } else if (op === 19) {
        const n = val;
        const to = rgba(ptr + 4);
        step = to.map((v, i) => (0.5 + v - col[i]) / n);
        ptr += 8;
      } else if (op === 16 || op === 17) {
        if (op === 17) lit = false; // (16: only where the light comes from)
        ptr += 4;
      } else if (op === 13 || op === 14) {
        if (op === 13) lit = true;
        light = rgba(ptr + 4);
        lightStep = [0, 0, 0, 0];
        ptr += 8;
      } else if (op === 15) {
        lightStep = rgba(ptr + 4).map((v, i) => (0.5 + v - light[i]) / val);
        ptr += 8;
      } else throw new Error(`colour animation ${id}: command ${op} isn't read here`);
    }
    if (looped) return { frames: out, loop: true, ...(lights.some(Boolean) ? { lights } : {}) };
    if (ptr === null) return { frames: out, loop: false, ...(lights.some(Boolean) ? { lights } : {}) };
    if (on) col = col.map((v, i) => v + step[i]);
    // The game keeps the colour as bytes (x2C_hex: each channel truncated) and draws that.
    if (lit) light = light.map((v, i) => v + lightStep[i]);
    lights.push(lit ? light.map((v) => Math.max(0, Math.min(255, Math.trunc(v)))) : null);
    out.push(on ? col.map((v) => Math.max(0, Math.min(255, Math.trunc(v)))) : null);
  }
  throw new Error(`colour animation ${id} ran on past 400 frames without looping`);
}

const IDS = [2, 3, 4, 9, 10, 12, 71, 118, 120];
const anims = Object.fromEntries(IDS.map((id) => [id, { priority: d.data[table + id * 8 + 4], second: d.data[table + id * 8 + 5] === 1, ...run(id) }]));
const spell = (o) => d.s32(common + o);
// ftCommonData offsets (decomp ft/ftcommon.h users): x5D8 respawn (ft_0D4D.c), x49C ledge (ftCo_CliffWait.c),
// x348 throw (ftCo_Throw.c), x764 wall tech (ftCo_PassiveWall.c), x1B8 bounce off a wall or ceiling (ftCo_FlyReflect.c).
const spells = { respawn: spell(0x5d8), ledge: spell(0x49c), throw: spell(0x348), wallTech: spell(0x764), bounce: spell(0x1b8) };

const file = `// Made by tools/melee-disc/build-colour-anims.mjs from Matthew's NTSC 1.02 disc (round 1195): the colours Melee lays
// over a fighter who can't be hit, and how long its timed spells last. Numbers only. Don't edit by hand.

/** A colour animation: the colour on each frame of one turn ([r, g, b, strength 0-255], or null for none), whether
 *  it loops, its priority (a higher or equal one replaces it) and whether it plays in the fighter's second slot.
 *  lights: a colored light shone on them too, each frame ([r, g, b, strength 0-255]): added to them, not laid over. */
export type ColourAnim = { frames: ([number, number, number, number] | null)[]; loop: boolean; priority: number; second: boolean; lights?: ([number, number, number, number] | null)[] };

export const COLOUR_ANIMS: Record<number, ColourAnim> = ${JSON.stringify(anims)};

/** Frames each timed spell lasts (PlCo.dat ftCommonData). */
export const SPELLS = ${JSON.stringify(spells)};
`;
fs.writeFileSync("src/lib/colourAnims.data.ts", file);
for (const id of IDS) console.log(id, anims[id].loop ? "loops" : "ends", anims[id].frames.length, JSON.stringify(anims[id].frames));
console.log(spells);
