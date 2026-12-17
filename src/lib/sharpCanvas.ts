// Sharp game pictures (round 1557, Matthew: the trainers looked "ugly" on a phone). The trainers drew on a canvas of
// a fixed size (480 or 640 across) that the page then stretched to the screen: on a phone, whose screen has 3 real
// pixels to each page pixel, a 640-wide picture was spread over about 1,100, so every edge was soft. Now the canvas
// has as many pixels as the screen shows it with, and the game draws in the same units as before, scaled up.

/** Never more than this many times the picture's own size, or this many pixels in all (a phone's memory and speed). */
const MAX_SCALE = 3;
const MAX_PIXELS = 2_000_000;

/**
 * How many canvas pixels to give each of the picture's own units: a canvas `w` x `h` units shown `cssWidth` page
 * pixels wide on a screen with `dpr` real pixels a page pixel. Never under 1 (the picture as it was), in quarter
 * steps so a page that moves by a pixel doesn't remake the canvas.
 */
export function sharpScale(cssWidth: number, dpr: number, w: number, h: number): number {
  if (!(cssWidth > 0) || !(dpr > 0)) return 1;
  const wanted = Math.ceil(((cssWidth * dpr) / w) * 4) / 4;
  const most = Math.max(1, Math.floor(Math.sqrt(MAX_PIXELS / (w * h)) * 4) / 4);
  return Math.max(1, Math.min(MAX_SCALE, most, wanted));
}

const seen = new WeakMap<HTMLCanvasElement, { at: number; scale: number }>();

/**
 * Call at the start of a draw, in place of resetting the transform: sizes the canvas for the screen (looking at the
 * page at most twice a second, since reading a size makes the browser lay the page out) and sets the transform so
 * drawing in the picture's own `w` x `h` units fills it. Returns the scale, for a draw that sets its own transform.
 */
export function sharpen(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const c = ctx.canvas;
  const now = performance.now();
  let was = seen.get(c);
  if (!was || now - was.at > 500) {
    was = { at: now, scale: sharpScale(c.clientWidth, window.devicePixelRatio || 1, w, h) };
    seen.set(c, was);
  }
  const s = was.scale;
  const [cw, ch] = [Math.round(w * s), Math.round(h * s)];
  if (c.width !== cw || c.height !== ch) {
    c.width = cw; // (this clears the canvas; the draw that follows repaints it)
    c.height = ch;
  }
  ctx.setTransform(s, 0, 0, s, 0, 0);
  return s;
}
