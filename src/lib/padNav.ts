// Moving around a page with a controller's stick (round 1395): from the focused thing, which one is next in a direction.
// Pure (boxes in, a choice out) so it can be tested; components/pad/PadNav.tsx measures the page and moves the focus.

export type Box = { left: number; top: number; right: number; bottom: number };
export type Dir = "up" | "down" | "left" | "right";

const cx = (b: Box) => (b.left + b.right) / 2;
const cy = (b: Box) => (b.top + b.bottom) / 2;

/**
 * The best box in a direction, or -1: it must lie that way (its middle past the current one's). The score is how far
 * it is that way; a box that doesn't line up with the current one at all pays extra, three times how far off to the
 * side it is and a fixed amount more, so the button straight below wins over a nearer one off to the side (a page's
 * own buttons over the sidebar's). With `aligned`, only boxes that line up count.
 */
export function nextBox(from: Box, boxes: Box[], dir: Dir, aligned = false): number {
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((b, i) => {
    let along: number;
    let side: number;
    let overlap: number;
    if (dir === "down" || dir === "up") {
      along = dir === "down" ? b.top - from.bottom : from.top - b.bottom;
      if ((dir === "down" ? cy(b) <= cy(from) + 1 : cy(b) >= cy(from) - 1) || along < -Math.min(from.bottom - from.top, b.bottom - b.top) / 2) return;
      overlap = Math.max(0, Math.min(from.right, b.right) - Math.max(from.left, b.left));
      side = overlap > 0 ? 0 : Math.min(Math.abs(b.left - from.right), Math.abs(from.left - b.right));
    } else {
      along = dir === "right" ? b.left - from.right : from.left - b.right;
      if ((dir === "right" ? cx(b) <= cx(from) + 1 : cx(b) >= cx(from) - 1) || along < -Math.min(from.right - from.left, b.right - b.left) / 2) return;
      overlap = Math.max(0, Math.min(from.bottom, b.bottom) - Math.max(from.top, b.top));
      side = overlap > 0 ? 0 : Math.min(Math.abs(b.top - from.bottom), Math.abs(from.top - b.bottom));
    }
    if (aligned && overlap <= 0) return;
    const score = Math.max(0, along) + (overlap > 0 ? -Math.min(overlap, 40) / 4 : 60 + side * 3);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Where to start when nothing is focused: the first box that is on the screen, top left first. */
export function firstOnScreen(boxes: Box[], height: number): number {
  let best = -1;
  boxes.forEach((b, i) => {
    if (b.bottom <= 0 || b.top >= height) return;
    if (best < 0 || b.top < boxes[best].top - 4 || (Math.abs(b.top - boxes[best].top) <= 4 && b.left < boxes[best].left)) best = i;
  });
  return best;
}

/**
 * Held directions repeat: once at the push, again after `first` ms, then every `then` ms. Returns whether this frame
 * moves, and the time to keep for the next frame.
 */
export function repeatStep(held: Dir | null, was: Dir | null, since: number, last: number, at: number, first = 380, then = 110): { go: boolean; since: number; last: number } {
  if (!held) return { go: false, since: 0, last: 0 };
  if (held !== was) return { go: true, since: at, last: at };
  if (at - since >= first && at - last >= then) return { go: true, since, last: at };
  return { go: false, since, last };
}
