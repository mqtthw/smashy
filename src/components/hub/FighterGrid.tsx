import Link from "next/link";
import type { ReactNode } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import type { GameKey } from "@/lib/games";
import { mainCode, stockIconUrl } from "@/lib/mainBadge";

/**
 * Fighters as a character select screen (look/learn.css): a tile each, the stock icon at its own 64 px over the
 * name. The one pointed at gets the gold cursor. `label` replaces the name under the icon ("vs Marth").
 */
export default function FighterGrid({ game, fighters, base, label }: { game: GameKey; fighters: { key: string; name: string; count?: number }[]; base: string; label?: (name: string) => ReactNode }) {
  return (
    <ul className="fighter-grid">
      {fighters.map((c) => (
        <li key={c.key}>
          <Link href={`${base}/${c.key}`} className="fighter">
            <span className="fighter-slot">
              {stockIconUrl({ game, character: c.key }) ? (
                <CharacterIcon game={game} character={c.key} size={64} />
              ) : (
                <span aria-hidden="true" className="fighter-code">{mainCode({ game, character: c.key })}</span>
              )}
              {!!c.count && <span className="fighter-count">{c.count}</span>}
            </span>
            <span className="fighter-name">{label ? label(c.name) : c.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
