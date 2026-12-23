// Smashy Rankings (round 1081, docs/luckystats-parity-plan.md #2): each game's players ranked by their best results at
// majors in the last 365 days (lib/majorRankings.ts), with how they've moved in the last 30 days. Round 1082 adds the
// Rating view (lib/majorRatings.ts): a Glicko-2 rating from every set at majors, a rough tier, the biggest climbers and
// the biggest upsets. Majors only; players who hide their stats aren't listed (and the list doesn't show if that can't
// be checked).
import MoveMark from "@/components/ui/MoveMark";
import TitleHint from "@/components/ui/TitleHint";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { GAMES, isGameKey, type GameKey } from "@/lib/games";
import { placeKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import { MOVER_DAYS, RESULTS_COUNTED, WINDOW_DAYS, majorResults, rankingWithMovers } from "@/lib/majorRankings";
import { CLIMB_DAYS, ratingBoard } from "@/lib/majorRatings";
import Figure from "@/components/stats/Figure";
import RatingTier from "@/components/history/RatingTier";
import { playersHidingStats } from "@/lib/playerStats";
import FindInList from "./FindInList";

const SHOWN: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];
const LIST = 100;
type View = "points" | "rating";
type T = Awaited<ReturnType<typeof getT>>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("history.rank.metaTitle"), description: "Super Smash Bros. players ranked by their best results at majors in the last year, game by game, with ratings, who's climbing and the biggest upsets." };
}

const href = (game: GameKey, view: View) => `/rankings?game=${game}${view === "rating" ? "&view=rating" : ""}`;

/** The find box's words, with "\u0001" where what was typed goes. */
const findWords = (t: T) => ({ label: t("season.findPlayer"), none: t("people.search.noResults", { q: "\u0001" }), lookUp: t("people.search.lookUpQ", { q: "\u0001" }) });
/** The name's link covers its whole row (round 1625): 22 px of text was a small thing to hit a hundred times. */
const ROW_LINK = "block truncate font-semibold hover:underline after:absolute after:inset-0";

/** Places or points up/down, or New. */
function Moved({ value, title, t }: { value: number | null; title: string; t: T }) {
  if (value === null) return <span className="moved text-brand">{t("history.rank.new")}</span>;
  if (!value) return <span className="text-muted">–</span>;
  return (
    <span>
      {/* The triangle is only drawn: which way is said here (round 1625). */}
      <span className="sr-only">{value > 0 ? "+" : "−"}</span>
      <MoveMark by={value} title={title} />
    </span>
  );
}

/** One of the first three, on the podium over the list: a big metal place, the player, their number, and a line under it. */
function PodiumPlace({ rank, playerId, name, moved, figure, sub }: RankRow) {
  return (
    <li className="podium">
      <span className="podium-head">
        <span className="podium-n">{rank}</span>
        {moved}
      </span>
      <span className="block min-w-0">
        <Link href={`/players/${playerId}`} className="podium-name hover:underline after:absolute after:inset-0">{name}</Link>
        {figure}
        <span className="podium-sub">{sub}</span>
      </span>
    </li>
  );
}

type RankRow = { rank: number; playerId: string; name: string; moved: React.ReactNode; tier?: React.ReactNode; figure: React.ReactNode; sub: React.ReactNode };

/**
 * A ranking with its find box. Three or more: the first three stand on the podium and are left out of the list under it.
 * While someone is typing, the podium goes and those three are ordinary rows again, so a search finds them too: the
 * styles do that, by whether the box still shows its placeholder.
 */
function RankList({ names, rows, t }: { names: string[]; rows: RankRow[]; t: T }) {
  const podium = rows.length >= 3 ? rows.slice(0, 3) : [];
  return (
    <div className="group/rank flex flex-col [&>input]:order-first [&>input]:mb-3">
      {podium.length > 0 && (
        <ol className="rank-list group-has-[input:not(:placeholder-shown)]/rank:hidden!">
          {podium.map((r) => <PodiumPlace key={r.playerId} {...r} moved={r.tier ? <span className="flex items-center gap-2">{r.moved}{r.tier}</span> : r.moved} />)}
        </ol>
      )}
      <FindInList names={names} {...findWords(t)}>
        {rows.map((r, i) => (
          <li key={r.playerId} className={`relative ${i < podium.length ? "group-has-[input:placeholder-shown]/rank:hidden" : ""}`}>
            <span className="rec-row">
              <span className="rec-n">{r.rank}</span>
              {r.tier ?? <span className="w-8 shrink-0 text-center">{r.moved}</span>}
              <span className="min-w-0 flex-1">
                <Link href={`/players/${r.playerId}`} className={ROW_LINK}>{r.name}</Link>
                <span className="line-clamp-2 text-meta text-muted sm:line-clamp-1">{r.sub}</span>
              </span>
              {r.tier && <span className="w-10 shrink-0 text-right">{r.moved}</span>}
              <span className={`shrink-0 text-right ${r.tier ? "w-24" : ""}`}>{r.figure}</span>
            </span>
          </li>
        ))}
      </FindInList>
    </div>
  );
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
        <RankList
          names={rows.map((r) => r.name)}
          t={t}
          rows={rows.map((r) => ({
            rank: r.rank,
            playerId: r.playerId,
            name: r.name,
            moved: <Moved value={r.was === null ? null : r.was - r.rank} title={t("history.rank.movedTitle", { days: MOVER_DAYS })} t={t} />,
            figure: <span className="fig"><b>{r.points.toLocaleString(lang)}</b> {t("history.rank.pts")}</span>,
            // The count first: at the end it was cut off on every phone.
            sub: <><span className="whitespace-nowrap">{t("history.rank.results", { n: r.results.length })}</span> · {t("history.rank.best", { place: t(placeKey(r.best.place), { n: r.best.place }), major: r.best.majorName })}</>,
          }))}
        />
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
          <RankList
            names={rows.map((r) => r.name)}
            t={t}
            rows={rows.map((r) => ({
              rank: r.rank,
              playerId: r.playerId,
              name: r.name,
              moved: <Moved value={r.climb} title={t("history.rank.climbers", { days: CLIMB_DAYS })} t={t} />,
              tier: <RatingTier rank={r.rank} total={board.players} t={t} />,
              figure: <span className="fig tabular-nums"><b>{r.rating.toLocaleString(lang)}</b> <span title={t("history.rank.sure", { rd: r.rd })}>±{r.rd}</span></span>,
              sub: t("history.rank.record", { w: r.wins, l: r.sets - r.wins }),
            }))}
          />
        </>
      )}
      {climbers.length > 0 && (
        <section aria-labelledby="rank-climbers" className="flex flex-col gap-2">
          <h2 id="rank-climbers" className="font-bold">{t("history.rank.climbers", { days: CLIMB_DAYS })}</h2>
          <ol className="card rec">
            {climbers.map((r) => (
              <li key={r.playerId}>
                <span className="rec-row !pl-4">
                  <Link href={`/players/${r.playerId}`} className="rec-name flex-1 truncate hover:underline after:absolute after:inset-0">{r.name}</Link>
                  <span className="sr-only">+</span>
                  <MoveMark by={r.climb} className="shrink-0" />
                  <span className="fig w-14 shrink-0 text-right"><b>{r.rating.toLocaleString(lang)}</b></span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {upsets.length > 0 && (
        <section aria-labelledby="rank-upsets" className="flex flex-col gap-2">
          <h2 id="rank-upsets" className="font-bold">{t("history.rank.upsets")}</h2>
          <ol className="card rec">
            {upsets.map((u) => (
              <li key={`${u.major}|${u.winnerId}|${u.loserId}|${u.at}`} className="flex items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t("history.rank.upsetLine", { winner: u.winnerName, loser: u.loserName })}</span>
                  <span className="block truncate text-meta text-muted">
                    {u.majorName}{u.round ? ` · ${u.round}` : ""} · {date.format(u.at)}
                  </span>
                </span>
                <Figure n={Math.max(1, Math.round(u.chance * 100))} text={t("history.rank.chance", { pct: Math.max(1, Math.round(u.chance * 100)) })} className="shrink-0" />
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
      <TitleHint
        title={t(view === "rating" ? "history.rank.ratingTitle" : "history.rank.title", { game: GAMES[game].short })}
        hint={view === "rating" ? t("history.rank.ratingIntro") : t("history.rank.intro", { days: WINDOW_DAYS, n: RESULTS_COUNTED })}
      />
      <nav aria-label={t("history.games")} className="flex flex-wrap gap-2">
        {SHOWN.map((k) => (
          <Link key={k} href={href(k, view)} aria-current={k === game ? "page" : undefined} className="chip py-1">{GAMES[k].short}</Link>
        ))}
      </nav>
      <nav aria-label={t("history.rank.metaTitle")} className="subtabs">
        {(["points", "rating"] as const).map((v) => (
          <Link key={v} href={href(game, v)} aria-current={v === view ? "page" : undefined} className="subtab">{t(v === "rating" ? "history.rank.viewRating" : "history.rank.viewPoints")}</Link>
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
