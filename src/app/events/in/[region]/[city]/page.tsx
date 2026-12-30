// One city's Smash scene (round 1684): its regular locals, what's coming up and who else is close by. Made for someone
// who typed "smash locals in Houston" into a search engine; everything on it comes from the region's saved list.
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import AllEventsLink from "@/components/events/AllEventsLink";
import Icon from "@/components/ui/Icon";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { CITY_MIN, cityPath, cityPlace, cityText } from "@/lib/cityEvents";
import { distanceLabel } from "@/lib/distance";
import { getCityPage, refreshRegionIfStale } from "@/lib/events";
import { dateBadgeParts, formatEventDate, formatEventTime } from "@/lib/format";
import { isCrawler } from "@/lib/guestPages";
import { localeFor } from "@/lib/i18n/core";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { isRegion, regionName } from "@/lib/regions";
import { signInPath } from "@/lib/returnTo";
import { pageMeta } from "@/lib/siteMeta";
import { getUserId } from "@/lib/supabase/server";

type Props = PageProps<"/events/in/[region]/[city]">;

/** A crawler's visit asks for a new list only when the saved one is this old (the database's data allowance); a person's as on Events (3 hours). */
const CRAWLER_REFRESH_MINUTES = 7 * 24 * 60;

async function address(params: Props["params"]) {
  const { region, city } = await params;
  let slug = city;
  try {
    slug = decodeURIComponent(city);
  } catch {
    // not an address we made: looked up as it is, and not found
  }
  return { region: region.toUpperCase(), slug: slug.normalize("NFC") };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { region, slug } = await address(params);
  const page = isRegion(region) ? await getCityPage(region, slug).catch(() => null) : null;
  if (!page) return { title: "City not found", robots: { index: false } };
  const { title, description } = cityText(page, region);
  return pageMeta(title, description, {
    alternates: { canonical: cityPath(region, slug) },
    // A city with a tournament or two: fine to open, too little to be worth a search result.
    ...(page.city.total < CITY_MIN ? { robots: { index: false, follow: true } } : {}),
  });
}

async function CityDetails({ params }: Pick<Props, "params">) {
  const { region, slug } = await address(params);
  if (!isRegion(region)) notFound();
  const page = await getCityPage(region, slug); // a failed read shows the error page, not "not found"
  if (!page) notFound();
  const [userId, t, lang, h] = await Promise.all([getUserId(), getT(), getLang(), headers()]);
  const crawler = isCrawler(h.get("user-agent"));
  after(() => (crawler ? refreshRegionIfStale(region, CRAWLER_REFRESH_MINUTES) : refreshRegionIfStale(region)));
  const { city, weeklies, coming, results, nearby } = page;
  const day = (unix: number, tz: string) => new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", timeZone: tz }).format(new Date(unix * 1000));

  return (
    <LangProvider lang={lang}>
      <article className="flex flex-col gap-5 p-4">
        <header>
          <h1 className="text-2xl font-bold">{t("browse.city.title", { city: city.name })}</h1>
          {cityPlace(city.name, region) !== city.name && <p className="text-muted">{cityPlace(city.name, region)}</p>}
        </header>

        {weeklies.length > 0 && (
          <section className="card overflow-hidden" aria-labelledby="regular">
            <h2 id="regular" className="px-4 pt-4 pb-1 font-bold">{t("browse.city.regular")}</h2>
            <ul className="divide-y divide-line">
              {weeklies.map((w) => (
                <li key={w.id}>
                  <Link href={w.href} className="flex flex-col gap-1 px-4 py-3 hover:bg-surface">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold wrap-anywhere">{w.name}</span>
                      {w.games.map((g) => <GameBadge key={g.game} game={g.game} />)}
                    </span>
                    <span className="text-sm first-letter:uppercase">{t(w.intervalDays === 14 ? "browse.weekly.everyOther" : "browse.weekly.every", { day: day(w.startAt, w.timezone), time: formatEventTime(w.startAt, w.timezone, lang) })}</span>
                    <span className="text-meta text-muted">{[w.venueName, w.players > 0 && t("browse.weekly.about", { n: w.players })].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card overflow-hidden" aria-labelledby="coming">
          <h2 id="coming" className="px-4 pt-4 pb-1 font-bold">{t("browse.city.coming")}</h2>
          {coming.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">{t("browse.city.none")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {coming.slice(0, 12).map((e) => {
                const d = dateBadgeParts(e.startAt, e.timezone, lang);
                return (
                  <li key={e.key}>
                    <Link href={e.href} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface">
                      <span className="date-bubble" aria-hidden="true">
                        <span className="text-[0.625rem] font-bold text-brand">{d.month}</span>
                        <span className="text-lg font-bold">{d.day}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">{formatEventDate(e.startAt, e.timezone, lang)} </span>
                        <span className="block truncate text-sm font-semibold">{e.name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1">
                          {e.games.slice(0, 3).map((g) => <GameBadge key={g.game} game={g.game} entrants={g.entrants} />)}
                          {e.expected && <span className="badge border border-line font-normal">{t(e.holiday ? "browse.expectedHoliday" : "browse.expected")}</span>}
                          {e.venueName && <span className="truncate text-meta text-muted">{e.venueName}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href={`/events?region=${encodeURIComponent(region)}`} className="block border-t border-line px-4 py-3 text-sm font-semibold text-brand hover:bg-surface">
            {t("browse.event.nearbyAll", { place: regionName(region) })}
          </Link>
          <Link href={`/events/discord?region=${encodeURIComponent(region)}&city=${encodeURIComponent(slug)}`} className="block border-t border-line px-4 py-3 text-sm font-semibold text-brand hover:bg-surface">
            {t("browse.dl.menu")}
          </Link>
          {!userId && (
            <div className="flex items-center gap-3 border-t border-line bg-surface px-4 py-3">
              <p className="min-w-0 flex-1 text-sm text-muted">{t("browse.event.joinPitch")}</p>
              <Link prefetch={false} href={signInPath(cityPath(region, slug))} className="btn btn-sm btn-primary shrink-0">{t("browse.event.join")}</Link>
            </div>
          )}
        </section>

        {/* The skill gap is what keeps people from a first local (round 1621). */}
        <section className="card p-4">
          <h2 className="mb-2 font-bold">{t("browse.weekly.first")}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm marker:text-muted">
            <li>{t("people.new.local.s2")}</li>
            <li>{t("browse.weekly.first.normal")}</li>
          </ul>
          <Link href="/new#first-local" className="mt-2 inline-block text-sm text-brand">{t("browse.weekly.first.more")}</Link>
        </section>

        {results.length > 0 && (
          <section className="card overflow-hidden" aria-labelledby="results">
            <h2 id="results" className="px-4 pt-4 pb-1 font-bold">{t("browse.city.results")}</h2>
            <ul className="divide-y divide-line">
              {results.map((r) => (
                <li key={r.slug}>
                  <Link href={`/events/${r.slug}`} className="flex items-baseline gap-3 px-4 py-2.5 text-sm hover:bg-surface">
                    <span className="w-20 shrink-0 text-meta tabular-nums text-muted">{formatEventDate(r.startAt, r.timezone, lang)}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                    {!!r.players && <span className="shrink-0 text-meta text-muted">{t("browse.recent.players", { n: r.players })}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {nearby.length > 0 && (
          <section aria-labelledby="near">
            <h2 id="near" className="mb-2 font-bold">{t("browse.city.near")}</h2>
            <ul className="flex flex-wrap gap-2">
              {nearby.map((c) => (
                <li key={c.slug}>
                  <Link href={cityPath(region, c.slug)} className="chip"><Icon name="pin" /> {c.name} <span className="text-muted">{distanceLabel(c.km, lang)}</span></Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </LangProvider>
  );
}

export default function CityEventsPage(props: Props) {
  return (
    <div>
      <AllEventsLink />
      <Suspense fallback={<div className="p-4"><PageSkeleton label="Loading events…" /></div>}>
        <CityDetails params={props.params} />
      </Suspense>
    </div>
  );
}
