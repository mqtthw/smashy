/** The new thread form with these choices already made (the ones left empty are left out). */
export function newThreadPath(choices: { game?: string; character?: string; vs?: string; flair?: string }): string {
  const q = new URLSearchParams();
  for (const key of ["game", "character", "vs", "flair"] as const) if (choices[key]) q.set(key, choices[key]);
  return q.size ? `/discuss/new?${q}` : "/discuss/new";
}
