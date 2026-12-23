"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** A small form's button: goes quiet while its answer is on the way (so one tap is enough), and can ask first. */
export default function FormButton({ className, confirm, describedBy, children }: { className: string; confirm?: string; describedBy?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      aria-describedby={describedBy}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
