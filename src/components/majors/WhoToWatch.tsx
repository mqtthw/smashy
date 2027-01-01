// A major's "Who to watch" (round 1699): each game's best-rated entrants, with its bracket, its pick'em and a picture to
// share. The biggest bracket is open, the others fold. Shows nothing when start.gg or the ratings can't be read.
import Link from "next/link";
import GameBadge from "@/components/GameBadge";
import CharacterIcon from "@/components/CharacterIcon";
import Hint from "@/components/ui/Hint";
import Icon from "@/components/ui/Icon";
import NewTab from "@/components/ui/NewTab";
import { bracketPath } from "@/lib/brackets/types";
import { bracketLabel } from "@/lib/bracketLabel";
import { characterName } from "@/lib/characters";
import { GAMES } from "@/lib/games";
import { localeFor, type MessageKey, type Values } from "@/lib/i18n/core";
import { watchLists, type WatchList } from "@/lib/majorWatch";
import { SHOWN_TO_WATCH } from "@/lib/watchPick";

type Props = { slug: string; lang: string; t: (key: MessageKey, values?: Values) => string };

export default async function WhoToWatch({ slug, lang, t }: Props) {
  const lists = await watchLists(slug).catch(() => []);
  if (!lists.length) return null;
  return (
    <section aria-labelledby="who-to-watch" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="who-to-watch" className="scroll-mt-16 font-bold">{t("browse.watch.title")}</h2>
        <Hint>{t("browse.watch.how")}</Hint>
      </div>
      {lists.map((l, i) => (
        <details key={l.event.id} open={i === 0} className="card group overflow-hidden">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            <GameBadge game={l.event.game} />
            <span className="min-w-0 flex-1 truncate">{bracketLabel(l.event.name, l.event.game)}</span>
            <span className="text-meta font-normal text-muted tabular-nums">{t("browse.entrants", { n: l.entrants || l.event.entrants })}</span>
            <Icon name="chevronRight" className="shrink-0 text-muted transition-transform group-open:rotate-90" />
          </summary>
          <List l={l} slug={slug} lang={lang} t={t} />
        </details>
      ))}
    </section>
  );
}

function List({ l, slug, lang, t }: { l: WatchList } & Props) {
  const { id, game, state } = l.event;
  return (
    <>
      <ol className="divide-y divide-line border-t border-line">
        {l.top.slice(0, SHOWN_TO_WATCH).map((p) => (
          <li key={p.playerId}>
            <Link href={`/players/${p.playerId}`} className="flex items-center gap-3 px-4 py-2 hover:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block text-meta text-muted">
                  {t("feed.start.rank", { n: p.rank, game: GAMES[game].short, rating: p.rating.toLocaleString(localeFor(lang)) })}
                  {p.seed !== null && ` · ${t("browse.watch.seed", { n: p.seed })}`}
                </span>
              </span>
              <span className="flex shrink-0 gap-1" title={p.chars?.map((c) => characterName(game, c)).join(", ")}>
                {p.chars?.slice(0, 2).map((c) => <CharacterIcon key={c} game={game} character={c} size={24} />)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
        <Link href={bracketPath("startgg", id)} className="btn btn-sm btn-primary">{t("browse.bracket")}</Link>
        <Link href={`/pickem/${id}`} className="btn btn-sm btn-outline">{t("browse.majors.pickem")}</Link>
        <a href={`/events/${encodeURIComponent(slug)}/watch.png?event=${id}${lang === "en" ? "" : `&lang=${lang}`}`} target="_blank" rel="noopener" className="btn btn-sm btn-outline"><Icon name="image" /> {t("browse.watch.picture")}<NewTab /></a>
        {state !== "COMPLETED" && <Link prefetch={false} href={`${bracketPath("startgg", id)}/seeding`} className="btn btn-sm btn-ghost">{t("browse.watch.all", { n: l.rated })}</Link>}
      </div>
    </>
  );
}
