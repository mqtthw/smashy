// Guess the player: the Arcade's second daily puzzle. Melee and Ultimate each have their own every day (round 1028, chosen
// with ?game=); the answer and the choices
// come from that game's major top 8s. Players who hide their stats are left out at every visit, and when that
// can't be checked the puzzle isn't shown.
// Round 1178: after the answer, a grand finals the player was in, on YouTube (lib/finalsVideo.ts).
import ArcadeExit from "@/components/arcade/ArcadeExit";
import Link from "next/link";
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { connection } from "next/server";
import { Suspense } from "react";
import DailyTabs from "@/components/arcade/DailyTabs";
import GuessPlayer from "@/components/arcade/GuessPlayer";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { dailyGame, dayNumber, pickDaily, playerPuzzlePool, type PlayerOption } from "@/lib/arcade";
import { characterName } from "@/lib/characters";
import { unixNow } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { PLAYER_REGIONS } from "@/lib/arcadeRegions";
import { arcadeMajors } from "@/lib/arcadeData";
import { playerFinalsVideo } from "@/lib/finalsVideo";
import { arcadePlayers, arcadeTopTwo, nameHref } from "@/lib/historyFirsts";
import { T } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";
import { stockIconUrl } from "@/lib/mainBadge";
import { tagOnly } from "@/lib/majorSets";
import { nameKey } from "@/lib/playerLinks";
import { playersHidingStats } from "@/lib/playerStats";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.player.title"), "A daily Super Smash Bros. puzzle: guess the mystery player from their major wins, top 8s and most-played character.", "player"); // round 1366: its own link picture
}

const MAX_CHOICES = 250; // the players with the most top 8s

async function Puzzle({ searchParams }: { searchParams: PageProps<"/arcade/player">["searchParams"] }) {
  const game = dailyGame((await searchParams).game);
  await connection(); // today's puzzle
  const day = dayNumber(unixNow() * 1000);
  const rows = ((await arcadePlayers(game).catch(() => null)) ?? []).slice(0, MAX_CHOICES);
  const hidden = rows.length ? await playersHidingStats(rows.flatMap((p) => (p.playerId ? [p.playerId] : []))).catch(() => null) : null;
  const options: PlayerOption[] = hidden
    ? rows
        .filter((p) => (!p.playerId || !hidden.has(p.playerId)) && !/^deleted user$/i.test(p.name))
        .map((p) => {
          const mainName = p.main ? characterName(game, p.main) : null;
          // Where they're from, as their SmashWiki page says, when that page is about a player of this game.
          const from = PLAYER_REGIONS[nameKey(tagOnly(p.name))];
          const region = from?.games.includes(game) ? { country: from.country, place: from.place ?? null } : { country: null, place: null };
          return { slug: p.key, name: p.name, wins: p.wins, top8s: p.top8s, firstYear: p.firstYear, lastYear: p.lastYear, main: mainName ? p.main : null, mainName, mainIcon: mainName && p.main ? stockIconUrl({ game, character: p.main }) : null, ...region };
        })
    : [];
  const answer = pickDaily(playerPuzzlePool(options), day, 1);
  const before = day > 1 ? pickDaily(playerPuzzlePool(options), day - 1, 1) : null;
  const tabs = <DailyTabs puzzle="player" game={game} day={day} />;
  if (!answer) return <>{tabs}<p className="card p-4 text-sm text-muted"><T k="history.arcade.unavailable" /></p></>;
  const [majors, topTwo] = await Promise.all([arcadeMajors().catch(() => null), arcadeTopTwo(game).catch(() => null)]);
  const video = majors && topTwo ? playerFinalsVideo(game, answer.slug, majors, topTwo) : null;
  const answerHref = /^\d+$/.test(answer.slug) ? `/players/${answer.slug}` : nameHref(answer.name);
  return (
    <>
      {tabs}
      <GuessPlayer key={game} day={day} game={game} gameLabel={GAMES[game].short} answer={answer} answerHref={answerHref} options={[...options].sort((a, b) => a.name.localeCompare(b.name))} video={video} />
      {/* round 1366: yesterday's answer, for anyone who missed it. */}
      {before && <p className="text-sm text-muted"><T k="history.arcade.yesterday" /> <Link href={/^\d+$/.test(before.slug) ? `/players/${before.slug}` : nameHref(before.name)} className="font-semibold text-brand">{tagOnly(before.name)}</Link></p>}
    </>
  );
}

export default function GuessPlayerPage(props: PageProps<"/arcade/player">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold"><T k="history.arcade.player.title" /></h1>
      </header>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Puzzle searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
