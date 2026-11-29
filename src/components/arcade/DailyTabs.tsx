"use client";
// A daily puzzle's games as tabs (round 1028: each daily game has its own puzzle), each marked once it's played
// today in this browser: ✓ solved, ✗ missed.
import Link from "next/link";
import { useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES } from "@/lib/arcade";
import { GAMES, type GameKey } from "@/lib/games";

function Tab({ puzzle, game, current, day }: { puzzle: "major" | "player"; game: GameKey; current: boolean; day: number }) {
  const [stats] = useDailyStats(puzzle, game, day);
  const mark = stats.last === day ? (stats.won ? " ✓" : " ✗") : "";
  return (
    <Link href={`/arcade/${puzzle}?game=${game}`} aria-current={current ? "page" : undefined} className="chip py-1">
      {GAMES[game].short}
      {mark}
    </Link>
  );
}

export default function DailyTabs({ puzzle, game, day }: { puzzle: "major" | "player"; game: GameKey; day: number }) {
  return (
    <nav className="flex flex-wrap gap-2">
      {DAILY_GAMES.map((g) => (
        <Tab key={g} puzzle={puzzle} game={g} current={g === game} day={day} />
      ))}
    </nav>
  );
}
