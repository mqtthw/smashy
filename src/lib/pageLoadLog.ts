// Whether a page that caught a failed start.gg/parry.gg read should still log it (round 1545), and how loudly
// background refreshes log a failure (round 1548), and which caught database failures are only timeouts (round 1551).

/** start.gg's own "busy" answer (src/lib/startgg.ts): expected on busy weekends, and pages show a message for it. */
const BUSY = "start.gg is busy right now";
/** What an error thrown inside a kept answer ("use cache") becomes by the time it reaches the page, in production.
 *  Next.js has already logged the real one, with its message, where it was thrown. */
const HIDDEN = "An error occurred in the Server Components render";

/**
 * start.gg's "busy" answer (Smashy's own limiter, or start.gg's "Rate limit exceeded"), also when a kept answer passed
 * it on under its own name ("start.gg event unreadable: start.gg is busy right now…", round 1687): since round 1642 a
 * busy bracket page logged it as an error again.
 */
export function isStartggBusy(e: unknown): boolean {
  const message = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return message.startsWith(BUSY) || message.includes(`: ${BUSY}`);
}

/**
 * Where a caught failure is logged: start.gg being busy is expected and handled (the old copy stays), so it goes
 * in as a warning and stays out of Vercel's error list; everything else is an error, as before.
 */
export function logFailure(e: unknown): (...args: unknown[]) => void {
  return isStartggBusy(e) ? console.warn : console.error;
}

/**
 * False when logging again would only repeat what's already in the log (or isn't a real failure): start.gg being
 * busy, an error whose real message Next.js logged where it happened, or Next.js stopping a background page build.
 */
export function shouldLogLoadFailure(e: unknown): boolean {
  if ((e as { digest?: unknown } | null)?.digest === "HANGING_PROMISE_REJECTION") return false;
  const message = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return !isStartggBusy(e) && !message.startsWith(HIDDEN);
}

/**
 * A database read or write that gave up on time (round 1551): Smashy's own time limit (`AbortSignal.timeout`, or
 * timedFetch's "the database took longer than N s"), or Postgres cancelling a statement that ran too long (57014).
 * Supabase hands these over as plain objects with a `message`, not as Errors.
 */
export function isDbTimeout(e: unknown): boolean {
  if (e === null || e === undefined) return false;
  const { message, name, code } = (typeof e === "object" ? e : { message: e }) as { message?: unknown; name?: unknown; code?: unknown };
  if (name === "TimeoutError" || code === "57014") return true;
  return typeof message === "string" && /TimeoutError|aborted due to timeout|the database took longer than/.test(message);
}
