// Smashy Rankings (round 1081, docs/luckystats-parity-plan.md #2): each game's players ranked by their best results at
// majors in the last 365 days (lib/majorRankings.ts), with how they've moved in the last 30 days. Round 1082 adds the
// Rating view (lib/majorRatings.ts): a Glicko-2 rating from every set at majors, a rough tier, the biggest climbers and
// the biggest upsets. Majors only; players who hide their stats aren't listed (and the list doesn't show if that can't
// be checked). Round 1693, after StartSeeder: one character's players, ratings as they stood at the end of any month,
// characters beside the names, and the list as a picture to post (picture.png).
import MoveMark from "@/components/ui/MoveMark";
import TitleHint from "@/components/ui/TitleHint";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { GAMES, type GameKey } from "@/lib/games";
import { placeKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import { MOVER_DAYS, RESULTS_COUNTED, WINDOW_DAYS, majorResults, rankingWithMovers } from "@/lib/majorRankings";
import { CLIMB_DAYS, pastRatings, playerMains, ratingBoard } from "@/lib/majorRatings";
import CharacterIcon from "@/components/CharacterIcon";
import Icon from "@/components/ui/Icon";
import NewTab from "@/components/ui/NewTab";
import ShareButton from "@/components/ui/ShareButton";
import { CHARACTERS, characterName } from "@/lib/characters";
import { charactersIn, monthName, onlyCharacter, RANKED_GAMES, rankHref, rankPictureHref, readRankQuery, type RankQuery } from "@/lib/rankingQuery";
import Figure from "@/components/stats/Figure";
import RatingTier from "@/components/history/RatingTier";
import { playersHidingStats } from "@/lib/playerStats";
import FindInList from "./FindInList";
import RankFilters from "./RankFilters";

const LIST = 100;
/** The character filter shows once this many listed players have a character: Smash 64's brackets hardly record them. */
const ENOUGH_MAINS = 10;
type T = Awaited<ReturnType<typeof getT>>;

export async function generateMetadata(props: PageProps<"/rankings">): Promise<Metadata> {
  const [t, lang, sp] = await Promise.all([getT(), getLang(), props.searchParams]);
  const q = readRankQuery((k) => sp[k]);
  const picture = { url: rankPictureHref(q, lang), width: 1200, height: 630 };
  return {
    title: Object.keys(sp).length ? titleOf(q, t, lang) : t("history.rank.metaTitle"),
    description: "Super Smash Bros. players ranked by their best results at majors in the last year, game by game, with ratings, who's climbing and the biggest upsets.",
    openGraph: { images: [picture] },
    twitter: { card: "summary_large_image", images: [picture] },
    // Every character and month is the same players again: only each game's lists are for search engines.
    ...((q.char || q.asOf) && { robots: { index: false, follow: true } }),
  };
}

/** "Melee ratings · Fox · December 2023" */
function titleOf(q: RankQuery, t: T, lang: string): string {
  return [t(q.view === "rating" ? "history.rank.ratingTitle" : "history.rank.title", { game: GAMES[q.game].short }), characterName(q.game, q.char), q.asOf && monthName(q.asOf, lang)].filter(Boolean).join(" · ");
}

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
function PodiumPlace({ rank, playerId, name, moved, figure, sub, mains }: RankRow) {
  return (
    <li className="podium">
      <span className="podium-head">
        <span className="podium-n">{rank}</span>
        {moved}
      </span>
      <span className="block min-w-0">
        <Link href={`/players/${playerId}`} className="podium-name hover:underline after:absolute after:inset-0">{name}</Link>
        <span className="flex items-center gap-2">{figure}{mains}</span>
        <span className="podium-sub">{sub}</span>
      </span>
    </li>
  );
}

type RankRow = { rank: number; playerId: string; name: string; moved: React.ReactNode; tier?: React.ReactNode; figure: React.ReactNode; sub: React.ReactNode; mains?: React.ReactNode };

/** The characters someone mostly plays, as their icons, said by name to a screen reader. */
function Mains({ game, mains }: { game: GameKey; mains: string[] | undefined }) {
  if (!mains?.length) return null;
  const names = mains.map((c) => characterName(game, c) ?? c).join(", ");
  return (
    <span className="inline-flex shrink-0 items-center gap-1" title={names}>
      <span className="sr-only">{names}</span>
      {mains.map((c) => <CharacterIcon key={c} game={game} character={c} size={20} />)}
    </span>
  );
}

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
                {/* The icons on the small line: beside the name they left a phone four letters of it. */}
                <span className="flex items-center gap-1.5 text-meta text-muted">
                  {r.mains}
                  <span className="line-clamp-2 min-w-0 sm:line-clamp-1">{r.sub}</span>
                </span>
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

/** The character and month to pick from. Characters by name; months newest first, by year. */
function filters(q: RankQuery, lists: (string[] | undefined)[], months: string[], lang: string) {
  const played = new Set(lists.filter((l) => l?.length).length >= ENOUGH_MAINS || q.char ? charactersIn(lists) : []);
  if (q.char) played.add(q.char); // picked, though nobody in this list plays them
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].reverse();
  return (
    <RankFilters
      query={q}
      characters={CHARACTERS[q.game].filter((c) => played.has(c.key)).map(({ key, name }) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name))}
      months={years.map((year) => ({ year, months: months.filter((m) => m.startsWith(year)).reverse().map((key) => ({ key, name: monthName(key, lang) })) }))}
    />
  );
}

/** Under a list: its picture, its link, and the ratings put to use. */
function UnderList({ q, t, lang }: { q: RankQuery; t: T; lang: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={rankPictureHref(q, lang)} target="_blank" rel="noopener nofollow" className="btn btn-sm btn-outline"><Icon name="image" /> {t("history.rank.picture")}<NewTab /></a>
      <ShareButton path={rankHref(q)} title={titleOf(q, t, lang)} className="btn btn-sm btn-ghost" showLabel />
      {q.view === "rating" && <Link href="/seeding" className="btn btn-sm btn-ghost">{t("browse.seed.title")}</Link>}
    </div>
  );
}

/** Where a character's player stands in the whole ranking, before the rest of the small line. */
const inAll = (q: RankQuery, overall: number, rest: React.ReactNode, t: T) => (q.char ? <><span className="whitespace-nowrap">{t("history.rank.overall", { rank: overall })}</span> · {rest}</> : rest);

const noneWith = (q: RankQuery, t: T) => <p className="card p-4 text-sm text-muted">{t("history.rank.noneWith", { character: characterName(q.game, q.char) ?? "" })}</p>;

async function PointsView({ q, t, lang }: { q: RankQuery; t: T; lang: string }) {
  const { game } = q;
  // Who plays whom is an extra: without it the list still shows.
  const [results, mains] = await Promise.all([majorResults(game).catch(() => null), playerMains(game).catch((): Record<string, string[]> => ({}))]);
  await connection(); // the movers are counted from today: Next refuses the clock while preparing the page ahead (round 1103)
  const everyone = results ? rankingWithMovers(results, new Date().toISOString()) : null;
  const all = everyone && onlyCharacter(everyone, (r) => mains[r.playerId], q.char);
  const hidden = all ? await playersHidingStats(all.slice(0, LIST * 2).map((r) => r.playerId)).catch(() => null) : null;
  const rows = all && hidden ? all.filter((r) => !hidden.has(r.playerId)).slice(0, LIST) : null;
  return (
    <>
      {everyone && filters(q, everyone.slice(0, LIST * 2).map((r) => mains[r.playerId]), [], lang)}
      {!rows ? (
        <p className="card p-4 text-sm text-muted">{t("history.rank.failed")}</p>
      ) : !rows.length ? (
        q.char ? noneWith(q, t) : <p className="card p-4 text-sm text-muted">{t("history.rank.none")}</p>
      ) : (
        <RankList
          names={rows.map((r) => r.name)}
          t={t}
          rows={rows.map((r) => ({
            rank: r.rank,
            playerId: r.playerId,
            name: r.name,
            mains: <Mains game={game} mains={mains[r.playerId]} />,
            moved: <Moved value={r.was === null ? null : r.was - r.overall} title={t("history.rank.movedTitle", { days: MOVER_DAYS })} t={t} />,
            figure: <span className="fig"><b>{r.points.toLocaleString(lang)}</b> {t("history.rank.pts")}</span>,
            // The count first: at the end it was cut off on every phone.
            sub: inAll(q, r.overall, <><span className="whitespace-nowrap">{t("history.rank.results", { n: r.results.length })}</span> · {t("history.rank.best", { place: t(placeKey(r.best.place), { n: r.best.place }), major: r.best.majorName })}</>, t),
          }))}
        />
      )}
      {!!rows?.length && <UnderList q={q} t={t} lang={lang} />}
      <p className="text-meta text-muted">{t("history.rank.how")}{q.char ? ` ${t("history.rank.charactersHow")}` : ""}</p>
    </>
  );
}

/** The ratings as they stood at the end of a month: the list alone (climbers and upsets are about now). */
async function PastView({ q, month, t, lang }: { q: RankQuery; month: string; t: T; lang: string }) {
  const { game } = q;
  const board = await ratingBoard(game).catch(() => null);
  // Only months the list has: any other would be worked out and kept for nothing.
  const known = !!board?.pastMonths.includes(month);
  const all = known ? await pastRatings(game, month).catch(() => null) : null;
  const picked = all && onlyCharacter(all, (r) => r.chars, q.char);
  const hidden = picked ? await playersHidingStats(picked.map((r) => r.playerId)).catch(() => null) : null;
  const rows = picked && hidden ? picked.filter((r) => !hidden.has(r.playerId)).slice(0, LIST) : null;
  return (
    <>
      {board && filters(q, all?.map((r) => r.chars) ?? [], board.pastMonths, lang)}
      {!rows || !all ? (
        <p className="card p-4 text-sm text-muted">{t(board && !known ? "history.rank.noMonth" : "history.rank.failed")}</p>
      ) : !rows.length ? (
        noneWith(q, t)
      ) : (
        <RankList
          names={rows.map((r) => r.name)}
          t={t}
          rows={rows.map((r) => ({
            rank: r.rank,
            playerId: r.playerId,
            name: r.name,
            mains: <Mains game={game} mains={r.chars} />,
            moved: <Moved value={r.climb} title={t("history.rank.pastClimb")} t={t} />,
            tier: <RatingTier rank={r.overall} total={all.length} t={t} />,
            figure: <span className="fig tabular-nums"><b>{r.rating.toLocaleString(lang)}</b> <span title={t("history.rank.sure", { rd: r.rd })}>±{r.rd}</span></span>,
            sub: q.char ? t("history.rank.overall", { rank: r.overall }) : null,
          }))}
        />
      )}
      {!!rows?.length && <UnderList q={q} t={t} lang={lang} />}
      <p className="text-meta text-muted">{t("history.rank.pastHow", { month: monthName(month, lang) })}{q.char ? ` ${t("history.rank.charactersHow")}` : ""}</p>
    </>
  );
}

async function RatingView({ q, t, lang }: { q: RankQuery; t: T; lang: string }) {
  const { game } = q;
  const board = await ratingBoard(game).catch(() => null);
  const ids = board ? [...new Set([...board.list.slice(0, LIST * 2), ...board.climbers].map((r) => r.playerId).concat(board.upsets.flatMap((u) => [u.winnerId, u.loserId])))] : [];
  const hidden = board ? await playersHidingStats(ids).catch(() => null) : null;
  if (!board || !hidden) return <p className="card p-4 text-sm text-muted">{t("history.rank.failed")}</p>;
  const rows = onlyCharacter(board.list, (r) => r.chars, q.char).filter((r) => !hidden.has(r.playerId)).slice(0, LIST);
  const climbers = board.climbers.filter((r) => !hidden.has(r.playerId)).slice(0, 10);
  const upsets = board.upsets.filter((u) => !hidden.has(u.winnerId) && !hidden.has(u.loserId)).slice(0, 10);
  const date = new Intl.DateTimeFormat(lang, { month: "short", year: "numeric" });
  return (
    <>
      {filters(q, board.list.map((r) => r.chars), board.pastMonths, lang)}
      {!rows.length ? (
        q.char ? noneWith(q, t) : <p className="card p-4 text-sm text-muted">{t("history.rank.ratingNone")}</p>
      ) : (
        <>
          <p className="text-meta text-muted">{t("history.rank.ratedCount", { n: q.char ? rows.length : board.players })}</p>
          <RankList
            names={rows.map((r) => r.name)}
            t={t}
            rows={rows.map((r) => ({
              rank: r.rank,
              playerId: r.playerId,
              name: r.name,
              mains: <Mains game={game} mains={r.chars} />,
              moved: <Moved value={r.climb} title={t("history.rank.climbers", { days: CLIMB_DAYS })} t={t} />,
              tier: <RatingTier rank={r.overall} total={board.players} t={t} />,
              figure: <span className="fig tabular-nums"><b>{r.rating.toLocaleString(lang)}</b> <span title={t("history.rank.sure", { rd: r.rd })}>±{r.rd}</span></span>,
              sub: inAll(q, r.overall, t("history.rank.record", { w: r.wins, l: r.sets - r.wins }), t),
            }))}
          />
        </>
      )}
      {rows.length > 0 && <UnderList q={q} t={t} lang={lang} />}
      {!q.char && climbers.length > 0 && (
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
      {!q.char && upsets.length > 0 && (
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
      <p className="text-meta text-muted">{t("history.rank.ratingHow")}{q.char ? ` ${t("history.rank.charactersHow")}` : ""}</p>
    </>
  );
}

async function Rankings({ searchParams }: { searchParams: PageProps<"/rankings">["searchParams"] }) {
  const sp = await searchParams;
  const q = readRankQuery((k) => sp[k]);
  const { game, view } = q;
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <>
      <TitleHint
        title={t(view === "rating" ? "history.rank.ratingTitle" : "history.rank.title", { game: GAMES[game].short })}
        hint={view === "rating" ? t("history.rank.ratingIntro") : t("history.rank.intro", { days: WINDOW_DAYS, n: RESULTS_COUNTED })}
      />
      <nav aria-label={t("history.games")} className="flex flex-wrap gap-2">
        {RANKED_GAMES.map((k) => (
          <Link key={k} href={rankHref({ game: k, view })} aria-current={k === game ? "page" : undefined} className="chip py-1">{GAMES[k].short}</Link>
        ))}
      </nav>
      <nav aria-label={t("history.rank.metaTitle")} className="subtabs">
        {(["points", "rating"] as const).map((v) => (
          <Link key={v} href={rankHref({ game, view: v, char: q.char })} aria-current={v === view ? "page" : undefined} className="subtab">{t(v === "rating" ? "history.rank.viewRating" : "history.rank.viewPoints")}</Link>
        ))}
      </nav>
      {view === "points" ? <PointsView q={q} t={t} lang={lang} /> : q.asOf ? <PastView q={q} month={q.asOf} t={t} lang={lang} /> : <RatingView q={q} t={t} lang={lang} />}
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
