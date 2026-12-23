// Finding a name in a list that's already on the page (round 1625): case, accents, full-width letters and spaces don't matter.
const plain = (s: string) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "");

/** Whether what was typed is somewhere in the name. Nothing typed matches everyone. */
export const nameMatches = (name: string, typed: string): boolean => plain(name).includes(plain(typed));
