"use client";
// A field that finds a character by name or nickname (round 1625), over the page's own list: with nothing typed the
// list shows as it was. Enter opens the first one found; before the page's script loads, it opens Search instead.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import { findCharacters } from "@/lib/characterFind";
import { GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";

export default function CharacterFinder({ games, field = true, children }: { games: readonly GameKey[]; field?: boolean; children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const [query, setQuery] = useState("");
  if (!field) return <>{children}</>;
  const q = query.trim();
  const found = q ? games.flatMap((game) => findCharacters(game, q).map((c) => ({ game, ...c, href: `/games/${game}/${c.key}` }))) : [];
  return (
    <>
      <form
        role="search"
        action="/search"
        onSubmit={(e) => {
          e.preventDefault();
          if (found[0]) router.push(found[0].href);
        }}
      >
        <input type="search" name="q" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={40} autoComplete="off" placeholder={t("media.games.find")} aria-label={t("media.games.find")} className="field w-full" />
      </form>
      <p role="status" className={q && !found.length ? "card p-4 text-sm text-muted" : "sr-only"}>
        {q && (found.length ? t("media.games.characters", { n: found.length }) : t("media.games.noMatch", { q }))}
      </p>
      {q ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {found.map((c) => (
            <li key={c.href}>
              <Link href={c.href} prefetch={false} className="card flex min-h-12 items-center gap-2 px-3 py-2 text-sm">
                <CharacterIcon game={c.game} character={c.key} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{c.name}</span>
                  {games.length > 1 && <span className="block text-meta text-muted">{GAMES[c.game].short}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : children}
    </>
  );
}
