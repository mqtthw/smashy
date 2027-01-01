import type { Metadata } from "next";
import { localeFor } from "@/lib/i18n/core";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import EventRulesets from "@/components/scenes/EventRulesets";
import { findWeekly } from "@/lib/events";
import { weeklyTitle } from "@/lib/eventTitles";
import FirstTime from "@/components/events/FirstTime";
import NearbyEvents from "@/components/events/NearbyEvents";
import { formatEventDate, formatEventTime } from "@/lib/format";
import { getTournamentWinners, type EventWinners } from "@/lib/startgg";
import { PageSkeleton } from "@/components/ui/Skeleton";
import EventHeader from "@/components/events/EventHeader";
import EmailReminders from "@/components/email/EmailReminders";
import GoingButton from "@/components/events/GoingButton";
import EventTimes, { zoneLabel } from "@/components/events/EventTimes";
import { getGoing, weeklyRef } from "@/lib/rsvps";
import { getUserId } from "@/lib/supabase/server";
import Icon from "@/components/ui/Icon";
import JoinReason from "@/components/ui/JoinReason";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import type { Lang, MessageKey, Values } from "@/lib/i18n/core";
import { pageMeta } from "@/lib/siteMeta";
import NewTab from "@/components/ui/NewTab";
import AllEventsLink from "@/components/events/AllEventsLink";
import { onHoliday } from "@/lib/weeklies";

type Tr = (key: MessageKey, values?: Values) => string;

/** "every Monday at 7:00 PM CST" or "every other Thursday at 6:30 PM CST" (in the visitor's language). */
function scheduleText(unix: number, tz: string, intervalDays: 7 | 14, t: Tr, lang: Lang) {
  const day = new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", timeZone: tz }).format(new Date(unix * 1000));
  return t(intervalDays === 14 ? "browse.weekly.everyOther" : "browse.weekly.every", { day, time: formatEventTime(unix, tz, lang) });
}

export async function generateMetadata({ params }: PageProps<"/events/weekly/[id]">): Promise<Metadata> {
  const { id } = await params;
  const found = await findWeekly(id).catch(() => null);
  const w = found?.weekly;
  // Not predicted: usually because this week's sign-up page is posted, and the page below goes there.
  if (!w) return { title: found?.posted ? "Smash weekly" : "Weekly not found" };

  const day = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: w.timezone }).format(new Date(w.startAt * 1000));
  const usual = Math.max(0, ...w.games.map((g) => g.typicalEntrants));
  const description = [
    `Usually every ${w.intervalDays === 14 ? "other " : ""}${day} at ${formatEventTime(w.startAt, w.timezone)}${w.venueAddress ? `, ${w.venueAddress}` : `, ${w.city}`}`,
    usual > 0 && `about ${usual} players`,
    `next expected ${formatEventDate(w.startAt, w.timezone)}${onHoliday(w.startAt, w.timezone) ? " (a holiday: check with the organizer first)" : ""}`,
  ].filter(Boolean).join(" · ");
  return pageMeta(weeklyTitle(w), description);
}

/** Who won each event last time ("🏆 Melee Singles: Fox · 2nd Marth"), from start.gg's final standings. */
async function LastWinners({ slug, t }: { slug: string; t: Tr }) {
  const winners = Object.values(await getTournamentWinners(slug).catch(() => ({}) as Record<string, EventWinners>));
  if (!winners.length) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1 text-sm">
      {winners.slice(0, 6).map((w, i) => (
        <li key={`${i}-${w.eventName}`}>
          <Icon name="trophy" /> <span className="text-muted">{w.eventName}:</span> <span className="font-semibold">{w.first}</span>
          {w.second && <span className="text-muted"> · {t("browse.winner.second", { name: w.second })}</span>}
        </li>
      ))}
    </ul>
  );
}

async function WeeklyDetails({ params }: Pick<PageProps<"/events/weekly/[id]">, "params">) {
  const { id } = await params;
  const found = await findWeekly(id); // a failed read shows the error page, not "not found"
  if (!found.weekly) {
    if (found.posted) redirect(`/events/${found.posted}`);
    notFound();
  }
  const { weekly: w, region } = found;
  const [userId, t, lang] = await Promise.all([getUserId(), getT(), getLang()]);
  const ref = weeklyRef(w.id, w.startAt);
  const going = await getGoing("weekly", ref, userId);

  const usual = Math.max(0, ...w.games.map((g) => g.typicalEntrants));
  const mapsUrl = w.venueAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(w.venueAddress)}`
    : null;

  return (
    <LangProvider lang={lang}>
    <article className="flex flex-col gap-5 p-4">
      <EventHeader
        logo={w.imageUrl}
        badges={<span className="badge border border-line font-normal">{t("browse.expected")}</span>}
        title={w.name}
        facts={[
          { icon: "calendar", main: formatEventDate(w.startAt, w.timezone, lang), sub: formatEventTime(w.startAt, w.timezone, lang) },
          {
            icon: "pin",
            main: <><span className="sr-only">{t("browse.event.where")}: </span>{w.venueName ?? w.city}</>,
            sub: (
              <>
                {w.venueAddress && <span className="block">{w.venueAddress}</span>}
                {mapsUrl && (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                    {t("browse.openMaps")}
                    <NewTab />
                  </a>
                )}
                <span className="block">{t("browse.weekly.basedOnLast")}</span>
              </>
            ),
          },
          usual > 0 && { icon: "users", main: t("browse.weekly.about", { n: usual }), sub: <span className="mt-0.5 flex flex-wrap gap-1">{w.games.map((g) => <GameBadge key={g.game} game={g.game} />)}</span> },
        ]}
      />

      {onHoliday(w.startAt, w.timezone) && (
        <section className="card ev-note p-4 text-sm">
          <p className="font-semibold">{t("browse.weekly.holiday")}</p>
          <p className="mt-1 text-muted">{t("browse.weekly.holidayBody")}</p>
        </section>
      )}

      {/* The answer first (round 1698): when it runs, then where that comes from. */}
      <section className="card p-4">
        <p className="font-semibold">{t("browse.weekly.runs", { series: w.seriesName, schedule: scheduleText(w.startAt, w.timezone, w.intervalDays, t, lang) })}</p>
        <p className="mt-1 text-sm text-muted">{t("browse.weekly.runsNote", { n: w.editionsSeen })}</p>
      </section>

      <GoingButton kind="weekly" eventRef={ref} {...going} signedIn={!!userId} calendarHref={`/events/weekly/${w.id}/calendar.ics`} />
      {userId && going.mine && (
        <Suspense fallback={null}>
          <EmailReminders userId={userId} button />
        </Suspense>
      )}

      {!userId && <JoinReason why={t("browse.event.joinPitch")} next={`/events/weekly/${w.id}`} t={t} />}

      {w.events?.some((e) => e.startAt) && (
        <section className="card p-4">
          <h2 className="font-bold">{t("browse.weekly.usualTimes")}</h2>
          <p className="mb-2 text-meta text-muted">{t("browse.weekly.fromLast", { name: w.lastEdition.name, zone: zoneLabel(w.startAt, w.timezone) })}</p>
          <EventTimes events={w.events} timezone={w.timezone} max={8} t={t} lang={lang} />
        </section>
      )}

      {/* One game's size is already at the top. */}
      {(w.games.length > 1 || usual === 0) && (
      <section className="card p-4">
        <h2 className="mb-2 font-bold">{t("browse.weekly.usually")}</h2>
        <ul className="flex flex-col gap-2">
          {w.games.map((g) => (
            <li key={g.game} className="flex items-center justify-between gap-3">
              <GameBadge game={g.game} />
              <span className="text-sm text-muted">
                {g.typicalEntrants ? t("browse.weekly.about", { n: g.typicalEntrants }) : t("browse.weekly.small")}
              </span>
            </li>
          ))}
        </ul>
      </section>
      )}

      <FirstTime t={t} />

      <EventRulesets games={w.games.map((g) => g.game)} seriesId={w.id} seriesName={w.seriesName} />

      <section className="card p-4">
        <h2 className="mb-1 font-bold">{t("browse.weekly.lastTime")}</h2>
        <Link href={`/events/${w.lastEdition.slug}`} className="text-brand">
          {w.lastEdition.name}
        </Link>
        <p className="text-sm text-muted">
          {formatEventDate(w.lastEdition.startAt, w.timezone, lang)}
          {w.lastEdition.entrants ? ` · ${t("browse.players", { n: w.lastEdition.entrants })}` : ""}
        </p>
        <Suspense fallback={null}>
          <LastWinners slug={w.lastEdition.slug} t={t} />
        </Suspense>
      </section>

      {/* Someone from a search lands here and nowhere else (round 1640): what else is on nearby. */}
      {region && (
        <Suspense fallback={null}>
          <NearbyEvents region={region} city={w.city} slug={w.lastEdition.slug} lang={lang} t={t} />
        </Suspense>
      )}
    </article>
    </LangProvider>
  );
}

export default function ExpectedWeeklyPage(props: PageProps<"/events/weekly/[id]">) {
  return (
    <div>
      <AllEventsLink />
      <Suspense fallback={<div className="p-4"><PageSkeleton label="Loading weekly…" /></div>}>
        <WeeklyDetails params={props.params} />
      </Suspense>
    </div>
  );
}
