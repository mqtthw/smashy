"use client";
// Finds a player in a long ranking (round 1625): a hundred rows are eight screens on a phone. The rows are already on
// the page, so typing only hides the others; nothing is asked of the server.
import Link from "next/link";
import { Children, useState, type ReactNode } from "react";
import { nameMatches } from "@/lib/nameMatch";
import { searchHref } from "@/lib/searchHref";

/** `none` and `lookUp` carry "\u0001" where the typed words go. `names` are the rows' names, in the same order. */
export default function FindInList({ names, label, none, lookUp, children }: { names: string[]; label: string; none: string; lookUp: string; children: ReactNode }) {
  const [typed, setTyped] = useState("");
  const q = typed.trim();
  const rows = Children.toArray(children).filter((_, i) => nameMatches(names[i] ?? "", q));
  return (
    <>
      <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} autoComplete="off" enterKeyHint="search" placeholder={label} aria-label={label} className="field w-full" />
      {rows.length > 0 && <ol className="card divide-y divide-line">{rows}</ol>}
      <div role="status">
        {rows.length === 0 && (
          <div className="card flex flex-col gap-2 p-4 text-sm">
            <p className="text-muted">{none.replace("\u0001", () => q)}</p>
            <Link prefetch={false} href={searchHref({ q, tab: "players" })} className="self-start py-1 text-brand">{lookUp.replace("\u0001", () => q)}</Link>
          </div>
        )}
      </div>
    </>
  );
}
