"use client";

// A season form that keeps what's typed when the server says no (round 1625): the reason shows right above the button.
// The forms used to come back empty, with the reason at the top of the page. A saved form still goes to its next page.
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { attempt } from "@/components/host/attempt";
import { useT } from "@/lib/i18n/client";

export default function KeepForm({
  action,
  errors,
  submit,
  button = "btn btn-md btn-primary self-start",
  className,
  children,
}: {
  action: (data: FormData) => Promise<{ err: string }>;
  /** What each error code says, in the reader's language. */
  errors: Record<string, string>;
  submit: ReactNode;
  button?: string;
  className?: string;
  children: ReactNode;
}) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = (data: FormData) => {
    setError(null);
    start(async () => {
      const res = await attempt<{ err?: string; error?: string }>(() => action(data), t("common.offline"));
      setError(res.error ?? (res.err ? (errors[res.err] ?? errors.save) : null));
    });
  };
  return (
    // Both: `action` covers a press before the page's scripts have loaded, `onSubmit` keeps React from emptying the form.
    <form
      action={send}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        send(new FormData(e.currentTarget));
      }}
      className={className}
    >
      {children}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={pending} className={button}>{pending ? t("common.saving") : submit}</button>
    </form>
  );
}
