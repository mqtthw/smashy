"use client";

// A small form (a button, a field or two) whose server action moves on or refreshes the page when it's done.
// Round 1659: when the action couldn't run at all (no connection, or the sign-in check got no answer), the whole page
// was replaced by the error page. Here a notice says so, the page stays, and so does what was typed.
// Buttons inside can still read useFormStatus. A long form wants KeepForm or answerOffline: those show the reason in
// the form itself.
import { useRef, type ReactNode } from "react";
import { showToast } from "@/components/ui/Toaster";
import { tryAction } from "@/lib/actionTry";
import { useT } from "@/lib/i18n/client";

/** What the action answered, when it's an error line to show (`{ error: "…" }`); otherwise nothing. */
export function errorLine(res: unknown): { error: string } | undefined {
  const error = res && typeof res === "object" ? (res as { error?: unknown }).error : null;
  return typeof error === "string" && error ? { error } : undefined;
}

export default function SafeForm({ action, className, children }: { action: (data: FormData) => Promise<unknown>; className?: string; children?: ReactNode }) {
  const t = useT();
  // React empties a form once its action is done, by the form's own reset(). After a failed try that reset is called
  // off, so the handle or the number typed is still there for the next try.
  const failed = useRef(false);
  const send = async (data: FormData) => {
    failed.current = false;
    const error = await tryAction(async () => errorLine(await action(data)), t("common.offline"));
    if (!error) return;
    failed.current = true;
    showToast(error);
  };
  return (
    <form
      action={send}
      onReset={(e) => {
        if (!failed.current) return;
        failed.current = false;
        e.preventDefault();
      }}
      className={className}
    >
      {children}
    </form>
  );
}
