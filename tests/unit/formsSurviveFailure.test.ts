// Forms and buttons keep the page when their action can't run (round 1659). A server action that throws (no connection,
// or a sign-in check the sign-in service didn't answer: getVerifiedUserId throws since round 1648) replaces the whole
// page with the error page unless the form catches it, and what was typed is gone. Rounds 1625, 1648 and 1659 each
// found more of these, so this looks at every form outside the admin pages:
//  - useActionState gets its action through answerOffline (or its own function that tries it), and
//  - a plain <form action={…}> is a SafeForm or KeepForm, or runs through useActionState.
// The few plain forms left are buttons that sign people in or switch accounts. A sign-in service that stalls comes back
// to those as an answer, not a throw (they use Supabase's own calls), and they hold nothing typed. With no connection at
// all they still show the error page.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { errorLine } from "@/components/ui/SafeForm";

const SRC = "src";
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) files(path, out);
    else if (path.endsWith(".tsx")) out.push(path);
  }
  return out;
}
const PAGES = files(SRC).filter((f) => !f.startsWith("src/app/admin/"));

/** Actions given to useActionState as they are. */
const BARE_STATE_ACTIONS = new Set([
  // Only for a press before the page's scripts load: after that the form sends it itself and catches a failure.
  "src/app/help/HelpForm.tsx: sendSuggestion",
]);

/** Plain forms left as they are: `action`-like names come from useActionState in the same file (checked above). */
const FROM_STATE = /^(action|[a-z]+Action|send)$/;
const BARE_FORMS = new Set([
  // Signing in and switching accounts (see the top of this file).
  "src/app/profile/SignInMethods.tsx: connectSignInMethod",
  'src/app/signin/forms.tsx: provider === "google" ? signInWithGoogle : signInWithDiscord',
  "src/components/accounts/SideAccounts.tsx: switchAccount",
  "src/components/feed/DrawerProfile.tsx: switchAccount",
  "src/app/welcome/steps.tsx: switchAccount",
  "src/app/welcome/steps.tsx: skipStep", // left in round 1659: the join steps were just checked live, and only one step reaches a sign-in check
  "src/components/accounts/SavedAccounts.tsx: switchAccount",
  "src/components/accounts/SavedAccounts.tsx: forgetSavedAccount",
  "src/components/accounts/SavedAccounts.tsx: addAccount",
]);

describe("forms keep the page when their action can't run", () => {
  it("useActionState: through answerOffline, or a function of the form's own", () => {
    const bare: string[] = [];
    for (const file of PAGES) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/useActionState(?:<[^(]*>)?\(\s*([^,]+?)\s*,/g)) {
        const first = m[1];
        if (first.startsWith("answerOffline(") || first.startsWith("async (") || first.startsWith("(")) continue;
        bare.push(`${file}: ${first.replace(/\.bind\(.*$/, "")}`);
      }
    }
    expect(bare.filter((b) => !BARE_STATE_ACTIONS.has(b)), "wrap the action: useActionState(answerOffline(action, () => ({ error: t(\"common.offline\") })), {})").toEqual([]);
    expect([...BARE_STATE_ACTIONS].filter((b) => !bare.includes(b)), "no longer there: take it off the list").toEqual([]);
  });

  it("plain forms: SafeForm or KeepForm, not <form action={serverAction}>", () => {
    const bare: string[] = [];
    for (const file of PAGES) {
      if (file === "src/components/ui/SafeForm.tsx" || file === "src/components/seasons/KeepForm.tsx") continue;
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/<form\b[^>]*?\baction=\{([^}]*)\}/g)) {
        const action = m[1].trim();
        if (FROM_STATE.test(action)) continue;
        bare.push(`${file}: ${action.replace(/\.bind\(.*$/, "")}`);
      }
    }
    expect(bare.filter((b) => !BARE_FORMS.has(b)), "use <SafeForm action={…}> (components/ui/SafeForm.tsx), or KeepForm for a form people type into").toEqual([]);
    expect([...BARE_FORMS].filter((b) => !bare.includes(b)), "no longer there: take it off the list").toEqual([]);
  });

  it("SafeForm shows an action's own error line, and nothing for any other answer", () => {
    expect(errorLine({ error: "That name is taken." })).toEqual({ error: "That name is taken." });
    expect(errorLine({ error: "" })).toBeUndefined();
    expect(errorLine({ err: "name" })).toBeUndefined();
    expect(errorLine({ error: { key: "common.offline" } })).toBeUndefined();
    expect(errorLine(undefined)).toBeUndefined();
    expect(errorLine(null)).toBeUndefined();
    expect(errorLine("saved")).toBeUndefined();
  });
});
