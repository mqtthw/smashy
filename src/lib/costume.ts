// Costume colours (round 1047, Matthew OK'd "costume colours from the replay" from his disc): the replay player paints
// each character in the costume their player picked. The painted pictures are each character's first costume; a
// costume is drawn by recolouring them once, with a table made from the game's own costume textures
// (tools/melee-disc/build-costumes.mjs: public/outlines/melee/replay/costumes.json, kept out of the public copy). The
// table says, for colours of the first costume grouped by hue, saturation and brightness, the hue and saturation each
// group becomes and how much brighter or darker; here that becomes a lookup for every colour (5 bits a channel).
import { missed } from "./drawMisses";
import type { Outlines } from "./outlines";
import { sizeOf, type Decoded } from "./decodedImage";

type CostumeData = { bins: [number, number, number]; costumes: Record<string, (number[] | null)[]> };
let data: Promise<CostumeData | null> | null = null;
let ready: CostumeData | null = null;
const listeners = new Set<() => void>();

/** Starts loading the tables (once); `onCostumes` hears when they're in. */
export function loadCostumes(): void {
  if (data || typeof fetch === "undefined") return;
  data = fetch("/outlines/melee/replay/costumes.json")
    .then((r) => (r.ok ? (r.json() as Promise<CostumeData>) : null))
    .catch(() => null);
  data.then((d) => {
    ready = d;
    if (d) listeners.forEach((f) => f());
  });
}
export function onCostumes(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
  return [r * 255, g * 255, b * 255];
}
function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, mx ? d / mx : 0, mx / 255];
}

/** The lookup for a table: for each colour at 5 bits a channel (r << 10 | g << 5 | b), the new colour as 3 bytes. */
export function lookupFor(table: number[], [HB, SB, VB]: [number, number, number]): Uint8Array {
  const bins = new Map<number, [number, number, number]>();
  for (let i = 0; i + 3 < table.length; i += 4) bins.set(table[i], [table[i + 1] / 255, table[i + 2] / 255, table[i + 3] / 64]);
  const lut = new Uint8Array(32768 * 3);
  for (let c = 0; c < 32768; c++) {
    const r = ((c >> 10) & 31) * 8.226;
    const g = ((c >> 5) & 31) * 8.226;
    const b = (c & 31) * 8.226;
    const [h, s, v] = rgbToHsv(r, g, b);
    const k = Math.min(HB - 1, Math.floor(h * HB)) * SB * VB + Math.min(SB - 1, Math.floor(s * SB)) * VB + Math.min(VB - 1, Math.floor(v * VB));
    const to = v >= 0.04 ? bins.get(k) : undefined;
    const [nr, ng, nb] = to ? hsvToRgb(to[0], to[1], Math.min(1, v * to[2])) : [r, g, b];
    lut[c * 3] = nr;
    lut[c * 3 + 1] = ng;
    lut[c * 3 + 2] = nb;
  }
  return lut;
}

const luts = new Map<string, Uint8Array | null>();
const dressed = new Map<string, Outlines>();
/**
 * Character `who`'s pictures (the replay player's figures) in costume `costume`: the same pictures with a lookup to
 * recolour them, or as they are for the first costume, or while the tables are loading (and in the public copy).
 */
export function inCostume<T extends Outlines>(figures: T, who: string, costume: number): T {
  if (costume <= 0 && who !== "nana") return figures;
  if (!ready) {
    if (data) missed(); // the costume colours are on their way: the first costume's for now
    return figures;
  }
  const table = ready.costumes[who]?.[Math.max(0, costume)];
  if (!table) return figures;
  const key = `${who}:${costume}`;
  if (!luts.has(key)) luts.set(key, lookupFor(table, ready.bins));
  const lut = luts.get(key)!;
  let out = dressed.get(key);
  if (!out || out.states !== figures.states) {
    out = { ...figures, lut, lutKey: key };
    dressed.set(key, out);
  }
  return out as T;
}

/** Recolours RGBA pixels in place with `lut` (5 bits a channel); see-through pixels are left alone. Self-contained:
 *  it also runs in the recolouring worker, from its source. */
export function recolourPixels(d: Uint8ClampedArray, lut: Uint8Array): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const k = (((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)) * 3;
    d[i] = lut[k];
    d[i + 1] = lut[k + 1];
    d[i + 2] = lut[k + 2];
  }
}

/** Tells the players to draw again: a recoloured sheet or a painted sheet is ready (round 1063). */
export function pictureReady(): void {
  listeners.forEach((f) => f());
}

// Round 1063 (Matthew: "make sure the games run as smooth as possible on mobile"): a sheet is ~16 million pixels, and
// recolouring one stood the replay still for a moment on a phone the first time a character in another costume showed.
// It's done in a worker now, off to the side; until it's back, the figure shows as its outline (as before its sheet
// has loaded). Browsers without OffscreenCanvas in workers do it in one go, as before.
const recoloured = new Map<string, Decoded | HTMLCanvasElement | "pending" | "failed">();
let worker: Worker | null | undefined;
const waiting = new Map<number, { key: string; like: Decoded }>();
let nextId = 0;

/** Forgets every recoloured sheet (round 1144: the device dropped the pictures they were made from, and may have
 *  dropped these too), so each is made again from its sheet the next time it's drawn. */
export function forgetRecoloured(): void {
  for (const [key, v] of recoloured) if (v !== "pending") recoloured.delete(key);
}

/** The recoloured parts back in the shape of the picture they came from (strips stay strips, round 1069). */
function reshape(like: Decoded, parts: (ImageBitmap | HTMLCanvasElement)[]): Decoded | HTMLCanvasElement {
  return "tiles" in like ? { tiles: parts, step: like.step, width: like.width, height: like.height } : parts[0];
}

function recolourWorker(): Worker | null {
  if (worker !== undefined) return worker;
  worker = null;
  try {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") return null;
    const code = `const recolourPixels = ${recolourPixels.toString()};
onmessage = (e) => {
  const { id, bmps, lut } = e.data;
  try {
    const outs = bmps.map((bmp) => {
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      bmp.close();
      const px = g.getImageData(0, 0, c.width, c.height);
      recolourPixels(px.data, lut);
      g.putImageData(px, 0, 0);
      return c.transferToImageBitmap();
    });
    postMessage({ id, outs }, outs);
  } catch {
    postMessage({ id, outs: null });
  }
};`;
    const w = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
    w.onmessage = (e: MessageEvent<{ id: number; outs: ImageBitmap[] | null }>) => {
      const job = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (!job) return;
      recoloured.set(job.key, e.data.outs ? reshape(job.like, e.data.outs) : "failed");
      pictureReady();
    };
    worker = w;
  } catch {
    worker = null;
  }
  return worker;
}

/** A picture recoloured with `lut` (once; kept by `key`), or null while it's being made. */
export function recolour(img: Decoded, lut: Uint8Array, key: string): Decoded | HTMLCanvasElement | null {
  const hit = recoloured.get(key);
  if (hit === "pending") return null;
  if (hit && hit !== "failed") return hit;
  if (typeof document === "undefined") return null;
  const parts = "tiles" in img ? img.tiles : [img];
  const w = hit === "failed" ? null : recolourWorker();
  if (w) {
    recoloured.set(key, "pending");
    const id = nextId++;
    waiting.set(id, { key, like: img });
    Promise.all(parts.map((p) => createImageBitmap(p)))
      .then((bmps) => w.postMessage({ id, bmps, lut }, bmps))
      .catch(() => {
        waiting.delete(id);
        recoloured.set(key, "failed");
        pictureReady();
      });
    return null;
  }
  const out: HTMLCanvasElement[] = [];
  for (const p of parts) {
    const c = document.createElement("canvas");
    const { w: width, h } = sizeOf(p);
    c.width = width;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(p, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height);
    recolourPixels(px.data, lut);
    g.putImageData(px, 0, 0);
    out.push(c);
  }
  const c = reshape(img, out);
  recoloured.set(key, c);
  return c;
}
