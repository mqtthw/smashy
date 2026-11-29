// A character's tile from Melee's character select (round 1046), for the trainers' pickers: the tile's picture as a
// slice of tiles.png (cssTiles.data.ts), and for Sheik, who has no tile in the game (you pick Zelda and hold A), the
// tile's empty back with Sheik's own stock icon from the game's HUD pictures (meleeHud.ts, tools/melee-disc/build-hud.mjs)
// on it. CSS backgrounds, drawn over the site's stock icon: where the pictures aren't there (the public copy), the
// stock icon shows through.
import type { CSSProperties } from "react";
import { CSS_TILE, CSS_TILE_KEYS } from "./cssTiles.data";
import { stockCell } from "./meleeHud";

const CELLS = CSS_TILE_KEYS.length + 1; // the characters, then the empty back
const slice = (url: string, index: number, count: number, row = 0, rows = 1): CSSProperties => ({
  backgroundImage: `url(${url})`,
  backgroundSize: `${count * 100}% ${rows * 100}%`,
  backgroundPosition: `${count > 1 ? (index / (count - 1)) * 100 : 0}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`,
  backgroundRepeat: "no-repeat",
});

export type TileLook = { tile: CSSProperties; overlay: CSSProperties | null };

/** A Melee character's tile (by the site's character key), or null for a character with none. */
export function cssTile(key: string): TileLook | null {
  const i = (CSS_TILE_KEYS as readonly string[]).indexOf(key);
  if (i >= 0) return { tile: slice(CSS_TILE.url, i, CELLS), overlay: null };
  if (key === "sheik") {
    const [col, row] = stockCell(19, 7, 0);
    return { tile: slice(CSS_TILE.url, CELLS - 1, CELLS), overlay: slice("/outlines/melee/hud/stocks.png", col, 26, row, 6) };
  }
  return null;
}
