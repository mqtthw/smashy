// A player's rating from majors (round 1084, lib/majorRatings.ts) on their player page: for each game they're in the
// Rating list for, the tier, rating, place, 90-day change, peak and a small line of their rating by month. Read from the
// small shared list (the top 200 per game), not the whole set, since player pages are opened often. The page only
// renders this for players who may be shown. Round 1693, after StartSeeder: their place among each of their characters'
// players, and their place month by month (RankChart).
import MoveMark from "@/components/ui/MoveMark";
import Link from "next/link";
import { GAMES, type GameKey } from "@/lib/games";
import { placeIn } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import CharacterIcon from "@/components/CharacterIcon";
import { characterName } from "@/lib/characters";
import { CLIMB_DAYS, ratingBoard, type RatingBoard } from "@/lib/majorRatings";
import { monthName, onlyCharacter, rankHref } from "@/lib/rankingQuery";
import RankChart, { type RankPoint } from "./RankChart";
import RatingTier from "./RatingTier";

const GAMES_RATED: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];

/** The rating by month as a small line, its lowest and highest at the bottom and top. */
function Spark({ months, label }: { months: [number, number][]; label: string }) {
  if (months.length < 2) return null;
  const w = 88;
  const h = 32;
  const t0 = months[0][0];
  const t1 = months.at(-1)![0];
  const lo = Math.min(...months.map((m) => m[1]));
  const hi = Math.max(...months.map((m) => m[1]));
  const x = (t: number) => (t1 === t0 ? w : ((t - t0) / (t1 - t0)) * w);
  const y = (r: number) => (hi === lo ? h / 2 : h - 2 - ((r - lo) / (hi - lo)) * (h - 4));
  const points = months.map(([t, r]) => `${x(t).toFixed(1)},${y(r).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label} className="shrink-0 text-[var(--chart)]">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** From the first month they were listed. */
const since = (points: RankPoint[]) => points.slice(points.findIndex((p) => p.rank));

export default async function PlayerRating({ playerId }: { playerId: string }) {
  const boards = await Promise.all(GAMES_RATED.map((g) => ratingBoard(g).catch((): RatingBoard | null => null)));
  const rows = GAMES_RATED.flatMap((game, i) => {
    const board = boards[i];
    const row = board?.list.find((r) => r.playerId === playerId);
    if (!board || !row) return [];
    // Their place among each character's players; a character only they play says nothing.
    const mains = (row.chars ?? []).flatMap((key) => {
      const same = onlyCharacter(board.list, (r) => r.chars, key);
      return same.length > 1 ? [{ key, rank: same.find((r) => r.playerId === playerId)!.rank, of: same.length }] : [];
    });
    return [{ game, row, mains, total: board.players, months: board.placeMonths }];
  });
  if (!rows.length) return null;
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <section aria-labelledby="player-rating" className="flex flex-col gap-2 px-4 pt-4">
      <h2 id="player-rating" className="font-bold">{t("history.rank.player.title")}</h2>
      <ul className="card rec">
        {rows.map(({ game, row, mains, total, months }) => (
          <li key={game} className="flex flex-col gap-3 px-4 py-2.5">
            <div className="flex items-center gap-3">
            <RatingTier rank={row.rank} total={total} t={t} />
            <span className="min-w-0 flex-1">
              <span className="fig block">
                <b>{row.rating.toLocaleString(lang)}</b> <span className="text-meta font-normal text-muted" title={t("history.rank.sure", { rd: row.rd })}>±{row.rd}</span>
                {row.climb ? <MoveMark by={row.climb} title={t("history.rank.climbers", { days: CLIMB_DAYS })} className="ml-2 text-meta" /> : null}
              </span>
              <Link href={`/rankings?game=${game}&view=rating`} className="block text-meta text-muted hover:underline">
                {t("history.rank.player.place", { rank: lang === "fr" ? placeIn("fr", row.rank) : row.rank, n: total, game: GAMES[game].short })}
                {row.peak && row.peak > row.rating ? ` · ${t("history.rank.player.peak", { peak: row.peak.toLocaleString(lang) })}` : ""}
              </Link>
              {mains.map((m) => (
                // Not for crawlers: a page for every character of every game is the same players again.
                <Link key={m.key} href={rankHref({ game, view: "rating", char: m.key })} rel="nofollow" prefetch={false} className="mt-0.5 flex w-fit items-center gap-1.5 text-meta text-muted hover:underline">
                  <CharacterIcon game={game} character={m.key} size={18} />
                  {t("history.rank.player.character", { rank: lang === "fr" ? placeIn("fr", m.rank) : m.rank, n: m.of, character: characterName(game, m.key) ?? m.key })}
                </Link>
              ))}
            </span>
            <Spark months={row.months} label={t("history.rank.player.chart", { game: GAMES[game].short })} />
            </div>
            <RankChart label={t("history.rank.player.places", { game: GAMES[game].short })} points={since(months.map((m, i): RankPoint => ({ month: monthName(m, lang, "short"), rank: row.places[i] })).concat({ month: t("history.rank.today"), rank: row.rank }))} />
          </li>
        ))}
      </ul>
    </section>
  );
}
