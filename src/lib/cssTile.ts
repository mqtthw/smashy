// A character's tile from Melee's character select (round 1046), for the trainers' pickers: the tile's picture as a
// slice of tiles.png (cssTiles.data.ts). Sheik has no tile in the game (you pick Zelda and hold A), so since round 1132
// her tile is her own model from the disc painted face on (tools/melee-disc/build-sheik-tile.mjs), the sheet's last cell
// (after the empty back). CSS backgrounds, drawn over the site's stock icon: where the pictures aren't there (the public copy), the
// stock icon shows through.
import type { CSSProperties } from "react";
import { CSS_TILE_KEYS } from "./cssTiles.data";
import { gameFile } from "./gameFiles";

// The tiles picture, by its fingerprinted address (round 1146, lib/gameFiles.ts).
const TILES = gameFile("css/tiles.png");

const CELLS = CSS_TILE_KEYS.length + 2; // the characters, the empty back, then Sheik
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
  if (i >= 0) return { tile: slice(TILES, i, CELLS), overlay: null };
  if (key === "sheik") return { tile: slice(TILES, CELLS - 1, CELLS), overlay: null };
  return null;
}
