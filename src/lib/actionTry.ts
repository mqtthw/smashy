/**
 * Runs a server action from a button and always answers with an error to show, never a crash: without this, losing
 * the connection for a second replaced the whole page with "Something went wrong" (round 1625). A redirect (to
 * sign in, or to a new chat) still goes through: that is how Next.js moves on from an action.
 */
export async function tryAction(action: () => Promise<{ error?: string } | void>, offline: string): Promise<string | null> {
  try {
    return (await action())?.error ?? null;
  } catch (e) {
    if (String((e as { digest?: unknown } | null)?.digest).startsWith("NEXT_REDIRECT")) throw e;
    // A page left open over a release calls an action that's gone: only a reload fixes that, so the error page takes it.
    if (e instanceof Error && e.name === "UnrecognizedActionError") throw e;
    return offline;
  }
}
