// Smash history: the biggest rivalries at majors (round 1531, inspired by NEO!'s rivalries page). The pairs who met
// most often in majors' main brackets, with each side's wins and the years they met; each opens the two players'
// comparison with every set. Facts only, not a ranking. The counting is lib/rivalries.ts.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { GAME_KEYS, GAMES, isGameKey, type GameKey } from "@/lib/games";
import { T } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";
import { getRivalries } from "@/lib/rivalries";

export async function generateMetadata(props: PageProps<"/history/rivalries">): Promise<Metadata> {
  const sp = await props.searchParams;
  const game: GameKey = isGameKey(sp.game) ? sp.game : "melee";
  const t = await getT();
  return { title: t("history.rivalry.title", { game: GAMES[game].short }), description: t("history.rivalry.intro", { game: GAMES[game].short }) };
}

const year = (iso: string | null) => (iso ? iso.slice(0, 4) : "?");

async function Rivalries({ searchParams }: { searchParams: PageProps<"/history/rivalries">["searchParams"] }) {
  const sp = await searchParams;
  const game: GameKey = isGameKey(sp.game) ? sp.game : "melee";
  const g = GAMES[game].short;
  const [t, list] = await Promise.all([getT(), getRivalries(game).catch(() => null)]);
  return (
    <>
      <Link href={`/history?game=${game}`} className="text-sm text-muted hover:text-foreground">← {t("history.title")}</Link>
      <h1 className="text-2xl font-bold">{t("history.rivalry.title", { game: g })}</h1>
      <nav aria-label={t("history.games")} className="flex flex-wrap gap-2">
        {GAME_KEYS.map((k) => (
          <Link key={k} href={`/history/rivalries?game=${k}`} aria-current={k === game ? "page" : undefined} className="chip py-1">{GAMES[k].short}</Link>
        ))}
      </nav>
      <p className="text-sm text-muted">{t("history.rivalry.intro", { game: g })}</p>
      {list === null ? (
        <p className="card p-4 text-sm text-muted">{t("history.rivalry.failed")}</p>
      ) : list.length === 0 ? (
        <p className="card p-4 text-sm text-muted">{t("history.rivalry.none", { game: g })}</p>
      ) : (
        <ol className="card divide-y divide-line">
          {list.map((r, i) => {
            const span = year(r.firstAt) === year(r.lastAt) ? year(r.firstAt) : `${year(r.firstAt)}–${year(r.lastAt)}`;
            return (
              <li key={`${r.a.id}-${r.b.id}`}>
                <Link href={`/players/compare?a=${r.a.id}&b=${r.b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className="w-6 shrink-0 text-right text-meta tabular-nums text-muted">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex flex-wrap items-baseline gap-x-2 font-semibold">
                      <span className="truncate">{r.a.name}</span>
                      <span className="font-mono tabular-nums">{r.a.wins}–{r.b.wins}</span>
                      <span className="truncate">{r.b.name}</span>
                    </span>
                    <span className="text-meta text-muted">{t("history.rivalry.sets", { n: r.sets })} {t("history.rivalry.majors", { n: r.majors })} · {span}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-meta text-muted"><T k="history.source" /></p>
    </>
  );
}

export default function RivalriesPage(props: PageProps<"/history/rivalries">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<CardListSkeleton count={8} />}>
        <Rivalries searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
