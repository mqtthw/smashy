"use client";
// The glossary's list with a search box over it (round 1322, docs/ui-ux-overhaul-plan.md step 18): type part of
// a term or of its meaning and only the matching terms stay. The page builds each term's row on the server and
// hands it over ready-made, with the text to search it by; with nothing typed, the page is as it was.
// Round 1625: the search box stays on screen (the list is some 30 phone screens long), "A–Z" sorts the terms by letter,
// and a link to one term (/glossary#wavedash) lands on it and marks it.
import { useEffect, useRef, useState, type ReactNode } from "react";
import OverflowRow from "@/components/ui/OverflowRow";
import { byLetter, termMatch } from "@/lib/glossarySearch";

export type GlossaryRow = { id: string; name: string; find: string; node: ReactNode };
export type GlossaryGroup = { id: string; title: string; terms: GlossaryRow[] };

export default function GlossaryList({ groups, navLabel, placeholder, noMatch }: { groups: GlossaryGroup[]; navLabel: string; placeholder: string; noMatch: string }) {
  const [query, setQuery] = useState("");
  const [az, setAz] = useState(false);
  const [here, setHere] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const arrived = useRef("");
  const [reading, setReading] = useState<string | null>(null);
  const q = query.trim();

  // The terms stream in after the page starts, so the browser's own jump to #wavedash finds nothing yet.
  useEffect(() => {
    const arrive = (moveAnyway: boolean) => {
      const id = window.location.hash.slice(1);
      if (!id || (!moveAnyway && arrived.current === id)) return;
      arrived.current = id;
      setHere(id);
      setQuery("");
      // From a link on another Smashy page, Next leaves the scroll where that page was: go to the term whatever it is.
      const loaded = performance.getEntriesByType("navigation")[0]?.name;
      const fromLink = !!loaded && new URL(loaded).pathname !== window.location.pathname;
      requestAnimationFrame(() => {
        // Already somewhere down the page (a reload, or the browser got there itself): leave it.
        if (moveAnyway || fromLink || window.scrollY === 0) document.getElementById(id)?.scrollIntoView({ block: "start" });
      });
    };
    arrive(false);
    const onHash = () => arrive(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  /** A different list is about to show: start at its top, not wherever the old one was scrolled to. */
  function toTop() {
    requestAnimationFrame(() => {
      if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
    });
  }

  const titles = new Map(groups.flatMap((g) => g.terms.map((term) => [term.id, g.title])));
  const sorted = az ? byLetter(groups.flatMap((g) => g.terms)).map((g) => ({ id: `letter-${g.letter === "#" ? "0" : g.letter}`, title: g.letter, terms: g.terms })) : groups;
  const shown = q
    ? sorted
        // Terms whose name has the words come before terms that only mention them.
        .map((g) => ({ ...g, terms: g.terms.map((term) => ({ term, m: termMatch(term, q) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m) }))
        .filter((g) => g.terms.length > 0)
        .sort((a, b) => b.terms[0].m - a.terms[0].m)
        .map((g) => ({ ...g, terms: g.terms.map((x) => x.term) }))
    : sorted;
  // The group being read is marked in the bar.
  const ids = q ? "" : sorted.map((g) => g.id).join(" ");
  useEffect(() => {
    if (!ids) return;
    let frame = 0;
    const look = () => {
      frame = 0;
      const line = (top.current?.nextElementSibling?.getBoundingClientRect().bottom ?? 0) + 24;
      setReading(ids.split(" ").findLast((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line) ?? null);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(look);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ids]);
  return (
    <>
      <div ref={top} className="scroll-mt-0" />
      {/* Not on a screen too short to spare the room (a phone on its side, very large text). */}
      <div className="gloss-bar">
        <div className="flex items-center gap-2">
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); toTop(); }} placeholder={placeholder} aria-label={placeholder} className="field min-w-0 flex-1" />
          <button type="button" aria-pressed={az} onClick={() => { setAz(!az); toTop(); }} className="chip shrink-0">A–Z</button>
        </div>
        {!q && (
          <OverflowRow key={String(az)} label={navLabel}>
            {sorted.map((g) => (
              <a key={g.id} href={`#${g.id}`} aria-current={reading === g.id ? "location" : undefined} className="chip shrink-0">{g.title}</a>
            ))}
          </OverflowRow>
        )}
      </div>
      <p role="status" className={q && shown.length === 0 ? "card p-4 text-sm text-muted" : "sr-only"}>
        {q && (shown.length === 0 ? noMatch.replace("{q}", q) : shown.reduce((n, g) => n + g.terms.length, 0))}
      </p>
      {shown.map((g) => (
        <section key={g.id} aria-labelledby={g.id} className="gloss-group [overflow-anchor:none]">
          <h2 id={g.id} className="gloss-head">{g.title}</h2>
          <ul>
            {g.terms.map((term) => (
              <li key={term.id} id={term.id} aria-current={here === term.id ? "true" : undefined} className="gloss-term">
                {term.node}
                {az && <p className="mt-1 text-meta text-muted">{titles.get(term.id)}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
