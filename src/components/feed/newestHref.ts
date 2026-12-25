/**
 * The newest posts straight from the database, for a guest: their first page is a list kept for minutes, so reading it
 * again shows the same posts. `newest` is when the newest post they were told about was made. The page lists what's
 * older than `before`, so a slow clock mustn't leave that post out.
 */
export function newestHref(game: string | undefined, newest: string | null, now: number): string {
  const q = new URLSearchParams();
  if (game) q.set("game", game);
  q.set("before", new Date(Math.max(now, newest ? Date.parse(newest) + 1000 : 0)).toISOString());
  return `/?${q}`;
}
