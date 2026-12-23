import FighterGrid from "./FighterGrid";
import { CHARACTERS } from "@/lib/characters";
import Hint from "@/components/ui/Hint";
import type { GameKey } from "@/lib/games";
import { T } from "@/lib/i18n/client";

/**
 * Every matchup for a character, each opening its page of guides, VODs and discussions. Opponents
 * with guides, VODs or discussions come first (with how many); the rest are folded away. No ratings.
 */
export default function MatchupGrid({ game, character, name, counts }: { game: GameKey; character: string; name: string; counts: Map<string, number> }) {
  const others = CHARACTERS[game].filter((c) => c.key !== character);
  const withStuff = others.filter((c) => counts.get(c.key)).sort((a, b) => (counts.get(b.key) ?? 0) - (counts.get(a.key) ?? 0));
  const rest = others.filter((c) => !counts.get(c.key));
  const grid = (list: typeof others) => (
    <FighterGrid
      game={game}
      base={`/games/${game}/${character}/vs`}
      fighters={list.map((c) => ({ ...c, count: counts.get(c.key) }))}
      label={(who) => <T k="media.vsName" values={{ name: who }} />}
    />
  );
  return (
    <section aria-labelledby="matchups" className="flex flex-col gap-2">
      <h2 id="matchups" className="flex scroll-mt-16 items-center gap-2 font-bold">
        <T k="media.mu.title" />
        <Hint><T k="media.mu.intro" values={{ name }} /></Hint>
      </h2>
      {withStuff.length > 0 && grid(withStuff)}
      <details className="group">
        <summary className="cursor-pointer py-1 text-sm font-semibold text-brand">
          {withStuff.length ? <T k="media.mu.more" values={{ n: rest.length }} /> : <T k="media.mu.pick" values={{ n: others.length }} />}
        </summary>
        <div className="mt-2">{grid(rest)}</div>
      </details>
    </section>
  );
}
