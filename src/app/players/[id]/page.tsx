// A start.gg player's page, whether or not they're on Smashy: their record, characters, most
// played opponents and recent sets, from their public start.gg results. Reached from player search,
// set pages, and the names in other players' stats.
//
// Open to everyone, signed in or not. Search engines are told about players with a top 8 at a major
// (round 791); everyone else's page is marked "don't index". A player's history is up to 7 start.gg
// requests and start.gg allows the whole site 80 a minute, so visitors who aren't signed in see
// Smashy's saved copy where there is one, and otherwise have limits members don't (guestBudget.ts). Players who asked not to be listed, and
// Smashy members who don't show their stats (the default for teens), have no page here.
import Icon from "@/components/ui/Icon";
import { startggKey } from "@/lib/seasonsMath";
import LuckyStatsCard from "@/components/stats/LuckyStatsCard";
import { luckyStatsOn } from "@/lib/luckyStats";
import { SeasonRanks } from "@/components/seasons/SeasonParts";
import type { Metadata } from "next";
import Link from "next/link";
import IntentLink from "@/components/ui/IntentLink";
import BackLink from "@/components/ui/BackLink";
import { notFound } from "next/navigation";
import { after, connection } from "next/server";
import { cache, Suspense } from "react";
import PlayerMajors from "@/components/history/PlayerMajors";
import PlayerRating from "@/components/history/PlayerRating";
import ImportHistory from "@/components/stats/ImportHistory";
import PlayerResultsCard from "@/components/stats/PlayerResultsCard";
import PlayerLiveCard from "@/components/stats/PlayerLiveCard";
import PlayerUpcoming from "@/components/stats/PlayerUpcoming";
import FollowPlayerButton from "@/components/stats/FollowPlayerButton";
import { followsPlayer } from "@/lib/playerFollows";
import SearchableSets from "@/components/stats/SearchableSets";
import { HeadToHeadCard, PlayerStatsCard } from "@/components/stats/StatsCards";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { getClaim, getImportState, getSavedResults, saveResults } from "@/lib/claimedHistory";
import { mergeResults } from "@/lib/playerResults";
import { arrivedFromSearch, type GuestLookup } from "@/lib/guestBudget";
import { guestLookup } from "@/lib/guestLookup";
import { computeStats, getLinkedPlayer, getRecentSets, getVisibleRecentSets, headToHead, hideHiddenOpponents, playerOnSmashy, portraitCharacters } from "@/lib/playerStats";
import { getPlayerResults, getStartggPlayer } from "@/lib/startggPlayers";
import { getSavedPlayer } from "@/lib/playerIndex";
import StartggDown from "../StartggDown";
import { getPlayerSnapshot, hasMajorTop8, lookupToKeep, savePlayerSnapshot, snapshotStale, type PlayerSnapshot } from "@/lib/playerSnapshots";
import { isCrawler } from "@/lib/guestPages";
import { playerSearchFacts } from "@/lib/playerSearchable";
import { CONTACT_EMAIL } from "@/lib/contact";
import { headers } from "next/headers";
import TimeAgo from "@/components/ui/TimeAgo";
import { unixNow } from "@/lib/format";
import { getUserId } from "@/lib/supabase/server";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";
import NewTab from "@/components/ui/NewTab";
import { characterKey } from "@/lib/characters";
import { pixelArtIcon, stockIconUrl } from "@/lib/mainBadge";
import type { PlayerSet } from "@/lib/playerStats";

/** One start.gg fetch per page view: the header's character icons and the sets below share it. */
const recentSets = cache((playerId: string): Promise<PlayerSet[] | null> => getVisibleRecentSets(playerId).catch(() => null));

/** Who may be shown, asked once per page view (the title and the page both need it). */
const onSmashyOnce = cache((playerId: string) => playerOnSmashy(playerId));

/** A top 8 at a major, asked once per page view (from the index the server keeps, so it's normally free). */
const top8Once = cache((playerId: string) => hasMajorTop8(playerId).catch(() => false));

/** A crawler on a player search engines aren't told about (see PlayerContent): nothing about them is read (round 1669). */
const crawlerOnUnlisted = async (id: string) => isCrawler((await headers()).get("user-agent")) && !(await top8Once(id));

/**
 * The page's title and whether search engines may list it: only a player Smashy may show who has a top 8 at
 * a major. Read from Smashy's own tables; start.gg isn't asked. Anyone else: a plain title and "don't index".
 */
export async function generateMetadata(props: PageProps<"/players/[id]">): Promise<Metadata> {
  const plain: Metadata = { title: "Player", robots: { index: false } };
  const { id } = await props.params;
  if (!/^\d{1,12}$/.test(id)) return plain;
  await connection(); // who may be shown is checked on every visit
  if (await crawlerOnUnlisted(id)) return plain;
  const [facts, onSmashy, t] = await Promise.all([playerSearchFacts(id).catch(() => null), onSmashyOnce(id).catch(() => null), getT()]);
  if (!facts || !onSmashy?.allowed) return plain;
  return {
    title: t("people.player.metaTitle", { tag: facts.tag }),
    description: t("people.player.metaDescription", { tag: facts.tag }),
    alternates: { canonical: `/players/${id}` },
    ...(facts.top8 ? {} : { robots: { index: false } }),
  };
}

type Translate = (key: MessageKey, values?: Values) => string;

/** Puts a link (or other node) where "\u0001" sits in a translated sentence. */
function withNode(text: string, node: React.ReactNode) {
  const [before, after = ""] = text.split("\u0001");
  return <>{before}{node}{after}</>;
}

/** A visitor who isn't signed in has reached a guest limit: say why, and how to carry on. */
function GuestLimit({ gate, next, t }: { gate: Exclude<GuestLookup, "ok">; next: string; t: Translate }) {
  return (
    <div className="m-4 card flex flex-col gap-2 p-4">
      <h1 className="font-bold">{gate === "busy" ? t("people.player.busyTitle") : t("people.player.manyTitle")}</h1>
      <p className="text-sm text-muted">{gate === "busy" ? t("people.player.busy") : t("people.player.many")}</p>
      <Link prefetch={false} href={`/signin?next=${encodeURIComponent(next)}`} className="btn btn-md btn-primary self-start">
        {t("people.player.signInOrJoin")}
      </Link>
    </div>
  );
}

async function PlayerContent({ params }: { params: PageProps<"/players/[id]">["params"] }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  const userId = await getUserId();
  const [lang, t] = await Promise.all([getLang(), getT()]);
  // A crawler on a player search engines aren't told to list (no top 8 at a major, so the page says
  // "don't index"): a plain page with no name (round 1669; it had the saved name since round 1011, and reading that was
  // most of what the site asked its database). Search crawlers opened
  // ~8,000 player pages a day in late November, most of them these, each a full lookup and the site's
  // single biggest use of server time; the page they'd get can't appear in search results anyway.
  // Round 1159: a crawler's page never asks start.gg at all (see `crawler` below), so the proxy no longer
  // paces crawlers here: its "slow down" answers were what Google counted as a failing site.
  const crawler = !userId && isCrawler((await headers()).get("user-agent"));
  if (crawler && !(await top8Once(id))) return <p className="p-6 text-muted">{t("people.player.hidden")}</p>;
  // A guest while start.gg is in heavy use (round 781): start.gg isn't asked, and the page shows what
  // Smashy has saved (the tag and their top 8s at majors) with a note, instead of a wall that says
  // "busy, sign in". On a busy day that wall was all most visitors would have seen of player lookup.
  let guestBusy = false;
  // A guest and a saved copy of this player (docs/searchable-player-pages-plan.md, step S2): the page is
  // built from the copy and start.gg isn't asked at all during the visit, so it costs the same whoever
  // opens it, person or bot. Members keep the live lookup. No copy: the lookup below, as before.
  let copy: PlayerSnapshot | null = userId ? null : await getPlayerSnapshot(id).catch(() => null);
  // The saved tag the page's title already read (kept for an hour, round 1657). Whether they may be shown is checked below.
  const facts = copy ? await playerSearchFacts(id).catch(() => null) : null;
  const copyPlayer = facts ? { playerId: id, tag: facts.tag, prefix: facts.prefix } : null;
  if (!copyPlayer) copy = null; // nothing to call them by: look them up as before
  if (copy && snapshotStale(copy.savedAt, unixNow() * 1000) && !crawler) {
    // Older than a day: refreshed after the page is sent, and only when this visitor is within the guest
    // limits and start.gg has room (the same two checks a live guest lookup passes). Crawlers never start one.
    if ((await guestLookup()) === "ok") {
      after(async () => {
        // A half that fails keeps the copy as it is (with its old date), rather than saving it empty.
        const kept = lookupToKeep(...(await Promise.all([getRecentSets(id).catch(() => null), getPlayerResults(id).catch(() => null)])));
        if (kept) await savePlayerSnapshot({ playerId: id, ...kept, viewerSignedIn: false, hasCopy: true });
      });
    }
  }
  if (!userId && !copy) {
    // A visit that says it came from a search engine, to a player search engines aren't told about (no top 8
    // at a major): no live lookup, the saved page with "Try again" instead (round 798, see arrivedFromSearch).
    const lowPriority = arrivedFromSearch((await headers()).get("referer")) && !(await playerSearchFacts(id).catch(() => null))?.top8;
    // A crawler with no saved copy to read (round 1159): the saved tag and majors, no lookup and no ticket taken.
    const gate = crawler || lowPriority ? "busy" : await guestLookup();
    if (gate === "slow_down") return <GuestLimit gate={gate} next={`/players/${id}`} t={t} />;
    guestBusy = gate === "busy";
  }

  const [asked, onSmashy] = await Promise.all([guestBusy || copy ? Promise.resolve(undefined) : getStartggPlayer(id).catch(() => undefined), onSmashyOnce(id)]);
  // start.gg didn't answer (busy, or down): carry on with the tag Smashy saved the last time it saw
  // this player (round 733). Their majors and saved results don't need start.gg, so the page still has
  // something to show instead of only "try again in a minute".
  const saved = copyPlayer ?? (asked === undefined ? await getSavedPlayer(id).catch(() => null) : null);
  const player = asked === undefined && saved ? { ...saved, profileUrl: null } : asked;
  const busy = asked === undefined && !!saved && !copy;
  if (!onSmashy.allowed) {
    // They asked not to be listed, or they're a member who keeps their stats to themselves.
    // Nothing about them is shown, not even the tag.
    return <p className="p-6 text-muted">{t("people.player.hidden")}</p>;
  }
  if (player === null) notFound();
  // Busy and nothing saved about this player: the short "busy" card is all there is to show.
  if (!player && guestBusy) return <GuestLimit gate="busy" next={`/players/${id}`} t={t} />;
  if (!player) return <div className="p-4"><StartggDown href={`/players/${id}`} t={t} /></div>;

  return (
    <LangProvider lang={lang}>
      <header className="pcard mx-4 mt-3">
        {/* Their most played character in a big glossy bubble (rounds 486 and 494), from the same sets as the stats below. */}
        {copy ? (
          <Suspense fallback={<span className="portrait-bubble h-24 w-20 sm:h-32 sm:w-28" aria-hidden />}>
            <PlayerMainIcon playerId={player.playerId} tag={player.tag} saved={copy.sets} />
          </Suspense>
        ) : guestBusy ? (
          <span className="portrait-bubble relative h-24 w-20 sm:h-32 sm:w-28"><span className="text-5xl font-bold text-muted" aria-hidden>{[...player.tag][0]?.toUpperCase()}</span></span>
        ) : (
          <Suspense fallback={<span className="portrait-bubble h-24 w-20 sm:h-32 sm:w-28" aria-hidden />}>
            <PlayerMainIcon playerId={player.playerId} tag={player.tag} />
          </Suspense>
        )}
        <div className="flex min-w-0 flex-col items-start gap-1.5">
        {busy && !crawler && <p role="status" className="rounded-lg bg-surface px-3 py-1 text-meta text-muted">{t("people.player.busySaved")}</p>}
        <h1 className="title-plain flex max-w-full flex-col text-3xl leading-tight break-words sm:text-4xl">
          {player.prefix && <span className="font-sans text-body font-semibold tracking-wide text-muted">{player.prefix}</span>}
          {player.tag}
        </h1>
        {/* One row of links (round 845); "Is this you?" and "Ask not to be listed" are at the page's foot. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-meta">
          {onSmashy.handle && <Link href={`/u/${onSmashy.handle}`} className="link"><Icon name="check" /> {t("people.player.claimedBy", { handle: onSmashy.handle })}</Link>}
          {player.profileUrl && (
            <a href={player.profileUrl} target="_blank" rel="noopener noreferrer" className="link">{t("people.player.openStartgg")}&nbsp;<Icon name="external" /><NewTab /></a>
          )}
          <IntentLink href={`/players/compare?a=${player.playerId}`} className="link">{t("people.player.compare")}</IntentLink>
          <IntentLink href={`/vods?q=${encodeURIComponent(player.tag)}`} className="link">{t("people.player.videosOf", { tag: player.tag })}</IntentLink>
        </div>
        <Suspense fallback={null}>
          <SeasonRanks keys={[startggKey(player.playerId)]} viewerId={userId} className="mt-1" />
        </Suspense>
        {/* Follow any player (round 797): private; their upcoming tournaments show on Events. */}
        <div className="mt-1.5">
          <Suspense fallback={null}>
            <FollowButton playerId={player.playerId} tag={player.tag} userId={userId} />
          </Suspense>
        </div>
        {/* "Is this you?" at the top (round 1601): at the page's foot (round 845) it was five screens down on a
            phone, and claiming your own page is the main reason a visiting player has to join. A guest goes
            through sign-in and lands on start.gg's approval page. */}
        {!onSmashy.handle && !crawler && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted">
            {t("ui.claim.lead")}
            <Link prefetch={false} href="/link/startgg" className="btn btn-sm btn-outline">{t("ui.claim.cta")}</Link>
          </p>
        )}
        </div>
      </header>
      {/* In a bracket right now (round 455): still in or out, who they lost to, who's next. */}
      {!guestBusy && !copy && (
        <Suspense fallback={null}>
          <PlayerLiveCard playerId={player.playerId} tag={player.tag} />
        </Suspense>
      )}
      {/* Tournaments still to come on their start.gg account (round 797). */}
      {!guestBusy && !copy && (
        <Suspense fallback={null}>
          <PlayerUpcoming playerId={player.playerId} tag={player.tag} />
        </Suspense>
      )}
      {/* Top 8s at the majors in Smash history (docs/archive-plan.md, step A5). */}
      <Suspense fallback={null}>
        <PlayerMajors playerId={player.playerId} />
      </Suspense>
      {/* Their rating from majors, if they're in a game's Rating list (round 1084). */}
      <Suspense fallback={null}>
        <PlayerRating playerId={player.playerId} />
      </Suspense>
      {/* Their Melee rating and stats from Lucky Stats, once its key is set (round 1113). Loads when scrolled to. */}
      {luckyStatsOn() && <LuckyStatsCard playerId={player.playerId} />}
      {copy ? (
        <Suspense fallback={<CardListSkeleton count={3} label={t("people.player.loadingSets")} className="p-4" />}>
          <SavedPlayerSets playerId={player.playerId} copy={copy} />
        </Suspense>
      ) : crawler ? null : guestBusy ? (
        <div className="m-4 card flex flex-col gap-2 p-4">
          <p className="text-sm text-muted">{t("people.player.busy")}</p>
          <div className="flex flex-wrap gap-2">
            {/* A plain link, so pressing it loads the page again and asks start.gg afresh. */}
            <a href={`/players/${id}`} className="btn btn-md btn-primary">{t("people.player.tryAgain")}</a>
            <Link prefetch={false} href={`/signin?next=${encodeURIComponent(`/players/${id}`)}`} className="btn btn-md btn-outline">{t("people.player.signInOrJoin")}</Link>
          </div>
        </div>
      ) : (
        <Suspense fallback={<CardListSkeleton count={3} label={t("people.player.loadingSets")} className="p-4" />}>
          <PlayerSets playerId={player.playerId} tag={player.tag} viewerId={userId} />
        </Suspense>
      )}
      {!onSmashy.handle && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line px-4 py-4 text-meta text-muted">
          {/* Their page can be found through search engines (round 791), so the way out is on the page itself. */}
          <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Please don't list start.gg player ${player.playerId} (${player.tag})`)}`} className="link">{t("people.player.askHide")}</a>
        </p>
      )}
    </LangProvider>
  );
}

/**
 * The header's picture: their most played character's stock icon, big, with the next two smaller
 * beside it when they're played often enough (see portraitCharacters). A player with no character data (or none with an icon) gets the tag's first letter.
 */
async function FollowButton({ playerId, tag, userId }: { playerId: string; tag: string; userId: string | null }) {
  const following = await followsPlayer(userId, playerId).catch(() => false);
  return <FollowPlayerButton playerId={playerId} tag={tag} following={following} signedIn={!!userId} />;
}

async function PlayerMainIcon({ playerId, tag, saved }: { playerId: string; tag: string; saved?: PlayerSet[] }) {
  const sets = saved ?? (await recentSets(playerId)); // only their own characters are read, so a saved copy needs no hiding
  const icons = portraitCharacters(
    (sets ? computeStats(sets).characters : [])
      .map((c) => (c.game ? { name: c.name, share: c.share, src: stockIconUrl({ game: c.game, character: characterKey(c.name) }) } : null))
      .filter((c): c is { name: string; share: number; src: string } => !!c?.src),
  );
  const [main, ...others] = icons;
  return (
    <span className="portrait-bubble relative h-24 w-20 sm:h-32 sm:w-28" title={icons.map((c) => c.name).join(", ") || undefined}>
      {main ? (
        // Pixel-art stock icons (Melee's are 24 px) at a clean 3x (72 px): at 84 px they looked stretched, at 48 px lost in the circle (round 876).
        pixelArtIcon(main.src, 84) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={main.src} alt={main.name} width={72} height={72} className="h-[72px] w-[72px]" style={{ imageRendering: "pixelated" }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={main.src} alt={main.name} width={84} height={84} className="h-[84px] w-[84px]" />
        )
      ) : (
        <span className="text-5xl font-bold text-muted" aria-hidden>{[...tag][0]?.toUpperCase()}</span>
      )}
      {others.length > 0 && (
        <span className="absolute -bottom-1 left-0 flex w-full justify-center gap-1.5">
          {others.map((c) => (
            <span key={c.src} className="portrait-bubble h-7 w-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.src} alt={c.name} width={26} height={26} className="h-[26px] w-[26px]" />
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/**
 * A guest's view from the saved copy (step S2): record, characters, opponents, results and sets as of when it
 * was saved, with a line saying so. Opponents who hide their stats are left out exactly as on a live lookup;
 * if that can't be checked, no sets are shown.
 */
async function SavedPlayerSets({ playerId, copy }: { playerId: string; copy: PlayerSnapshot }) {
  const [t, claim] = await Promise.all([getT(), getClaim(playerId).catch(() => null)]);
  const claimed = claim?.showStats ? claim : null;
  const [sets, saved] = await Promise.all([hideHiddenOpponents(copy.sets).catch(() => null), claimed ? getSavedResults(claimed.userId).catch(() => []) : Promise.resolve([])]);
  const results = claimed ? mergeResults(saved, copy.results) : copy.results;
  const stats = sets ? computeStats(sets) : null;
  return (
    <section className="flex flex-col gap-3 p-4">
      <p role="status" className="text-meta text-muted">
        {t("people.player.savedCopy")} <TimeAgo at={copy.savedAt} serverNow={unixNow()} /> ·{" "}
        <Link prefetch={false} href={`/signin?next=${encodeURIComponent(`/players/${playerId}`)}`} className="link">{t("people.player.savedLive")}</Link>
      </p>
      {stats && stats.sets > 0 && <PlayerStatsCard stats={stats} />}
      <PlayerResultsCard results={results} career={!!claimed && saved.length > 0} />
      {sets?.length ? <SearchableSets sets={sets} /> : <p className="text-muted">{t("people.noSets")}</p>}
    </section>
  );
}

/** Their record, characters, most played opponents and sets, plus the viewer's own history against them. */
async function PlayerSets({ playerId, tag, viewerId }: { playerId: string; tag: string; viewerId: string | null }) {
  // Their sets and results don't depend on who's looking, so they start at once, alongside the viewer's
  // linked player and the claim (these used to wait one after another: code review 2026-11-22, 4.8).
  // Neither can reject (both end in a catch), so starting them before the first await is safe.
  const setsAsked = recentSets(playerId);
  const resultsAsked = getPlayerResults(playerId).catch(() => null);
  const [t, viewer, claim] = await Promise.all([
    getT(),
    viewerId ? getLinkedPlayer(viewerId).catch(() => null) : Promise.resolve(null),
    getClaim(playerId).catch(() => null),
  ]);
  const isMe = viewer?.playerId === playerId;
  const claimed = claim?.showStats ? claim : null; // a hidden claimed player never reaches here (see PlayerContent)
  const [sets, mySets, freshOrNull, saved, imported] = await Promise.all([
    setsAsked,
    viewer && !isMe ? getRecentSets(viewer.playerId).catch(() => null) : Promise.resolve(null),
    resultsAsked,
    claimed ? getSavedResults(claimed.userId).catch(() => []) : Promise.resolve([]),
    claimed && isMe ? getImportState(claimed.userId).catch(() => null) : Promise.resolve(null),
  ]);
  const fresh = freshOrNull ?? [];
  // A claimed page keeps its career: the latest results are saved once the page has been sent.
  if (claimed && fresh.length) after(() => saveResults(claimed.userId, fresh));
  // Keep this lookup's answer (docs/searchable-player-pages-plan.md, step S1): a later step shows guests the
  // saved copy instead of asking start.gg. The raw sets are saved (the same shared answer as above, so no
  // new start.gg request); who hides their stats is applied when a copy is shown.
  // Either half failing saves nothing, so a good copy isn't replaced by empty lists.
  if (sets && freshOrNull) after(async () => {
    const kept = lookupToKeep(await getRecentSets(playerId).catch(() => null), freshOrNull);
    if (kept) await savePlayerSnapshot({ playerId, ...kept, viewerSignedIn: !!viewerId });
  });
  const results = claimed ? mergeResults(saved, fresh) : fresh;
  // start.gg didn't answer: say so, and still show the results Smashy has saved (a claimed page's career).
  if (!sets) {
    return (
      <section className="flex flex-col gap-3 p-4">
        <StartggDown href={`/players/${playerId}`} t={t} />
        {results.length > 0 && <PlayerResultsCard results={results} career={!!claimed && saved.length > 0} />}
      </section>
    );
  }
  const stats = computeStats(sets);
  const h2h = mySets ? headToHead(mySets, playerId) : null;
  return (
    <section className="flex flex-col gap-3 p-4">
      {isMe && <p className="text-meta text-muted">{t("people.player.isYou")}</p>}
      {h2h && h2h.sets.length > 0 && <HeadToHeadCard left={t("people.you")} right={tag} h2h={h2h} title={t("people.youVs", { tag })} />}
      {!viewer && (
        <p className="text-meta text-muted">
          {withNode(
            t("people.player.ownSets", { link: "\u0001", tag }),
            viewerId ? (
              <Link href="/link/startgg" className="link">{t("people.linkStartgg")}</Link>
            ) : (
              <Link prefetch={false} href={`/signin?next=${encodeURIComponent(`/players/${playerId}`)}`} className="link">{t("people.player.joinAndLink")}</Link>
            ),
          )}
        </p>
      )}
      {stats.sets > 0 && <PlayerStatsCard stats={stats} />}
      {claimed && isMe && <ImportHistory initial={imported} />}
      <PlayerResultsCard results={results} career={!!claimed && saved.length > 0} />
      {sets.length ? <SearchableSets sets={sets} /> : <p className="text-muted">{t("people.noSets")}</p>}
    </section>
  );
}

export default function PlayerPage(props: PageProps<"/players/[id]">) {
  return (
    <article>
      <div className="px-4 pt-4">
        <BackLink href="/search?tab=players" label="people.findPlayer" className="text-meta text-muted hover:text-foreground" />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} className="p-4" />}>
        <PlayerContent params={props.params} />
      </Suspense>
    </article>
  );
}
