// The address of a search (round 1625): one place, so the search box, its tabs and links keep the same words.

/** "/search?q=zain&tab=players". `tab` is left out for Top, `scope` ("melee/marth") searches one character's library. */
export function searchHref({ q, tab, scope }: { q: string; tab?: string; scope?: string }): string {
  const p = new URLSearchParams({ q: q.trim() });
  if (tab && tab !== "top") p.set("tab", tab);
  if (scope) p.set("in", scope);
  return `/search?${p}`;
}
