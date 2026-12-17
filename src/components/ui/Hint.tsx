"use client";
// A small "?" holding a line or two that used to sit on the page as grey helper text (round 1305,
// docs/ui-ux-overhaul-plan.md): there for whoever wants it, out of the way for everyone else. For a Smash
// word, use <Term> instead: its meaning comes from the glossary.
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import Pop from "./Pop";

export default function Hint({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <Pop buttonClass="hint" label={t("ui.hint.label")} button={<span aria-hidden="true">?</span>}>
      {children}
    </Pop>
  );
}
