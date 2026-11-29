"use client";
// After a daily puzzle: a button to the same puzzle for the other daily games not played yet today (round 1028).
import Link from "next/link";
import { useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES } from "@/lib/arcade";
import { GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";

const TITLE = { major: "history.arcade.major.title", player: "history.arcade.player.title" } as const;

function Other({ puzzle, game, day }: { puzzle: "major" | "player"; game: GameKey; day: number }) {
  const t = useT();
  const [stats] = useDailyStats(puzzle, game, day);
  if (stats.last === day) return null;
  return (
    <Link href={`/arcade/${puzzle}?game=${game}`} className="btn btn-md btn-inverse">
      <span aria-hidden="true">▶</span> {t(TITLE[puzzle])} · {GAMES[game].short}
    </Link>
  );
}

export default function OtherDaily({ puzzle, game, day }: { puzzle: "major" | "player"; game: GameKey; day: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {DAILY_GAMES.filter((g) => g !== game).map((g) => (
        <Other key={g} puzzle={puzzle} game={g} day={day} />
      ))}
    </div>
  );
}
