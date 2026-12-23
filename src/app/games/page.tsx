import type { Metadata } from "next";
import Link from "next/link";
import { GAMES, LEGACY_GAME_KEYS, MAIN_GAME_KEYS } from "@/lib/games";
import { CHARACTERS, characterName } from "@/lib/characters";
import { T } from "@/lib/i18n/client";
import PageHeader from "@/components/ui/PageHeader";
import CharacterFinder from "@/components/hub/CharacterFinder";
import CharacterIcon from "@/components/CharacterIcon";
import { stockIconUrl } from "@/lib/mainBadge";
import type { GameKey } from "@/lib/games";

// Well-known faces first on each game's card (round 832, Matthew picked "Character faces"): the cards
// were just a name and a count, so the page didn't look like character pages.
// Characters without an icon are skipped, and the rest of the roster fills in up to eight.
// Round 1625: each face opens its character; the whole cast is one tap away, on the game's own page.
const FEATURED: Partial<Record<GameKey, string[]>> = {
  melee: ["fox", "falco", "marth", "sheik", "captain-falcon", "jigglypuff", "peach", "ice-climbers"],
  ultimate: ["mario", "link", "pikachu", "kirby", "cloud", "joker", "steve", "sonic"],
  pplus: ["fox", "marth", "wolf", "snake", "lucario", "ike", "mewtwo", "sonic"],
};

function faces(game: GameKey): string[] {
  const roster = CHARACTERS[game].map((c) => c.key);
  const order = [...(FEATURED[game] ?? []).filter((k) => roster.includes(k)), ...roster];
  return [...new Set(order)].filter((k) => stockIconUrl({ game, character: k })).slice(0, 8);
}

const ALL_GAMES = [...MAIN_GAME_KEYS, ...LEGACY_GAME_KEYS];

export const metadata: Metadata = {
  title: "Smash Bros. character guides and resources",
  description: "Guides, combo videos, matchup notes, tech, and frame data for Melee, Ultimate, and Project+, organized by character.",
};

export default function GamesHubPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <PageHeader title={<T k="media.games.title" />} hint={<T k="media.games.intro" />} />
      <CharacterFinder games={ALL_GAMES}>
        <div className="game-panels">
          {MAIN_GAME_KEYS.map((g) => (
            <section key={g} aria-labelledby={`game-${g}`} data-game={g} className="game-panel">
              {/* The whole panel opens the game, except where a face is. */}
              <Link href={`/games/${g}`} aria-labelledby={`game-${g} game-${g}-n`} className="absolute inset-0 z-[1] focus-visible:-outline-offset-3!" />
              <ul className="game-panel-faces">
                {faces(g).map((c) => {
                  const name = characterName(g, c) ?? c;
                  return (
                    <li key={c}>
                      {/* No loading ahead: every face would ask the server for a page nobody opened. */}
                      <Link href={`/games/${g}/${c}`} prefetch={false} title={name} className="relative z-[2] grid h-21 place-items-center max-sm:h-19 bg-(--inset) hover:bg-(--plane-3) focus-visible:-outline-offset-3!">
                        <CharacterIcon game={g} character={c} size={64} />
                        <span className="sr-only">{name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="game-panel-plate">
                <h2 id={`game-${g}`} className="game-panel-name">{GAMES[g].short}</h2>
                <span id={`game-${g}-n`} className="game-panel-count"><T k="media.games.characters" values={{ n: CHARACTERS[g].length }} /></span>
              </div>
            </section>
          ))}
        </div>
      </CharacterFinder>
      <section aria-labelledby="more-games" className="flex flex-col gap-2">
        <h2 id="more-games" className="text-meta font-semibold uppercase tracking-wide text-muted"><T k="media.games.more" /></h2>
        <div className="game-more">
          {LEGACY_GAME_KEYS.map((g) => (
            <Link key={g} href={`/games/${g}`} data-game={g} className="game-more-row">
              {GAMES[g].short} <span className="game-more-count">{CHARACTERS[g].length}</span>
            </Link>
          ))}
        </div>
      </section>
      <Link href="/search" className="self-start py-0.5 text-sm text-brand"><T k="media.games.search" /></Link>
    </section>
  );
}
