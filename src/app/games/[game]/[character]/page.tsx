import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PostCard from "@/components/feed/PostCard";
import HighlightCard from "@/components/highlights/HighlightCard";
import TypeTabs, { parseType } from "@/components/hub/TypeTabs";
import { CHARACTERS, characterName } from "@/lib/characters";
import { unixNow } from "@/lib/format";
import { logError } from "@/lib/errorLog";
import { GAMES, GAME_KEYS, type GameKey } from "@/lib/games";
import { getMatchupCounts, getTopHighlights } from "@/lib/highlights";
import { RANKED_GAMES } from "@/lib/rankingQuery";
import { ratingBoard } from "@/lib/majorRatings";
import TopPlayers from "@/components/stats/TopPlayers";
import JoinReason from "@/components/ui/JoinReason";
import { characterContent } from "@/lib/matchupPairs";
import MatchupGrid from "@/components/hub/MatchupGrid";
import CharacterHistory, { characterHistoryData } from "@/components/history/CharacterHistory";
import { top8Characters } from "@/lib/historyFirsts";
import CharacterYears from "@/components/history/CharacterYears";
import { getCharacterPosts } from "@/lib/posts";
import { getUserId } from "@/lib/supabase/server";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import CharacterIcon from "@/components/CharacterIcon";
import { characterDiscord } from "@/lib/characterDiscords";
import { CHARACTER_COURSES, CHARACTER_LIBRARIES, cookbookUrl, FRAME_DATA_SOURCE, frameDataLinks, libraryType, LIBRARY_SECTIONS, THIRD_CHAIR_CHAINGRAB_PLAYLIST, THIRD_CHAIR_PLAYLIST, isCounterFor, thirdChairVideo, ultimateGuides, youtubeAt, type CommunityLink } from "@/lib/essentials";
import { characterOverview, inLang, writtenIn } from "@/lib/characterOverviews";
import { traitName } from "@/lib/overviewNames";
import { statLines } from "@/lib/characterStatLines";
import { MELEE_STATS } from "@/lib/characterStats.melee";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";
import type { HighlightType } from "@/lib/highlightTypes";
import NewTab from "@/components/ui/NewTab";
import Hint from "@/components/ui/Hint";
import PageHeader from "@/components/ui/PageHeader";
import Term from "@/components/ui/Term";
import { findTerm } from "@/lib/glossary";
import GuideChapters from "@/components/GuideChapters";
import GuideNotes from "@/components/GuideNotes";
import MoreSummary from "@/components/hub/MoreSummary";
import { guideNotes } from "@/lib/ultimateGuideNotes";
import { GUIDE_VIDEO_YEARS } from "@/lib/guideVideoYears.data";
import GameTrainers, { hasTrainers } from "@/components/hub/GameTrainers";
import { withBuiltInCounts } from "@/lib/matchupSources";

type TFn = (key: MessageKey, values?: Values) => string;

// Library section names, in the visitor's language (same order and types as LIBRARY_SECTIONS).
const LIBRARY_SECTION_KEYS: Record<HighlightType, MessageKey> = {
  guide: "media.lib.guide",
  combo_video: "media.lib.combo_video",
  tech: "media.lib.tech",
  frame_data: "media.lib.frame_data",
  matchup: "media.lib.matchup",
  vod: "media.lib.vod",
  other: "media.lib.other",
};

// The community hashtag prefix per game (also understood by lib/hashtags.ts).
const HASHTAG_PREFIX: Record<GameKey, string> = { ultimate: "SSBU", melee: "SSBM", pplus: "PPlus", smash64: "SSB64", brawl: "SSBB", smash4: "SSB4" };

const isGame = (g: string): g is GameKey => GAME_KEYS.includes(g as GameKey);

export async function generateMetadata({ params }: PageProps<"/games/[game]/[character]">): Promise<Metadata> {
  const { game, character } = await params;
  const name = isGame(game) ? characterName(game, character) : null;
  if (!isGame(game) || !name) return { title: "Not found" };
  const rated = RANKED_GAMES.includes(game) ? ((await ratingBoard(game).catch(() => null))?.list.filter((r) => r.chars?.includes(character)).length ?? 0) : 0;
  const topics = characterTopics(game, character, rated >= 2);
  return {
    title: `${name} (${GAMES[game].short}) guide: ${topics.slice(0, 3).join(", ")}`,
    description: `${name} in ${GAMES[game].name}: ${topics.join(", ")}, all on one page.`,
  };
}

/** What a character's page really has, in the words people search (round 1698). English only, like the other page titles. */
function characterTopics(game: GameKey, character: string, players: boolean): string[] {
  const overview = characterOverview(game, character);
  const has = (list: unknown[] | undefined) => !!list?.length;
  return [
    (has(overview?.strengths) || has(overview?.weaknesses)) && "strengths and weaknesses",
    !overview?.strengths.length && !!overview && "playstyle",
    "matchups",
    (game === "melee" || frameDataLinks(game, character, "").length > 0) && "frame data",
    players && "top players",
    has(ultimateGuides(game, character)) && "guide videos",
    !!CHARACTER_LIBRARIES[game]?.[character] && "combo and tech links",
    !!characterDiscord(game, character) && "the character's Discord",
  ].filter((x): x is string => !!x);
}

async function CharacterHub({ params, searchParams }: Pick<PageProps<"/games/[game]/[character]">, "params" | "searchParams">) {
  const [{ game, character }, { type }] = await Promise.all([params, searchParams]);
  const name = isGame(game) ? characterName(game, character) : null;
  if (!isGame(game) || !name) notFound();
  const activeType = parseType(type);
  // The two history sections' records start loading now, alongside the posts and guides below (round 709);
  // each section used to start its own only once those had loaded, a second wait in a row.
  const historyData = characterHistoryData(game, character);
  const yearsData = top8Characters(game).catch(() => null);
  const userId = await getUserId();
  const base = `/games/${game}/${character}`;
  // The library, Discord and frame data never touch the database, so a slow database (e.g. a brief
  // statement timeout) should only blank the lists below, not the whole page. Logged for Admin > Health.
  const soft = <T,>(p: Promise<T>): Promise<T | null> =>
    p.catch((e) => {
      void logError("server", `character page: ${e instanceof Error ? e.message : JSON.stringify(e)}`, base);
      return null;
    });
  // Guests (and crawlers) skip the lists that are known to be empty (round 1657, see matchupPairs.ts). Signed-in
  // players still read the database, so what they post shows at once.
  const has = userId ? null : await characterContent(game, character);
  const [highlightsOrNull, posts, matchupCounts, t, lang] = await Promise.all([
    has && !has.guides ? [] : soft(getTopHighlights({ game, character, type: activeType ?? undefined, userId })),
    has && !has.posts ? [] : soft(getCharacterPosts(game, character, userId)),
    has && !has.matchups ? new Map<string, number>() : soft(getMatchupCounts(game, character)),
    getT(),
    getLang(),
  ]);
  const highlights = highlightsOrNull ?? [];
  const now = unixNow();
  const discord = characterDiscord(game, character);
  const frameData = frameDataLinks(game, character, name);
  const overview = characterOverview(game, character);
  // Ultimate's numbers are KuroganeHammer's; Melee's are IKneeData's (round 936).
  const stats = game === "ultimate" ? statLines(character) : game === "melee" ? statLines(character, MELEE_STATS) : [];
  const statsFrom = game === "melee" ? { name: "IKneeData", url: "https://ikneedata.com/calculator" } : { name: "KuroganeHammer", url: "https://kuroganehammer.com/Ultimate/Attributes" };
  const cookbook = cookbookUrl(game, character);
  const techGuide = thirdChairVideo(game, character, "tech");
  const chaingrabGuide = thirdChairVideo(game, character, "chaingrab");
  const guideVideos = ultimateGuides(game, character);
  // When every guide video is from one channel, the channel is named once above the grid.
  const oneChannel = guideVideos.length > 1 && new Set(guideVideos.map((v) => v.channel)).size === 1 ? guideVideos[0].channel : null;
  const courses = CHARACTER_COURSES[game]?.[character] ?? [];
  const library = CHARACTER_LIBRARIES[game]?.[character] ?? null;
  // Library links sorted into the same types as the "Top resources" tabs.
  const libraryByType = new Map<string, NonNullable<typeof library>["links"]>();
  for (const l of library?.links ?? []) {
    const kind = libraryType(l);
    libraryByType.set(kind, [...(libraryByType.get(kind) ?? []), l]);
  }
  const libraryForTab = activeType ? libraryByType.get(activeType) ?? [] : [];

  return (
    <LangProvider lang={lang}>
      {/* The shared page top (round 1315): the sentence that sat under the name is behind the "?". */}
      <div className="fighter-head" data-game={game}>
      <span className="fighter-head-art"><CharacterIcon game={game} character={character} size={64} /></span>
      <PageHeader
        back={<Link href={`/games/${game}`} className="self-start py-0.5 text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> {GAMES[game].name}</Link>}
        title={name}
        hint={t("media.char.intro", { game: GAMES[game].short, tag: `#${HASHTAG_PREFIX[game]}_${name.normalize("NFKD").replace(/[^A-Za-z0-9]/g, "")}`, name })}
        action={userId && (
          <Link href={`/highlights/new?game=${game}&character=${character}`} className="btn btn-sm btn-primary">
            {t("media.char.add", { name })}
          </Link>
        )}
      />
      </div>

      {/* One row to jump down the page (round 1625), as each game's page has: a phone needed eight screens of scrolling
          to find the matchups at the bottom, so they come first here. */}
      <nav aria-label={name} className="scroll-fade -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:flex-wrap">
        <a href="#matchups" className="chip shrink-0">{t("media.mu.title")}</a>
        {hasTrainers(game) && <a href="#trainers" className="chip shrink-0">{t("media.char.trainers")}</a>}
        {game === "melee" && <Link href={`/frame-data/${character}`} className="chip shrink-0">{t("frames.short")} <Icon name="arrowRight" /></Link>}
        {(discord || cookbook || frameData.length > 0) && <a href="#links" className="chip shrink-0">{t("media.char.links")}</a>}
        {guideVideos.length > 0 && <a href="#guide-videos" className="chip shrink-0">{t("media.char.guideVideos", { name })}</a>}
        {library && <a href="#library" className="chip shrink-0">{t("media.char.library", { name })}</a>}
        <a href="#recent-posts" className="chip shrink-0">{t("media.char.recentPosts", { name })}</a>
      </nav>

      {/* Playstyle and properties first (round 917): a short summary of one named community source, credited
          and linked; nothing here is Smashy's own advice (src/lib/characterOverviews.ts). */}
      {overview && (
        <section aria-labelledby="overview" className="card flex flex-col gap-4 p-4">
          {/* Round 1315 (Matthew's choice 4): what sets them apart first, as tiles; the playstyle paragraph is
              folded shut under them. The short wiki overviews (round 938) have no traits, so theirs stays open. */}
          {overview.traits.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 id="overview" className="font-bold">{t("media.char.ov.traits", { name })}</h2>
              <dl className="grid gap-2 sm:grid-cols-3">
                {overview.traits.map((tr) => {
                  // A trait that is a glossary word gets its meaning on hover (exact matches only).
                  const termId = tr.name.toLowerCase().replace(/[^a-z0-9]/g, "");
                  return (
                    <div key={tr.name} className="trait">
                      <dt className="font-bold">{findTerm(termId) ? <Term id={termId} t={t}>{traitName(tr.name, lang)}</Term> : traitName(tr.name, lang)}</dt>
                      <dd className="text-sm">{inLang(tr.text, lang)}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <h2 id="overview" className="font-bold">{t("media.char.ov.playstyle")}</h2>
              <p>{inLang(overview.playstyle, lang)}</p>
            </div>
          )}
          {overview.stats && stats.length === 0 && (
            <p className="flex flex-wrap gap-2 text-meta">
              {overview.stats.weight !== undefined && <span className="badge border border-line">{t("media.char.ov.weight", { n: overview.stats.weight })}</span>}
              {overview.stats.fallSpeed !== undefined && <span className="badge border border-line">{t("media.char.ov.fall", { n: overview.stats.fallSpeed })}</span>}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* A side the source says nothing about is left out, not filled in. */}
            {([["strengths", overview.strengths], ["weaknesses", overview.weaknesses]] as const).filter(([, list]) => list.length > 0).map(([kind, list]) => (
              <div key={kind} className="flex flex-col gap-2">
                <h3 className="text-sm font-bold">{t(`media.char.ov.${kind}`)}</h3>
                <ul className="pro-con" data-kind={kind}>
                  {list.map((line) => <li key={line.en}>{inLang(line, lang)}</li>)}
                </ul>
              </div>
            ))}
          </div>
          {overview.traits.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer py-0.5 font-semibold text-brand">{t("media.char.ov.playstyle")}</summary>
              <p className="mt-2 text-body">{inLang(overview.playstyle, lang)}</p>
            </details>
          )}
          <p className="border-t border-line pt-3 text-meta text-muted">
            {t(overview.edited ? "media.char.ov.sourceEdited" : "media.char.ov.source", { title: overview.source.title, by: overview.source.by })}{" "}
            {/* Melee hasn't been patched (Matthew, round 933), so its guides get the date alone, without the
                "patched since" warning the other games' guides carry. */}
            {overview.source.written && <>{t(game === "melee" ? "media.char.ov.writtenPlain" : "media.char.ov.written", { date: writtenIn(overview.source.written, lang) })}{" "}</>}
            <a href={overview.source.url} target="_blank" rel="noopener noreferrer" className="link font-semibold">{t(overview.source.url.startsWith("https://www.ssbwiki.com/") ? "media.char.ov.fullWiki" : "media.char.ov.full")}&nbsp;<Icon name="external" /><NewTab /></a>
          </p>
        </section>
      )}

      {/* The character's measured numbers (round 925), from KuroganeHammer's tables, each with where it ranks
          among the cast and a bar for that rank. Ultimate only for now. */}
      {stats.length > 0 && (
        <section aria-labelledby="properties" className="card flex flex-col gap-3 p-4">
          <h2 id="properties" className="font-bold">{t("media.char.st.title")}</h2>
          <dl className="fighter-stats">
            {stats.map((st) => (
              <div key={st.field} className="flex min-w-0 flex-col gap-1">
                <dt className="text-meta text-muted">{t(`media.char.st.${st.field}`)}</dt>
                <dd className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl leading-none font-bold tabular-nums">{st.value}</span>
                  <span className="text-meta text-muted">{t("media.char.st.rank", { n: st.rank, total: st.total })}</span>
                </dd>
                <span aria-hidden="true" className="fighter-stat-bar">
                  <span style={{ width: `${Math.max(4, Math.round(st.share * 100))}%` }} />
                </span>
              </div>
            ))}
          </dl>
          <p className="text-meta text-muted">
            {t("media.char.st.source")}{" "}
            <a href={statsFrom.url} target="_blank" rel="noopener noreferrer" className="link font-semibold">{statsFrom.name}&nbsp;<Icon name="external" /><NewTab /></a>
          </p>
        </section>
      )}

      {/* "Who's the best Fox?" (round 1698): from Smashy's ratings, when at least two are rated. */}
      {RANKED_GAMES.includes(game) && (
        <Suspense fallback={null}>
          <TopPlayers game={game} character={character} userId={userId} lang={lang} t={t} />
        </Suspense>
      )}

      {/* One reason to join, after the answers. It opens the page made for them, with this character already picked. */}
      {!userId && <JoinReason why={t(RANKED_GAMES.includes(game) ? "media.char.join" : "media.char.joinLocal", { name })} next={`/start?main=${game}.${character}`} t={t} />}

      <GameTrainers game={game} t={t} />

      {/* One card of plain buttons (round 1315): the Discord, the cookbook and frame data were three cards that each
          explained a link before its button. Who made each is named under the buttons; the sentences are behind the "?". */}
      {(discord || cookbook || frameData.length > 0) && (
        <section aria-labelledby="links" className="card flex flex-col gap-3 p-4">
          <h2 id="links" className="scroll-mt-16 flex items-center gap-2 font-bold">
            {t("media.char.links")}
            <Hint>
              {discord && <span>{withBold(t("media.char.discordBody", { name }), "{server}", <b>{discord.name}</b>)}</span>}
              {cookbook && <span>{t("media.char.cookbookBody", { name })}</span>}
              {frameData.length > 0 && <span>{t("media.char.frameDataBody", { source: FRAME_DATA_SOURCE[game] ?? "" })}</span>}
            </Hint>
          </h2>
          <div className="flex flex-wrap gap-2">
            {/* Smashy's own (round 1689); SmashWiki's stays beside it. */}
            {game === "melee" && <Link href={`/frame-data/${character}`} className="btn btn-sm btn-primary">{t("media.char.frameData", { name })}</Link>}
            {discord && (
              <a href={discord.invite} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-primary">
                {t("media.char.joinDiscord", { name })} <Icon name="external" />
              <NewTab /></a>
            )}
            {cookbook && (
              <a href={cookbook} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">
                {t("media.char.openCookbook", { name })} <Icon name="external" />
              <NewTab /></a>
            )}
            {frameData.map((f) => (
              <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">
                {frameData.length > 1 ? t("media.char.frameDataOf", { label: f.label }) : game === "melee" ? FRAME_DATA_SOURCE[game] : t("media.char.frameData", { name })} <Icon name="external" />
              <NewTab /></a>
            ))}
          </div>
          <p className="text-meta text-muted">{[discord?.name, frameData.length > 0 ? FRAME_DATA_SOURCE[game] : null].filter(Boolean).join(" · ")}</p>
        </section>
      )}

      {techGuide && (
        <section aria-labelledby="tech-guide" className="card flex flex-col gap-2 p-4">
          <h2 id="tech-guide" className="flex items-center gap-2 font-bold">
            {t("media.char.thirdChair", { name })}
            <Hint>
              <span>{t("media.char.thirdChairBody", { name })}</span>
              {chaingrabGuide && <span>{t("media.char.chaingrabBody", { name })}</span>}
            </Hint>
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <a href={youtubeAt(techGuide.id)} target="_blank" rel="noopener noreferrer" className="btn btn-md btn-primary">
              {t("media.char.watchThirdChair")} <Icon name="external" />
            <NewTab /></a>
            <a href={THIRD_CHAIR_PLAYLIST} target="_blank" rel="noopener noreferrer" className="link text-sm font-semibold">
              {t("media.char.thirdChairAll")}&nbsp;<Icon name="external" />
            <NewTab /></a>
          </div>
          <GuideChapters video={techGuide} label={t("media.char.thirdChairChapters")} />
          {chaingrabGuide && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <a href={youtubeAt(chaingrabGuide.id)} target="_blank" rel="noopener noreferrer" className="btn btn-md">
                  {t("media.char.watchChaingrab", { name })} <Icon name="external" />
                <NewTab /></a>
                <a href={THIRD_CHAIR_CHAINGRAB_PLAYLIST} target="_blank" rel="noopener noreferrer" className="link text-sm font-semibold">
                  {t("media.char.chaingrabAll")}&nbsp;<Icon name="external" />
                <NewTab /></a>
              </div>
              <GuideChapters video={chaingrabGuide} label={t("media.char.chaingrabChapters")} />
            </>
          )}
        </section>
      )}

      {/* Guide channels' videos about this character (round 1204; Melee's SSBM Tutorials too), with what each covers where the creator
          listed it, each part linking to its moment. */}
      {guideVideos.length > 0 && (
        <section aria-labelledby="guide-videos" className="card flex flex-col gap-3 p-4">
          <h2 id="guide-videos" className="scroll-mt-16 flex items-center gap-2 font-bold">
            {t("media.char.guideVideos", { name })}
            <Hint>{t("media.char.guideVideosBody")}</Hint>
          </h2>
          {/* A grid of thumbnails (round 1315). One channel made them all? It's named once, here, not on every video. */}
          {oneChannel && <p className="-mt-2 text-meta text-muted">{t("media.char.videoBy", { channel: oneChannel })}</p>}
          {(() => {
            const card = (v: (typeof guideVideos)[number]) => {
              // P+ (round 1239): one video covers the whole cast, so it opens at this character's part.
              const href = youtubeAt(v.id, game === "pplus" ? v.items[0]?.[0] : undefined);
              return (
                <li key={v.id} className="flex min-w-0 flex-col gap-1">
                  <a href={href} target="_blank" rel="noopener noreferrer" className="group flex flex-col gap-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, as the clip cards use */}
                    <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" width={320} height={180} className="aspect-video w-full rounded-[3px] object-cover" />
                    <span className="line-clamp-2 text-sm font-semibold group-hover:underline">{v.title}<NewTab /></span>
                  </a>
                  <span className="text-meta text-muted">
                    {[
                      t(isCounterFor(v, character) ? "media.char.videoCounter" : v.kind === "players" ? "media.char.videoPlayers" : "media.char.videoGuide", { name }),
                      oneChannel ? null : t("media.char.videoBy", { channel: v.channel }),
                      // The year it went up (round 1256), so old advice shows its age.
                      GUIDE_VIDEO_YEARS[v.id] ?? null,
                    ].filter(Boolean).join(" · ")}
                  </span>
                  {v.items.length > 0 && <GuideChapters video={v} label={t("media.char.videoChapters")} />}
                  <GuideNotes id={v.id} notes={guideNotes(v)} label={t("media.char.videoNotes")} credit={t("media.char.videoNotesCredit", { channel: v.channel })} />
                </li>
              );
            };
            // The first few, then the rest behind "Show N more": Fox has 27.
            const shown = guideVideos.length > VIDEO_PREVIEW + 2 ? guideVideos.slice(0, VIDEO_PREVIEW) : guideVideos;
            const rest = guideVideos.slice(shown.length);
            const grid = "grid grid-cols-2 items-start gap-x-3 gap-y-4";
            return (
              <>
                <ul className={grid}>{shown.map(card)}</ul>
                {rest.length > 0 && (
                  <details className="group">
                    <MoreSummary more={t("common.showMore", { n: rest.length })} fewer={t("media.showFewer")} />
                    <ul className={`${grid} mt-1`}>{rest.map(card)}</ul>
                  </details>
                )}
              </>
            );
          })()}
        </section>
      )}

      {courses.length > 0 && (
        <section aria-labelledby="go-deeper" className="card flex flex-col gap-3 p-4">
          <h2 id="go-deeper" className="font-bold">{t("media.char.learn")}</h2>
          <ul className="flex flex-col gap-3">
            {courses.map((c) => (
              <li key={c.url} className="flex flex-col gap-1">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">
                  {t("media.char.courseBy", { title: c.title, by: c.by })}&nbsp;<Icon name="external" />
                <NewTab /></a>
                <span className="text-sm text-muted">{c.note}</span>
                {c.paid && <span className="text-meta text-muted">{t("media.char.paid")}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {library && (
        <section aria-labelledby="library" className="card flex flex-col gap-3 p-4">
          <div>
            <h2 id="library" className="scroll-mt-16 font-bold">{t("media.char.library", { name })}</h2>
            <p className="text-meta text-muted">{t("media.char.libraryCredit", { credit: library.credit })}</p>
          </div>
          <form action="/search" role="search" className="flex gap-2">
            <input type="hidden" name="in" value={`${game}/${character}`} />
            <input
              name="q"
              maxLength={100}
              placeholder={t("media.char.searchPlaceholder", { name })}
              aria-label={t("media.char.searchAria", { name })}
              className="min-w-0 flex-1 field py-1.5 text-sm"
            />
            <button className="btn btn-sm btn-outline">{t("media.char.search")}</button>
          </form>
          <nav aria-label={t("media.char.librarySections")} className="flex flex-wrap gap-2">
            {LIBRARY_SECTIONS.filter(([s]) => libraryByType.has(s)).map(([s]) => (
              <a key={s} href={`#lib-${s}`} className="chip">{t(LIBRARY_SECTION_KEYS[s])} ({libraryByType.get(s)!.length})</a>
            ))}
          </nav>
          {LIBRARY_SECTIONS.filter(([s]) => libraryByType.has(s)).map(([s]) => (
            <div key={s} id={`lib-${s}`} className="flex scroll-mt-20 flex-col gap-1">
              <h3 className="text-meta font-semibold uppercase tracking-wide text-muted">{t(LIBRARY_SECTION_KEYS[s])}</h3>
              <LibraryList links={libraryByType.get(s)!} t={t} />
            </div>
          ))}
        </section>
      )}

      {/* Round 882: with nothing voted up yet and the character's library shown above, "Top resources: No resources
          yet. Be the first!" contradicted the full library on the same page; then the section waits until it has some. */}
      {!(library && !activeType && highlightsOrNull !== null && highlights.length === 0) && (
      <section className="flex flex-col gap-3">
        <h2 className="font-bold">{t("media.char.top")}</h2>
        <TypeTabs basePath={base} active={activeType} filterLabel={t("media.type.filter")} />
        {highlights.map((h) => <HighlightCard key={h.id} h={h} viewerId={userId} showAuthor />)}
        {libraryForTab.length > 0 && (
          <div className="card flex flex-col gap-2 p-4">
            <h3 className="text-sm font-semibold">{t("media.char.fromLibrary", { name })}</h3>
            <LibraryList links={libraryForTab} t={t} />
          </div>
        )}
        {highlightsOrNull === null ? (
          <p className="text-sm text-muted">{t("media.char.loadFailed")}</p>
        ) : highlights.length === 0 && libraryForTab.length === 0 && (
          <p className="text-sm text-muted">{t(activeType ? "media.char.noneOfType" : "media.char.none")}</p>
        )}
      </section>
      )}

      <Suspense fallback={null}>
        <CharacterHistory game={game} character={character} name={name} t={t} data={historyData} />
      </Suspense>
      <Suspense fallback={null}>
        <CharacterYears game={game} character={character} name={name} t={t} majors={yearsData} />
      </Suspense>

      <MatchupGrid game={game} character={character} name={name} counts={withBuiltInCounts(game, character, matchupCounts ?? new Map(), CHARACTERS[game].map((c) => c.key))} />

      <section className="flex flex-col">
        <h2 id="recent-posts" className="mb-2 scroll-mt-16 font-bold">{t("media.char.recentPosts", { name })}</h2>
        {/* Their board in Discuss (round 807): threads tagged with them, like Smashboards' character boards. */}
        <Link href={`/discuss?game=${game}&character=${character}`} className="mb-2 self-start link text-sm">{t("media.char.board", { name })}</Link>
        {posts === null ? (
          <p className="text-sm text-muted">{t("media.char.postsFailed")}</p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-muted">{t("media.char.noPosts")}</p>
        ) : (
          <div className="card flex flex-col divide-y divide-line">
            {posts.map((p) => <div key={p.id}><PostCard post={p} now={now} viewerId={userId} /></div>)}
          </div>
        )}
      </section>
    </LangProvider>
  );
}

/** Guide videos shown before "Show N more" (round 1315). */
const VIDEO_PREVIEW = 6;

/** Long sections show the first few links, with the rest behind "Show N more" (no JavaScript needed). */
const LIBRARY_PREVIEW = 8;

/** A phrase with one part (e.g. a name in bold) put in where its {placeholder} is. */
function withBold(text: string, placeholder: string, node: React.ReactNode) {
  const [before, after = ""] = text.split(placeholder);
  return <>{before}{node}{after}</>;
}

function LibraryList({ links, t }: { links: CommunityLink[]; t: TFn }) {
  const item = (l: CommunityLink) => (
    <li key={l.url} className="text-sm">
      <a href={l.url} target="_blank" rel="noopener noreferrer" className="link">{l.title}&nbsp;<Icon name="external" /><NewTab /></a>
      {l.by && <span className="text-muted"> · {l.by}</span>}
    </li>
  );
  const shown = links.length > LIBRARY_PREVIEW + 2 ? links.slice(0, LIBRARY_PREVIEW) : links;
  const rest = links.slice(shown.length);
  return (
    <>
      <ul className="flex flex-col gap-1">{shown.map(item)}</ul>
      {rest.length > 0 && (
        <details className="group">
          <MoreSummary more={t("common.showMore", { n: rest.length })} fewer={t("media.showFewer")} />
          <ul className="mt-1 flex flex-col gap-1">{rest.map(item)}</ul>
        </details>
      )}
    </>
  );
}

export default function CharacterHubPage(props: PageProps<"/games/[game]/[character]">) {
  return (
    <section className="flex flex-col gap-5 p-4">
      <Suspense fallback={<CardListSkeleton />}>
        <CharacterHub params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
