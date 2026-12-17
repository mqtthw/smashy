// MADE BY tools/melee-disc/build-shorthop.mjs from the game (NTSC 1.02): don't edit by hand.
/** squat: frames of jump squat; jump / hop: the speed up when leaving the ground; landing: frames of a plain landing. */
export type HopChar = { squat: number; jump: number; hop: number; gravity: number; fall: number; landing: number };
export const HOP_CHARS = {
  "fox": { squat: 3, jump: 3.68, hop: 2.1, gravity: 0.23, fall: 2.8, landing: 4 },
  "falco": { squat: 5, jump: 4.1, hop: 1.9, gravity: 0.17, fall: 3.1, landing: 4 },
  "marth": { squat: 4, jump: 2.4, hop: 1.5, gravity: 0.085, fall: 2.2, landing: 4 },
  "sheik": { squat: 3, jump: 2.8, hop: 2.14, gravity: 0.12, fall: 2.13, landing: 4 },
  "captain-falcon": { squat: 4, jump: 3.1, hop: 1.9, gravity: 0.13, fall: 2.9, landing: 4 },
  "peach": { squat: 5, jump: 2.2, hop: 1.6, gravity: 0.08, fall: 1.5, landing: 4 },
  "jigglypuff": { squat: 5, jump: 1.6, hop: 1.05, gravity: 0.064, fall: 1.3, landing: 4 },
  "pikachu": { squat: 3, jump: 2.6, hop: 1.7, gravity: 0.11, fall: 1.9, landing: 4 },
  "samus": { squat: 3, jump: 2.1, hop: 1.7, gravity: 0.066, fall: 1.4, landing: 4 },
  "ganondorf": { squat: 6, jump: 2.6, hop: 2, gravity: 0.13, fall: 2, landing: 5 },
  "luigi": { squat: 4, jump: 2.4, hop: 1.4, gravity: 0.069, fall: 1.6, landing: 4 },
  "dr-mario": { squat: 4, jump: 2.3, hop: 1.4, gravity: 0.095, fall: 1.7, landing: 4 },
} satisfies Record<string, HopChar>;
