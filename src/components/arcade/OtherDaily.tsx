"use client";
// After a daily: one button to the next one not played yet today (round 1028: the same puzzle's other game; round 1625:
// then the other puzzle and the gauntlet, so the day's five can be played through without going back to the list).
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useDailyStats } from "@/components/arcade/useDaily";
import { DAILY_GAMES, nextDaily, readStats } from "@/lib/arcade";
import { GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";

const TITLE = { major: "history.arcade.major.title", player: "history.arcade.player.title", gauntlet: "history.arcade.gauntlet.title" } as const;

export default function OtherDaily({ here, day }: { /** "player:melee", "major:ultimate", "gauntlet" */ here: string; day: number }) {
  const t = useT();
  const [playerA] = useDailyStats("player", DAILY_GAMES[0], day);
  const [playerB] = useDailyStats("player", DAILY_GAMES[1], day);
  const [majorA] = useDailyStats("major", DAILY_GAMES[0], day);
  const [majorB] = useDailyStats("major", DAILY_GAMES[1], day);
  const [gauntlet] = useStoredState("arcade.gauntlet.stats", "");
  const played = new Set(
    Object.entries({ [`player:${DAILY_GAMES[0]}`]: playerA, [`player:${DAILY_GAMES[1]}`]: playerB, [`major:${DAILY_GAMES[0]}`]: majorA, [`major:${DAILY_GAMES[1]}`]: majorB, gauntlet: readStats(gauntlet) })
      .filter(([, stats]) => stats.last === day)
      .map(([key]) => key),
  );
  const next = nextDaily(here, played);
  if (!next) return null;
  const [puzzle, game] = next.split(":") as [keyof typeof TITLE, GameKey | undefined];
  return (
    <Link href={`/arcade/${puzzle}${game ? `?game=${game}` : ""}`} className="btn btn-md btn-inverse max-w-full whitespace-normal">
      <Icon name="triangleRight" /> {t(TITLE[puzzle])}{game ? ` · ${GAMES[game].short}` : ""}
    </Link>
  );
}
