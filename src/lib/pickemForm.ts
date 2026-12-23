// The pick'em form's own small rules (components/pickem/PickForm.tsx), apart so they can be tested.

export type Picks = { champion: string | null; top8: string[] };

/**
 * Saved picks as the form can show them: only players who can still be picked. start.gg can reseed an event after
 * someone picked; a player who dropped out of the top seeds had no row to untick, and blocked every later save.
 */
export function usablePicks(saved: Picks | null, pickable: Set<string>): Picks {
  const top8 = (saved?.top8 ?? []).filter((id) => pickable.has(id));
  return { top8, champion: saved?.champion && pickable.has(saved.champion) ? saved.champion : null };
}

/** The same champion and the same eight, in any order (saving puts the champion first). */
export function samePicks(a: Picks, b: Picks): boolean {
  return a.champion === b.champion && a.top8.length === b.top8.length && a.top8.every((id) => b.top8.includes(id));
}
