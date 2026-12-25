import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import Link from "next/link";
import { Suspense } from "react";
import ThreadRow from "@/components/discuss/ThreadRow";
import TabBar from "@/components/ui/TabBar";
import OverflowRow from "@/components/ui/OverflowRow";
import { FeedSkeleton } from "@/components/ui/Skeleton";
import { unixNow } from "@/lib/format";
import { GAMES, gamesFor, type GameKey } from "@/lib/games";
import { CHARACTERS, characterName } from "@/lib/characters";
import CharacterPicker from "@/components/discuss/CharacterPicker";
import { FEED_GAMES, FLAIRS, isFlair, type FeedGame } from "@/lib/postConstants";
import { getFeed, getThreads } from "@/lib/posts";
import { getGuestHotThreads } from "@/lib/guestFeed";
import PostCard from "@/components/feed/PostCard";
import { THREAD_SORTS, TOP_WINDOWS, type ThreadSort, type TopWindow } from "@/lib/threadRank";
import { getUserId } from "@/lib/supabase/server";
import { getMyGames } from "@/lib/viewer";
import { pageMeta } from "@/lib/siteMeta";
import { flairKey } from "@/components/feed/flairKey";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

type Search = { game?: string; sort?: string; flair?: string; t?: string; page?: string; nr?: string; character?: string };

function parse(sp: Search) {
  const game = (FEED_GAMES as readonly string[]).includes(String(sp.game)) ? (sp.game as FeedGame) : undefined;
  const sort: ThreadSort = THREAD_SORTS.includes(sp.sort as ThreadSort) ? (sp.sort as ThreadSort) : "hot";
  const flair = isFlair(sp.flair) ? sp.flair : undefined;
  const window: TopWindow = TOP_WINDOWS.includes(sp.t as TopWindow) ? (sp.t as TopWindow) : "week";
  const page = Math.min(40, Math.max(0, Number.parseInt(String(sp.page ?? "0"), 10) || 0));
  const noReplies = sp.nr === "1";
  // A character's board (round 807): only with a game picked, and only a character of that game.
  const character = game && game !== "general" && CHARACTERS[game].some((c) => c.key === sp.character) ? sp.character : undefined;
  return { game, sort, flair, window, page, noReplies, character };
}

export async function generateMetadata({ searchParams }: PageProps<"/discuss">): Promise<Metadata> {
  const { game, character } = parse((await searchParams) as Search);
  const gameName = game && game !== "general" ? GAMES[game].name : "Smash";
  const who = game && game !== "general" && character ? characterName(game, character) : null;
  const name = who ? `${who} (${GAMES[game as GameKey].short})` : gameName;
  return {
    ...pageMeta(`${name} discussions`, `Questions, analysis, news and talk about ${name}, from the smash community.`),
    alternates: { canonical: game ? `/discuss?game=${game}${character ? `&character=${character}` : ""}` : "/discuss" },
  };
}

/** "New thread", already set to the game and character being looked at. */
const newThreadHref = (game: FeedGame | undefined, character: string | undefined, flair?: string) =>
  flair === "smash6" && !game ? "/discuss/new?flair=smash6" : `/discuss/new${game ? `?game=${game}${character ? `&character=${character}` : ""}` : ""}`;
/** The Smash 6 tab (round 1006): every game's threads with the Smash 6 topic. */
const onSmash6 = (f: { game?: FeedGame; flair?: string }) => !f.game && f.flair === "smash6";

function href(base: ReturnType<typeof parse>, change: Partial<ReturnType<typeof parse>>) {
  const v = { ...base, page: 0, ...change };
  const p = new URLSearchParams();
  if (v.game) p.set("game", v.game);
  if (v.character) p.set("character", v.character);
  if (v.sort !== "hot") p.set("sort", v.sort);
  if (v.sort === "top" && v.window !== "week") p.set("t", v.window);
  if (v.flair) p.set("flair", v.flair);
  if (v.noReplies) p.set("nr", "1");
  if (v.page) p.set("page", String(v.page));
  const s = p.toString();
  return s ? `/discuss?${s}` : "/discuss";
}

/** The whole board, hottest first: guests share one kept copy (round 1654); signed in, it's read as the viewer. */
const hotThreads = (userId: string | null) => (userId ? getThreads({ sort: "hot", userId }) : getGuestHotThreads());

async function Threads({ searchParams }: { searchParams: PageProps<"/discuss">["searchParams"] }) {
  const f = parse((await searchParams) as Search);
  const userId = await getUserId();
  const wholeBoard = f.sort === "hot" && !f.game && !f.flair && !f.noReplies && f.page === 0;
  const [{ posts, hasMore }, myGames, t, lang] = await Promise.all([wholeBoard ? hotThreads(userId) : getThreads({ ...f, userId }), getMyGames(userId), getT(), getLang()]);
  const games = gamesFor(f.game && f.game !== "general" ? [...myGames, f.game] : myGames);
  const tabs = [{ key: "all", label: t("feed.tab.all") }, ...games.map((g) => ({ key: g, label: GAMES[g].short })), { key: "general", label: t("feed.tab.general") }, { key: "smash6", label: t("feed.flair.smash6") }];
  const now = unixNow();
  return (
    <LangProvider lang={lang}>
      <TabBar
        sticky
        scroll
        label={t("feed.discuss.board")}
        active={onSmash6(f) ? "smash6" : (f.game ?? "all")}
        tabs={tabs.map((tab) => ({
          ...tab,
          href:
            tab.key === "smash6"
              ? href(f, { game: undefined, character: undefined, flair: "smash6" })
              : href(f, { game: tab.key === "all" ? undefined : (tab.key as FeedGame), character: undefined, flair: f.flair === "smash6" ? undefined : f.flair }),
        }))}
      />
      {onSmash6(f) && <p className="border-b border-line px-4 py-3 text-sm text-muted">{t("feed.discuss.smash6Intro")}</p>}
      <div className="flex flex-col gap-2 border-b border-line px-4 py-3">
        {/* Sorting as plain words, not a row of buttons (round 863): the type filters below are the chips. */}
        <div className="subtabs" role="group" aria-label={t("feed.discuss.sortThreads")}>
          {THREAD_SORTS.map((s) => {
            const on = f.sort === s;
            return (
              <Link key={s} href={href(f, { sort: s })} aria-current={on ? "page" : undefined} className="subtab">
                {t(`feed.discuss.sort.${s}`)}
              </Link>
            );
          })}
          {/* Threads nobody has answered yet: where experienced players can help newcomers. */}
          {(() => {
            const on = f.noReplies;
            return (
              <Link href={href(f, { noReplies: !f.noReplies })} aria-current={on ? "page" : undefined} className="subtab">
                {t("feed.discuss.noReplies")}
              </Link>
            );
          })()}
          {f.sort === "top" && (
            <span className="flex flex-wrap items-center gap-x-3 border-l border-line pl-4">
              {TOP_WINDOWS.map((w) => {
                const on = f.window === w;
                return (
                  <Link key={w} href={href(f, { window: w })} aria-current={on ? "page" : undefined} className="subtab text-meta">
                    {t(`feed.discuss.window.${w}`)}
                  </Link>
                );
              })}
            </span>
          )}
        </div>
        {/* A character's board (round 807), like Smashboards' character boards: once a game is picked. */}
        {f.game && f.game !== "general" && (
          <div className="flex flex-wrap items-center gap-2">
            <CharacterPicker
              characters={CHARACTERS[f.game]}
              value={f.character}
              hrefFor={Object.fromEntries([["", href(f, { character: undefined })], ...CHARACTERS[f.game].map((c) => [c.key, href(f, { character: c.key })])])}
            />
            {f.character && (
              <Link href={`/games/${f.game}/${f.character}`} className="link text-sm">{t("feed.discuss.characterPage", { name: characterName(f.game, f.character) ?? "" })}</Link>
            )}
          </div>
        )}
        {/* One line of type filters; what doesn't fit goes under More (round 863, like round 852's rows). */}
        <OverflowRow label={t("feed.discuss.filterFlair")}>
          <Link href={href(f, { flair: undefined })} aria-current={!f.flair ? "page" : undefined} className="chip">{t("feed.discuss.everything")}</Link>
          {FLAIRS.map((fl) => (
            <Link key={fl.key} href={href(f, { flair: fl.key })} aria-current={f.flair === fl.key ? "page" : undefined} className="chip">
              {t(flairKey(fl.key))}
            </Link>
          ))}
        </OverflowRow>
      </div>
      {posts.length === 0 ? (
        <>
          <div className="p-4">
            <EmptyState
              game={f.game}
              title={f.noReplies ? t("feed.discuss.allAnswered") : t("feed.discuss.empty")}
              body={f.noReplies ? t("feed.discuss.allAnsweredBody") : t("feed.discuss.emptyBody")}
              action={<Link href={newThreadHref(f.game, f.character, f.flair)} className="btn btn-md btn-primary">{t("feed.discuss.start")}</Link>}
            />
          </div>
          {(f.game || f.flair || f.noReplies || f.character) && <HotEverywhere userId={userId} now={now} />}
          {/* No threads on the whole board (round 783): the newest posts from the Feed, so the page isn't a dead end. */}
          {!f.game && !f.flair && !f.noReplies && f.page === 0 && <FromTheFeed userId={userId} now={now} />}
        </>
      ) : (
        <ul className="card mx-4 my-3 divide-y divide-line">
          {posts.map((p) => <ThreadRow key={p.id} post={p} now={now} />)}
        </ul>
      )}
      {(f.page > 0 || hasMore) && (
        <nav className="flex justify-between p-4 text-sm" aria-label={t("feed.discuss.pages")}>
          {f.page > 0 ? <Link href={href(f, { page: f.page - 1 })} className="link"><Icon name="arrowLeft" /> {t("feed.discuss.newer")}</Link> : <span />}
          {hasMore && <Link href={href(f, { page: f.page + 1 })} className="link">{t("feed.discuss.more")}</Link>}
        </nav>
      )}
    </LangProvider>
  );
}

export default function DiscussPage(props: PageProps<"/discuss">) {
  return (
    <section>
      {/* Round 1324: the two "start here" doors are behind the "?" (both are in the menu's Learn group too). */}
      <div className="px-4 pt-4 pb-3">
        <PageHeader
          title={<T k="feed.discuss.title" />}
          hint={
            <>
              <span><T k="feed.discuss.newToSmash" /> <Link href="/new" className="link"><T k="feed.discuss.startHere" /></Link></span>
              <span><T k="media.improve.entry" /> <Link href="/improve" className="link"><T k="media.improve.title" /></Link></span>
            </>
          }
          action={
            <Suspense fallback={null}>
              <NewThreadButton searchParams={props.searchParams} />
            </Suspense>
          }
        />
      </div>
      <Suspense fallback={<FeedSkeleton count={5} />}>
        <Threads searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}

async function NewThreadButton({ searchParams }: { searchParams: PageProps<"/discuss">["searchParams"] }) {
  const { game, character, flair } = parse((await searchParams) as Search);
  return (
    <Link href={newThreadHref(game, character, flair)} className="btn btn-md btn-primary shrink-0">
      <T k="feed.discuss.newThread" />
    </Link>
  );
}

/** When Discussions has no threads at all: the Feed's newest posts (a thread is a post with a title; these have none). */
async function FromTheFeed({ userId, now }: { userId: string | null; now: number }) {
  const { entries } = await getFeed({ userId }).catch(() => ({ entries: [] }));
  if (!entries.length) return null;
  return (
    <section aria-labelledby="from-the-feed" className="border-t border-line">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-1">
        <h2 id="from-the-feed" className="font-bold"><T k="feed.discuss.fromFeed" /></h2>
        <Link href="/" className="link shrink-0 text-sm"><T k="feed.discuss.seeFeed" /></Link>
      </div>
      <div className="flex flex-col divide-y divide-line">
        {entries.slice(0, 8).map((e) => (
          <div key={e.key}>
            <PostCard post={e.post} repostedBy={e.repostedBy} now={now} viewerId={userId} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** On an empty board: what's being talked about across all games, so the page is never a dead end. */
async function HotEverywhere({ userId, now }: { userId: string | null; now: number }) {
  // An extra below an empty board, like FromTheFeed: if the database is slow it's left out, not the whole page (round 1611).
  const { posts } = await hotThreads(userId).catch(() => ({ posts: [] as Awaited<ReturnType<typeof getThreads>>["posts"] }));
  if (!posts.length) return null;
  return (
    <section aria-labelledby="hot-everywhere" className="border-t border-line">
      <h2 id="hot-everywhere" className="px-4 pt-4 pb-1 font-bold"><T k="feed.discuss.hotEverywhere" /></h2>
      <ul className="card mx-4 my-3 divide-y divide-line">{posts.slice(0, 10).map((p) => <ThreadRow key={p.id} post={p} now={now} />)}</ul>
    </section>
  );
}
