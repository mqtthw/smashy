/**
 * Wraps a form's server action so a lost connection becomes an answer the form can show (round 1625). Without it
 * the failed request threw while the page was drawing: the whole page turned into "Something went wrong" and the
 * photos and choices in the form were gone. Use with useActionState.
 */
export function answerOffline<S>(action: (prev: S, formData: FormData) => Promise<S>, offline: () => S) {
  return async (prev: S, formData: FormData): Promise<S> => {
    try {
      return await action(prev, formData);
    } catch (e) {
      // A redirect (to sign in) also arrives as a thrown error: Next.js needs to see it.
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
      // A page left open over a release calls an action that's gone: only a reload fixes that, so the error page takes it.
      if (e instanceof Error && e.name === "UnrecognizedActionError") throw e;
      return offline();
    }
  };
}
