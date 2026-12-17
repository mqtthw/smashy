// MADE BY tools/melee-disc/build-lcancel.mjs from the game (NTSC 1.02): don't edit by hand.
/** A trigger press counts when it came fewer than this many frames before landing; the landing lag is then divided by `LCANCEL_DIVIDE`. */
export const LCANCEL_WINDOW = 7;
export const LCANCEL_DIVIDE = 2;
export type Aerial = "nair" | "fair" | "bair" | "uair" | "dair";
export type LcancelChar = { gravity: number; fall: number; fastFall: number; lag: Record<Aerial, number> };
export const LCANCEL_CHARS = {
  "fox": { gravity: 0.23, fall: 2.8, fastFall: 3.4, lag: { nair: 15, fair: 22, bair: 20, uair: 18, dair: 18 } },
  "falco": { gravity: 0.17, fall: 3.1, fastFall: 3.5, lag: { nair: 15, fair: 22, bair: 20, uair: 18, dair: 18 } },
  "marth": { gravity: 0.085, fall: 2.2, fastFall: 2.5, lag: { nair: 15, fair: 15, bair: 24, uair: 15, dair: 32 } },
  "sheik": { gravity: 0.12, fall: 2.13, fastFall: 3, lag: { nair: 16, fair: 16, bair: 16, uair: 24, dair: 20 } },
  "captain-falcon": { gravity: 0.13, fall: 2.9, fastFall: 3.5, lag: { nair: 15, fair: 19, bair: 18, uair: 15, dair: 24 } },
  "peach": { gravity: 0.08, fall: 1.5, fastFall: 2, lag: { nair: 17, fair: 25, bair: 15, uair: 15, dair: 15 } },
  "jigglypuff": { gravity: 0.064, fall: 1.3, fastFall: 1.6, lag: { nair: 20, fair: 20, bair: 20, uair: 20, dair: 30 } },
  "pikachu": { gravity: 0.11, fall: 1.9, fastFall: 2.7, lag: { nair: 15, fair: 20, bair: 30, uair: 26, dair: 40 } },
  "samus": { gravity: 0.066, fall: 1.4, fastFall: 2.3, lag: { nair: 15, fair: 15, bair: 15, uair: 15, dair: 15 } },
  "ganondorf": { gravity: 0.13, fall: 2, fastFall: 2.6, lag: { nair: 25, fair: 25, bair: 25, uair: 25, dair: 35 } },
  "luigi": { gravity: 0.069, fall: 1.6, fastFall: 2, lag: { nair: 15, fair: 25, bair: 15, uair: 15, dair: 18 } },
  "dr-mario": { gravity: 0.095, fall: 1.7, fastFall: 2.3, lag: { nair: 18, fair: 25, bair: 18, uair: 18, dair: 24 } },
} satisfies Record<string, LcancelChar>;
