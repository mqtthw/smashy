// The best-rated players of a character, each with Follow: on a new member's own page (round 1696) and on the character's
// page (round 1698). People who hide their stats are never listed.
import Link from "next/link";
import FollowPlayerButton from "@/components/stats/FollowPlayerButton";
import Hint from "@/components/ui/Hint";
import { characterName } from "@/lib/characters";
import { GAMES, type GameKey } from "@/lib/games";
import { localeFor, type MessageKey, type Values } from "@/lib/i18n/core";
import { playersFor } from "@/lib/madeForYou";
import { ratingBoard } from "@/lib/majorRatings";
import { getPlayerFollows } from "@/lib/playerFollows";
import { playersHidingStats } from "@/lib/playerStats";
import { rankHref } from "@/lib/rankingQuery";

type Props = {
  game: GameKey;
  character: string | null;
  userId: string | null;
  /** With too few rated players of the character, the game's best instead; without it, nothing. */
  orGame?: boolean;
  lang: string;
  t: (key: MessageKey, values?: Values) => string;
};

export default async function TopPlayers({ game, character, userId, orGame = false, lang, t }: Props) {
  const board = await ratingBoard(game).catch(() => null);
  if (!board?.list.length) return null;
  // Only the ones that could be shown are looked up, not all 200.
  const theirs = board.list.filter((r) => character && r.chars?.includes(character)).slice(0, 8);
  if (!orGame && theirs.length < 2) return null;
  const could = orGame ? [...new Set([...theirs, ...board.list.slice(0, 8)])] : theirs;
  const [hidden, follows] = await Promise.all([playersHidingStats(could.map((r) => r.playerId)).catch(() => null), userId ? getPlayerFollows(userId).catch(() => []) : []]);
  if (!hidden) return null;
  const { rows, own } = playersFor(could, character, hidden);
  if (!rows.length || (!own && !orGame)) return null;
  const followed = new Set(follows.map((f) => f.playerId));
  const who = own && character ? characterName(game, character)! : GAMES[game].short;
  return (
    <section aria-labelledby="top-players" className="card overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-4 pb-1">
        <h2 id="top-players" className="font-bold">{t("feed.start.players", { who })}</h2>
        <Hint>{t("feed.start.playersWhy")}</Hint>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.playerId} className="flex items-center gap-3 px-4 py-2.5">
            <Link href={`/players/${r.playerId}`} className="min-w-0 flex-1 hover:underline">
              <span className="block truncate font-semibold">{r.name}</span>
              <span className="block text-meta text-muted">{t("feed.start.rank", { n: r.rank, game: GAMES[game].short, rating: r.rating.toLocaleString(localeFor(lang)) })}</span>
            </Link>
            {/* A guest gets one reason to join on the page, not one per player. */}
            {userId && <FollowPlayerButton playerId={r.playerId} tag={r.name} following={followed.has(r.playerId)} signedIn compact />}
          </li>
        ))}
      </ul>
      <Link href={rankHref({ game, view: "rating", char: own ? character : null, asOf: null })} className="block border-t border-line px-4 py-3 text-sm font-semibold text-brand hover:bg-surface">
        {t("feed.start.allPlayers", { who })}
      </Link>
    </section>
  );
}
