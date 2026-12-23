import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Fragment, Suspense, type ReactNode } from "react";
import PostCard from "@/components/feed/PostCard";
import TalkComposer from "@/components/feed/TalkComposer";
import GameBadge from "@/components/GameBadge";
import { LiveDot } from "@/components/majors/MajorParts";
import { getSet, isSource } from "@/lib/brackets";
import { bracketPath, setWatchMoment, SOURCE_NAMES, type BracketSource, type SetDetail, type SetPlayer } from "@/lib/brackets/types";
import LoadFailed from "@/components/brackets/LoadFailed";
import VodPlayer from "@/components/brackets/VodPlayer";
import ShareButton from "@/components/ui/ShareButton";
import Versus from "@/components/stats/Versus";
import CharacterIcon from "@/components/CharacterIcon";
import { characterKey } from "@/lib/characters";
import { HeadToHeadCard } from "@/components/stats/StatsCards";
import { getRecentSets, headToHead, statsAllowedForPlayer } from "@/lib/playerStats";
import { findVodMoment, twitchTime } from "@/lib/twitch";
import { unixNow } from "@/lib/format";
import { getSetComments, getSetQuotes, getSetRefId } from "@/lib/posts";
import { ownPictureMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";
import { postAboutSet } from "../../actions";
import { SetSkeleton } from "@/components/ui/Skeleton";
import SetVods from "@/components/vods/SetVods";
import LunarGames from "@/components/slippi/LunarGames";
import LuckyHeadToHead from "@/components/stats/LuckyHeadToHead";
import { luckyStatsOn } from "@/lib/luckyStats";
import { lunarSetId } from "@/lib/lunar";
import { scoreLine, scoreText } from "@/lib/brackets/score";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";
import { localRound } from "@/lib/i18n/rounds";
import { signInPath } from "@/lib/returnTo";
import NewTab from "@/components/ui/NewTab";
import { shouldLogLoadFailure } from "@/lib/pageLoadLog";

type Tr = (key: MessageKey, values?: Values) => string;

/** A phrase with one {placeholder} filled by a React node (a link): pass MARK as its value. */
const MARK = "\u0001";
function withNode(text: string, node: ReactNode) {
  return <>{text.split(/(\u0001)/).map((part, i) => (part === MARK ? <Fragment key={i}>{node}</Fragment> : part))}</>;
}

/** One start.gg/parry.gg read per page view, shared by the title and the page (React cache: when the kept
 *  copy is missing or start.gg is busy, the two used to ask twice and log the failure twice). */
const setOnce = cache((source: BracketSource, id: string) =>
  getSet(source, id).catch((e) => {
    // Not logged again when it's already in the log or isn't a real failure (start.gg busy, round 1545).
    if (shouldLogLoadFailure(e)) console.error("Set load failed", e);
    return undefined;
  }),
);

async function load(props: PageProps<"/sets/[source]/[id]">) {
  const { source, id } = await props.params;
  if (!isSource(source)) notFound();
  const set = await setOnce(source, decodeURIComponent(id));
  return { source, set };
}

const title = (s: SetDetail) =>
  `${s.players[0]?.name ?? "TBD"} vs ${s.players[1]?.name ?? "TBD"} · ${s.roundLabel}`;

/** The same title in the visitor's language (link previews keep the English one). */
const localTitle = (s: SetDetail, t: Tr) =>
  t("browse.set.title", { a: s.players[0]?.name ?? t("event.tbd"), b: s.players[1]?.name ?? t("event.tbd"), round: localRound(s.roundLabel, t) });

export async function generateMetadata(props: PageProps<"/sets/[source]/[id]">): Promise<Metadata> {
  const { set } = await load(props);
  if (!set) return { title: "Set" };
  const score = set.state === "done" ? ` (${scoreLine(set.players[0]?.score, set.players[1]?.score)})` : "";
  return ownPictureMeta(title(set), `${set.event.tournamentName} · ${set.event.eventName}${score}`);
}

/** `href` = their player page (start.gg players). */
function Side({ p, waiting, done, align, href, t }: { p: SetPlayer | null; waiting: string | null; done: boolean; align: "left" | "right"; href?: string | null; t: Tr }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col ${align === "right" ? "items-end text-right" : ""}`}>
      {p ? (
        <>
          {p.prefix && <span className="truncate text-meta text-muted">{p.prefix}</span>}
          {href ? (
            <Link href={href} className={`duel-name max-w-full hover:underline ${done && !p.won ? "text-muted" : ""}`}>{p.name}</Link>
          ) : (
            <span className={`duel-name max-w-full ${done && !p.won ? "text-muted" : ""}`}>{p.name}</span>
          )}
          {p.seed !== null && <span className="text-meta text-muted">{t("browse.set.seed", { n: p.seed })}</span>}
        </>
      ) : (
        <span className="text-muted italic">{waiting ? localRound(waiting, t) : t("event.tbd")}</span>
      )}
    </div>
  );
}

/** The fighters a side played in one game, as stock icons beside their names. */
function GameChars({ game, names }: { game: SetDetail["event"]["game"]; names: string[] | undefined }) {
  if (!game || !names?.length) return null;
  return <span className="flex shrink-0 gap-0.5">{names.map((n) => <CharacterIcon key={n} game={game} character={characterKey(n)} size={24} />)}</span>;
}

async function SetContent(props: PageProps<"/sets/[source]/[id]">) {
  const { source, set } = await load(props);
  if (set === null) notFound();
  const [t, lang] = await Promise.all([getT(), getLang()]);
  if (!set) return <LoadFailed className="m-4" text={t("browse.set.loadFailed", { source: SOURCE_NAMES[source] })} again={t("browse.tryAgain")} />;

  const userId = await getUserId();
  const moment = set.stream?.source === "TWITCH" ? setWatchMoment(set) : null;
  const [refId, vod] = await Promise.all([
    getSetRefId(source, set.id),
    moment && set.stream ? findVodMoment(set.stream.name, moment.at).catch(() => null) : Promise.resolve(null),
  ]);
  const [comments, quotes] = refId ? await Promise.all([getSetComments(refId, userId), getSetQuotes(refId, userId)]) : [[], []];
  const now = unixNow();
  const [a, b] = set.players;
  const done = set.state === "done";
  // Lunar Melee keeps replays of some finished Melee sets under their start.gg number (round 1111, lib/lunar.ts).
  const lunarId = done && set.event.game === "melee" ? lunarSetId(source, set.id) : null;
  const name = (entrantId: string | null) => (entrantId === a?.entrantId ? a?.name : entrantId === b?.entrantId ? b?.name : null);
  // Names open the player's page: their record and recent sets.
  const playerHref = (p: SetPlayer | null) => (source === "startgg" && p?.playerId ? `/players/${p.playerId}` : null);

  return (
    <LangProvider lang={lang}>
    <article className="flex flex-col">
      <header className="flex flex-col gap-1 px-4 pt-4">
        <h1 className="sr-only">{localTitle(set, t)}</h1>
        <div className="flex flex-wrap items-center gap-1.5">
          {set.state === "live" && <LiveDot />}
          {set.event.game && <GameBadge game={set.event.game} />}
          <span className="text-meta text-muted">{set.identifier ? `${t("browse.set.setId", { id: set.identifier })} · ` : ""}{localRound(set.roundLabel, t)}</span>
        </div>
        <p className="text-meta text-muted">
          {set.event.tournamentSlug ? (
            <Link href={`/events/${set.event.tournamentSlug}`} className="hover:underline">{set.event.tournamentName}</Link>
          ) : (
            set.event.tournamentName
          )}{" "}
          · {set.event.eventName}
        </p>
      </header>

      <section aria-label={t("browse.set.score")} className="card card-cut mx-4 mt-3 px-4 py-5 sm:px-6 sm:py-7">
        <Versus
          large
          left={<Side p={a} waiting={set.waitingOn[0]} done={done} align="left" href={playerHref(a)} t={t} />}
          right={<Side p={b} waiting={set.waitingOn[1]} done={done} align="right" href={playerHref(b)} t={t} />}
          a={scoreText(a?.score, b?.score, "–")}
          b={scoreText(b?.score, a?.score, "–")}
          lead={a?.won ? "a" : b?.won ? "b" : null}
        />
        {/* The light plate and bold type are how the winner shows: said in words for screen readers (round 1625). */}
        {done && (a?.won || b?.won) && <span className="sr-only">{t("browse.set.winner", { name: (a?.won ? a : b)!.name })}</span>}
      </section>

      {set.games.length > 0 && (
        <section aria-label={t("browse.set.games")} className="mx-4 mt-3 flex flex-col overflow-hidden card">
          {/* Round 1625: a check marks who won the game (it was only bolder, and invisible where no characters were
              reported: those games show the players' names), and phones get the stage too, under the game's number. */}
          {set.games.map((g) => (
            <div key={g.number} className="flex items-center gap-3 border-b border-line px-3 py-2 text-body last:border-b-0">
              <span className="w-20 shrink-0 text-meta text-muted sm:w-14">
                {t("setroom.game", { n: g.number })}
                {g.stage && <span className="block text-[11px] leading-tight sm:hidden">{g.stage}</span>}
              </span>
              <span className={`flex min-w-0 flex-1 items-center gap-2 ${g.winnerEntrantId === a?.entrantId ? "font-bold" : "text-muted"}`}>
                <GameChars game={set.event.game} names={a ? g.characters[a.entrantId] : undefined} />
                <span className="min-w-0 truncate">{(a && (g.characters[a.entrantId]?.join(", ") || a.name)) || "—"}</span>
                {g.winnerEntrantId && g.winnerEntrantId === a?.entrantId && <Icon name="check" className="shrink-0" />}
              </span>
              <span className="text-meta text-muted">{t("browse.set.vs")}</span>
              <span className={`flex min-w-0 flex-1 items-center justify-end gap-2 text-right ${g.winnerEntrantId === b?.entrantId ? "font-bold" : "text-muted"}`}>
                {g.winnerEntrantId && g.winnerEntrantId === b?.entrantId && <Icon name="check" className="shrink-0" />}
                <span className="min-w-0 truncate">{(b && (g.characters[b.entrantId]?.join(", ") || b.name)) || "—"}</span>
                <GameChars game={set.event.game} names={b ? g.characters[b.entrantId] : undefined} />
              </span>
              <span className="hidden w-32 shrink-0 truncate text-right text-meta text-muted sm:block">{g.stage ?? ""}</span>
              <span className="sr-only">{t("browse.set.winner", { name: name(g.winnerEntrantId) ?? t("browse.set.unknown") })}</span>
            </div>
          ))}
        </section>
      )}

      {set.stream?.source === "TWITCH" && (
        <section aria-labelledby="watch" className="mx-4 mt-3 flex flex-col gap-2">
          <h2 id="watch" className="font-bold">{t("browse.set.watch")}</h2>
          {vod ? (
            <>
              <VodPlayer videoId={vod.videoId} time={twitchTime(vod.offset)} title={t("browse.set.onChannel", { title: localTitle(set, t), channel: vod.channel })} />
              <p className="text-meta text-muted">
                {t(moment?.estimated ? "browse.set.fromStreamEstimated" : "browse.set.fromStream", { channel: vod.channel })}{" "}
                <a href={vod.url} target="_blank" rel="noopener noreferrer" className="link">{t("browse.set.openTwitch")}&nbsp;<Icon name="external" /><NewTab /></a>
              </p>
            </>
          ) : (
            <p className="text-meta text-muted">
              {withNode(
                t(done ? "browse.set.streamedGone" : "browse.set.streamedOn", { link: MARK }),
                <a href={`https://www.twitch.tv/${encodeURIComponent(set.stream.name)}`} target="_blank" rel="noopener noreferrer" className="link">twitch.tv/{set.stream.name}<NewTab /></a>,
              )}
            </p>
          )}
        </section>
      )}

      {/* The set's games as Slippi replays, where Lunar Melee has them (round 1111): played back in Smashy's player. */}
      {lunarId && <LunarGames id={lunarId} className="mx-4 mt-3" />}

      {/* Videos members added (any set: streamed or not). */}
      {source !== "smashy" && (
        <Suspense fallback={null}>
          <SetVods source={source} setId={set.id} userId={userId} className="mx-4 mt-3" fromSource={set.vodUrl ?? null} />
        </Suspense>
      )}

      {userId && source === "startgg" && a?.playerId && b?.playerId && (
        <div className="mx-4 mt-3">
          <Suspense fallback={null}>
            <SetHeadToHead a={{ id: a.playerId, name: a.name }} b={{ id: b.playerId, name: b.name }} setId={set.id} t={t} />
          </Suspense>
        </div>
      )}

      {/* Their Melee record with locals, from Lucky Stats (round 1118): for guests too; the route hides hidden players. */}
      {source === "startgg" && set.event.game === "melee" && a?.playerId && b?.playerId && luckyStatsOn() && (
        <LuckyHeadToHead a={{ id: a.playerId, name: a.name }} b={{ id: b.playerId, name: b.name }} className="mx-4 mt-3" />
      )}

      <div className="flex flex-wrap gap-2 px-4 py-3">
        <Link href={bracketPath(source, set.event.eventId, set.groupId)} className="btn btn-sm btn-outline">{t("browse.set.viewInBracket")}</Link>
        <ShareButton path={`/sets/${source}/${encodeURIComponent(set.id)}`} title={title(set)} label={t("browse.set.share")} className="btn btn-sm btn-ghost" />
        <a href={set.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-ghost">{t("browse.openOn", { source: SOURCE_NAMES[source] })} <Icon name="external" /><NewTab /></a>
      </div>

      <section aria-labelledby="talk" className="flex flex-col gap-3 border-t border-line px-4 py-4">
        <h2 id="talk" className="font-bold">{t("browse.set.talk")}</h2>
        {userId ? (
          <TalkComposer action={postAboutSet} hidden={{ source, set_id: set.id }} placeholder={t("browse.set.placeholder")} thing="set" />
        ) : (
          <p className="text-muted">{withNode(t("browse.set.joinToComment", { link: MARK }), <Link prefetch={false} href={signInPath(`/sets/${source}/${(await props.params).id}`)} className="link">{t("browse.joinSmashy")}</Link>)}</p>
        )}
      </section>

      <section aria-label={t("browse.set.comments")} className="border-t border-line">
        {comments.length === 0 ? (
          <p className="p-4 text-muted">{t("browse.set.noComments")}</p>
        ) : (
          <div className="divide-y divide-line">
            {comments.map((p) => <PostCard key={p.id} post={p} now={now} viewerId={userId} />)}
          </div>
        )}
      </section>

      {quotes.length > 0 && (
        <section aria-labelledby="shared" className="border-t border-line">
          <h2 id="shared" className="px-4 pt-4 font-bold">{t("browse.set.shared")}</h2>
          <div className="divide-y divide-line">
            {quotes.map((p) => <PostCard key={p.id} post={p} now={now} viewerId={userId} />)}
          </div>
        </section>
      )}
    </article>
    </LangProvider>
  );
}

/** The two players' history against each other (only if both allow their stats to be shown). */
async function SetHeadToHead({ a, b, setId, t }: { a: { id: string; name: string }; b: { id: string; name: string }; setId: string; t: Tr }) {
  const [allowA, allowB] = await Promise.all([statsAllowedForPlayer(a.id), statsAllowedForPlayer(b.id)]);
  if (!allowA || !allowB) return null;
  const sets = await getRecentSets(a.id).catch(() => null);
  if (!sets) return null;
  const h2h = headToHead(sets, b.id, setId);
  if (!h2h.sets.length) return null; // first meeting (as far as we can see): nothing to show
  return <HeadToHeadCard left={a.name} right={b.name} h2h={h2h} title={t("browse.set.before")} />;
}

export default function SetPage(props: PageProps<"/sets/[source]/[id]">) {
  return (
    <Suspense fallback={<SetSkeleton />}>
      <SetContent {...props} />
    </Suspense>
  );
}
