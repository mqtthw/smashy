// Smash history: the biggest rivalries at majors (round 1531, inspired by NEO!'s rivalries page). The pairs who met
// most often in majors' main brackets, with each side's wins and the years they met; each opens the two players'
// comparison with every set. Facts only, not a ranking. The counting is lib/rivalries.ts.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import OverflowRow from "@/components/ui/OverflowRow";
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
      <Link href={`/history?game=${game}`} className="text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {t("history.title")}</Link>
      <h1 className="text-2xl font-bold">{t("history.rivalry.title", { game: g })}</h1>
      <OverflowRow label={t("history.games")}>
        {GAME_KEYS.map((k) => (
          <Link key={k} href={`/history/rivalries?game=${k}`} aria-current={k === game ? "page" : undefined} className="chip">{GAMES[k].short}</Link>
        ))}
      </OverflowRow>
      <p className="text-sm text-muted">{t("history.rivalry.intro", { game: g })}</p>
      {list === null ? (
        <p className="card p-4 text-sm text-muted">{t("history.rivalry.failed")}</p>
      ) : list.length === 0 ? (
        <p className="card p-4 text-sm text-muted">{t("history.rivalry.none", { game: g })}</p>
      ) : (
        <ol className="card rec rec-lead">
          {list.map((r, i) => {
            const span = year(r.firstAt) === year(r.lastAt) ? year(r.firstAt) : `${year(r.firstAt)}–${year(r.lastAt)}`;
            return (
              <li key={`${r.a.id}-${r.b.id}`}>
                <Link href={`/players/compare?a=${r.a.id}&b=${r.b.id}`} className="rec-row py-2.5 hover:bg-surface-2">
                  <span className="rec-n">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    {/* Who's ahead reads bright, and the bar under the names shows by how much. */}
                    <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-baseline gap-x-3">
                      <span className={`rec-name truncate ${r.a.wins < r.b.wins ? "text-muted" : ""}`}>{r.a.name}</span>
                      <span className="fig"><b>{r.a.wins}–{r.b.wins}</b></span>
                      <span className={`rec-name truncate text-right ${r.b.wins < r.a.wins ? "text-muted" : ""}`}>{r.b.name}</span>
                    </span>
                    <span className="split my-1.5" aria-hidden="true">
                      <span data-lead={r.a.wins >= r.b.wins ? "" : undefined} style={{ flexGrow: r.a.wins }} />
                      <span data-lead={r.b.wins > r.a.wins ? "" : undefined} style={{ flexGrow: r.b.wins }} />
                    </span>
                    <span className="block text-meta text-muted">{t("history.rivalry.sets", { n: r.sets })} {t("history.rivalry.majors", { n: r.majors })} · {span}</span>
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
