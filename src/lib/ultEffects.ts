// Ultimate's own particle effects, played frame by frame (round 1416, Matthew: the parry trainer "should include
// accurate shield bubble and hit effects"). tools/ultimate-files/sparks.py plays an effect set from the game's
// ef_common.eff (the parry's P_CmnJustShield, a hit's P_CmnHitNormalM) into a strip of frames, each two pictures
// stacked: what's drawn over, and the light the game adds (drawn with "lighter"). Kept in public/outlines/ultimate/fx.
import { gameFile } from "./gameFiles";

export type Fx = { frames: number; px: number; half: number; img: HTMLImageElement };

const cache = new Map<string, Promise<Fx | null>>();

/** An effect's frames, or null when they can't be had (a copy made without the game's files). */
export function loadFx(name: string): Promise<Fx | null> {
  let p = cache.get(name);
  if (!p) {
    p = (async () => {
      try {
        const r = await fetch(gameFile(`ultimate/fx/${name}.json`));
        if (!r.ok) return null;
        const m = (await r.json()) as { frames: number; px: number; half: number; sprites: { sheets: string[] } };
        const img = new Image();
        img.src = `/outlines/ultimate/fx/${m.sprites.sheets[0]}`;
        await img.decode();
        return { frames: m.frames, px: m.px, half: m.half, img };
      } catch {
        return null;
      }
    })();
    cache.set(name, p);
  }
  return p;
}

/** Frame `frame` (0: the first) of `fx`, centered on (x, y), at `k` pixels a game unit; nothing past its last frame. */
export function drawFx(ctx: CanvasRenderingContext2D, fx: Fx | null, frame: number, x: number, y: number, k: number) {
  if (!fx || frame < 0 || frame >= fx.frames) return;
  const size = 2 * fx.half;
  const s = k / fx.px;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.drawImage(fx.img, frame * size, 0, size, size, -fx.half, -fx.half, size, size);
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(fx.img, frame * size, size, size, size, -fx.half, -fx.half, size, size);
  ctx.restore();
}

/** A move's own effects (round 1423, tools/ultimate-files/movefx.py): cells of the same size around the fighter's
 * feet, packed in rows (normal over added light); `at` gives each frame of the move (from 1) its cell, -1 for none. */
export type MoveFx = { px: number; w: number; h: number; x: number; y: number; cols: number; at: number[]; img: HTMLImageElement };

const moveCache = new Map<string, Promise<MoveFx | null>>();

/** `who`'s `move` effects ("pikachu", "fsmash"), or null when there are none or they can't be had. */
export function loadMoveFx(who: string, move: string): Promise<MoveFx | null> {
  const name = `${who}.${move}`;
  let p = moveCache.get(name);
  if (!p) {
    p = (async () => {
      try {
        const r = await fetch(gameFile(`ultimate/fx/moves/${name}.json`));
        if (!r.ok) return null;
        const m = (await r.json()) as Omit<MoveFx, "img"> & { sprites: { sheets: string[] } };
        const img = new Image();
        img.src = `/outlines/ultimate/fx/moves/${m.sprites.sheets[0]}`;
        await img.decode();
        return { px: m.px, w: m.w, h: m.h, x: m.x, y: m.y, cols: m.cols, at: m.at, img };
      } catch {
        return null;
      }
    })();
    moveCache.set(name, p);
  }
  return p;
}

/** The move's effects on its frame `frame` (1: the first), for a fighter facing right with its feet at (x, y). */
export function drawMoveFx(ctx: CanvasRenderingContext2D, fx: MoveFx | null, frame: number, x: number, y: number, k: number) {
  const cell = fx?.at[frame - 1] ?? -1;
  if (!fx || cell < 0) return;
  const sx = (cell % fx.cols) * fx.w;
  const sy = Math.floor(cell / fx.cols) * 2 * fx.h;
  const s = k / fx.px;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.drawImage(fx.img, sx, sy, fx.w, fx.h, -fx.x, -fx.y, fx.w, fx.h);
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(fx.img, sx, sy + fx.h, fx.w, fx.h, -fx.x, -fx.y, fx.w, fx.h);
  ctx.restore();
}
