import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import { RegionSeasons } from "@/components/seasons/SeasonParts";
import PageHeader from "@/components/ui/PageHeader";
import PageMore from "@/components/ui/PageMore";
import Link from "next/link";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { MajorsRow } from "@/components/majors/MajorParts";
import { getMajors, majorsFor, refreshMajorsIfStale } from "@/lib/majors";
import { getUserId } from "@/lib/supabase/server";
import { getMyGames } from "@/lib/viewer";
import EventsBrowser from "@/components/EventsBrowser";
import { eventRows } from "@/lib/eventRows";
import { cityPath } from "@/lib/cityEvents";
import { dropFinished, getBusyCities, getRegionEvents, refreshEventsIfStale, refreshRegionIfStale } from "@/lib/events";
import { getOnlineTournaments, type SmashyTournament } from "@/lib/startgg";
import RecentWinners from "@/components/events/RecentWinners";
import FollowedPlayers from "@/components/events/FollowedPlayers";
import { bracketPath } from "@/lib/brackets/types";
import { upcomingRecurring } from "@/lib/recurringOnline";
import OnlineEventsList, { type OnlineRow } from "@/components/events/OnlineEventsList";
import GameBadge from "@/components/GameBadge";
import LocalTime from "@/components/ui/LocalTime";
import { bigOnline } from "@/lib/bigOnline";
import TabBar from "@/components/ui/TabBar";
import { bracketStart, currentBracket, formatEventDate, isRunning, unixNow } from "@/lib/format";
import { isRegion, regionName } from "@/lib/regions";
import { regionEventsText } from "@/lib/eventTitles";
import { pageMeta } from "@/lib/siteMeta";
import { getViewerRegion } from "@/lib/viewerRegion";
import RegionPicker from "@/components/RegionPicker";
import CalendarSubscribe from "@/components/events/CalendarSubscribe";
import HostedEventsRow from "@/components/host/HostedEventsRow";
import MyEventsRow from "@/components/host/MyEventsRow";
import { getMyStartggEvents } from "@/lib/myStartgg";
import { followedLabel, getFollowedEntrants, getMyHostedEvents, getUpcomingHostedEvents } from "@/lib/hostedEvents";
import { signupsOpen } from "@/lib/onlineSeriesPick";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

// Each region's list has its own title and address for search engines (round 1640): "smash tournaments in Arizona".
export async function generateMetadata({ searchParams }: PageProps<"/events">): Promise<Metadata> {
  const { view, region } = await searchParams;
  if (view === "online") {
    return pageMeta("Online Smash Bros. tournaments you can enter", "Online Super Smash Bros. brackets for Ultimate, Melee, Project+ and more, soonest first, with start times in your time zone.", { alternates: { canonical: "/events?view=online" } });
  }
  if (isRegion(region)) {
    const { title, description } = regionEventsText(region);
    return pageMeta(title, description, { alternates: { canonical: `/events?region=${region}` } });
  }
  return pageMeta("Smash tournaments near you and majors worldwide", "Find Super Smash Bros. tournaments and weeklies near you, majors worldwide and online brackets, with live results for Melee, Ultimate and more.", { alternates: { canonical: "/events" } });
}

/** Tournaments in the viewer's region (their profile setting, their rough location, or a region they picked). */
async function RegionEvents({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  const { region: picked } = await searchParams;
  const region = await getViewerRegion(await getUserId(), typeof picked === "string" ? picked : null);
  const t = await getT();
  const events = await getRegionEvents(region).catch((error) => {
    console.error(error);
    return null;
  });
  after(() => refreshRegionIfStale(region)); // keep this region's saved list fresh (at most every 3 hours)
  // The picker shows the region already; a heading beside it said it twice (round 867).
  const title = <h2 className="sr-only">{regionName(region)}</h2>;
  const picker = <RegionPicker current={region} path="/events" label={t("browse.events.showIn")} />;

  if (!events) {
    return (
      <>
        {title}
        <div className="px-4 pt-4">{picker}</div>
        <div className="flex flex-col items-start gap-3 p-4">
          <p role="alert">{t("browse.events.loadFailed")}</p>
          {/* A full page load on purpose: a link to the page you're on can come back from the browser's kept copy. */}
          <a href={`/events?region=${encodeURIComponent(region)}`} className="btn btn-md btn-outline">{t("browse.tryAgain")}</a>
        </div>
      </>
    );
  }
  return (
    <>
      {title}
      {/* One row of controls, then the list (round 1312); the region's seasons moved under the list. */}
      <EventsBrowser key={region} rows={eventRows(events.tournaments, events.expected, unixNow())} region={region} regionLabel={regionName(region)} picker={picker} />
      <Suspense fallback={null}>
        <RegionSeasons region={region} label={regionName(region)} className="px-4 pb-3" />
      </Suspense>
      <Suspense fallback={null}>
        <RegionCities region={region} />
      </Suspense>
      {/* A one-time setup, so it sits under the list rather than above it (round 867). */}
      <CalendarSubscribe region={region} regionLabel={regionName(region)} />
      {events.recent.length > 0 && <RecentResults tournaments={events.recent.slice(0, 10)} />}
    </>
  );
}

/** The region's busiest cities, each with its own page (round 1684): regular locals, what's coming up, who's close by. */
async function RegionCities({ region }: { region: string }) {
  const [cities, t] = await Promise.all([getBusyCities(region).catch(() => []), getT()]);
  if (cities.length < 2) return null;
  return (
    <section aria-labelledby="by-city" className="px-4 pb-4">
      <h2 id="by-city" className="mb-2 text-lg font-bold">{t("browse.city.byCity")}</h2>
      <ul className="flex flex-wrap gap-2">
        {cities.slice(0, 16).map((c) => (
          <li key={c.slug}><Link href={cityPath(region, c.slug)} className="chip">{c.name}</Link></li>
        ))}
      </ul>
    </section>
  );
}

/** The region's tournaments that finished this week: each opens its page (winners, results graphic). */
async function RecentResults({ tournaments }: { tournaments: SmashyTournament[] }) {
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <section aria-labelledby="recent-results" className="px-4 pb-4">
      <h2 id="recent-results" className="text-lg font-bold">{t("browse.recent.title")}</h2>
      <p className="mb-2 text-meta text-muted">{t("browse.recent.hint")}</p>
      <ul className="flex flex-col divide-y divide-line card">
        {tournaments.map((x) => (
          <li key={x.id}>
            <Link href={`/events/${x.slug}`} className="flex items-baseline gap-3 px-4 py-2.5 hover:bg-surface">
              <span className="w-20 shrink-0 text-meta tabular-nums text-muted">{formatEventDate(x.startAt, x.timezone, lang)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{x.name}</span>
                <Suspense fallback={null}>
                  <RecentWinners slug={x.slug} />
                </Suspense>
              </span>
              <span className="shrink-0 text-meta text-muted">{x.city && <span className="max-sm:hidden">{x.city}{x.numAttendees ? " · " : ""}</span>}{x.numAttendees ? t("browse.recent.players", { n: x.numAttendees }) : null}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Events hosted on Smashy itself (any game the viewer plays, online or in person), around `children`
 * (the region's list). With none to show, the "Run your local on Smashy" card goes after the region's
 * tournaments instead of before them (round 839): it pushed the real list half a screen down.
 */
async function Hosted({ children }: { children: React.ReactNode }) {
  const userId = await getUserId();
  const [events, myGames] = await Promise.all([getUpcomingHostedEvents({ limit: 30, viewerId: userId }).catch(() => []), getMyGames(userId)]);
  const games = new Set<string>(myGames.length ? myGames : ["melee", "ultimate", "pplus"]);
  // Online events from Smashy hosts are on the Online tab; this row is for in-person ones.
  const shown = events.filter((e) => games.has(e.game) && !e.online);
  const friendsIn = await getFollowedEntrants(userId, shown.map((e) => e.id)).catch(() => ({} as Record<string, string[]>));
  const row = <HostedEventsRow events={shown} friends={Object.fromEntries(shown.map((e) => [e.id, followedLabel(friendsIn[e.id])]))} />;
  return shown.length ? <>{row}{children}</> : <>{children}{row}</>;
}

/** Past its end time (the Online tab keeps finished brackets a couple of hours, for results). */
function ended(t: SmashyTournament, nowSec: number) {
  return (t.endAt ?? t.startAt + 12 * 3600) <= nowSec;
}

/** The event most people follow: the one with the most entrants. */
function biggestEvent(t: SmashyTournament) {
  return [...t.events].sort((a, b) => (b.numEntrants ?? 0) - (a.numEntrants ?? 0))[0];
}

/** start.gg's online tournaments as rows of the Online list (finished ones stay a couple of hours, for results). */
function startggOnlineRows(tournaments: SmashyTournament[], nowSec: number): OnlineRow[] {
  return dropFinished(tournaments, nowSec).map((t) => ({
    key: `startgg-${t.id}`,
    // Started (or just finished: these stay listed a couple of hours): straight to the biggest event's
    // bracket on Smashy; otherwise the tournament page.
    href: (isRunning(t, nowSec) || ended(t, nowSec)) && t.events.length ? bracketPath("startgg", (isRunning(t, nowSec) ? currentBracket(t, nowSec) : undefined)?.id ?? biggestEvent(t).id) : `/events/${t.slug}`,
    live: isRunning(t, nowSec),
    finished: ended(t, nowSec),
    name: t.name,
    startAt: bracketStart(t, nowSec), // when brackets start (start.gg's tournament start can be days earlier)
    games: [...new Set(t.events.map((e) => e.game))].map((game) => ({
      game,
      entrants: Math.max(0, ...t.events.filter((e) => e.game === game).map((e) => e.numEntrants ?? 0)) || null,
    })),
    signupsOpen: t.isRegistrationOpen && bracketStart(t, nowSec) > nowSec,
    onSmashy: false,
    brackets: t.events.map((e) => ({ name: e.name, startAt: e.startAt })),
  }));
}

/**
 * The same "Big online brackets" row on the "Relevant" tab (round 1587, Matthew: "Add them there"): a
 * 458-player online bracket was only on the Online tab, which most visitors never open. Reads the Online
 * tab's kept list (shared, an hour), so it asks start.gg nothing more. Nothing shown when there are none.
 */
async function BigOnlineNearYou() {
  await connection(); // per visit: which brackets are coming or running depends on the current time
  const [startgg, t] = await Promise.all([getOnlineTournaments().catch(() => [] as SmashyTournament[]), getT()]);
  const nowSec = unixNow();
  return <BigOnline rows={bigOnline(startggOnlineRows(startgg, nowSec), nowSec)} t={t} />;
}

/**
 * The Online tab: online brackets anyone can enter, from start.gg (anywhere) and hosted on Smashy,
 * soonest first. Hard to find unless you already know about them, so they get their own tab.
 */
async function OnlineEvents() {
  await connection(); // per visit: finished brackets drop off by the current time
  const nowSec = unixNow();
  const [userId, t] = await Promise.all([getUserId(), getT()]);
  const [startgg, hosted] = await Promise.all([
    getOnlineTournaments().catch((e) => (console.error("Online tournaments failed", e), null)),
    getUpcomingHostedEvents({ limit: 60, viewerId: userId }).catch(() => []),
  ]);
  const friendsIn = await getFollowedEntrants(userId, hosted.filter((e) => e.online).map((e) => e.id)).catch(() => ({} as Record<string, string[]>));
  const rows: OnlineRow[] = [
    ...hosted
      .filter((e) => e.online && (e.status === "open" || e.status === "closed" || e.status === "in_progress"))
      .map((e) => ({
        key: `smashy-${e.id}`,
        href: `/host/${e.id}`,
        name: e.name,
        startAt: Math.floor(Date.parse(e.startsAt) / 1000),
        games: [{ game: e.game, entrants: e.entrantCount || null }],
        signupsOpen: signupsOpen({ status: e.status, startsAt: e.startsAt, extra: !!e.parentId }, nowSec * 1000),
        onSmashy: true,
        live: e.status === "in_progress",
        friends: followedLabel(friendsIn[e.id]),
        brackets: [],
      })),
    ...startggOnlineRows(startgg ?? [], nowSec),
    // Series on their own sites, listed by hand (round 772): the fixed weekly times, linking out.
    ...upcomingRecurring(nowSec).map(({ series, startAt }) => ({
      key: `${series.id}-${startAt}`,
      href: series.href,
      name: series.name,
      startAt,
      games: [{ game: series.game, entrants: null }],
      signupsOpen: false, // not known: the site says
      onSmashy: false,
      elsewhere: series.site,
      brackets: [],
    })),
  ].sort((a, b) => a.startAt - b.startAt);
  return (
    <>
      {/* For everyone: /host/new sends signed-out visitors to sign in and back. */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 text-sm">
        <span className="text-muted">{t("browse.events.runningOnline")}</span>
        <span className="flex shrink-0 gap-2">
          <Link href="/online" className="btn btn-sm btn-outline">{t("event.ours.link")}</Link>
          <Link href="/host/new" className="btn btn-sm btn-outline">{t("browse.events.hostIt")}</Link>
        </span>
      </div>
      {startgg === null && (
        <p role="status" className="border-b border-line bg-surface px-4 py-3 text-sm">
          {t("browse.events.startggDown")}
        </p>
      )}
      {/* The biggest online brackets this week, above the full list (round 844). */}
      <BigOnline rows={bigOnline(rows, nowSec)} t={t} />
      <OnlineEventsList rows={rows} />
    </>
  );
}

/** "Big online brackets" (round 844): 100+ players, this week, biggest first, as a sideways row of cards above the list. */
function BigOnline({ rows, t }: { rows: OnlineRow[]; t: Awaited<ReturnType<typeof getT>> }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="big-online" className="border-b border-line py-3">
      <h2 id="big-online" className="px-4 text-title font-bold">{t("browse.online.big")}</h2>
      <ul className="scroll-fade flex gap-3 overflow-x-auto px-4 pt-2 pb-1">
        {rows.map((r) => (
          <li key={r.key} className="w-60 shrink-0">
            <Link href={r.href} className="ev-ticket" data-live={r.live ? "" : undefined}>
              <span className="ev-when">
                {r.live ? <><Icon name="dot" /> {t("browse.live")}</> : <LocalTime iso={new Date(r.startAt * 1000).toISOString()} style="dayDateTime" />}
              </span>
              <span className="line-clamp-2 font-bold">{r.name}</span>
              <span className="mt-auto flex flex-wrap items-center gap-1.5">
                {r.games.map((g) => <GameBadge key={g.game} game={g.game} entrants={g.entrants} />)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The events you host or signed up for, above both tabs (signed in only; nothing when there are none). */
async function MyEvents() {
  const userId = await getUserId();
  const [events, startgg] = await Promise.all([getMyHostedEvents(userId).catch(() => []), getMyStartggEvents(userId)]);
  // start.gg sign-ups too (linked accounts): upcoming and live, and ones that finished in the last 12 hours.
  const nowSec = unixNow();
  const mine = startgg.filter((e) => e.state !== "done" || nowSec - e.startAt < 36 * 3600).filter((e) => e.state !== "done" || e.placement !== null);
  return <MyEventsRow events={events} startgg={mine} now={nowSec} />;
}

/** "Near you" (majors, local events, weeklies) or "Online". */
async function EventsTabs({ searchParams }: { searchParams: PageProps<"/events">["searchParams"] }) {
  const sp = await searchParams;
  const online = sp.view === "online";
  const region = typeof sp.region === "string" ? sp.region : null;
  const [t, lang] = await Promise.all([getT(), getLang()]);
  return (
    <LangProvider lang={lang}>
      <TabBar
        label={t("browse.events.viewLabel")}
        active={online ? "online" : "near"}
        tabs={[
          { key: "near", label: t("browse.events.nearYou"), href: region ? `/events?region=${encodeURIComponent(region)}` : "/events" },
          { key: "online", label: t("event.online"), href: region ? `/events?view=online&region=${encodeURIComponent(region)}` : "/events?view=online" },
        ]}
      />
      <Suspense fallback={null}>
        <MyEvents />
      </Suspense>
      {/* Players the member follows and where they compete next (round 797). */}
      <Suspense fallback={null}>
        <FollowedPlayers />
      </Suspense>
      {online ? (
        <Suspense fallback={<CardListSkeleton count={5} label={t("browse.events.loadingOnline")} className="p-4" />}>
          <OnlineEvents />
        </Suspense>
      ) : (
        // One placeholder for all three, revealed together (round 584): Majors and Hosted used to pop in
        // on their own above the region's list, pushing it down as each arrived. All three read kept,
        // shared lists now (rounds 563-564), so waiting for the slowest costs little.
        <Suspense fallback={<CardListSkeleton count={5} label={t("browse.events.loading")} className="p-4" />}>
          <Majors />
          <BigOnlineNearYou />
          <Hosted>
            <RegionEvents searchParams={searchParams} />
          </Hosted>
        </Suspense>
      )}
    </LangProvider>
  );
}

async function Majors() {
  const [majors, myGames] = await Promise.all([getMajors().catch(() => null), getUserId().then(getMyGames)]);
  after(refreshMajorsIfStale);
  // Also keeps the saved Texas events copy fresh (at most every 3 hours). Called here because this part
  // is already per-visit; in the Texas list it would stop that list from being pre-built.
  after(refreshEventsIfStale);
  if (!majors) return null;
  return <MajorsRow majors={majorsFor([...majors.live, ...majors.upcoming], myGames)} />;
}

export default function EventsPage(props: PageProps<"/events">) {
  return (
    <section>
      {/* The title and one "More" menu (round 1312): the side doors were a line and a row of chips under it. */}
      <div className="px-4 pt-4 pb-2">
        <PageHeader
          title={<T k="nav.events" />}
          action={
            <PageMore>
              {/* For someone who has never entered one (the menu skin, round 910). */}
              <Link href="/new#first-local"><T k="browse.events.firstTime" /></Link>
              <Link href="/brackets"><T k="browse.events.openAnyBracket" /></Link>
              <Link href="/seeding"><T k="browse.seed.title" /></Link>
              <Link href="/my-sets"><T k="browse.events.mySets" /></Link>
              <Link href="/leagues"><T k="league.title" /></Link>
              <Link href="/seasons"><T k="season.navLink" /></Link>
              <Link href="/history"><T k="history.navLink" /></Link>
              <Link href="/scenes"><T k="browse.events.scenesRulesets" /></Link>
              <Link href="/events/discord"><T k="browse.dl.menu" /></Link>
              <Link href="/strike"><T k="browse.events.strikeStages" /></Link>
            </PageMore>
          }
        />
      </div>
      <Suspense fallback={<CardListSkeleton count={5} label="Loading events…" className="p-4" />}>
        <EventsTabs searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
