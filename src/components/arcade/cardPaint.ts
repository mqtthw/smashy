// The trainer cards' pictures (round 1106, Matthew: "Update the cards for the melee trainers when the visuals are
// done"): the cards drew the fighters as flat shapes in two colours, from before the trainers painted them from the
// game (round 1041) on the game's own stage pictures (round 1044). These are shared by the cards so they show what the
// trainers show.
import { useEffect, useState, type RefObject } from "react";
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
