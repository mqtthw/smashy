// Addresses of the games' data files with a fingerprint of each file (round 1146, Matthew: "optimize performance and
// speed"). Kept by browsers for good (next.config.ts), so a return visit reads them from the phone instead of first
// asking the server about each one; a rebuilt file gets a new fingerprint, so a new address. The table is
// gameFiles.data.ts, kept right by tests/unit/sheetHashes.test.ts.
import { GAME_FILE_HASH } from "./gameFiles.data";

/**
 * The address of `path` under /outlines/melee/ (with its fingerprint when the table has one). A path starting
 * "pplus/" is Project+'s (round 1194), under /outlines/pplus/; one starting "ultimate/" is Ultimate's (round 1381).
 */
export function gameFile(path: string): string {
  const h = GAME_FILE_HASH[path];
  return `/outlines/${/^(pplus|ultimate)\//.test(path) ? "" : "melee/"}${path}${h ? `?h=${h}` : ""}`;
}

/** Whether `path` is one of the games' files (always yes when the table is empty, as in a copy made without them). */
export function hasGameFile(path: string): boolean {
  return Object.keys(GAME_FILE_HASH).length === 0 || path in GAME_FILE_HASH;
}
