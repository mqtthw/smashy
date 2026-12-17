// The trainer cards' pictures (round 1106, Matthew: "Update the cards for the melee trainers when the visuals are
// done"): the cards drew the fighters as flat shapes in two colours, from before the trainers painted them from the
// game (round 1041) on the game's own stage pictures (round 1044). These are shared by the cards so they show what the
// trainers show.
import { useEffect, useRef, useState, type RefObject } from "react";
import { paintFigure, type Outlines } from "@/lib/outlines";

/** The attacker's and your rims, as the trainers colour them. */
export const RIM = { attacker: "#ff6b5e", you: "#ffd447" } as const;

/** A fighter painted from the game with their feet at (x, y), facing `dir`, `s` canvas units a game unit. */
export function paintAt(ctx: CanvasRenderingContext2D, o: Outlines, who: string, state: string, frame: number, x: number, y: number, dir: 1 | -1, s: number, rim: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  paintFigure(ctx, o, who, state, frame, s / o.unit, rim);
  ctx.restore();
}

/**
 * A card's picture is drawn at `ratio` canvas pixels a unit (2 on the cards; more for the link-preview pictures,
 * tools/arcade-cards). `still`: one frame, held, instead of the loop (the link-preview pictures; drawn again for a
 * few seconds as the fighters' and stage's pictures arrive).
 */
export type CardShot = { ratio?: number; still?: number };

/**
 * How wide to draw a card's picture, in its own units, for a canvas `height` units tall: as wide as the space it's
 * shown in (a stage picture has a sky, so a picture narrower than its card left bars of the card's colour beside it).
 * 200, the other pictures' width, until it's measured; never narrower. `ready`: the canvas is on the page.
 */
export function useCardWidth(canvas: RefObject<HTMLCanvasElement | null>, height: number, ready: boolean): number {
  const [width, setWidth] = useState(200);
  useEffect(() => {
    const box = canvas.current?.parentElement;
    if (!ready || !box) return;
    const fit = () => {
      const r = box.getBoundingClientRect();
      if (r.height > 0) setWidth(Math.max(200, Math.min(360, Math.ceil((height * r.width) / r.height))));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, [canvas, height, ready]);
  return width;
}

/** Draws frame `still` now and as pictures arrive, for a few seconds. Returns the stop. */
export function holdStill(draw: (t: number) => void, still: number): () => void {
  draw(still);
  let n = 0;
  const id = window.setInterval(() => {
    draw(still);
    if (++n > 40) window.clearInterval(id);
  }, 200);
  return () => window.clearInterval(id);
}

/**
 * Whether a card's moving picture should start downloading its fighters (round 1560): only once its card is close to the
 * screen, and after the page itself has finished loading. Each picture needs two outlines files (0.5-1 MB each, about
 * 130-300 KB as sent), and on a phone the Arcade's moving cards sit below the first screen, so a visit that never
 * scrolls to them no longer downloads ~740 KB for them; on a trainer's page the banner waits until the game's own files
 * are in. Render `<span ref={probe} hidden />` beside the plain picture: its parent (the card's picture box) is what's
 * watched. `now`: start straight away (the link-preview pictures, tools/arcade-cards).
 */
export function useNearScreen(now = false): [RefObject<HTMLSpanElement | null>, boolean] {
  const probe = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(now);
  useEffect(() => {
    if (near) return;
    const box = probe.current?.parentElement;
    let idle = 0;
    let stopped = false;
    const go = () => {
      if (stopped) return;
      // After the page's own load, when the browser has a quiet moment (Safari has no requestIdleCallback).
      const later = () => {
        if (stopped) return;
        if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => setNear(true), { timeout: 2000 });
        else idle = setTimeout(() => setNear(true), 300) as unknown as number;
      };
      if (document.readyState === "complete") later();
      else window.addEventListener("load", later, { once: true });
    };
    if (!box || typeof IntersectionObserver === "undefined") {
      go();
      return () => {
        stopped = true;
      };
    }
    const watch = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) {
        watch.disconnect();
        go();
      }
    }, { rootMargin: "150px 0px" });
    watch.observe(box);
    return () => {
      stopped = true;
      watch.disconnect();
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      clearTimeout(idle);
    };
  }, [near]);
  return [probe, near];
}
