// Finding a character by typing (round 1625): part of a name, or what players call them ("puff", "dk").
import { CHARACTERS, type Character } from "./characters";
import type { GameKey } from "./games";
import { matchCharacter } from "./hashtags";

const compact = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

/** The game's characters that fit what was typed: names starting with it first, then names containing it. */
export function findCharacters(game: GameKey, typed: string): Character[] {
  const q = compact(typed);
  if (!q) return [];
  const nick = matchCharacter(game, q);
  const rank = (c: Character) => (c.key === nick ? 0 : compact(c.name).startsWith(q) ? 1 : compact(c.name).includes(q) ? 2 : 3);
  return CHARACTERS[game].map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 3).sort((a, b) => a.r - b.r).map((x) => x.c);
}
