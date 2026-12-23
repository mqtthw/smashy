// Runs an action from a button at a venue (round 1625): with no connection, the reason comes back as an ordinary
// `error` to show beside the button. Left alone, a dropped connection threw, and the whole page was replaced by
// the error page (losing a half-filled form or a TO's unsaved seeding).
export async function attempt<T extends { error?: string } | void>(run: () => Promise<T>, offline: string): Promise<Partial<Exclude<T, void>> & { error?: string }> {
  try {
    return ((await run()) ?? {}) as Partial<Exclude<T, void>> & { error?: string };
  } catch (e) {
    // A redirect (to sign in, or to the finished page) is how Next.js navigates from an action: let it through.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    // A page left open over a release calls an action that's gone: only a reload fixes that, so the error page takes it
    // (it said "check your connection", forever).
    if (e instanceof Error && e.name === "UnrecognizedActionError") throw e;
    return { error: offline } as Partial<Exclude<T, void>> & { error?: string };
  }
}
