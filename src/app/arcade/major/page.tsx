// Guess the major: one of the Arcade's daily puzzles. Everyone gets the same major on a UTC day, picked from the
// majors with a full top 8 and a known size; each daily game has its own (round 1028), chosen with ?game=.
// Round 1176: with a picture of its grand finals (lib/finalsScene.ts), for players who don't hide their stats.
// Round 1177: and, after the answer, the real grand finals on YouTube where Liquipedia links it (lib/finalsVideo.ts).
import ArcadeExit from "@/components/arcade/ArcadeExit";
import Link from "next/link";
import type { Metadata } from "next";
import { cardMeta } from "@/lib/siteMeta";
import { connection } from "next/server";
import { Suspense } from "react";
import DailyTabs from "@/components/arcade/DailyTabs";
import GuessMajor from "@/components/arcade/GuessMajor";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { dailyGame, dayNumber, majorOptions, majorPuzzlePool, pickDaily } from "@/lib/arcade";
import { arcadeMajors } from "@/lib/arcadeData";
import { finalsDraft, finalsShown } from "@/lib/dailyFinals";
import { finalsVideo } from "@/lib/finalsVideo";
import { playersHidingStats } from "@/lib/playerStats";
import { unixNow } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { majorHref } from "@/lib/handMajors";
import { T } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return cardMeta((await getT())("history.arcade.major.title"), "A daily Super Smash Bros. puzzle: a real major's top 8 with the tournament hidden. Five tries to name it.", "major");
}

async function Puzzle({ searchParams }: { searchParams: PageProps<"/arcade/major">["searchParams"] }) {
  const game = dailyGame((await searchParams).game);
  await connection(); // today's puzzle
  const majors = await arcadeMajors().catch(() => null);
  const day = dayNumber(unixNow() * 1000);
  const pick = majors ? pickDaily(majorPuzzlePool(majors, game), day) : null;
  const before = majors && day > 1 ? pickDaily(majorPuzzlePool(majors, game), day - 1) : null;
  const tabs = <DailyTabs puzzle="major" game={game} day={day} />;
  if (!majors || !pick) return <>{tabs}<p className="card p-4 text-sm text-muted"><T k="history.arcade.unavailable" /></p></>;
  const options = majorOptions(majors, game);
  const answer = options.find((o) => o.slug === pick.slug)!;
  // The grand finals' picture (lib/dailyFinals.ts): left out when either finalist hides their stats.
  const draft = await finalsDraft(game, pick);
  const hidden = draft?.ids.length ? await playersHidingStats(draft.ids).catch(() => null) : new Set<string>();
  const finals = finalsShown(draft, hidden);
  return (
    <>
      {tabs}
      {/* The key starts afresh when the game changes. */}
      <GuessMajor key={game} day={day} game={game} gameLabel={GAMES[game].short} top8={pick.top8} answer={answer} answerHref={majorHref(pick.slug)} options={options} finals={finals} video={finalsVideo(game, pick.slug)} />
      {/* round 1366: yesterday's answer, for anyone who missed it. */}
      {before && <p className="text-sm text-muted"><T k="history.arcade.yesterday" /> <Link href={majorHref(before.slug)} className="font-semibold text-brand">{majorOptions(majors, game).find((o) => o.slug === before.slug)?.name ?? before.slug}</Link></p>}
    </>
  );
}

export default function GuessMajorPage(props: PageProps<"/arcade/major">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <ArcadeExit />
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold"><T k="history.arcade.major.title" /></h1>
        <p className="text-sm text-muted"><T k="history.arcade.major.blurb" /></p>
      </header>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Puzzle searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
