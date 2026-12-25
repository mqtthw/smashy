// Characters at majors (round 1066, docs/luckystats-parity-plan.md #11 and #9): how often each character is played in
// majors' top 64 on, by how many players, and how often they win the set, with whether they've been played more or less
// in the last two years. From the sets Smash history saved (lib/characterUsage.ts); facts only, no character ratings.
import Icon from "@/components/ui/Icon";
import TitleHint from "@/components/ui/TitleHint";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import CharacterIcon from "@/components/CharacterIcon";
import CharactersVsRatings from "@/components/history/CharactersVsRatings";
import LoadFailed from "@/components/brackets/LoadFailed";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { MIN_DECIDED, majorCharacterSets, usageByCharacter } from "@/lib/characterUsage";
import { GAMES, isGameKey, type GameKey } from "@/lib/games";
import { getLang, getT } from "@/lib/i18n/server";

/** Games with enough saved sets with characters to say anything (the others' brackets rarely recorded them). */
const SHOWN: GameKey[] = ["melee", "ultimate", "smash4"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("history.chars.metaTitle"), description: "Which Super Smash Bros. characters are played at majors, by how many players, and how often they win their sets, game by game." };
}

async function Characters({ searchParams }: { searchParams: PageProps<"/history/characters">["searchParams"] }) {
  const sp = await searchParams;
  const game: GameKey = isGameKey(sp.game) && SHOWN.includes(sp.game) ? sp.game : "melee";
  const [t, lang, data] = await Promise.all([getT(), getLang(), majorCharacterSets(game).catch(() => null)]);
  const list = data ? usageByCharacter(game, data.sets) : [];
  const pct = (x: number) => (x * 100).toLocaleString(lang, { maximumFractionDigits: x < 0.1 ? 1 : 0 }) + "%";
  const top = list[0]?.share ?? 1;
  return (
    <>
      <Link href={`/history?game=${game}`} className="text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {t("history.title")}</Link>
      <TitleHint
        title={t("history.chars.title", { game: GAMES[game].short })}
        hint={data && list.length > 0 && t("history.chars.intro", { sets: data.sets.length.toLocaleString(lang), from: data.from ?? "", to: data.to ?? "" })}
      />
      <nav aria-label={t("history.games")} className="flex flex-wrap gap-2">
        {SHOWN.map((k) => (
          <Link key={k} href={`/history/characters?game=${k}`} aria-current={k === game ? "page" : undefined} className="chip py-1">{GAMES[k].short}</Link>
        ))}
      </nav>
      {!data ? (
        <LoadFailed text={t("history.loadFailed")} again={t("browse.tryAgain")} />
      ) : !list.length ? (
        <p className="card p-4 text-sm text-muted">{t("history.chars.none")}</p>
      ) : (
        <>
          <ol className="card rec rec-lead">
            {list.map((c, i) => {
              // Played more or less in the last two years than over all the years (a quarter more, or less, counts).
              const trend = c.recentShare === null ? 0 : c.recentShare > c.share * 1.25 ? 1 : c.recentShare < c.share * 0.75 ? -1 : 0;
              return (
                <li key={c.key}>
                  <div className="rec-row">
                  <span className="rec-n" data-n={i + 1}>{i + 1}</span>
                  <CharacterIcon game={game} character={c.key} size={i ? 28 : 48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <Link href={`/games/${game}/${c.key}`} className="rec-name truncate hover:underline">{c.name}</Link>
                      <span className="fig shrink-0">
                        <b>{pct(c.share)}</b>
                        {trend !== 0 && (
                          <span className={`ml-1 font-bold ${trend > 0 ? "text-success" : "text-danger"}`} title={t(trend > 0 ? "history.chars.rising" : "history.chars.falling")}>
                            {trend > 0 ? <Icon name="triangleUp" /> : <Icon name="triangleDown" />}
                            <span className="sr-only">{t(trend > 0 ? "history.chars.rising" : "history.chars.falling")}</span>
                          </span>
                        )}
                      </span>
                    </div>
                    {/* How much they're played, as a bar against the most played. */}
                    <div className="bar mt-1" aria-hidden="true">
                      <div style={{ width: `${Math.max(2, (c.share / top) * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-meta text-muted">
                      {t("history.chars.sets", { n: c.sets })} · {t("history.chars.players", { n: c.players })}
                      {c.winRate !== null ? ` · ${t("history.chars.winRate", { rate: pct(c.winRate) })}` : ""}
                    </p>
                  </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="text-meta text-muted">{t("history.chars.how", { min: MIN_DECIDED })}</p>
          {/* Round 1090: how each character's players did against their ratings from majors (games with ratings). */}
          {(game === "melee" || game === "ultimate") && (
            <Suspense fallback={null}>
              <CharactersVsRatings game={game} />
            </Suspense>
          )}
          <Link href={`/history/records?game=${game}`} className="link self-start text-sm">{t("history.chars.toRecords")} <Icon name="arrowRight" /></Link>
        </>
      )}
    </>
  );
}

export default function HistoryCharactersPage(props: PageProps<"/history/characters">) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <Suspense fallback={<CardListSkeleton count={8} />}>
        <Characters searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
