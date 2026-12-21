"use client";

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/** What the bracket view listens for: a name to put in "Find a player". */
export const FIND_PLAYER = "smashy:find-player";

/**
 * A player's name that starts their path with a tap (round 1606): it fills "Find a player" in the
 * bracket view on the same page, which shows their sets and the path row. No typing.
 */
export default function FindPlayerButton({ name, className = "", children }: { name: string; className?: string; children: ReactNode }) {
  const t = useT();
  return (
    <button
      type="button"
      title={t("hostbracket.path.title", { name })}
      onClick={(e) => {
        e.preventDefault(); // inside the Top 8 box's own open/close line: don't fold it
        window.dispatchEvent(new CustomEvent(FIND_PLAYER, { detail: name }));
      }}
      className={`min-w-0 truncate text-left underline decoration-line-strong decoration-dotted underline-offset-4 hover:decoration-brand ${className}`}
    >
      {children}
    </button>
  );
}
