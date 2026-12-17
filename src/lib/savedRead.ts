// A saved copy the database didn't hand over (round 1550). The kept readers in events.ts ("use cache") used to throw
// here, and Next.js logs every error thrown inside a kept answer as an uncaught page error, even though every page
// that reads these lists catches the failure and shows the page without them. Now the kept reader logs one warning
// and returns this marker (kept for a few seconds only), and the plain function around it turns the marker back into
// the same error, outside the kept answer, so callers behave exactly as before.

/** A saved list that couldn't be read; `message` is the error callers get. */
export type Unreadable = { unreadable: string };

/** The marker for a failed read of a saved list, with one warning in the log. */
export function unreadable(message: string): Unreadable {
  console.warn(message);
  return { unreadable: message };
}

export function isUnreadable(value: unknown): value is Unreadable {
  return typeof value === "object" && value !== null && typeof (value as Unreadable).unreadable === "string";
}

/** The kept answer itself, or the read's failure as a thrown error (as before round 1550). */
export function orThrow<T>(value: T | Unreadable): T {
  if (isUnreadable(value)) throw new Error(value.unreadable);
  return value;
}

/** A database error's message (they arrive as plain objects, not Errors). From playerSearchable.ts (round 1569). */
export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  const message = (e as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : String(e);
}
