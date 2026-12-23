"use client";
// "Tell us ↓" on a card (round 1625): picks that kind on the form below and goes there. It used to load the page
// again with the kind in the address, which emptied a half-written form and didn't always move down to it.
import type { ReactNode } from "react";
import type { SuggestionKind } from "@/lib/suggestionForm";

export const PICK_KIND = "smashy-help-kind";

export default function KindLink({ kind, children, ...rest }: { kind: SuggestionKind; children: ReactNode; className?: string; "aria-describedby"?: string }) {
  return (
    <a
      {...rest}
      href="#send" // only the place on the page: a different address would start the "page is loading" bar (PageMotion)
      onClick={(e) => {
        const form = document.getElementById("send");
        if (!form || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        window.dispatchEvent(new CustomEvent<SuggestionKind>(PICK_KIND, { detail: kind }));
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        form.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      }}
    >
      {children}
    </a>
  );
}
