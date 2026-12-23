// Searching and sorting the glossary's terms (round 1625). Spaces and dashes don't count, so "wave dash" and
// "l cancel" find Wavedash and L-cancel.
export type FindableTerm = { name: string; find: string };

const compact = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ\s\-–.’']/g, "");

/** 2: the term's name has it. 1: only its id or meaning does. 0: no match. */
export function termMatch(term: FindableTerm, typed: string): 0 | 1 | 2 {
  const q = compact(typed);
  if (!q) return 0;
  return compact(term.name).includes(q) ? 2 : compact(term.find).includes(q) ? 1 : 0;
}

/** Terms from A to Z, one group per first letter; everything that doesn't start with one is under "#", last. */
export function byLetter<T extends FindableTerm>(terms: readonly T[]): { letter: string; terms: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const term of [...terms].sort((a, b) => a.name.localeCompare(b.name))) {
    const first = term.name.normalize("NFKD")[0]?.toUpperCase() ?? "";
    const letter = /[A-Z]/.test(first) ? first : "#";
    groups.set(letter, [...(groups.get(letter) ?? []), term]);
  }
  return [...groups].map(([letter, list]) => ({ letter, terms: list })).sort((a, b) => Number(a.letter === "#") - Number(b.letter === "#") || a.letter.localeCompare(b.letter));
}
