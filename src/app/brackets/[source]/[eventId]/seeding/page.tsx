// Seeding by rating (round 1085, docs/luckystats-parity-plan.md #13; Lucky Stats' seeding tool): a start.gg event's
// entrants in the order their ratings from majors suggest (lib/seedByRating.ts), beside their seed now. Only rated
// entrants move, within the spots they hold, and only with a rating as sure as the Rating list's (round 1085: unsure ones
// jumped a hundred spots). A TO's check, not start.gg's seeding: nothing is changed on start.gg.
import MoveMark from "@/components/ui/MoveMark";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import LoadFailed from "@/components/brackets/LoadFailed";
import Hint from "@/components/ui/Hint";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { getStartggSeedList } from "@/lib/brackets/startgg";
import { bracketPath } from "@/lib/brackets/types";
import type { GameKey } from "@/lib/games";
import { getLang, getT } from "@/lib/i18n/server";
import { SETTLED_RD, majorRatings, ratingsNowFor } from "@/lib/majorRatings";
import { playersHidingStats } from "@/lib/playerStats";
import { STRENGTH_TOP, eventStrength, seedByRating } from "@/lib/seedByRating";

const RATED_GAMES: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("browse.seed.title"), robots: { index: false, follow: false } };
}

async function Seeding(props: PageProps<"/brackets/[source]/[eventId]/seeding">) {
  const { source, eventId } = await props.params;
  const [t, lang] = await Promise.all([getT(), getLang()]);
  if (source !== "startgg") return <p className="card p-4 text-sm text-muted">{t("browse.seed.onlyStartgg")}</p>;
  const id = decodeURIComponent(eventId);
  if (!/^\d{1,12}$/.test(id)) notFound();
  const list = await getStartggSeedList(id).catch(() => undefined);
  if (list === null) notFound();
  if (!list) return <LoadFailed text={t("browse.bracket.loadFailed", { source: "start.gg" })} again={t("browse.tryAgain")} />;
  const header = (
    <header className="flex flex-col gap-1">
      <p className="text-meta text-muted">
        <Link href={bracketPath("startgg", list.eventId, null)} className="hover:underline">{list.tournamentName} · {list.eventName}</Link>
      </p>
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 text-2xl font-bold">{t("browse.seed.title")}</h1>
        <Hint>{t("browse.seed.intro")}</Hint>
      </div>
    </header>
  );
  const note = (key: Parameters<typeof t>[0]) => (
    <>
      {header}
      <p className="card p-4 text-sm text-muted">{t(key)}</p>
    </>
  );
  if (list.teams) return note("browse.seed.teams");
  if (!list.game || !RATED_GAMES.includes(list.game)) return note("browse.seed.noGame");

  await connection(); // ratingsNowFor reads the clock: Next refuses it while preparing the page ahead (round 1103)
  const ids = list.entrants.flatMap((e) => (e.playerId ? [e.playerId] : []));
  const [all, hidden] = await Promise.all([majorRatings(list.game).catch(() => null), ids.length ? playersHidingStats(ids).catch(() => null) : Promise.resolve(new Set<string>())]);
  if (!all || !hidden) return note("history.rank.failed");
  const wanted = new Set(ids.filter((x) => !hidden.has(x)));
  const rows = seedByRating(list.entrants, ratingsNowFor(all.players, wanted, SETTLED_RD));
  const rated = rows.filter((r) => r.rating).length;
  const moved = rows.filter((r) => r.moved).length;
  const strength = eventStrength(rows);
  return (
    <>
      {header}
      {!rated ? (
        <p className="card p-4 text-sm text-muted">{t("browse.seed.none")}</p>
      ) : (
        <>
          <p className="text-meta text-muted">
            {t("browse.seed.summary", { rated, n: list.entrants.length })} · {list.entrants.every((e) => e.seed === null) ? t("browse.seed.unset") : t("browse.seed.moving", { n: moved })}
            {list.total > list.entrants.length ? ` · ${t("browse.seed.cut", { n: list.entrants.length })}` : ""}
          </p>
          {/* Round 1091: how strong the field is, from its rated entrants. */}
          {strength && (
            <p className="card flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-sm">
              <span className="font-bold">{t("browse.seed.strength")}</span>
              <span>{t("browse.seed.strengthTop", { n: STRENGTH_TOP, rating: strength.top.toLocaleString(lang) })}</span>
              <span className="text-muted">{t("browse.seed.strengthAll", { rating: strength.all.toLocaleString(lang) })}</span>
            </p>
          )}
          <ol className="card divide-y divide-line">
            <li aria-hidden className="flex items-center gap-3 px-3 py-1.5 text-meta font-bold uppercase text-muted">
              <span className="w-8 shrink-0 text-right">{t("browse.seed.suggested")}</span>
              <span className="min-w-0 flex-1" />
              <span className="w-14 shrink-0 text-center">{t("browse.seed.now")}</span>
              <span className="w-16 shrink-0 text-right">{t("browse.seed.rating")}</span>
            </li>
            {rows.map((r) => (
              <li key={r.entrantId} className={`flex items-center gap-3 px-3 py-2 ${r.rating ? "" : "text-muted"}`}>
                <span className="w-8 shrink-0 text-right font-black tabular-nums">{r.suggested}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {r.playerId && r.rating ? <Link href={`/players/${r.playerId}`} className="hover:underline">{r.name}</Link> : r.name}
                </span>
                <span className="w-14 shrink-0 text-center text-meta tabular-nums">
                  {r.seed ?? "–"}
                  {r.moved ? <MoveMark by={r.moved} className="ml-1" /> : null}
                </span>
                <span className="w-16 shrink-0 text-right tabular-nums">
                  {r.rating ? (
                    <>
                      {r.rating.rating.toLocaleString(lang)}
                      <span className="block text-meta text-muted">±{r.rating.rd}</span>
                    </>
                  ) : (
                    <span className="text-meta">–</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="text-meta text-muted">{t("browse.seed.how")}</p>
    </>
  );
}

export default function SeedingPage(props: PageProps<"/brackets/[source]/[eventId]/seeding">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<PageSkeleton />}>
        <Seeding {...props} />
      </Suspense>
    </section>
  );
}
