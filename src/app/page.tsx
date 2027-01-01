import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Fragment, Suspense, type ReactNode } from "react";
import PostCard from "@/components/feed/PostCard";
import PostComposer from "@/components/feed/PostComposer";
import Logo from "@/components/Logo";
import NotificationBadge from "@/components/social/NotificationBadge";
import MessageBadge from "@/components/messages/MessageBadge";
import WhoToFollow from "@/components/discovery/WhoToFollow";
import NewPostsBanner from "@/components/feed/NewPostsBanner";
import { getWhoToFollow } from "@/lib/discovery";
import { unixNow } from "@/lib/format";
import { followsAtLeast } from "@/lib/follows";
import { FEED_GAMES, getFeed, getFollowingFeed, getForYouFeed, type FeedGame, type TimelineEntry } from "@/lib/posts";
import { getGuestForYouFeed, getGuestNewestFeed } from "@/lib/guestFeed";
import { logError } from "@/lib/errorLog";
import { SLOW_AFTER_MS, orStandIn, within } from "@/lib/slowFallback";
import { getPlayerHistory, getPlayerRecent } from "@/lib/startgg";
import { composerTemplates } from "@/lib/composerTemplates";
import { createClient, getUserId } from "@/lib/supabase/server";
import TabBar from "@/components/ui/TabBar";
import { LiveMajorsBanner } from "@/components/majors/MajorParts";
import MySetsTeaser from "@/components/mysets/MySetsTeaser";
import StartTeaser from "@/components/start/StartTeaser";
import { getMajors, majorsFor, refreshMajorsIfStale } from "@/lib/majors";
import { GAMES, gamesFor } from "@/lib/games";
import { getMyGames, getMyHomeCity, needsProfile } from "@/lib/viewer";
import { FeedSkeleton } from "@/components/ui/Skeleton";
import GuestWelcome from "@/components/GuestWelcome";
import NextOnlineCard from "@/components/host/NextOnlineCard";
import ArcadeCard from "@/components/arcade/ArcadeCard";
import { FeedTicker } from "@/components/LiveTicker";
import RotatingCharacterIcon from "@/components/RotatingCharacterIcon";
import { STOCK_ICON_KEYS } from "@/lib/stockIconKeys";
import FeedStarter from "@/components/feed/FeedStarter";
import { detectedRegion, getViewerRegion } from "@/lib/viewerRegion";
import { HOME_REGION } from "@/lib/regions";
import { TIntentLink } from "@/components/feed/Translated";
import MoreMenu from "@/components/feed/MoreMenu";
import { FeedGameTabs } from "@/components/feed/FeedPanes";
import DrawerProfile from "@/components/feed/DrawerProfile";
import DrawerAdmin from "@/components/feed/DrawerAdmin";
import { LangProvider, T } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";

/** Game tabs: main games, older games this player plays (or is viewing), and General. */
function feedTabs(myGames: string[], current?: FeedGame, t?: (key: MessageKey) => string): { key: FeedGame | "all"; label: string }[] {
  const games = gamesFor(current && current !== "general" ? [...myGames, current] : myGames);
  return [{ key: "all", label: t ? t("feed.tab.all") : "All" }, ...games.map((g) => ({ key: g, label: GAMES[g].short })), { key: "general", label: t ? t("feed.tab.general") : "General" }];
}

/** Recent results + upcoming sign-ups for the composer's templates (linked start.gg only). */
async function templateOptions(userId: string) {
  const supabase = await createClient();
  const { data: link } = await supabase.from("startgg_links").select("startgg_user_id, startgg_player_id").eq("user_id", userId).maybeSingle();
  if (!link) return { results: [], signups: [] };
  const [history, fresh] = await Promise.all([
    getPlayerHistory(link.startgg_user_id).catch(() => null),
    // New sign-ups and tonight's placements can take hours to reach the history, so also check their latest tournaments.
    getPlayerRecent(link.startgg_user_id, link.startgg_player_id).catch(() => []),
  ]);
  return composerTemplates(fresh, history?.entries ?? [], unixNow());
}

/** `shared`: the copy guests share, shown to a member whose own feed was too slow (round 778). */
type FeedData = { entries: TimelineEntry[]; hasMore: boolean; cursor?: string | null; shared?: boolean };

/** The buttons in the feed header (Resources, Search, Messages, Notifications), the same as the phone's bar on other pages. */
const headerBtn = "header-btn";

/** How many posts a guest's front page shows before "See all posts" (round 1309: it showed all twenty, most of a
 *  fourteen-screen page). */
const GUEST_TASTE = 3;

/** The Feed's extras (people to follow, the Arcade card) come after this many posts. */
const EXTRAS_AFTER = 3;

/** New players: a few people to follow until they follow 10. */
async function FeedSuggestions({ userId }: { userId: string }) {
  if (await followsAtLeast(userId, 10)) return null;
  return <WhoToFollow people={await getWhoToFollow(userId, 3)} />;
}

async function Feed({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  const game = (FEED_GAMES as readonly string[]).includes(String(params.game)) ? (params.game as FeedGame) : undefined;
  const before = typeof params.before === "string" && !Number.isNaN(Date.parse(params.before)) ? params.before : undefined;

  const pageNum = Math.min(50, Math.max(0, Number.parseInt(String(params.page ?? "0"), 10) || 0));
  // For You pages after the first are ranked as of when you started scrolling (?at=).
  const at = typeof params.at === "string" && !Number.isNaN(Date.parse(params.at)) ? params.at : undefined;

  const userId = await getUserId();
  const view = userId && params.view === "following" ? "following" : "for_you";
  // For You is ranked (best first, paged). Following, and "newest first" (?before=), are by time.
  const ranked = view === "for_you" && !before;
  const guestRegion = userId ? null : await detectedRegion();
  const loadFeed = (game: FeedGame | undefined): Promise<FeedData> =>
    ranked
      ? // A guest's first page is the same for every guest in their region: kept and shared (round 567).
        (!userId && pageNum === 0
          ? getGuestForYouFeed(game, guestRegion)
          : userId && pageNum === 0
            ? // Round 778: the database freezes for about a minute several times a day, and a member's Feed sat
              // on its placeholders for 3 to 14 seconds. Past 1.5 s it shows the copy guests share instead (kept
              // by the servers, no database): no likes marked and the member's mutes not applied, for that one
              // load. Whichever answers first wins, so a merely slowish database still gives their own feed.
              orStandIn<FeedData>(getForYouFeed({ game, page: 0, userId }), SLOW_AFTER_MS, async () => getGuestForYouFeed(game, await detectedRegion())).then(({ value, usedStandIn }) => {
                if (usedStandIn) console.warn("Feed: a member got the shared copy (their own took over 1.5 s)");
                return usedStandIn ? { ...value, shared: true } : value;
              })
            : getForYouFeed({ game, page: pageNum, asOf: pageNum > 0 ? at : undefined, userId, region: guestRegion })
        ).catch(async (e: unknown) => {
          // The ranking query failed (it has timed out when the database was busy). The home page
          // must still open: show the newest posts instead, and keep the failure in the error log.
          const message = typeof e === "object" && e !== null && "message" in e ? String((e as { message: unknown }).message) : String(e);
          await logError("server", `For You feed fell back to newest posts: ${message}`, "/").catch(() => {});
          return getFeed({ game, userId });
        })
      : view === "following"
        ? getFollowingFeed({ game, before, userId: userId! })
        : getFeed({ game, before, userId });
  // The composer's "share a result" choices come from start.gg. The Feed doesn't wait for them at all
  // (round 554: waiting up to 2.5 s for them was most of every Feed load): the composer gets them as
  // they arrive. Given up after 8 seconds, when start.gg is slow or busy.
  const templates = userId
    ? Promise.race([templateOptions(userId), new Promise<{ results: never[]; signups: never[] }>((r) => setTimeout(() => r({ results: [], signups: [] }), 8000))]).catch(() => ({ results: [], signups: [] }))
    : null;
  // The member's profile facts (their games, whether setup is finished, home city) are one database read. It
  // mustn't hold the Feed up either (round 778): past 1.5 s the Feed shows without them (the main games' tabs).
  const [ranking, majors, myGames, t, lang] = await Promise.all([
    loadFeed(game),
    getMajors().catch(() => ({ live: [], upcoming: [] })),
    within(getMyGames(userId), SLOW_AFTER_MS, []),
    getT(),
    getLang(),
  ]);
  // Round 1053: a For You with nothing from the last 30 days shows the newest posts instead (it was an empty page
  // with a "see all posts, newest first" button, which for a visitor led to "No older posts").
  let feedData: FeedData = ranking;
  let newest = false;
  if (ranked && pageNum === 0 && ranking.entries.length === 0) {
    const latest = await (userId ? getFeed({ game, userId }) : getGuestNewestFeed(game)).catch(() => null);
    if (latest?.entries.length) {
      feedData = { ...latest, shared: ranking.shared };
      newest = true;
    }
  }
  const { entries, hasMore, cursor: nextCursor, shared } = feedData;
  // Ranked pages ("show more") unless it's the newest posts standing in (then "older posts", by time).
  const byRank = ranked && !newest;
  const unfinished = await within(needsProfile(userId), shared ? 0 : SLOW_AFTER_MS, false); // same read as getMyGames (cached per request)
  const TABS = feedTabs(myGames, game, t);
  after(refreshMajorsIfStale); // keeps the majors list fresh in the background (at most every few hours)
  const liveMajors = game ? majors.live.filter((m) => (m.games as string[]).includes(game)) : majorsFor(majors.live, myGames);
  const now = unixNow();
  // Guests on the plain first page get the welcome: what Smashy is, and what's happening right now.
  const guestWelcome = !userId && pageNum === 0 && !before && !game;
  const active = game ?? "all";
  // Build feed URLs that keep the current view + game.
  const feedHref = (opts: { game?: string; view?: string; before?: string; page?: number; at?: string }) => {
    const p = new URLSearchParams();
    const v = opts.view ?? view;
    const g = opts.game === undefined ? game : opts.game === "all" ? undefined : opts.game;
    if (v === "following") p.set("view", "following");
    if (g) p.set("game", g);
    if (opts.before) p.set("before", opts.before);
    if (opts.page) p.set("page", String(opts.page));
    if (opts.at) p.set("at", opts.at);
    const s = p.toString();
    return s ? `/?${s}` : "/";
  };

  // One game's list of posts (with its "show more" and "caught up"). The Feed's first page renders one
  // for every game tab, the others hidden, so switching games is instant (round 558).
  const postList = (key: string, d: FeedData, taste = false, extras: ReactNode = null) => (
    <>
      {newest && <p className="px-4 pt-3 text-meta text-muted">{t("feed.newestInstead")}</p>}
      {/* With no posts to put them between, the extras just come first. */}
      {d.entries.length === 0 && extras}
      {d.entries.length === 0 ? (ranked ? null :
        <>
          <p className="p-6 text-muted">
            {before ? t("feed.noOlder") : view === "following" ? t("feed.followingEmpty") : t("feed.empty")}
          </p>
          {view === "following" && !before && userId && (
            <Suspense fallback={null}>
              <FeedSuggestions userId={userId} />
            </Suspense>
          )}
        </>
      ) : (
        // Posts are rows between thin lines (round 847; they were separate glass cards from round 496).
        <div className="flex flex-col divide-y divide-line">
          {d.entries.map((e, i) => (
            <Fragment key={e.key}>
              <div>
                <PostCard post={e.post} repostedBy={e.repostedBy} why={e.why} now={now} viewerId={userId} />
              </div>
              {/* The extras sit after the third post (or the last, when there are fewer): posts come first. */}
              {extras && i === Math.min(EXTRAS_AFTER, d.entries.length) - 1 && <div>{extras}</div>}
            </Fragment>
          ))}
        </div>
      )}

      {/* Caught up (with nothing at all on the first page, the "just getting started" card above says so: no second
          message and no button that leads to an empty page, round 1053). */}
      {!taste && byRank && !d.hasMore && (d.entries.length > 0 || pageNum > 0) && (
        <div className="flex flex-col items-center gap-2 p-6 text-center">
          <p className="font-bold">{d.entries.length || pageNum ? t("feed.caughtUp") : t("feed.noRecent")}</p>
          <p className="text-meta text-muted">{t("feed.forYouNote")}</p>
          <Link href={feedHref({ game: key, before: new Date(now * 1000).toISOString() })} className="btn btn-md btn-outline max-w-full whitespace-normal">
            {t("feed.seeAllNewest")}
          </Link>
        </div>
      )}

      {/* A guest's front page shows a taste of the posts (round 1309): the rest are one button away, newest first. */}
      {taste && d.entries.length > 0 && (
        <div className="p-4 text-center">
          <Link href={feedHref({ game: key, before: new Date(now * 1000).toISOString() })} className="btn btn-md btn-outline max-w-full whitespace-normal">{t("feed.seeAllNewest")}</Link>
        </div>
      )}

      {!taste && d.hasMore && (
        <div className="p-4 text-center">
          <Link
            href={byRank ? feedHref({ game: key, page: pageNum + 1, at: at ?? new Date(now * 1000).toISOString() }) : feedHref({ game: key, before: d.cursor ?? "" })}
            className="btn btn-md btn-outline max-w-full whitespace-normal"
          >
            {byRank ? t("feed.showMore") : t("feed.olderPosts")}
          </Link>
        </div>
      )}
    </>
  );
  // What sits among the posts on the first page of For you (round 1310, docs/ui-ux-overhaul-plan.md: the posts come
  // first; these two were stacked above them): people to follow, for a new member, and the Arcade's daily puzzles
  // (round 943; wide screens show that card in the side column instead). A guest's front page has neither (round 1309).
  const extras = view === "for_you" && pageNum === 0 && !before && !guestWelcome ? (
    <>
      {userId && !unfinished && (
        <Suspense fallback={null}>
          <FeedSuggestions userId={userId} />
        </Suspense>
      )}
      <ArcadeCard />
    </>
  ) : null;
  // Only the tab you're on is built (round 657). Round 559 also built every other game's list, hidden, so
  // tabs switched with no server trip; that made the Feed Smashy's most expensive page (~280 ms of CPU a
  // visit, Vercel Observability, Nov 2026). Matthew: load on tap is fine, but it must feel instant: a tap
  // shows the Feed's loading outline at once (its prefetched shell), and a tab already opened comes back
  // instantly for a minute (staleTimes.dynamic in next.config.ts). Guests' lists are kept and shared, so
  // theirs load fast too.
  return (
    <LangProvider lang={lang}>
      <Suspense fallback={null}>
        <MySetsTeaser userId={userId} />
      </Suspense>
      <LiveMajorsBanner majors={liveMajors} />
      {/* The ticker for signed-in players too (round 915); guests get theirs inside the welcome. */}
      {userId && pageNum === 0 && !before && (
        <Suspense fallback={null}>
          <FeedTicker userId={userId} majors={majors.upcoming} />
          {/* A new member's first two weeks: the page made for them (round 1696). One row, and it can be closed. */}
          <StartTeaser userId={userId} />
          {/* Smashy's own next online bracket, while it's taking sign-ups (round 1615); guests get it in the welcome. */}
          <NextOnlineCard className="m-3" />
        </Suspense>
      )}
      {pageNum === 0 && !before && <NewPostsBanner since={new Date(now * 1000).toISOString()} game={game} following={view === "following"} viewerId={userId} />}
      {userId && (
        <TabBar
          label={t("feed.view")}
          active={view}
          tabs={(["for_you", "following"] as const).map((v) => ({ key: v, label: v === "for_you" ? t("feed.forYou") : t("feed.following"), href: feedHref({ view: v }) }))}
        />
      )}
      {/* The game tabs filter posts: a visitor with none to filter doesn't get them (round 1053; they led to the same
          empty feed without the welcome). */}
      {(userId || entries.length > 0 || game) && (
        <FeedGameTabs label={t("feed.filterByGame")} active={active} tabs={TABS.map((tab) => ({ key: tab.key, label: tab.label, href: feedHref({ game: tab.key }) }))} />
      )}

      {params.account === "deleted" && !userId && (
        <p role="status" className="border-b border-line bg-surface px-4 py-3 text-sm">{t("feed.accountDeleted")}</p>
      )}
      {userId && unfinished ? (
        // Signed in but the welcome step was never finished (round 663): posting can't work yet, so the
        // way back to it comes first instead of the composer.
        <div role="status" className="card m-3 flex flex-col gap-2 p-4">
          <p className="font-semibold">{t("feed.finishSetup")}</p>
          <p className="text-sm text-muted">{t("feed.finishSetupBody")}</p>
          <Link href="/welcome" className="btn btn-md btn-primary self-start">{t("feed.finishSetupButton")}</Link>
        </div>
      ) : userId ? (
        <>
          {/* The "Welcome to Smashy" checklist left the Feed (round 560, Matthew: "a bit pushy"); the same
              list is on the Profile tab as "Getting started". */}
          <PostComposer compact defaultGame={game ?? "general"} templates={templates} />
        </>
      ) : guestWelcome ? (
        // Arrives with the posts (round 584), not after them: it popped in above them and pushed the
        // page down. Its lists are kept and shared, so the wait is short.
        <GuestWelcome majors={majors.upcoming} />
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <p className="text-sm text-muted">{t("feed.guestJoin")}</p>
          <Link prefetch={false} href="/signin" className="shrink-0 btn btn-md btn-primary btn-hero">{t("feed.join")}</Link>
        </div>
      )}


      {/* Clips of the week left the Feed (round 843): it's a post from @smashyhq every Monday instead. */}

      {/* A quiet feed (early days): top clips, this week's events and a nudge to post, instead of emptiness. */}
      {view === "for_you" && pageNum === 0 && !before && entries.length < 5 && (
        <Suspense fallback={null}>
          <FeedStarter myGames={myGames} city={await within(getMyHomeCity(userId), shared ? 0 : SLOW_AFTER_MS, null)} region={await within(getViewerRegion(userId), shared ? 0 : SLOW_AFTER_MS, HOME_REGION)} signedIn={!!userId} showEvents={!!userId} showClips={!guestWelcome} />
        </Suspense>
      )}

      {/* Guests (round 654): the posts come under their own heading, after the welcome, so a quiet
          feed reads as one part of Smashy rather than the whole of it. */}
      {guestWelcome && entries.length > 0 && <h2 className="home-title px-4 pt-7 pb-1">{t("ui.guest.community")}</h2>}
      {shared && <p role="status" className="px-4 pt-3 text-meta text-muted">{t("feed.sharedCopy")}</p>}
      {guestWelcome ? postList(active, { entries: entries.slice(0, GUEST_TASTE), hasMore: false, cursor: nextCursor }, true) : postList(active, { entries, hasMore, cursor: nextCursor }, false, extras)}
      {/* With no posts at all, the "just getting started" card says this itself (round 1053). */}
      {!userId && !guestWelcome && entries.length > 0 && (
        <p className="px-4 pb-6 text-center text-xs text-muted">{t("feed.signedInOnly")}</p>
      )}
    </LangProvider>
  );
}

// One address for the home feed, however it was reached ("show more" and "older posts" add their own
// parameters): search engines treat them all as this page instead of endless separate ones.

/** Every fourth Melee and Ultimate stock icon, for the Characters button to rotate through (fixed, so the page can be built ahead). */
const HEADER_CHARACTER_ICONS = (["melee", "ultimate"] as const).flatMap((g) =>
  [...(STOCK_ICON_KEYS[g] ?? [])].filter((_, i) => i % 4 === 0).map((k) => `/stock/${g}/${k}.webp`),
);

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function FeedPage(props: PageProps<"/">) {
  return (
    // data-own-phone-header: the Feed has its own header, so the phones' bar above every page is hidden here (globals.css).
    <section data-own-phone-header data-side-space>
      <header className="px-4 pb-2 pt-2 md:pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <Logo className="text-2xl md:hidden" />
            <h1 className="text-2xl font-bold max-md:sr-only"><T k="nav.feed" /></h1>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1 text-sm">
            {/* Search, Characters (the guides; it was "Resources"), then More on the far right (Matthew). */}
            <TIntentLink href="/search" labelKey="feed.search" titleKey="feed.search" className={headerBtn}>
              <Icon name="search" className="h-5 w-5" />
            </TIntentLink>
            <TIntentLink href="/games" labelKey="feed.resources" titleKey="feed.resources" className={headerBtn}>
              {/* A character's stock icon, changing every couple of seconds (round 850, Matthew: "Resources" with a
                  book icon read like documentation a first-time visitor would skip). */}
              <RotatingCharacterIcon icons={HEADER_CHARACTER_ICONS} />
              {/* The word shows on phones too (round 887): a character's face alone in a circle, top right, read
                  like the visitor's own profile picture. */}
              <span className="max-[359px]:sr-only"><T k="feed.resources" /></span>
            </TIntentLink>
            <MoreMenu className={headerBtn} profile={<Suspense fallback={null}><DrawerProfile /></Suspense>} admin={<Suspense fallback={null}><DrawerAdmin /></Suspense>} />
            {/* Phones: Messages and Notifications live in More (Matthew); wider screens keep these buttons. */}
            <TIntentLink href="/messages" titleKey="nav.messages" className={`${headerBtn} max-md:hidden`}>
              <Icon name="mail" className="h-5 w-5" />
              <span className="sr-only"><T k="nav.messages" /></span>
              <MessageBadge className="nav-badge" />
            </TIntentLink>
            <TIntentLink href="/notifications" titleKey="setroom.notif.title" className={`${headerBtn} max-md:hidden`}>
              <Icon name="bell" className="h-5 w-5" />
              <span className="sr-only"><T k="setroom.notif.title" /></span>
              <NotificationBadge className="nav-badge" />
            </TIntentLink>
          </div>
        </div>
      </header>
      <Suspense fallback={<FeedSkeleton />}>
        <Feed searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
