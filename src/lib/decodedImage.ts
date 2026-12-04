// Pictures the games draw on every frame, unpacked before the first frame needs them (round 1060, Matthew: "make sure the
// games run as smooth as possible on mobile"). A character's painted frames are one sheet 2048 pixels wide and up to
// ~8,000 tall (about 65 MB once unpacked). Drawn straight from an <img>, the browser unpacks it on the spot the first
// time, in the middle of a frame: about a quarter of a second on a fast PC, longer on a phone, with the game standing
// still. createImageBitmap unpacks it off to the side while the page keeps running, and draws from it then cost a
// fraction of a millisecond. Browsers without it (or a picture it can't read) get an <img>, unpacked with decode()
// before it's handed over.
//
// Unpacked pictures stay in memory (an <img>'s copy the browser may drop and redo mid-game; these it can't), so a page
// that has used many keeps only so many: `forget` frees the ones not drawn for a while once the total is over the cap.

/**
 * A tall sheet cut into strips (round 1069). Even unpacked, the first draw from a picture copies all of it to the
 * graphics chip: for a whole 2048 x 8,000 sheet that measured 27-45 ms on the PC, a visible hitch the first time a
 * game showed a pose from a sheet it hadn't drawn from yet (DI: the opponent standing after their move). A strip is
 * 1024 pixels tall plus `OVERLAP` more, and its first draw measured 0.3 ms. Strips overlap by more than the tallest
 * painted frame (269 pixels), so every frame lies whole inside one strip: no seams. Only the characters' sheets are
 * cut (a frame at a time is drawn from them); a stage picture drawn whole from strips showed a faint line where they
 * met, and at ~2000 x 1360 it's small enough to go over in one piece.
 */
export type Tiled = { tiles: (ImageBitmap | HTMLCanvasElement)[]; step: number; width: number; height: number };
export type Decoded = ImageBitmap | HTMLImageElement | Tiled;
export const STRIP = 1024;
export const OVERLAP = 320;

/** The strips' tops and heights for a picture `height` tall (one strip for a picture that fits in one). */
export function strips(height: number): { y: number; h: number }[] {
  if (height <= STRIP + OVERLAP) return [{ y: 0, h: height }];
  const out: { y: number; h: number }[] = [];
  for (let y = 0; y < height; y += STRIP) {
    out.push({ y, h: Math.min(STRIP + OVERLAP, height - y) });
    if (y + STRIP + OVERLAP >= height) break;
  }
  return out;
}

/** Which strip holds rows sy to sy + sh (the last one that starts at or above sy). */
export function stripFor(sy: number, step: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(sy / step)));
}

/** Cuts a tall bitmap into strips (off to the side; the whole is freed after). A short one comes back as it is. */
export async function cutIntoStrips(bmp: ImageBitmap): Promise<ImageBitmap | Tiled> {
  const parts = strips(bmp.height);
  if (parts.length < 2) return bmp;
  try {
    const tiles = await Promise.all(parts.map((p) => createImageBitmap(bmp, 0, p.y, bmp.width, p.h)));
    const out = { tiles, step: STRIP, width: bmp.width, height: bmp.height };
    bmp.close();
    return out;
  } catch {
    return bmp;
  }
}

/** Unpacks the picture at `url` (`cut`: a tall sheet in strips, for pictures drawn a part at a time); null when it
 *  can't be loaded. */
export function decodeImage(url: string, cut = false): Promise<Decoded | null> {
  if (typeof createImageBitmap === "function" && typeof fetch === "function") {
    return fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => createImageBitmap(b))
      .then((bmp) => (cut ? cutIntoStrips(bmp) : bmp))
      .catch(() => viaImg(url));
  }
  return viaImg(url);
}

/** drawImage from part of an unpacked picture, from the strip that holds it when it's in strips. */
export function drawPart(ctx: CanvasRenderingContext2D, img: Decoded | HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) {
  if ("tiles" in img) {
    const k = stripFor(sy, img.step, img.tiles.length);
    ctx.drawImage(img.tiles[k], sx, sy - k * img.step, sw, sh, dx, dy, dw, dh);
  } else ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/** drawImage of a whole unpacked picture into dx, dy, dw, dh (strip by strip when it's in strips). */
export function drawWhole(ctx: CanvasRenderingContext2D, img: Decoded, dx: number, dy: number, dw: number, dh: number) {
  if (!("tiles" in img)) return void ctx.drawImage(img, dx, dy, dw, dh);
  const k = dh / img.height;
  img.tiles.forEach((t, i) => {
    const y = i * img.step;
    const h = Math.min(i + 1 < img.tiles.length ? img.step : t.height, img.height - y);
    ctx.drawImage(t, 0, 0, img.width, h, dx, dy + y * k, dw, h * k);
  });
}

/** How many pixels an unpacked picture holds in memory (strips count their overlap). */
export function pixelsOf(img: Decoded): number {
  if ("tiles" in img) return img.tiles.reduce((n, t) => n + t.width * t.height, 0);
  const { w, h } = sizeOf(img);
  return w * h;
}

/** Frees an unpacked picture's memory (bitmaps; an <img> is left to the browser). */
export function release(img: Decoded | null | undefined) {
  if (!img) return;
  if ("tiles" in img) img.tiles.forEach((t) => "close" in t && t.close());
  else if ("close" in img) img.close();
}

function viaImg(url: string): Promise<HTMLImageElement | null> {
  if (typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () =>
      img
        .decode()
        .catch(() => undefined)
        .then(() => resolve(img.naturalWidth ? img : null));
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Width and height of an unpacked picture or a canvas, in its own pixels. */
export function sizeOf(img: Decoded | HTMLCanvasElement): { w: number; h: number } {
  return "tiles" in img ? { w: img.width, h: img.height } : "naturalWidth" in img ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };
}

// ---------- Pictures the device has dropped (round 1144) ----------
// Matthew's iPhone showed DI Survival with no stage and no fighters, only the lines: the pictures were "there" but drew
// nothing. An iPhone under memory pressure (or after the page has been in the background) can throw away what unpacked
// pictures hold without telling the page, and these stores kept the emptied ones for good. So a picture is tried when
// it's unpacked, a tiny one of our own is tried every couple of seconds, and all are tried again when the page comes
// back into view: one that draws nothing is let go and unpacked again (or, straight after unpacking, handed over as an
// <img>, which the browser looks after itself).

/** Whether any of these RGBA pixels shows at all. */
export function anyInk(d: ArrayLike<number>): boolean {
  for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
  return false;
}

let probe: CanvasRenderingContext2D | null | undefined;
/** Whether drawing an unpacked picture gives nothing at all (its first strip, squeezed into 8 x 8). False where it can't be tried. */
export function drawsNothing(img: Decoded): boolean {
  if (typeof document === "undefined") return false;
  if (probe === undefined) {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    try {
      probe = c.getContext("2d", { willReadFrequently: true });
    } catch {
      probe = null;
    }
  }
  if (!probe) return false;
  try {
    probe.clearRect(0, 0, 8, 8);
    probe.drawImage("tiles" in img ? img.tiles[0] : img, 0, 0, 8, 8);
    return !anyInk(probe.getImageData(0, 0, 8, 8).data);
  } catch {
    return true; // a picture that can't be drawn from any more
  }
}

// One white pixel of our own, unpacked the same way: when it stops drawing, the device has dropped the lot.
let canary: ImageBitmap | null = null;
let canaryAsked = false;
function keepCanary() {
  if (canaryAsked || typeof createImageBitmap !== "function" || typeof ImageData === "undefined") return;
  canaryAsked = true;
  createImageBitmap(new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1)).then(
    (b) => {
      canary = b;
    },
    () => {},
  );
}
function canaryGone(): boolean {
  if (!canary || !drawsNothing(canary)) return false;
  canary = null;
  canaryAsked = false;
  keepCanary();
  return true;
}

/** Every store on the page: each tries its pictures again (`all`: lets every one go without trying). */
const stores = new Set<(all: boolean) => void>();
let watching = false;
function watchForLoss() {
  if (watching || typeof document === "undefined") return;
  watching = true;
  const back = () => {
    if (document.visibilityState !== "visible") return;
    const all = canaryGone();
    stores.forEach((f) => f(all));
  };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("pageshow", back);
}

/** Phones keep fewer unpacked pictures (round 1144): 64 million pixels is about 256 MB. */
function startingCap(): number {
  try {
    if (typeof navigator !== "undefined" && navigator.maxTouchPoints > 1 && window.matchMedia("(pointer: coarse)").matches) return 64e6;
  } catch {
    // no matchMedia: the usual cap
  }
  return 96e6;
}

/** How long a picture that couldn't be loaded is left before it's asked for again. */
const RETRY_MS = 5000;

type Entry = { img: Decoded | null; used: number; pixels: number; done?: number };

/**
 * Which held pictures to free (oldest use first) so that at most `cap` pixels stay held, never one drawn in the last
 * `keepMs` (a picture on screen is never freed and redone frame after frame).
 */
export function toForget(entries: [string, { used: number; pixels: number }][], now: number, cap: number, keepMs: number): string[] {
  let total = entries.reduce((n, [, e]) => n + e.pixels, 0);
  const out: string[] = [];
  for (const [url, e] of [...entries].sort((a, b) => a[1].used - b[1].used)) {
    if (total <= cap) break;
    if (now - e.used < keepMs) break;
    out.push(url);
    total -= e.pixels;
  }
  return out;
}

/**
 * A set of pictures by address, each unpacked the first time it's asked for. `get` gives it once it's ready (else null,
 * and the caller draws its stand-in this frame).
 */
export function imageStore({ cap: startCap = startingCap(), keepMs = 10_000, onReady, onLost, cut = false }: { cap?: number; keepMs?: number; onReady?: () => void; onLost?: () => void; cut?: boolean } = {}) {
  const held = new Map<string, Entry>();
  let cap = startCap;
  let checked = 0;
  const fails = new Map<string, number>(); // how many times each picture has failed to load
  const forget = (now: number) => {
    const list = [...held].filter(([, e]) => e.img).map(([url, e]) => [url, e] as [string, Entry]);
    for (const url of toForget(list, now, cap, keepMs)) {
      release(held.get(url)?.img);
      held.delete(url);
    }
  };
  // Lets go of the pictures the device has dropped (`all`: every one), so the next ask unpacks them again (round 1144).
  const recheck = (all: boolean) => {
    let lost = false;
    for (const [url, e] of held) {
      if (!e.img || "naturalWidth" in e.img || !(all || drawsNothing(e.img))) continue;
      release(e.img);
      held.delete(url);
      lost = true;
    }
    if (!lost) return;
    onLost?.();
    onReady?.(); // draw again: that asks for them
  };
  if (typeof window !== "undefined") {
    stores.add(recheck);
    watchForLoss();
  }
  return {
    /** Holds at least `pixels` (round 1140: a replay keeps every sheet it shows, so none is dropped mid-replay). */
    holdAtLeast(pixels: number) {
      cap = Math.max(startCap, pixels);
    },
    /** Starts unpacking `url` if it isn't already. */
    load(url: string) {
      if (held.has(url) || typeof window === "undefined") return;
      const entry: Entry = { img: null, used: performance.now(), pixels: 0 };
      held.set(url, entry);
      keepCanary();
      decodeImage(url, cut)
        // Unpacked but empty (round 1144: a phone short of memory): as an <img> instead, which the browser keeps itself.
        .then((img) => {
          if (!img || "naturalWidth" in img || !drawsNothing(img)) return img;
          release(img);
          return viaImg(url);
        })
        .then((img) => {
          if (held.get(url) !== entry) {
            release(img);
            return;
          }
          entry.img = img;
          entry.done = performance.now();
          if (img) {
            fails.delete(url);
            entry.pixels = pixelsOf(img);
            setTimeout(() => forget(performance.now()), 0);
          } else fails.set(url, (fails.get(url) ?? 0) + 1);
          onReady?.();
        });
    },
    /** The picture at `url` once unpacked (starting it if needed), else null. */
    get(url: string): Decoded | null {
      const entry = held.get(url);
      if (!entry) {
        this.load(url);
        return null;
      }
      const now = performance.now();
      entry.used = now;
      // It couldn't be loaded (a download that failed): asked for again after a while, three times at most (a picture
      // that isn't there, as in the public copy, isn't asked for for ever).
      if (!entry.img && entry.done && (fails.get(url) ?? 0) <= 3 && now - entry.done > RETRY_MS) {
        held.delete(url);
        this.load(url);
        return null;
      }
      // Now and then, and after the frame being drawn (round 1087): freeing sheets measured ~4 ms inside a DI frame.
      if (now - checked > 2000) {
        checked = now;
        setTimeout(() => {
          forget(performance.now());
          if (canaryGone()) stores.forEach((f) => f(true)); // the device dropped every picture (round 1144)
        }, 0);
      }
      return entry.img;
    },
  };
}
