"use client";

import { useEffect, useRef } from "react";
import { hitSpark } from "@/lib/hitSpark";

/**
 * Signing up or checking in replaces the button you pressed with a line saying it's done (round 1625). When `state`
 * changes because of your own tap, focus moves to the box around it (so screen readers read the new line and the
 * keyboard isn't thrown back to the top), and a "yes" gets its hit sparks from the element marked data-landed.
 */
export function useLanded(state: string) {
  const box = useRef<HTMLDivElement>(null);
  const waiting = useRef<"yes" | "quiet" | null>(null);
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    const kind = waiting.current;
    waiting.current = null;
    if (!kind || !box.current) return;
    box.current.focus({ preventScroll: true });
    box.current.scrollIntoView({ block: "nearest" }); // only moves the page if it's out of view
    if (kind === "yes") hitSpark(box.current.querySelector("[data-landed]"), { big: true });
  }, [state]);
  return { box, expect: (kind: "yes" | "quiet" | null) => void (waiting.current = kind) };
}
