// Smashy Rankings (round 1081, docs/luckystats-parity-plan.md #2): each game's players ranked by their best results at
// majors in the last 365 days (lib/majorRankings.ts), with how they've moved in the last 30 days. Round 1082 adds the
// Rating view (lib/majorRatings.ts): a Glicko-2 rating from every set at majors, a rough tier, the biggest climbers and
// the biggest upsets. Majors only; players who hide their stats aren't listed (and the list doesn't show if that can't
// be checked).
import Hint from "@/components/ui/Hint";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { GAMES, isGameKey, type GameKey } from "@/lib/games";
import { getLang, getT } from "@/lib/i18n/server";
import { MOVER_DAYS, RESULTS_COUNTED, WINDOW_DAYS, majorResults, rankingWithMovers } from "@/lib/majorRankings";
import { CLIMB_DAYS, ratingBoard } from "@/lib/majorRatings";
import RatingTier from "@/components/history/RatingTier";
import { playersHidingStats } from "@/lib/playerStats";

const SHOWN: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];
const LIST = 100;
type View = "points" | "rating";
type T = Awaited<ReturnType<typeof getT>>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("history.rank.metaTitle"), description: "Super Smash Bros. players ranked by their best results at majors in the last year, game by game, with ratings, who's climbing and the biggest upsets." };
}

const href = (game: GameKey, view: View) => `/rankings?game=${game}${view === "rating" ? "&view=rating" : ""}`;

/** Places or points up/down, or New. */
function Moved({ value, title, t }: { value: number | null; title: string; t: T }) {
  if (value === null) return <span className="text-brand">{t("history.rank.new")}</span>;
  if (!value) return <span className="text-muted">–</span>;
  return <span className={value > 0 ? "text-success" : "text-danger"} title={title}>{value > 0 ? `▲${value}` : `▼${-value}`}</span>;
}

async function PointsView({ game, t, lang }: { game: GameKey; t: T; lang: string }) {
  const results = await majorResults(game).catch(() => null);
  await connection(); // the movers are counted from today: Next refuses the clock while preparing the page ahead (round 1103)
  const all = results ? rankingWithMovers(results, new Date().toISOString()) : null;
  const hidden = all ? await playersHidingStats(all.slice(0, LIST * 2).map((r) => r.playerId)).catch(() => null) : null;
  const rows = all && hidden ? all.filter((r) => !hidden.has(r.playerId)).slice(0, LIST) : null;
  return (
    <>
      {!rows ? (
        <p className="card p-4 text-sm text-muted">{t("history.rank.failed")}</p>
      ) : !rows.length ? (
        <p className="card p-4 text-sm text-muted">{t("history.rank.none")}</p>
      ) : (
        <ol className="card divide-y divide-line">
          {rows.map((r) => (
            <li key={r.playerId} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-8 shrink-0 text-right font-black tabular-nums">{r.rank}</span>
              <span className="w-10 shrink-0 text-center text-meta font-bold tabular-nums">
                <Moved value={r.was === null ? null : r.was - r.rank} title={t("history.rank.movedTitle", { days: MOVER_DAYS })} t={t} />
              </span>
              <span className="min-w-0 flex-1">
                <Link href={`/players/${r.playerId}`} className="block truncate font-semibold hover:underline">{r.name}</Link>
                <span className="block truncate text-meta text-muted">
                  {t("history.rank.best", { place: r.best.place, major: r.best.majorName })} · {t("history.rank.results", { n: r.results.length })}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-bold tabular-nums">{r.points.toLocaleString(lang)}</span>
                <span className="block text-meta text-muted">{t("history.rank.pts")}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-meta text-muted">{t("history.rank.how")}</p>
    </>
  );
}

async function RatingView({ game, t, lang }: { game: GameKey; t: T; lang: string }) {
  const board = await ratingBoard(game).catch(() => null);
  const ids = board ? [...new Set([...board.list.slice(0, LIST * 2), ...board.climbers].map((r) => r.playerId).concat(board.upsets.flatMap((u) => [u.winnerId, u.loserId])))] : [];
  const hidden = board ? await playersHidingStats(ids).catch(() => null) : null;
  if (!board || !hidden) return <p className="card p-4 text-sm text-muted">{t("history.rank.failed")}</p>;
  const rows = board.list.filter((r) => !hidden.has(r.playerId)).slice(0, LIST);
  const climbers = board.climbers.filter((r) => !hidden.has(r.playerId)).slice(0, 10);
  const upsets = board.upsets.filter((u) => !hidden.has(u.winnerId) && !hidden.has(u.loserId)).slice(0, 10);
  const date = new Intl.DateTimeFormat(lang, { month: "short", year: "numeric" });
  return (
    <>
      {!rows.length ? (
        <p className="card p-4 text-sm text-muted">{t("history.rank.ratingNone")}</p>
      ) : (
        <>
          <p className="text-meta text-muted">{t("history.rank.ratedCount", { n: board.players })}</p>
          <ol className="card divide-y divide-line">
            {rows.map((r) => (
              <li key={r.playerId} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-8 shrink-0 text-right font-black tabular-nums">{r.rank}</span>
                <RatingTier rank={r.rank} total={board.players} t={t} />
                <span className="min-w-0 flex-1">
                  <Link href={`/players/${r.playerId}`} className="block truncate font-semibold hover:underline">{r.name}</Link>
                  <span className="block truncate text-meta text-muted">{t("history.rank.record", { w: r.wins, l: r.sets - r.wins })}</span>
                </span>
                <span className="w-12 shrink-0 text-center text-meta font-bold tabular-nums">
                  <Moved value={r.climb} title={t("history.rank.climbers", { days: CLIMB_DAYS })} t={t} />
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">{r.rating.toLocaleString(lang)}</span>
                  <span className="block text-meta text-muted tabular-nums" title={t("history.rank.sure", { rd: r.rd })}>±{r.rd}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {climbers.length > 0 && (
        <section aria-labelledby="rank-climbers" className="flex flex-col gap-2">
          <h2 id="rank-climbers" className="font-bold">{t("history.rank.climbers", { days: CLIMB_DAYS })}</h2>
          <ol className="card divide-y divide-line">
            {climbers.map((r) => (
              <li key={r.playerId} className="flex items-center gap-3 px-3 py-2">
                <Link href={`/players/${r.playerId}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{r.name}</Link>
                <span className="shrink-0 font-bold tabular-nums text-success">▲{r.climb}</span>
                <span className="w-14 shrink-0 text-right tabular-nums">{r.rating.toLocaleString(lang)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {upsets.length > 0 && (
        <section aria-labelledby="rank-upsets" className="flex flex-col gap-2">
          <h2 id="rank-upsets" className="font-bold">{t("history.rank.upsets")}</h2>
          <ol className="card divide-y divide-line">
            {upsets.map((u) => (
              <li key={`${u.major}|${u.winnerId}|${u.loserId}|${u.at}`} className="flex flex-col px-3 py-2">
                <span className="truncate">
                  {t("history.rank.upsetLine", { winner: u.winnerName, loser: u.loserName })}
                  <span className="text-muted"> · {t("history.rank.chance", { pct: Math.max(1, Math.round(u.chance * 100)) })}</span>
                </span>
                <span className="truncate text-meta text-muted">
                  {u.majorName}{u.round ? ` · ${u.round}` : ""} · {date.format(u.at)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="text-meta text-muted">{t("history.rank.ratingHow")}</p>
    </>
  );
}

async function Rankings({ searchParams }: { searchParams: PageProps<"/rankings">["searchParams"] }) {
  const sp = await searchParams;
  const game: GameKey = isGameKey(sp.game) && SHOWN.includes(sp.game) ? sp.game : "melee";
  const view: View = sp.view === "rating" ? "rating" : "points";
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 text-2xl font-bold">{t(view === "rating" ? "history.rank.ratingTitle" : "history.rank.title", { game: GAMES[game].short })}</h1>
        <Hint>{view === "rating" ? t("history.rank.ratingIntro") : t("history.rank.intro", { days: WINDOW_DAYS, n: RESULTS_COUNTED })}</Hint>
      </div>
      <nav aria-label={t("history.games")} className="flex flex-wrap gap-2">
        {SHOWN.map((k) => (
          <Link key={k} href={href(k, view)} aria-current={k === game ? "page" : undefined} className="chip py-1">{GAMES[k].short}</Link>
        ))}
      </nav>
      <nav className="flex flex-wrap gap-2">
        {(["points", "rating"] as const).map((v) => (
          <Link key={v} href={href(game, v)} aria-current={v === view ? "page" : undefined} className="chip py-1">{t(v === "rating" ? "history.rank.viewRating" : "history.rank.viewPoints")}</Link>
        ))}
      </nav>
      {view === "rating" ? <RatingView game={game} t={t} lang={lang} /> : <PointsView game={game} t={t} lang={lang} />}
    </>
  );
}

export default function RankingsPage(props: PageProps<"/rankings">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<CardListSkeleton count={10} />}>
        <Rankings searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
