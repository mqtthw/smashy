// The Arcade cards' own small fighter files (round 1567). A card's moving picture (DI survival, Guess the kill, Tech
// chasing) plays a handful of a fighter's states, but used to download the trainer's whole file for each fighter
// (0.5-1.1 MB unpacked each). `<who>.cards.json`, next to the full file (so its painted sheets are found the same
// way), holds only the states the cards play. Each card lists what it plays (`CARD_STATES` in its file);
// tests/unit/cardFigures.test.ts makes the files from the full ones and fails when a full file or a card's list
// changes until they're made again: UPDATE_CARD_FIGURES=1 npx vitest run tests/unit/cardFigures.test.ts
// (then UPDATE_SHEET_HASHES=1 npx vitest run tests/unit/sheetHashes.test.ts for their fingerprints).

/** One fighter a card draws: whose file (`set`: the trainers' or Does it kill?'s), and the states it plays. */
export type CardFigure = { set: "trainers" | "kill"; who: string; states: string[] };

/** The name loadOutlines takes for a fighter's cards file. */
export const cardsFile = (who: string) => `${who}.cards`;

/** A full outlines file cut down to `states` (every frame of each; anything not listed per state is kept whole). */
export function cardSubset(full: Record<string, unknown>, states: string[]): Record<string, unknown> {
  const want = new Set(states.flatMap((s) => [s, `${s}#partner`, `${s}<`]));
  const only = (rec: unknown) => Object.fromEntries(Object.entries((rec ?? {}) as Record<string, unknown>).filter(([k]) => want.has(k)));
  const out: Record<string, unknown> = { ...full };
  for (const key of ["states", "lines", "swords"]) if (full[key]) out[key] = only(full[key]);
  const sprites = full.sprites as { frames?: unknown } | undefined;
  if (sprites) out.sprites = { ...sprites, frames: only(sprites.frames) };
  return out;
}
