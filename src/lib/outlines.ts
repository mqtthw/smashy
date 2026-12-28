// The tech-chase characters' outlines (round 973), shared by the trainer and its card's picture (round 976): every
// frame of each tech, roll, bounce and getup (and each chaser's grab and hit), made from the game's own models and
// animations by tools/melee-disc/build-outlines.mjs and served from /outlines/melee/ (kept out of the public
// open-source copy: there, loading gives null and the plain shapes are drawn instead). Each frame is loops of points
// in quarter units, the first point whole and the rest as steps; x across (facing right), y down from the floor.
// `lines` (round 1032): each frame's inner lines, open runs stored the same way (see outlineLines).
// `sprites` (round 1041): each frame as a picture painted from the game's own model, textures and lighting (paint.mjs),
// packed into sheets next to the file; `base` is the folder the file came from (set when it's loaded).
import { missed } from "./drawMisses";
import { gameFile, hasGameFile } from "./gameFiles";
import { forgetRecoloured, pictureReady, recolour } from "./costume";
import { drawPart, imageStore, type Decoded } from "./decodedImage";
export type Outlines = { unit: number; states: Record<string, number[][][]>; lines?: Record<string, number[][][]>; marks?: { shine?: [number, number, number] }; trail?: SwordTrail; swords?: Record<string, (number[] | 0)[]>; sprites?: Sprites; base?: string; lut?: Uint8Array; lutKey?: string };
/** Painted frames (round 1041): per state, per frame [sheet, x, y, w, h, left, top] in pixels at `cells` a game unit
 *  (left and top: the picture's corner from the feet), or 0 when nothing shows. */
// `far` (round 1667): the first of the sheets that hold each pose as it looks facing left ("<state><": mirrorState); `size`:
// a sheet's width and height where it isn't 1024 (the replay player's).
export type Sprites = { cells: number; sheets: string[]; far?: number; size?: number; frames: Record<string, (number[] | 0)[]> };

/**
 * The painted frames to draw a state from when it's drawn mirrored (round 1667): a fighter facing left is turned round in
 * Melee, not mirrored (Marth's sword stays in his right hand), so the disc tools paint those poses from the other side,
 * already flipped. The state itself where a file has none.
 */
export function mirrorState(o: Outlines | null | undefined, state: string, mirrored: boolean): string {
  return mirrored && o?.sprites?.frames[`${state}<`] ? `${state}<` : state;
}
/**
 * Marth's sword trail as the game draws it (round 1032; ftafterimage.c, his attributes in PlMs.dat): the ribbon runs
 * along the blade from `from` to `to` (game units from the sword joint) on the newest frame, and on the oldest from
 * oldFrom and oldTo of the way along; blade side `inner`, tip side `outer`, solid to see-through (`alpha`, 0-255).
 * `swords`: per state and frame, where the sword is and which way its blade runs ([x, y, depth, dx, dy, ddepth]), on the frames the
 * game records it (0: not recording).
 */
export type SwordTrail = { from: number; to: number; oldFrom: number; oldTo: number; alpha: [number, number]; inner: [number, number, number]; outer: [number, number, number] };

// ---------- Plain or painted (round 1154) ----------
// Matthew, after the plain stage look (round 1150): the fighters the same way. A character's painted frames are 2 to
// 2.5 MB to download and about 65 MB once unpacked, a sheet, and a game holds several; the outline (filled, with its
// inner lines, as before round 1041) is a few hundred points already in the character's file. So the outline is what's
// drawn unless this browser has switched "Fighter details" on (localStorage; the switch is
// components/arcade/DetailSwitch.tsx). Off, no sheet is downloaded or unpacked.
export const FIGHTER_DETAIL_KEY = "smashy.fighterDetail";
let detail: boolean | undefined;
let detailAlways = false;
/** Whether fighters are drawn as painted from the game (this browser switched the details on). */
export function fighterDetail(): boolean {
  if (detailAlways) return true;
  if (typeof window === "undefined") return false;
  if (detail === undefined) {
    try {
      detail = window.localStorage.getItem(FIGHTER_DETAIL_KEY) === "1";
    } catch {
      detail = false;
    }
  }
  return detail;
}
/** Sets it for this page (the switch saves it), and has the players draw again. */
export function setFighterDetail(on: boolean): void {
  if (detail === on) return;
  detail = on;
  pictureReady();
}
/** Painted whatever the setting, while `on` (the page that makes the link-preview pictures). */
export function alwaysFighterDetail(on: boolean): void {
  detailAlways = on;
  pictureReady();
}

const files = new Map<string, Promise<Outlines | null>>();
/** A character's outlines (fetched once a page), or null when they aren't there. `set` "kill": Does it kill?'s own
 *  files (round 1001: each character's kill moves, standing, and hit poses; tools/melee-disc/build-kill.mjs).
 *  "ultimate/parry" (round 1381): Ultimate's fighters for the parry trainer (tools/ultimate-files); "ultimate/tech"
 *  (round 1385) for the tech trainers; "ultimate/ledge" (round 1386) for the ledge trainer; "ultimate/floor" (round 1387) for the getup and dodge trainers; "ultimate/di" (round 1394) for Ultimate DI survival; "ultimate/kill" (round 1401) for Does it kill?. */
export function loadOutlines(who: string, set: "trainers" | "kill" | "hop" | "timing" | "ultimate/parry" | "ultimate/tech" | "ultimate/ledge" | "ultimate/floor" | "ultimate/di" | "ultimate/kill" = "trainers"): Promise<Outlines | null> {
  const path = set === "trainers" ? `${who}.json` : `${set}/${who}.json`;
  // A character with no file (round 1161: Pikachu has no trainer outlines) isn't asked for: each ask brought back a
  // 14 KB "not found" page.
  if (!hasGameFile(path)) return Promise.resolve(null);
  const url = gameFile(path);
  // A download that failed (not a file that isn't there) is forgotten, so the next ask tries again (round 1144: on a
  // phone it left a character without pictures until the page was reloaded).
  if (!files.has(url)) files.set(url, fetchOutlines(url, () => files.delete(url)));
  return files.get(url)!;
}

/** Fetches an outlines file, noting the folder it came from (for its sprite sheets). Null when it isn't there, or
 *  when it couldn't be fetched (`failed` is called then). */
export function fetchOutlines(url: string, failed?: () => void): Promise<Outlines | null> {
  return fetch(url)
    .then((r) => {
      if (!r.ok && r.status !== 404) failed?.();
      return r.ok ? r.json() : null;
    })
    .then((o: Outlines | null) => {
      if (!o) return null;
      const base = url.slice(0, url.lastIndexOf("/") + 1);
      // Start the pictures downloading now, so they're there by the time the game draws them.
      // (Not in the plain look, round 1154: nothing is downloaded until the details are switched on.)
      // The facing-left ones wait to be asked for (preloadMirrored), as most games never show them.
      // (The parry trainer's, round 1674, wait until it says which states it will show: figuresReady.)
      if (fighterDetail() && !base.endsWith("/ultimate/parry/")) for (const s of o.sprites?.sheets.slice(0, o.sprites.far) ?? []) sheets.load(base + s);
      return { ...o, base };
    })
    .catch(() => {
      failed?.();
      return null;
    });
}

// Unpacked before they're drawn (round 1060, lib/decodedImage.ts): drawn straight from an <img>, a sheet's first frame
// stood the game still while the browser unpacked all of it.
const sheets = imageStore({ onReady: pictureReady, onLost: forgetRecoloured, cut: true }); // round 1063: a paused replay draws it once it's in
/** A sprite sheet once it's unpacked and ready to draw (it starts loading the first time it's asked for), else null. */
function sheetImage(url: string): Decoded | null {
  return sheets.get(url);
}

/**
 * Whether a state's painted frames can be drawn now: its sheets are downloaded and unpacked (round 1106: the DI trainer
 * waits for this before a move starts, so the attacker's wind-up is never missed). True for a file with no pictures.
 * `mirrored`: it will be drawn facing left.
 */
export function picturesReady(o: Outlines | null | undefined, state: string, mirrored = false): boolean {
  if (!fighterDetail() || !o?.sprites || !o.base) return true; // the plain look needs none
  const used = new Set<number>();
  for (const f of [...(o.sprites.frames[mirrorState(o, state, mirrored)] ?? []), ...(o.sprites.frames[`${state}#partner`] ?? [])]) if (f) used.add(f[0]);
  for (const n of used) if (o.sprites.sheets[n] && !sheets.get(o.base + o.sprites.sheets[n])) return false;
  return true;
}

/**
 * Whether one painted frame can be drawn now, in the file's costume (round 1140: the replay player draws an in-between
 * frame only once it's in, else the whole frame next to it, never the outline). Starts its recolouring if needed.
 */
export function spriteReady(o: Outlines | null | undefined, state: string, frame: number): boolean {
  const list = o?.sprites?.frames[state];
  if (!fighterDetail() || !list?.length || !o?.sprites || !o.base) return false; // the plain look has no in-between poses
  const at = list[Math.max(0, Math.min(list.length, Math.round(frame)) - 1)];
  return !!at && sheetIn(o, at[0]);
}

/** Whether sheet `n` of a file is unpacked (and, in a costume, recoloured; that starts here if it hasn't). */
function sheetIn(o: Outlines, n: number): boolean {
  if (!fighterDetail() || !o.sprites || !o.base || !o.sprites.sheets[n]) return true;
  const url = o.base + o.sprites.sheets[n];
  const plain = sheetImage(url);
  if (!plain) return false;
  return !(o.lut && o.lutKey) || !!recolour(plain, o.lut, `${o.lutKey}|${url}`);
}

/** Whether all of sheets `which` (by number) are ready to draw (round 1140: the replay player waits for them all). */
export function sheetsIn(o: Outlines | null | undefined, which: Iterable<number>): boolean {
  if (!o?.sprites || !o.base) return true;
  for (const n of which) if (!sheetIn(o, n)) return false;
  return true;
}

/**
 * Whether a trainer can start on these files (round 1390, the Ultimate trainers' painted look): with Detailed on, once
 * every sheet of each file is downloaded and unpacked (and started downloading here if the switch was turned on after
 * the file came), so a round never starts on the outline and swaps mid-move; or after `waitedMs` passes 8 seconds,
 * when a slow or failed download gives way to the outline. True straight away with Plain.
 * `states` (round 1674): for each file, the only states that will be shown, so only their sheets are downloaded.
 */
export function figuresReady(files: (Outlines | null | undefined)[], waitedMs: number, states?: readonly (readonly string[])[]): boolean {
  if (!fighterDetail() || waitedMs > 8000) return true;
  // Every file is asked for before any answer, so they download side by side.
  const ready = files.map((o, i) => {
    if (!o?.sprites || !o.base) return true;
    const which = states ? sheetsFor(o, states[i]) : [...o.sprites.sheets.keys()];
    preloadSprites(o, which);
    return sheetsIn(o, which);
  });
  return ready.every(Boolean);
}

/** The sheets (by number) that hold these states' painted frames, a partner's (Nana's) with them. */
export function sheetsFor(o: Outlines, states: readonly string[]): number[] {
  const which = new Set<number>();
  for (const state of states) for (const name of [state, `${state}#partner`]) for (const f of o.sprites?.frames[name] ?? []) if (f) which.add(f[0]);
  return [...which];
}

/** Keeps room for `pixels` of sheets unpacked at once (round 1140: the replay player's every sheet, so none is freed and
 *  unpacked again part way through; at most about 640 MB, which a doubles replay can come near). */
export function holdSheets(pixels: number) {
  sheets.holdAtLeast(Math.min(160 * 1024 * 1024, pixels) * 1.05);
}

/** Starts the sheets for states drawn facing left downloading (round 1667), with the rest of a file's. */
export function preloadMirrored(o: Outlines | null | undefined, states: readonly string[]) {
  const which = new Set<number>();
  for (const state of states) for (const f of o?.sprites?.frames[`${state}<`] ?? []) if (f) which.add(f[0]);
  preloadSprites(o, which);
}

/** Starts sheets `which` (by number) of a file's painted frames downloading (round 1042: the replay player asks for
 *  exactly the ones a replay uses). */
export function preloadSprites(o: Outlines | null | undefined, which: Iterable<number>) {
  if (!fighterDetail() || !o?.sprites || !o.base) return;
  for (const n of which) if (o.sprites.sheets[n]) sheets.load(o.base + o.sprites.sheets[n]);
}

/**
 * Draws a character on a frame, facing right with its feet at (0, 0) of the canvas's current transform (`scale`
 * pixels a stored point, as outlinePath). Round 1041 (Matthew: "they don't have to just be outlines"): as painted from
 * the game's own model, textures and lighting when the file has pictures and they've loaded, with a thin rim in
 * `color` (whose figure it is, or the trainers' timing hint); otherwise the outline filled with `color` and its
 * inner lines, as before (`fill`, round 1042: a different fill colour for the outline). A colour with an alpha below 1
 * fades the whole figure. False when there's nothing to draw.
 */
export function paintFigure(ctx: CanvasRenderingContext2D, o: Outlines | null | undefined, who: string, state: string, frame: number, scale: number, color: string, fill = color, tint: Tint | null = null, partnerTint: Tint | null = tint, light: Tint | null = null): boolean {
  const path = outlinePath(o, who, state, frame, scale);
  const list = fighterDetail() && o?.sprites ? o.sprites.frames[mirrorState(o, state, isMirrored(ctx))] : undefined;
  const at = list?.length ? list[Math.max(0, Math.min(list.length, Math.round(frame)) - 1)] : 0;
  const sheet = fighterDetail() && at && o?.sprites && o.base ? o.base + o.sprites.sheets[at[0]] : null; // the plain look: the outline
  const plain = sheet ? sheetImage(sheet) : null;
  // In another costume (round 1047, lib/costume.ts): the sheet recoloured once.
  const img = plain && o?.lut && o.lutKey ? recolour(plain, o.lut, `${o.lutKey}|${sheet}`) : plain;
  if (sheet && !img) missed(); // its sheet (or the costume's recolouring) is still on its way: the outline for now
  if (!path && !img) return false;
  const fade = /rgba\([^)]*,\s*([0-9.]+)\)/.exec(color);
  ctx.save();
  if (fade) ctx.globalAlpha *= Number(fade[1]);
  if (img && at && o?.sprites) {
    const [, x, y, w, h, left, top] = at;
    const k = (o.unit / o.sprites.cells) * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // A colour that says something (whose figure, a timing hint) as a rim; the plain near-white fill as a soft dark
    // edge instead, so the figure stands off the background without a white halo.
    const plain = /^(#fff|#ffffff|#e8ecff|rgba\(232,\s*236,\s*255)/i.test(color);
    const rim = plain ? "rgba(12, 10, 40, 0.7)" : fade ? color.replace(/,\s*[0-9.]+\)$/, ", 1)") : color;
    // Round 1130 (Matthew: "the character outlines and interactions should look cleaner"): the rim is the picture's own
    // shape, a little bigger, behind it, so it hugs the painted edge exactly at any size. The traced outline is
    // simplified on its own, so drawn over the picture it wandered on and off the body, most visibly zoomed in. A
    // faded figure keeps the traced line: copies of its rim would show through it.
    // Round 1505: a pair's partner (Ice Climbers' Nana, "<state>#partner" frames in the same sheets) behind, washed
    // with its own tint (lib/ultIntangible.ts partnerTint).
    const pList = o.sprites.frames[`${state}#partner`];
    const pat = pList?.length ? pList[Math.max(0, Math.min(pList.length, Math.round(frame)) - 1)] : 0;
    const pSheet = pat ? o.base + o.sprites.sheets[pat[0]] : null;
    const pPlain = pSheet ? sheetImage(pSheet) : null;
    const pImg = pPlain && o.lut && o.lutKey ? recolour(pPlain, o.lut, `${o.lutKey}|${pSheet}`) : pPlain;
    if (pat && pImg) {
      const [, px, py, pw, ph, pl, pt] = pat;
      if (!fade) rimFromPicture(ctx, pImg, px, py, pw, ph, pl * k, pt * k, pw * k, ph * k, rim, plain ? 1 : 1.3);
      if (partnerTint && partnerTint[3] > 0) drawTinted(ctx, pImg, px, py, pw, ph, pl * k, pt * k, pw * k, ph * k, partnerTint);
      else drawPart(ctx, pImg, px, py, pw, ph, pl * k, pt * k, pw * k, ph * k);
    }
    const rimmed = !fade && rimFromPicture(ctx, img, x, y, w, h, left * k, top * k, w * k, h * k, rim, plain ? 1 : 1.3);
    if ((tint && tint[3] > 0) || light) drawTinted(ctx, img, x, y, w, h, left * k, top * k, w * k, h * k, tint, light);
    else drawPart(ctx, img, x, y, w, h, left * k, top * k, w * k, h * k); // round 1069: from the strip that holds it
    if (!rimmed && path) strokeIn(ctx, path, plain ? 1 : 1.4, rim);
    drawTrail(ctx, o, state, frame, scale);
  } else if (path) {
    ctx.fillStyle = fill;
    ctx.fill(path, "evenodd");
    if (tint && tint[3] > 0) {
      ctx.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${tint[3] / 255})`;
      ctx.fill(path, "evenodd");
    }
    drawDetail(ctx, o, who, state, frame, scale);
  }
  ctx.restore();
  return true;
}

/** Whether what's drawn now comes out mirrored: how every game here turns a fighter to face left. */
function isMirrored(ctx: CanvasRenderingContext2D): boolean {
  const m = ctx.getTransform();
  return m.a * m.d - m.b * m.c < 0;
}

/** A colour laid over a figure as the game lays one over a fighter (round 1195, lib/replayColour.ts): red, green,
 *  blue, and how strongly (0-255) it replaces the figure's own colour. */
export type Tint = readonly [number, number, number, number];
let tintCanvas: HTMLCanvasElement | null = null;
/** drawPart with `light` added to the picture (round 1666) and its colour moved toward `tint`, each by its strength, keeping the picture's own see-through. */
function drawTinted(ctx: CanvasRenderingContext2D, img: Decoded | HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, tint: Tint | null, light: Tint | null = null) {
  const w = Math.max(1, Math.ceil(sw));
  const h = Math.max(1, Math.ceil(sh));
  tintCanvas ??= document.createElement("canvas");
  if (tintCanvas.width < w) tintCanvas.width = w;
  if (tintCanvas.height < h) tintCanvas.height = h;
  const t = tintCanvas.getContext("2d");
  if (!t) return void drawPart(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh);
  t.globalCompositeOperation = "source-over";
  t.clearRect(0, 0, w, h);
  drawPart(t, img, sx, sy, sw, sh, 0, 0, sw, sh);
  if (light) {
    t.globalCompositeOperation = "lighter";
    t.fillStyle = `rgba(${light[0]},${light[1]},${light[2]},${light[3] / 255})`;
    t.fillRect(0, 0, w, h);
    t.globalCompositeOperation = "destination-in"; // only on the figure
    drawPart(t, img, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  if (tint) {
    t.globalCompositeOperation = "source-atop";
    t.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${tint[3] / 255})`;
    t.fillRect(0, 0, w, h);
  }
  ctx.drawImage(tintCanvas, 0, 0, sw, sh, dx, dy, dw, dh);
}

const paths = new Map<string, Path2D>();
/** One frame of a state as a path at `scale` pixels a stored point (frame 1 = the state's first), or null. */
export function outlinePath(o: Outlines | null | undefined, who: string, state: string, frame: number, scale: number): Path2D | null {
  const frames = o?.states[state];
  if (!frames?.length) return null;
  const i = Math.max(0, Math.min(frames.length, Math.round(frame)) - 1);
  const key = `${who}|${state}|${i}|${scale}`;
  let path = paths.get(key);
  if (!path) {
    path = new Path2D();
    for (const d of frames[i]) {
      let x = 0;
      let y = 0;
      for (let k = 0; k < d.length; k += 2) {
        x = k ? x + d[k] : d[k];
        y = k ? y + d[k + 1] : d[k + 1];
        if (k) path.lineTo(x * scale, y * scale);
        else path.moveTo(x * scale, y * scale);
      }
      path.closePath();
    }
    paths.set(key, path);
  }
  return path;
}

const linePaths = new Map<string, Path2D>();
/**
 * One frame's inner lines as a path (round 1032): where one part of the body is in front of another (an arm across
 * the chest, the near leg over the far one), traced from the game's own model by tools/melee-disc/outlineLib.mjs.
 * Open runs, stored like the outline's loops. Null when the file has none (files made before round 1032).
 */
export function outlineLines(o: Outlines | null | undefined, who: string, state: string, frame: number, scale: number): Path2D | null {
  const frames = o?.lines?.[state];
  if (!frames?.length) return null;
  const i = Math.max(0, Math.min(frames.length, Math.round(frame)) - 1);
  const key = `${who}|${state}|${i}|${scale}`;
  let path = linePaths.get(key);
  if (!path) {
    path = new Path2D();
    for (const d of frames[i] ?? []) {
      let x = 0;
      let y = 0;
      for (let k = 0; k < d.length; k += 2) {
        x = k ? x + d[k] : d[k];
        y = k ? y + d[k + 1] : d[k + 1];
        if (k) path.lineTo(x * scale, y * scale);
        else path.moveTo(x * scale, y * scale);
      }
    }
    linePaths.set(key, path);
  }
  return path;
}

/**
 * The sword trail on a frame, drawn as the game draws it (round 1032; curved since round 1033, ftafterimage.c
 * ftCo_800C2600): a ribbon through the sword's last three recorded frames (once two are recorded), newest first. Each
 * recorded frame's place along the trail is how far its blade tip has travelled from the newest's, over the whole
 * way (1 at the newest, 0 at the oldest); from it the ribbon narrows from from-to to oldFrom-oldTo of the blade and
 * fades from solid to see-through. Between two recorded frames the game turns the blade from one direction to the
 * next in steps of 5 degrees (about the axis square to both), moving the joint evenly, so a fast swing curves. Blade
 * side `inner`, tip side `outer`. (The game measures the tips' travel in stage coordinates with a quirk that depends
 * on where the fighter stands; here it is the plain distance.)
 */
const STEP = 0.0872664600610733; // AFTERIMAGE_ANGLE_STEP: 5 degrees
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** `v` turned by `angle` about the unit axis `k` (Rodrigues). */
function turn(v: V3, k: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const kv = cross(k, v);
  const kd = dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
}

export function drawTrail(ctx: CanvasRenderingContext2D, o: Outlines | null | undefined, state: string, frame: number, scale: number) {
  const t = o?.trail;
  const all = o?.swords?.[state];
  if (!t || !all) return;
  const i = Math.max(0, Math.min(all.length, Math.round(frame)) - 1);
  // The recorded frames, newest first: [x, y, depth, dx, dy, ddepth] (files from round 1032 have [x, y, dx, dy]).
  const list: { at: V3; dir: V3 }[] = [];
  for (let k = 0; k < 3 && i - k >= 0; k++) {
    const e = all[i - k];
    if (!e) break;
    list.push(e.length >= 6 ? { at: [e[0], e[1], e[2]], dir: [e[3], e[4], e[5]] } : { at: [e[0], e[1], 0], dir: [e[2], e[3], 0] });
  }
  if (list.length < 2) return;
  const span = t.to - t.from;
  const oldIn = t.oldFrom * span + t.from;
  const oldOut = t.oldTo * span + t.from;
  // How far along the trail each recorded frame is, by its blade tip's travel.
  const tip = (e: (typeof list)[number]): V3 => [e.at[0] + e.dir[0] * t.to, e.at[1] + e.dir[1] * t.to, e.at[2] + e.dir[2] * t.to];
  const run = [0];
  for (let k = 1; k < list.length; k++) {
    const [a, b] = [tip(list[k - 1]), tip(list[k])];
    run.push(run[k - 1] + len([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
  }
  const total = run.at(-1)! < 1e-5 ? 1 : run.at(-1)!;
  const along = run.map((d) => 1 - d / total);
  const widths = (f: number) => ({ inS: f * (t.from - oldIn) + oldIn, outS: f * (t.to - oldOut) + oldOut, alpha: (f * (t.alpha[0] - t.alpha[1]) + t.alpha[1]) / 255 });
  // The ribbon's cross-sections, newest first: blade side, tip side, how solid.
  const strip: { a: [number, number]; b: [number, number]; alpha: number }[] = [];
  const add = (at: V3, dir: V3, w: ReturnType<typeof widths>) =>
    strip.push({ a: [(at[0] + dir[0] * w.inS) * scale, (at[1] + dir[1] * w.inS) * scale], b: [(at[0] + dir[0] * w.outS) * scale, (at[1] + dir[1] * w.outS) * scale], alpha: w.alpha });
  for (let k = 0; k < list.length; k++) {
    const cur = list[k];
    const w = widths(along[k]);
    add(cur.at, cur.dir, w);
    const next = list[k + 1];
    if (!next) break;
    const axis = cross(cur.dir, next.dir);
    const al = len(axis);
    if (al < 1e-9) continue;
    const k3: V3 = [axis[0] / al, axis[1] / al, axis[2] / al];
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(cur.dir, next.dir) / (len(cur.dir) * len(next.dir)))));
    const steps = Math.floor(angle / STEP);
    const w2 = widths(along[k + 1]);
    for (let j = 1; j <= steps; j++) {
      const f = j / (steps + 1);
      const at: V3 = [cur.at[0] + (next.at[0] - cur.at[0]) * f, cur.at[1] + (next.at[1] - cur.at[1]) * f, cur.at[2] + (next.at[2] - cur.at[2]) * f];
      add(at, turn(cur.dir, k3, angle * f), { inS: w.inS + (w2.inS - w.inS) * f, outS: w.outS + (w2.outS - w.outS) * f, alpha: w.alpha + (w2.alpha - w.alpha) * f });
    }
  }
  ctx.save();
  for (let k = 0; k + 1 < strip.length; k++) {
    const [p, q] = [strip[k], strip[k + 1]];
    const g = ctx.createLinearGradient((p.a[0] + q.a[0]) / 2, (p.a[1] + q.a[1]) / 2, (p.b[0] + q.b[0]) / 2, (p.b[1] + q.b[1]) / 2);
    g.addColorStop(0, `rgb(${t.inner.join(",")})`);
    g.addColorStop(1, `rgb(${t.outer.join(",")})`);
    ctx.globalAlpha = (p.alpha + q.alpha) / 2;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.a[0], p.a[1]);
    ctx.lineTo(p.b[0], p.b[1]);
    ctx.lineTo(q.b[0], q.b[1]);
    ctx.lineTo(q.a[0], q.a[1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * A figure's detail over its filled outline (round 1032): a dark edge round the figure and its inner lines (round
 * 1033: the edge too, and both a little bolder, so small figures and figures overlapping each other read apart), then
 * the sword trail if it has one.
 */
export function drawDetail(ctx: CanvasRenderingContext2D, o: Outlines | null | undefined, who: string, state: string, frame: number, scale: number) {
  const edge = outlinePath(o, who, state, frame, scale);
  if (edge) strokeIn(ctx, edge, 1.25);
  const lines = outlineLines(o, who, state, frame, scale);
  if (lines) strokeIn(ctx, lines, 1.6);
  drawTrail(ctx, o, state, frame, scale);
}

let scratch: HTMLCanvasElement | null = null;
/**
 * A rim `px` CSS pixels wide round part of a picture, drawn where the picture will then go (round 1130): the part's
 * shape filled with `color` on a scratch canvas, drawn eight times round a circle that wide. False when there's no
 * canvas to do it with (the caller strokes the traced outline instead).
 */
function rimFromPicture(ctx: CanvasRenderingContext2D, img: Decoded | HTMLCanvasElement, x: number, y: number, w: number, h: number, dx: number, dy: number, dw: number, dh: number, color: string, px: number): boolean {
  if (typeof document === "undefined" || w <= 0 || h <= 0) return false;
  scratch ??= document.createElement("canvas");
  if (scratch.width < w || scratch.height < h) {
    scratch.width = Math.max(scratch.width, w);
    scratch.height = Math.max(scratch.height, h);
  }
  const s = scratch.getContext("2d");
  if (!s) return false;
  s.globalCompositeOperation = "source-over";
  s.clearRect(0, 0, w, h);
  drawPart(s, img, x, y, w, h, 0, 0, w, h);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = color;
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = "source-over";
  // The rim's width in the canvas's current units (the figure is drawn scaled, and mirrored when facing left).
  const m = ctx.getTransform();
  const perCss = pixelsPerCss(ctx.canvas);
  const ux = (px * perCss) / (Math.hypot(m.a, m.b) || 1);
  const uy = (px * perCss) / (Math.hypot(m.c, m.d) || 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.drawImage(scratch, 0, 0, w, h, dx + Math.cos(a) * ux, dy + Math.sin(a) * uy, dw, dh);
  }
  return true;
}

/** Strokes a path `px` CSS pixels wide however the canvas is scaled and zoomed: the canvas's own pixels per CSS pixel, over how much the transform scales. */
function strokeIn(ctx: CanvasRenderingContext2D, path: Path2D, px: number, color = "rgba(12, 10, 40, 0.78)") {
  const m = ctx.getTransform();
  const perCss = pixelsPerCss(ctx.canvas);
  ctx.save();
  ctx.lineWidth = (px * perCss) / (Math.hypot(m.a, m.b) || 1);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = color;
  ctx.stroke(path);
  ctx.restore();
}

const perCssSeen = new WeakMap<HTMLCanvasElement, { width: number; at: number; ratio: number }>();
/**
 * A canvas's own pixels per CSS pixel, read from the page at most twice a second (round 1060): reading the canvas's size
 * on the page makes the browser lay the page out first if anything changed, and the games asked several times a frame.
 */
function pixelsPerCss(c: HTMLCanvasElement): number {
  const now = performance.now();
  const seen = perCssSeen.get(c);
  if (seen && seen.width === c.width && now - seen.at < 500) return seen.ratio;
  const ratio = c.clientWidth ? c.width / c.clientWidth : 1;
  perCssSeen.set(c, { width: c.width, at: now, ratio });
  return ratio;
}

let still: boolean | null = null;
/**
 * The frame to show of a looping state (round 1036, Matthew: "add idle animations"): standing ("Wait"), crouching,
 * holding a grab, falling, whose whole loops the game plays while a character does nothing else. `tick` is a count of
 * game frames (60 a second; the clock by default). Frame 1 for someone who asked their device for less motion.
 */
/** Whether this device asked for less motion (round 1349: the trainers' flashing and shaking hold still then). */
export function lessMotion(): boolean {
  if (still === null && typeof window !== "undefined") still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return !!still;
}

export function loopFrame(o: Outlines | null | undefined, state: string, tick?: number): number {
  if (still === null && typeof window !== "undefined") still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const n = o?.states[state]?.length ?? 1;
  if (still || n <= 1) return 1;
  const t = tick ?? Math.floor((performance.now() * 60) / 1000);
  return (((t % n) + n) % n) + 1;
}
