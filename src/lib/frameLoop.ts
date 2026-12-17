// The moving pictures' clock (round 1060, Matthew: "make sure the games run as smooth as possible on mobile"): the
// Arcade's card pictures and Does it kill?'s scene play the game's frames, 60 a second. Each used to draw on every
// screen refresh, also while scrolled out of sight, and twice per game frame on a 120 Hz phone. This draws each game
// frame once, only while the picture is on screen; what shows on any refresh is the same as before.

/** The game frame (60 a second) `ms` after the start. */
export const frameAt = (ms: number) => Math.floor((ms * 60) / 1000);

/**
 * The game frame to DRAW `ms` after an animation started (round 1556, Matthew: "the animations are choppy"). An
 * animation that starts on a screen paint is drawn again exactly 1, 2, 3... refreshes later, give or take a fraction
 * of a millisecond, so on a 60 Hz phone the plain count sat right on the line between two frames: a paint that came a
 * hair early showed the last frame again and the next one skipped a frame (measured on real paint times: such a hitch
 * every few seconds). A quarter of a frame's nudge moves every paint clear of the line, on 60, 90, 120 and 144 Hz
 * screens alike. For pictures only: a press is still timed with the plain count.
 */
export const drawFrameAt = (ms: number) => Math.floor((ms * 60) / 1000 + 0.25);

/**
 * Calls `draw(frame)` with each new game frame since now (frame 0) while `el` is on screen. Returns how to stop.
 * Out of sight, the clock keeps running, so the picture is where it would have been when it comes back.
 */
export function playFrames(el: Element, draw: (frame: number) => void): () => void {
  const start = performance.now();
  let id = 0;
  let last = -1;
  let shown = true;
  let stopped = false;
  const tick = (now: number) => {
    const f = frameAt(now - start);
    if (f !== last) {
      last = f;
      draw(f);
    }
    id = requestAnimationFrame(tick);
  };
  const watch =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver((entries) => {
          const now = entries.at(-1)?.isIntersecting ?? true;
          if (now === shown || stopped) return;
          shown = now;
          cancelAnimationFrame(id);
          if (shown) id = requestAnimationFrame(tick);
        });
  watch?.observe(el);
  id = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(id);
    watch?.disconnect();
  };
}

/** Whether `el` is on screen, kept up to date (for a game loop that must keep counting while it isn't drawn). */
export function watchShown(el: Element): { shown: boolean; stop: () => void } {
  const state = { shown: true, stop: () => {} };
  if (typeof IntersectionObserver === "undefined") return state;
  const watch = new IntersectionObserver((entries) => {
    state.shown = entries.at(-1)?.isIntersecting ?? true;
  });
  watch.observe(el);
  state.stop = () => watch.disconnect();
  return state;
}
