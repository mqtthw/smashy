// The steps after a new account picks its tag (round 1628). The profile is made by the tag alone; each of these
// has its own address (/welcome?step=play) and can be skipped. Shared by server and browser (pure).
export const WELCOME_STEPS = ["play", "birthday", "area"] as const;
export type WelcomeStep = (typeof WELCOME_STEPS)[number];
/** The tag and the steps after it: "Step 2 of 4". */
export const WELCOME_TOTAL = WELCOME_STEPS.length + 1;

export function readStep(value: unknown): WelcomeStep | "done" | null {
  return value === "done" || (WELCOME_STEPS as readonly unknown[]).includes(value) ? (value as WelcomeStep | "done") : null;
}

export const stepPath = (step: WelcomeStep | "done") => `/welcome?step=${step}`;

/** Where Continue and Skip go. */
export function stepAfter(step: WelcomeStep | "tag"): WelcomeStep | "done" {
  return WELCOME_STEPS[step === "tag" ? 0 : WELCOME_STEPS.indexOf(step) + 1] ?? "done";
}

/** The step's place in the count, from 1 (the tag is 1). */
export const stepNumber = (step: WelcomeStep | "tag") => (step === "tag" ? 1 : WELCOME_STEPS.indexOf(step) + 2);

/**
 * The page a new member came from, when it's one with something to get back to (a bracket to host, a player to
 * follow). The home page and their own profile aren't: they get the "You're in" page with places to start.
 */
export function worthReturningTo(path: string | null): string | null {
  return path && !/^\/(profile)?([?#]|$)/.test(path) ? path : null;
}
