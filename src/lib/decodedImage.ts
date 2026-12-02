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

type Entry = { img: Decoded | null; used: number; pixels: number };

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
export function imageStore({ cap = 96e6, keepMs = 10_000, onReady, cut = false }: { cap?: number; keepMs?: number; onReady?: () => void; cut?: boolean } = {}) {
  const held = new Map<string, Entry>();
  let checked = 0;
  const forget = (now: number) => {
    const list = [...held].filter(([, e]) => e.img).map(([url, e]) => [url, e] as [string, Entry]);
    for (const url of toForget(list, now, cap, keepMs)) {
      release(held.get(url)?.img);
      held.delete(url);
    }
  };
  return {
    /** Starts unpacking `url` if it isn't already. */
    load(url: string) {
      if (held.has(url) || typeof window === "undefined") return;
      const entry: Entry = { img: null, used: performance.now(), pixels: 0 };
      held.set(url, entry);
      decodeImage(url, cut).then((img) => {
        if (held.get(url) !== entry) {
          release(img);
          return;
        }
        entry.img = img;
        if (img) {
          entry.pixels = pixelsOf(img);
          setTimeout(() => forget(performance.now()), 0);
        }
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
      // Now and then, and after the frame being drawn (round 1087): freeing sheets measured ~4 ms inside a DI frame.
      if (now - checked > 2000) {
        checked = now;
        setTimeout(() => forget(performance.now()), 0);
      }
      return entry.img;
    },
  };
}
