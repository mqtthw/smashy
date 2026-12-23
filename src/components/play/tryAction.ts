/**
 * Runs a server action from a button. No connection comes back as an ordinary error to show beside the button:
 * thrown inside a transition it replaced the whole page with the error screen, typed text and all (round 1625).
 */
export async function tryAction<T>(run: () => Promise<T>, offline: string): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (e) {
    // A redirect (to sign in) is how Next.js navigates from an action: let it through.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    // A page left open over a release calls an action that's gone: only a reload fixes that, so the error page takes it.
    if (e instanceof Error && e.name === "UnrecognizedActionError") throw e;
    return { error: offline };
  }
}
