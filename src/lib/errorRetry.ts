// What "Try again" on an error page should do (app/error.tsx, app/global-error.tsx, round 1625). Asking for the page
// again in place is quickest, but it can't fix two things: a tab left open over a release, whose old script files are
// gone, and a page that already failed the same way a moment ago. Those load the whole page fresh.

/** A second try this soon after the first is the same failure. */
const SAME_FAILURE_MS = 60_000;

/** Whether this error is a script file that didn't arrive. */
export function isMissingScript(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || /loading (css )?chunk|failed to load chunk|dynamically imported module|importing a module script/i.test(error.message);
}

export type LastTry = { path: string; at: number } | null;

export function needsFreshLoad(error: unknown, last: LastTry, path: string, now: number): boolean {
  return isMissingScript(error) || (last !== null && last.path === path && now - last.at < SAME_FAILURE_MS);
}

let last: LastTry = null; // kept here: the error page is thrown away and made again between tries

/** Try the page again: in place the first time, the whole page when that can't help or didn't. */
export function tryAgain(error: unknown, inPlace: () => void): void {
  const path = window.location.pathname + window.location.search;
  if (needsFreshLoad(error, last, path, Date.now())) return window.location.reload();
  last = { path, at: Date.now() };
  inPlace();
}
