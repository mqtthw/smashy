"use client";
// The search box on /frame-data (round 1689): "fox up smash", "knee", "puff rest"; characters and moves as you type.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { characterName } from "@/lib/characters";
import { moveHref, moveName } from "@/lib/frameData";
import { EXAMPLES, exampleMove, searchFrames, type FoundMove } from "@/lib/frameSearch";
import { useT } from "@/lib/i18n/client";

export default function FrameSearch() {
  const t = useT();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const name = (m: FoundMove) => moveName(t, m);
  const found = searchFrames(typed, name);
  const q = typed.trim();
  // A named character with nothing else typed comes first; a move otherwise.
  const first = found.characters.length ? `/frame-data/${found.characters[0]}` : found.moves[0] ? moveHref(found.moves[0].who, found.moves[0].k) : null;
  return (
    <div className="flex flex-col gap-3">
      <form role="search" onSubmit={(e) => { e.preventDefault(); if (first) router.push(first); }}>
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("frames.search")} aria-label={t("frames.search")} autoComplete="off" autoCapitalize="none" enterKeyHint="go" className="field w-full" />
      </form>
      {q ? (
        <ul className="fr-found" aria-live="polite">
          {found.characters.map((who) => (
            <li key={who}><Link href={`/frame-data/${who}`}><CharacterIcon game="melee" character={who} /><b>{characterName("melee", who)}</b><span className="text-meta text-muted">{t("frames.short")}</span></Link></li>
          ))}
          {found.moves.map((m) => (
            <li key={`${m.who}/${m.k}`}><Link href={moveHref(m.who, m.k)} prefetch={false}><CharacterIcon game="melee" character={m.who} /><b>{name(m)}</b><span className="text-meta text-muted">{characterName("melee", m.who)}</span></Link></li>
          ))}
          {!first && <li className="p-3 text-sm text-muted">{t("frames.none", { q })}</li>}
        </ul>
      ) : (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-meta text-muted">{t("frames.try")}</span>
          {EXAMPLES.map(([who, k]) => (
            <Link key={who + k} href={moveHref(who, k)} prefetch={false} className="chip"><CharacterIcon game="melee" character={who} size={16} /> {name(exampleMove(who, k))}</Link>
          ))}
        </p>
      )}
    </div>
  );
}
