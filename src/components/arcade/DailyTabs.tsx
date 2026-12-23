"use client";
// A daily puzzle's games as tabs (round 1028: each daily game has its own puzzle), each marked once it's played
// today in this browser: a check when solved, a cross when missed.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useFreshDay } from "@/components/arcade/play";
import { useDailyGuesses, useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES, savedGuesses } from "@/lib/arcade";
import { GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";

function Tab({ puzzle, game, current, day }: { puzzle: "major" | "player"; game: GameKey; current: boolean; day: number }) {
  const [stats] = useDailyStats(puzzle, game, day);
  return (
    <Link href={`/arcade/${puzzle}?game=${game}`} aria-current={current ? "page" : undefined} className="chip py-1 max-sm:min-h-10">
      {GAMES[game].short}
      {stats.last === day && <Icon name={stats.won ? "check" : "close"} />}
    </Link>
  );
}

export default function DailyTabs({ puzzle, game, day }: { puzzle: "major" | "player"; game: GameKey; day: number }) {
  const t = useT();
  // Yesterday's page gets today's puzzle when it's looked at again, unless guesses have been made and it isn't over.
  const [stored] = useDailyGuesses(puzzle, game);
  const [stats] = useDailyStats(puzzle, game, day);
  useFreshDay(day, stats.last !== day && savedGuesses(stored, day).length > 0);
  return (
    <nav aria-label={t("history.arcade.fq.gameLabel")} className="flex flex-wrap gap-2">
      {DAILY_GAMES.map((g) => (
        <Tab key={g} puzzle={puzzle} game={g} current={g === game} day={day} />
      ))}
    </nav>
  );
}
