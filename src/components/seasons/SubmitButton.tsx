"use client";

// The button of a season's small server forms: grayed while it's sending, and it asks first when `confirm` is given
// (taking an event or a co-admin out of the season went through on one tap, round 1625).
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export default function SubmitButton({ className, confirm, name, value, children }: { className?: string; confirm?: string; name?: string; value?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button name={name} value={value} disabled={pending} className={className} onClick={confirm ? (e) => window.confirm(confirm) || e.preventDefault() : undefined}>
      {children}
    </button>
  );
}
