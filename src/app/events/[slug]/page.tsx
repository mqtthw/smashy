import type { Metadata } from "next";
import { SeasonsCounting } from "@/components/seasons/SeasonParts";
import Image from "next/image";
import Link from "next/link";
import Hint from "@/components/ui/Hint";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import EventRulesets from "@/components/scenes/EventRulesets";
import { upcomingText, upcomingTitle } from "@/lib/eventTitles";
import FirstTime from "@/components/events/FirstTime";
import NearbyEvents from "@/components/events/NearbyEvents";
import LiveStream from "@/components/majors/LiveStream";
import WhoToWatch from "@/components/majors/WhoToWatch";
import { LiveDot } from "@/components/majors/MajorParts";
import { getMajor, type Major } from "@/lib/majors";
import { getMajorEvents, type MajorEvent } from "@/lib/majorEvents";
import { majorDates } from "@/lib/majorText";
import PlaceMark from "@/components/ui/PlaceMark";
import CharacterStocks from "@/components/history/CharacterStocks";
import { bracketLabel } from "@/lib/bracketLabel";
import { bracketPath } from "@/lib/brackets/types";
import { isTimeZone } from "@/lib/timeZone";
import { seriesIdFor, seriesNameFor } from "@/lib/weeklies";
import { currentBracket, formatEventDate, formatEventTime, isRunning, otherYear, unixNow, yearIn } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { getTournament, getTournamentResults, getTournamentWinners, type EventWinners } from "@/lib/startgg";
import { CardListSkeleton, PageSkeleton } from "@/components/ui/Skeleton";
import EventHeader from "@/components/events/EventHeader";
import GoingButton from "@/components/events/GoingButton";
import EmailReminders from "@/components/email/EmailReminders";
import JoinReason from "@/components/ui/JoinReason";
import ShareButton from "@/components/ui/ShareButton";
import { bareTime, bracketName, byStart, weekdayLabel, zoneLabel } from "@/components/events/EventTimes";
import { getGoing } from "@/lib/rsvps";
import { getAttachedRulesets } from "@/lib/scenes";
import { getUserId } from "@/lib/supabase/server";
import { eventJsonLd } from "@/lib/eventSchema";
import { SITE_IMAGE, siteUrl, resultsTitle } from "@/lib/siteMeta";
import Icon from "@/components/ui/Icon";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { MessageKey, Values } from "@/lib/i18n/core";
import NewTab from "@/components/ui/NewTab";
import AllEventsLink from "@/components/events/AllEventsLink";
import { liquipediaSearch } from "@/lib/liquipedia";
import FullStandings, { visibleStandings } from "@/components/history/FullStandings";
import { getMajorStandings, type StandingRow } from "@/lib/majorStandings";

type Tr = (key: MessageKey, values?: Values) => string;

/**
 * A major's page from Smashy's own saved results, for when start.gg can't be reached (round 868): its name,
 * dates and place, then each in-person bracket's top 8, biggest first. A short line says the live details
 * (brackets, sets, streams) come back once start.gg answers.
 */
/** One bracket's top 8: place tiles, player links and the characters they played (when known). */
function Top8Card({ e, tr }: { e: MajorEvent; tr: Tr }) {
  return (
    <section className="card p-4" aria-label={e.name}>
      <h2 className="title-plain flex flex-wrap items-center gap-2 font-bold">
        <GameBadge game={e.game} />
        {bracketLabel(e.name, e.game)}
        {e.entrants ? <span className="text-meta font-normal text-muted">{tr("browse.entrants", { n: e.entrants })}</span> : null}
      </h2>
      <ol className="mt-2 flex flex-col divide-y divide-line">
        {e.top8.map((r, i) => (
          <li key={`${r.place}-${i}`} className="flex items-center gap-3 py-1.5 text-sm">
            <PlaceMark place={r.place} size="sm" />
            {r.playerId ? <Link href={`/players/${r.playerId}`} className="font-semibold hover:underline">{r.name}</Link> : <span className="font-semibold">{r.name}</span>}
            {r.characters?.length ? <CharacterStocks game={e.game} names={r.characters} /> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A major's in-person brackets with a saved top 8, biggest first. */
const mainBrackets = (events: MajorEvent[]) => events.filter((e) => !e.online && !e.teams && e.top8.length).sort((a, b) => (b.entrants ?? 0) - (a.entrants ?? 0));

function SavedMajor({ major, events, slug, tr, lang }: { major: Major; events: MajorEvent[]; slug: string; tr: Tr; lang: string }) {
  const brackets = mainBrackets(events);
  return (
    <div className="flex flex-col gap-4 p-4">
      <EventHeader
        logo={major.imageUrl}
        title={major.name}
        facts={[
          { icon: "calendar", main: `${majorDates(major, lang)} ${yearIn(Date.parse(major.startAt) / 1000, isTimeZone(major.timezone ?? "") ? major.timezone : "UTC")}` },
          !!major.city && { icon: "pin", main: major.city },
          !!major.entrants && { icon: "users", main: tr("browse.entrants", { n: major.entrants }) },
        ]}
      />
      {brackets.map((e) => <Top8Card key={e.eventId} e={e} tr={tr} />)}
      <p className="text-meta text-muted">
        {tr("browse.event.savedOnly")}{" "}
        <Link href={`/events/${encodeURIComponent(slug)}`} className="link">{tr("browse.tryAgain")}</Link>
      </p>
    </div>
  );
}

// Link previews (Discord, X, iMessage) use this title and description.
export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const t = await getTournament(slug).catch(() => undefined);
  // start.gg couldn't be reached (round 1523): the site's usual title, not "Event not found", which a search
  // engine reads as a page that's gone.
  if (t === undefined) return {};
  if (!t) return { title: "Event not found" };

  const games = [...new Set(t.events.map((e) => GAMES[e.game].short))].join(", "); // each game once (a major has many brackets per game)
  // Finished: say who won the biggest event instead ("🏆 Cody Schwab won Melee Singles · 2nd aMSa").
  await connection(); // "finished" depends on the current time
  // A tournament from another year says which year (old majors open from Smash history).
  const date = formatEventDate(t.startAt, t.timezone, undefined, { year: otherYear(t.startAt) });
  // Before it, everything someone asks about it (round 1698): the time, the place, how many are in, whether sign-ups are open.
  let description = upcomingText({ date, time: formatEventTime(t.startAt, t.timezone), venue: t.venueName, address: t.venueAddress, city: t.city, games, signedUp: t.numAttendees, open: t.isRegistrationOpen });
  // A finished tournament's title says what the page has (round 802): people search "<name> results"
  // and "<name> top 8", and the name alone was the whole title. The link preview keeps the plain name.
  // Before it, the game and the city (round 1640): people search "smash ultimate tournament san francisco".
  let title = upcomingTitle({ name: t.name, city: t.city, online: !t.city && !t.venueAddress, games: t.events.map((e) => e.game) });
  // A major is searched by name: what its page has instead of the game and the city (round 1699).
  if (!isOver(t.startAt, t.endAt) && (await getMajor(slug).catch(() => null))) title = `${t.name}: who to watch, brackets and pick'em`;
  if (isOver(t.startAt, t.endAt)) {
    title = resultsTitle(t.name, yearIn(t.startAt, t.timezone));
    const winners = await getTournamentWinners(t.slug).catch(() => ({}) as Record<string, EventWinners>);
    const top = [...t.events].sort((a, b) => (b.numEntrants ?? 0) - (a.numEntrants ?? 0)).find((e) => winners[e.id]);
    if (top) {
      const w = winners[top.id];
      description = `🏆 ${w.first} won ${bracketName(top.name, top.game)}${w.second ? ` · 2nd ${w.second}` : ""} · ${date}`;
    }
  }
  return {
    title,
    description,
    openGraph: { title: t.name, description, images: t.bannerUrl ?? t.imageUrl ?? [SITE_IMAGE] },
  };
}

/** Up to this many sign-ups an event reads as a local, and its page explains a first one. */
const LOCAL_UP_TO = 120;

/** True once the tournament has finished. */
function isOver(startAt: number, endAt: number | null) {
  return (endAt ?? startAt + 86400) < Date.now() / 1000;
}

/** "🏆 Fred won · 2nd Leo" under a finished event (start.gg's final standings), with its Top 8 picture to post. */
function EventWinner({ winners, t, picture }: { winners: EventWinners; t: Tr; picture: string }) {
  return (
    <p className="text-sm text-muted">
      <Icon name="trophy" /> <span className="font-semibold text-foreground">{winners.first}</span> {t("browse.winner.won")}{winners.second && ` · ${t("browse.winner.second", { name: winners.second })}`}
      {" · "}
      <a href={picture} target="_blank" rel="noopener" className="link whitespace-nowrap"><Icon name="image" /> {t("event.graphic.link")}<NewTab /></a>
    </p>
  );
}

async function TournamentDetails({ params }: Pick<PageProps<"/events/[slug]">, "params">) {
  const { slug } = await params;
  // undefined = start.gg couldn't be reached (null = no such event).
  const [t, major, tr, lang] = await Promise.all([getTournament(slug).catch(() => undefined), getMajor(slug).catch(() => null), getT(), getLang()]);
  if (t === undefined) {
    // A major in Smash history still shows what Smashy saved (round 868): clicking CEO from the History
    // page and getting only "couldn't reach start.gg" was a dead end.
    if (major) {
      const saved = await getMajorEvents([slug]).then((m) => m.get(slug) ?? []).catch((): MajorEvent[] => []);
      if (saved.length) return <SavedMajor major={major} events={saved} slug={slug} tr={tr} lang={lang} />;
    }
    return (
      <div className="m-4 card p-5">
        <p className="font-semibold">{tr("browse.event.couldntReach")}</p>
        <p className="mt-1 text-sm text-muted">{tr("browse.event.detailsFrom")}</p>
        <Link href={`/events/${encodeURIComponent(slug)}`} className="mt-3 inline-block btn btn-sm btn-outline">{tr("browse.tryAgain")}</Link>
      </div>
    );
  }
  if (!t) notFound();
  await connection(); // "live now" depends on the current time, so render per visit
  const live = isRunning(t); // from the first bracket's start, not start.gg's tournament start
  // The attached rulesets load from here, alongside who's going (round 708): the section used to start its
  // own lookup only once the page above it was ready, a third database wait in a row.
  const seriesId = seriesIdFor(t.name, t.city);
  const rulesets = getAttachedRulesets({ tournamentSlug: t.slug, seriesId: seriesId ?? undefined });
  rulesets.catch(() => {}); // EventRulesets reports a failure; this only stops an unhandled rejection
  const userId = await getUserId();
  const over = isOver(t.startAt, t.endAt);
  // Once it has started, the main thing to do is follow the bracket: the
  // biggest event's bracket on Smashy becomes the main button, and start.gg the secondary one.
  // Live: the bracket running now (this week's, for a season series); over: the biggest one's results.
  const bySize = [...t.events].sort((a, b) => (b.numEntrants ?? 0) - (a.numEntrants ?? 0));
  const biggest = bySize[0] ?? null;
  // start.gg says which events are being played right now (round 453): a weekend major's Singles is
  // still on Sunday though it started Saturday, so it wins over a smaller event that started today.
  const biggestActive = bySize.find((e) => e.state === "ACTIVE") ?? null;
  const followEvent = live ? (biggestActive ?? currentBracket(t) ?? biggest) : over ? biggest : null;
  // Finished tournaments name each event's winner (one start.gg request for all events; none if it fails).
  // Majors in Smash history also get each bracket's saved standings (top 64, step H3), folded under its winner.
  // Who's going loads alongside the results (round 669; it used to finish first), and only before the
  // event is over: the "Going" button isn't shown after that (round 670).
  const [going, results, standings, savedTop8] = await Promise.all([
    over ? null : getGoing("tournament", t.slug, userId),
    over ? getTournamentResults(t.slug).catch(() => null) : null,
    major && over ? getMajorStandings(t.slug).then(visibleStandings).catch(() => new Map<string, StandingRow[]>()) : new Map<string, StandingRow[]>(),
    // Round 880: a finished major's top 8s go right under its name; the page is titled "results and top 8"
    // and that's what a shared link is opened for.
    major && over ? getMajorEvents([t.slug]).then((m) => mainBrackets(m.get(t.slug) ?? []).slice(0, 2)).catch((): MajorEvent[] => []) : ([] as MajorEvent[]),
  ]);
  const winners: Record<string, EventWinners> = results?.winners ?? {};
  // Over, but start.gg hasn't marked it finished: scores not reported yet (some organizers enter them later).
  const pending = new Set(results?.pending ?? []);
  const resultsPending = over && !!followEvent && pending.has(followEvent.id);
  // Season series hold a bracket every week (some list 70+): show what's on and coming up, and fold
  // the finished weeks away. A bracket counts as done 12 hours after it starts (start.gg has no end time per bracket).
  const nowSec = unixNow();
  // start.gg's own state when it gives one (COMPLETED = done, ACTIVE = still on); otherwise the guess.
  const done = (e: { startAt: number | null; state?: string | null }) =>
    !over && (e.state === "COMPLETED" || (e.state !== "ACTIVE" && e.state !== "CREATED" && e.startAt !== null && e.startAt + 12 * 3600 <= nowSec));
  const ordered = byStart(t.events);
  const foldPast = !over && ordered.length > 8 && ordered.some((e) => !done(e));
  const shownEvents = foldPast ? ordered.filter((e) => !done(e)) : ordered;
  const earlierEvents = foldPast ? ordered.filter(done).reverse() : [];
  const multiDay = new Set(t.events.filter((e) => e.startAt).map((e) => formatEventDate(e.startAt!, t.timezone, lang))).size > 1;

  const severalDays = !!t.endAt && formatEventDate(t.endAt, t.timezone, lang) !== formatEventDate(t.startAt, t.timezone, lang);
  const firstDay = formatEventDate(t.startAt, t.timezone, lang, { year: !severalDays && otherYear(t.startAt, nowSec) });
  const startTime = formatEventTime(t.startAt, t.timezone, lang);

  const mapsUrl = t.venueAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.venueAddress)}`
    : null;

  /** One bracket: its time, its name over its game and sign-ups (round 839), and the way in; a winner and standings under it. */
  const slot = (e: (typeof t.events)[number], rows?: StandingRow[]) => (
    <li key={e.id}>
      <span className="text-sm font-bold tabular-nums">
        {e.startAt ? bareTime(e.startAt, t.timezone, lang) : tr("browse.tba")}
        {e.startAt && multiDay && <span className="block text-meta font-normal text-muted">{weekdayLabel(e.startAt, t.timezone, lang)}</span>}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 font-semibold leading-tight">{bracketName(e.name, e.game)}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-meta text-muted">
          <GameBadge game={e.game} />
          {e.online ? `${tr("event.online")} · ` : ""}{e.numEntrants ? (over || done(e) || e.state === "ACTIVE" ? tr("browse.entrants", { n: e.numEntrants }) : tr("browse.event.signedUp", { n: e.numEntrants })) : tr("browse.event.noSignups")}
        </span>
      </span>
      <Link href={bracketPath("startgg", e.id)} className="btn btn-sm btn-outline">{(over || done(e)) && !pending.has(e.id) ? tr("browse.results") : tr("browse.bracket")}</Link>
      {winners[e.id] && !savedTop8.length && <EventWinner winners={winners[e.id]} t={tr} picture={`/brackets/startgg/${encodeURIComponent(e.id)}/top8.png${lang === "en" ? "" : `?lang=${lang}`}`} />}
      {over && pending.has(e.id) && <p className="text-meta text-muted">{tr("browse.event.pending")}</p>}
      <FullStandings rows={rows} entrants={e.numEntrants ?? null} t={tr} />
    </li>
  );

  return (
    <LangProvider lang={lang}>
    <article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: eventJsonLd({
            name: t.name,
            url: new URL(`/events/${t.slug}`, siteUrl()).toString(),
            startIso: new Date(t.startAt * 1000).toISOString(),
            endIso: t.endAt ? new Date(t.endAt * 1000).toISOString() : null,
            online: !t.venueAddress && !t.city,
            venueName: t.venueName,
            address: t.venueAddress ?? t.city,
            image: t.bannerUrl ?? t.imageUrl ?? new URL(SITE_IMAGE.url, siteUrl()).toString(),
            description: over ? null : upcomingText({ date: formatEventDate(t.startAt, t.timezone, undefined, { year: otherYear(t.startAt) }), time: formatEventTime(t.startAt, t.timezone), venue: t.venueName, address: t.venueAddress, city: t.city, games: [...new Set(t.events.map((e) => GAMES[e.game].name))].join(", "), signedUp: t.numAttendees, open: t.isRegistrationOpen }),
          }),
        }}
      />
      <div className="flex flex-col gap-5 p-4">
        <EventHeader
          banner={t.bannerUrl && <Image src={t.bannerUrl} alt="" fill loading="eager" className="object-cover" sizes="(min-width: 768px) 672px, 100vw" />}
          logo={t.imageUrl}
          badges={(major || live) && (
            <>
              {live && <LiveDot />}
              {major && <span className="badge border border-line">{tr("browse.event.major")}</span>}
            </>
          )}
          title={t.name}
          facts={[
            // A weekend's last day too (round 895): "Thu, Aug 6" alone for a Thursday-to-Sunday major. The year, when it
            // isn't this one, only once, at the end. The start time says its day when there are several (round 898).
            { icon: "calendar", main: severalDays ? `${firstDay} – ${formatEventDate(t.endAt!, t.timezone, lang, { year: otherYear(t.endAt!, nowSec) })}` : firstDay, sub: severalDays ? `${firstDay.split(",")[0]} · ${startTime}` : startTime },
            // Where, beside when (round 1314). The address opens the map.
            {
              icon: t.city || t.venueName || !t.events.every((e) => e.online) ? "pin" : "globe",
              main: <><span className="sr-only">{tr("browse.event.where")}: </span>{t.venueName ?? t.city ?? (t.events.every((e) => e.online) ? tr("event.online") : tr("browse.locationTba"))}</>,
              sub: t.venueAddress && mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                  {t.venueAddress}
                  <NewTab />
                </a>
              ),
            },
            !!t.numAttendees && {
              icon: "users",
              main: tr(over ? "browse.entrants" : "browse.event.signedUp", { n: t.numAttendees }),
              sub: <span className="mt-0.5 flex flex-wrap gap-1">{[...new Set(t.events.map((e) => e.game))].map((g) => <GameBadge key={g} game={g} />)}</span>,
            },
          ]}
        />

        {savedTop8.length > 0 ? (
          savedTop8.map((e) => <Top8Card key={e.eventId} e={e} tr={tr} />)
        ) : over && Object.keys(winners).length > 0 ? (
          <section className="card p-4" aria-label={tr("browse.results")}>
            <ul className="flex flex-col gap-1 text-sm">
              {bySize.filter((e) => winners[e.id]).slice(0, 4).map((e) => (
                <li key={e.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-muted">{bracketName(e.name, e.game)}</span>
                  <span><Icon name="trophy" className="text-[var(--gold)]" /> <span className="font-semibold">{winners[e.id].first}</span>{winners[e.id].second && <span className="text-muted"> · {tr("browse.winner.second", { name: winners[e.id].second! })}</span>}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {t.streams.length > 0 && (
          <div id="watch" className="scroll-mt-4">
            <LiveStream streams={t.streams} live={live} over={over} eventName={t.name} eventPath={`/events/${t.slug}`} />
          </div>
        )}

        <div className="ev-actions">
          {followEvent && (
            <Link href={bracketPath("startgg", followEvent.id)} className="btn btn-lg btn-primary btn-hero h-auto min-h-12 flex-col gap-0 whitespace-normal py-2 text-center leading-tight">
              {live ? tr("browse.event.followLive") : resultsPending ? tr("event.seeBracket") : tr("browse.event.seeResults")}
              {t.events.length > 1 && <span className="text-sm font-normal normal-case opacity-80">{bracketName(followEvent.name, followEvent.game)}</span>}
            </Link>
          )}
          <a href={t.registerUrl} target="_blank" rel="noopener noreferrer" className={`btn ${followEvent ? "btn-md btn-outline" : "btn-lg btn-primary btn-hero"}`}>
            {t.isRegistrationOpen ? tr("browse.event.signUpStartgg") : tr("browse.event.viewStartgg")}
            <NewTab />
          </a>
          {/* Majors that are over: their Liquipedia page (Smash history; links only). */}
          {major && over && (
            <a href={liquipediaSearch(t.name)} target="_blank" rel="noopener noreferrer" className="btn btn-md btn-outline">
              {tr("history.liquipedia")} <Icon name="external" /><NewTab />
            </a>
          )}
          <ShareButton path={`/events/${t.slug}`} title={t.name} label={tr("browse.event.share")} showLabel className="btn btn-md btn-ghost" />
        </div>
        {going && (
          <GoingButton kind="tournament" eventRef={t.slug} {...going} signedIn={!!userId} calendarHref={`/events/${t.slug}/calendar.ics`} />
        )}
        {/* The page has answered when and where by now: one reason to join (round 1698; it was at the very bottom). */}
        {!userId && <JoinReason why={tr(over ? "browse.event.joinPlayed" : "browse.event.joinPitch")} next={`/events/${t.slug}`} t={tr} />}
        {/* Just after saying so: an email before it, for anyone who wants one (round 1697). */}
        {userId && going?.mine && (
          <Suspense fallback={null}>
            <EmailReminders userId={userId} button />
          </Suspense>
        )}

        {/* A major coming up or on now (round 1699): who to watch, with each bracket, its pick'em and a picture to share. */}
        {major && !over && (
          <Suspense fallback={<CardListSkeleton count={2} />}>
            <WhoToWatch slug={t.slug} lang={lang} t={tr} />
          </Suspense>
        )}

        <Suspense fallback={null}>
          <SeasonsCounting source="startgg" refs={t.events.map((e) => String(e.id))} />
        </Suspense>

        <section className="card p-4">
          {/* The zone beside the heading, its sentence behind the "?" (round 1314). */}
          <h2 className="mb-2 flex items-center gap-2 font-bold">
            {tr("nav.events")}
            <span className="text-meta font-normal text-muted">{zoneLabel(t.startAt, t.timezone)}</span>
            <Hint>{tr("browse.event.timesLocal", { zone: zoneLabel(t.startAt, t.timezone) })}</Hint>
          </h2>
          <ul className="ev-slots">{shownEvents.map((e) => slot(e, standings.get(String(e.id))))}</ul>
          {earlierEvents.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-brand">{tr("browse.event.earlier", { n: earlierEvents.length })}</summary>
              <ul className="ev-slots">{earlierEvents.map((e) => slot(e))}</ul>
            </details>
          )}
        </section>

        {/* Someone asking about a small local may never have been to one. */}
        {!over && !major && !t.events.every((e) => e.online) && (t.numAttendees ?? 0) < LOCAL_UP_TO && <FirstTime t={tr} />}

        <EventRulesets
          games={[...new Set(t.events.map((e) => e.game))]}
          tournamentSlug={t.slug}
          seriesId={seriesId}
          seriesName={seriesNameFor(t.name)}
          attached={rulesets}
        />

        {t.region && (
          <Suspense fallback={null}>
            <NearbyEvents region={t.region} city={t.city} slug={t.slug} lang={lang} t={tr} />
          </Suspense>
        )}
      </div>
    </article>
    </LangProvider>
  );
}

export default function TournamentPage(props: PageProps<"/events/[slug]">) {
  return (
    <div>
      <AllEventsLink />
      <Suspense fallback={<div className="p-4"><PageSkeleton label="Loading event…" /></div>}>
        <TournamentDetails params={props.params} />
      </Suspense>
    </div>
  );
}
