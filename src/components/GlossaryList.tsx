"use client";
// The glossary's list with a search box over it (round 1322, docs/ui-ux-overhaul-plan.md step 18): type part of
// a term or of its meaning and only the matching terms stay. The page builds each term's row on the server and
// hands it over ready-made, with the text to search it by; with nothing typed, the page is as it was.
import { useState, type ReactNode } from "react";

export type GlossaryRow = { id: string; find: string; node: ReactNode };
export type GlossaryGroup = { id: string; title: string; terms: GlossaryRow[] };

export default function GlossaryList({ groups, navLabel, placeholder, noMatch }: { groups: GlossaryGroup[]; navLabel: string; placeholder: string; noMatch: string }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? groups.map((g) => ({ ...g, terms: g.terms.filter((term) => term.find.includes(q)) })).filter((g) => g.terms.length > 0) : groups;
  return (
    <>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="field w-full" />
      {!q && (
        <nav aria-label={navLabel} className="scroll-fade -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip shrink-0">{g.title}</a>
          ))}
        </nav>
      )}
      {q && shown.length === 0 && <p role="status" className="card p-4 text-sm text-muted">{noMatch.replace("{q}", query.trim())}</p>}
      {shown.map((g) => (
        <section key={g.id} aria-labelledby={g.id} className="card flex flex-col gap-1 p-4">
          <h2 id={g.id} className="scroll-mt-16 font-bold">{g.title}</h2>
          <dl className="flex flex-col divide-y divide-line">{g.terms.map((term) => term.node)}</dl>
        </section>
      ))}
    </>
  );
}
