"use client";

import Link from "next/link";
import Toolbar from "@/components/ui/Toolbar";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import GameBadge from "@/components/GameBadge";
import EventTimes, { zoneLabel } from "@/components/events/EventTimes";
import type { EventRow } from "@/lib/eventRows";
import { dayDate, dayKey, monthGrid, monthOf, shiftMonth, weekStartFor } from "@/lib/eventCalendar";
import { NEAR_CHOICES_KM, NEAR_KM, distanceLabel, isNear, kmBetween, type Point } from "@/lib/distance";
import { dateBadgeParts, formatEventDate } from "@/lib/format";
import { GAMES, GAME_KEYS, type GameKey } from "@/lib/games";
import { useStoredState } from "@/lib/useStoredState";
import { useLang, useT } from "@/lib/i18n/client";

const ALL = "all";

/** The city menu's "Near me" choice. */
const NEAR = "@near";

/** Wider than a phone: where the calendar starts open (the same width as Tailwind's `md`). */
const WIDE = "(min-width: 768px)";
function watchWide(callback: () => void) {
  const media = window.matchMedia(WIDE);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export default function EventsBrowser({
  rows,
  region = "US-TX",
  regionLabel = "Texas",
  picker,
}: {
  /** The region menu, shown at the left of the one row of controls (round 1312). */
  picker?: React.ReactNode;
  rows: EventRow[]; // built on the server (src/lib/eventRows.ts), "Live" worked out there
  region?: string;
  regionLabel?: string;
}) {
  const t = useT();
  const lang = useLang();
  // Remembered per browser, so guests keep their filters without an account.
  const [game, setGame] = useStoredState("smashy.events.game", ALL);
  const [city, setCity] = useStoredState(`smashy.events.city:${region}`, ALL);

  // Cities sorted by how many events they have.
  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) if (r.city) counts.set(r.city, (counts.get(r.city) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [rows]);

  // "Near me" (round 855, Matthew: easier than scrolling a long list of cities): the browser's location,
  // asked for only when it's picked, kept on this device, and tournaments within about 50 miles.
  const [hereRaw, setHereRaw] = useStoredState("smashy.events.here", "");
  const here: Point | null = (() => {
    const [lat, lng] = hereRaw.split(",").map(Number);
    return Number.isFinite(lat) && Number.isFinite(lng) && hereRaw ? { lat, lng } : null;
  })();
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  // How far "Near me" reaches (round 1062, like Lucky Stats' Local Finder): remembered on this device.
  const [radiusRaw, setRadius] = useStoredState("smashy.events.radius", String(NEAR_KM));
  const radius = (NEAR_CHOICES_KM as readonly number[]).includes(Number(radiusRaw)) ? Number(radiusRaw) : NEAR_KM;
  const canNear = rows.some((r) => typeof r.lat === "number");
  const pickCity = (value: string) => {
    if (value !== NEAR) { setLocating("idle"); return setCity(value); }
    if (!("geolocation" in navigator)) return setLocating("failed");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setHereRaw(`${pos.coords.latitude.toFixed(3)},${pos.coords.longitude.toFixed(3)}`);
        setCity(NEAR);
        setLocating("idle");
      },
      () => setLocating("failed"),
      { maximumAge: 30 * 60_000, timeout: 15_000 },
    );
  };

  const gameKeys = [ALL, ...GAME_KEYS.filter((g) => !GAMES[g].legacy || rows.some((r) => !r.expected && r.games.some((x) => x.game === g)))];
  // A remembered filter that no longer applies (a city with nothing this week, a game chip that isn't
  // shown) counts as "All", for both the menu and the list.
  const shownCity = cities.includes(city) || (city === NEAR && here && canNear) ? city : ALL;
  const shownGame = gameKeys.includes(game) ? game : ALL;
  const nearPoint: Point | null = shownCity === NEAR && here ? here : null;
  const matching = rows.filter(
    (r) => (shownGame === ALL || r.games.some((g) => g.game === shownGame)) && (shownCity === ALL || (nearPoint ? isNear(nearPoint, r.lat, r.lng, radius) : r.city === shownCity)),
  );
  // How far each one is, when "Near me" is on.
  const away = (r: EventRow) => (nearPoint && typeof r.lat === "number" && typeof r.lng === "number" ? kmBetween(nearPoint, { lat: r.lat, lng: r.lng }) : null);
  // The calendar (round 729; open by default and smaller since round 855, Matthew): open or closed is remembered; the picked day isn't (it's for one look-up,
  // like "I'm in Texas that weekend, what's on?"). Days are each venue's own date.
  // Round 1313 (Matthew: "closed on phones"): until someone switches it themselves it starts open on bigger
  // screens and closed on phones, where it filled the first screen above the list. Before the browser has
  // said how wide it is, the page's styles decide (CAL_UNSET), so nothing jumps as the page loads.
  const [calendarRaw, setCalendar] = useStoredState("smashy.events.calendar", "");
  const wide = useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches, () => false);
  const unset = calendarRaw !== "on" && calendarRaw !== "off";
  const calendar = unset ? (wide ? "on" : "off") : calendarRaw;
  const [picked, setPicked] = useState<string | null>(null);
  // (React's compiler keeps this between renders; a hand-written useMemo here clashed with it, round 1062.)
  const days = new Map<string, number>();
  for (const r of matching) days.set(dayKey(r.startAt, r.timezone), (days.get(dayKey(r.startAt, r.timezone)) ?? 0) + 1);
  const day = calendar === "on" && picked && days.has(picked) ? picked : null;
  const visible = day ? matching.filter((r) => dayKey(r.startAt, r.timezone) === day) : matching;
  // Times are each venue's own. Say which zone when they all share one ("CST"), so visitors from
  // elsewhere don't read them as their own time.
  const zones = new Set(visible.map((r) => zoneLabel(r.startAt, r.timezone)));
  const zoneNote = zones.size === 1 ? t("browse.list.zoneOne", { zone: [...zones][0] }) : t("browse.list.zoneEach");

  return (
    <div>
      {/* One row (round 1312): the region, "Filters" (games, city, how far) and the calendar switch. */}
      <Toolbar
        className="sticky top-0 z-[5] glass-sticky"
        active={(shownGame === ALL ? 0 : 1) + (shownCity === ALL ? 0 : 1)}
        end={
          <>
          {/* An ordinary button with an arrow (round 903): as a pressed chip it was a light button among dark ones. */}
          <button type="button" onClick={() => setCalendar(calendar === "on" ? "off" : "on")} aria-expanded={calendar === "on"} className="btn btn-sm btn-outline shrink-0">
            {t("browse.cal.toggle")} <span aria-hidden="true" className={`inline-block transition-transform ${unset ? "md:rotate-180" : calendar === "on" ? "rotate-180" : ""}`}>▾</span>
          </button>
          </>
        }
        filters={
          <>
        <div className="scroll-fade flex gap-2 overflow-x-auto pr-6 sm:pr-0 sm:[mask-image:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible" role="group" aria-label={t("browse.list.filterGame")}>
          {gameKeys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setGame(key)}
              aria-pressed={shownGame === key}
              className="chip shrink-0"
            >
              {key === ALL ? t("browse.list.allGames") : GAMES[key as GameKey].short}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
        <label className="flex min-w-0 items-center gap-2 text-sm text-muted">
          {t("browse.list.city")}
          <select
            value={shownCity}
            onChange={(e) => pickCity(e.target.value)}
            className="field px-2 py-1"
            aria-busy={locating === "busy"}
          >
            <option value={ALL}>{t("browse.list.allOf", { region: regionLabel })}</option>
            {canNear && <option value={NEAR}>{t("browse.list.nearMe")}</option>}
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
          {nearPoint && (
            <label className="flex shrink-0 items-center gap-1 text-sm text-muted">
              <span className="sr-only">{t("browse.list.within")}</span>
              <select value={radius} onChange={(e) => setRadius(e.target.value)} className="field px-2 py-1" aria-label={t("browse.list.within")}>
                {NEAR_CHOICES_KM.map((km) => (
                  <option key={km} value={km}>{t("browse.list.withinValue", { distance: distanceLabel(km, lang) })}</option>
                ))}
              </select>
            </label>
          )}
          {locating === "busy" && <span role="status" className="animate-pulse text-meta text-muted">{t("browse.list.locating")}</span>}
        </div>
          </>
        }
      >
        {picker}
      </Toolbar>

      {locating === "failed" && <p role="status" className="px-4 pt-3 text-sm text-muted">{t("browse.list.nearFailed")}</p>}
      {(unset || calendar === "on") && days.size > 0 && (
        <div className={unset ? "hidden md:block" : undefined}>
          <EventCalendar days={days} picked={day} onPick={setPicked} />
        </div>
      )}
      {day && (
        <p className="flex items-center gap-2 px-4 pt-3 text-sm">
          <span className="font-semibold">{dayDate(day).toLocaleDateString(lang, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}</span>
          <button type="button" onClick={() => setPicked(null)} className="text-brand underline">{t("browse.cal.showAll")}</button>
        </p>
      )}

      {visible.length === 0 ? (
        <p className="p-6 text-muted">{t("browse.list.noMatch")}</p>
      ) : (
        <>
        <p className="px-4 pt-2 text-meta text-muted">{zoneNote}</p>
        <ul className="card mx-3 my-3 divide-y divide-line overflow-hidden">
          {visible.map((r) => {
            const [weekday] = formatEventDate(r.startAt, r.timezone, lang).split(", ");
            // A glossy date bubble (round 493): red while the event is running.
            const d = dateBadgeParts(r.startAt, r.timezone, lang);
            return (
              <li key={r.key}>
                <Link href={r.href} className="flex gap-3 px-3 py-4 hover:bg-surface">
                  <div className="flex w-12 shrink-0 flex-col items-center gap-1 text-center">
                    <div className="text-xs font-semibold uppercase text-brand">{weekday}</div>
                    <span className={`date-bubble ${r.live ? "date-bubble-live" : ""}`} aria-hidden="true">
                      <span className={`text-[0.625rem] font-bold ${r.live ? "" : "text-brand"}`}>{d.month}</span>
                      <span className="text-lg font-bold">{d.day}</span>
                    </span>
                    <span className="sr-only">{formatEventDate(r.startAt, r.timezone, lang)}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {r.live && <span className="shrink-0 text-meta font-semibold text-brand">{t("browse.live")}</span>}
                      <h2 className="truncate font-bold">{r.name}</h2>
                      {r.expected && (
                        <span className="shrink-0 rounded-full border border-dashed border-muted px-2 text-xs text-muted">
                          {t("browse.expected")}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm text-muted">
                      {[r.city, r.venueName].filter(Boolean).join(" · ") || t("browse.locationTba")}
                      {away(r) !== null && <span className="font-semibold text-foreground"> · {distanceLabel(away(r)!, lang)}</span>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.games.map(({ game: g, entrants }) => (
                        <GameBadge key={g} game={g} entrants={entrants} />
                      ))}
                    </div>
                    {/* When each bracket starts (singles, doubles...), so nobody has to open the event to find out. */}
                    {r.events.some((e) => e.startAt && (shownGame === ALL || e.game === shownGame)) && (
                      <div className="mt-2">
                        <EventTimes events={shownGame === ALL ? r.events : r.events.filter((e) => e.game === shownGame)} timezone={r.timezone} compact t={t} lang={lang} />
                      </div>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        </>
      )}
    </div>
  );
}

/**
 * One month at a time, a dot under each day that has a tournament matching the filters. Pressing such
 * a day shows just that day's tournaments in the list below; pressing it again shows them all.
 */
function EventCalendar({ days, picked, onPick }: { days: Map<string, number>; picked: string | null; onPick: (day: string | null) => void }) {
  const t = useT();
  const lang = useLang();
  const sorted = [...days.keys()].sort();
  const first = monthOf(sorted[0]);
  const last = monthOf(sorted[sorted.length - 1]);
  const [month, setMonth] = useState(first);
  // Filters changed and the month on screen has nothing left in range: go back to the first month.
  const shown = month < first || month > last ? first : month;
  // Today is the visitor's own date, known only in the browser (so it's marked after the page loads).
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    setToday(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`); // eslint-disable-line react-hooks/set-state-in-effect -- the browser's date
  }, []);
  const start = weekStartFor(lang);
  const weeks = monthGrid(shown, start);
  // Weekday initials for the header: any week will do, 2023-01-01 was a Sunday.
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + start + i)).toLocaleDateString(lang, { weekday: "narrow", timeZone: "UTC" }));
  const title = dayDate(`${shown}-01`).toLocaleDateString(lang, { month: "long", year: "numeric", timeZone: "UTC" });
  const arrow = "rounded-full p-1.5 text-muted hover:bg-surface disabled:opacity-30";
  return (
    <section aria-label={t("browse.cal.label")} className="card mx-3 mt-3 p-2.5 sm:max-w-sm">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" onClick={() => setMonth(shiftMonth(shown, -1))} disabled={shown <= first} aria-label={t("browse.cal.prev")} className={arrow}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth={2.5}><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <h2 className="font-bold" aria-live="polite">{title}</h2>
        <button type="button" onClick={() => setMonth(shiftMonth(shown, 1))} disabled={shown >= last} aria-label={t("browse.cal.next")} className={arrow}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth={2.5}><path d="M9 6l6 6-6 6" /></svg>
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-meta text-muted" aria-hidden="true">
        {weekdays.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
        {weeks.flat().map((d, i) => {
          if (!d) return <span key={i} />;
          const n = days.get(d) ?? 0;
          const num = Number(d.slice(8));
          const isPicked = picked === d;
          const label = `${dayDate(d).toLocaleDateString(lang, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}: ${t("browse.cal.count", { n })}`;
          if (!n) return <span key={d} className={`flex h-8 flex-col items-center justify-start pt-1 text-meta text-muted/60 ${today === d ? "font-bold text-foreground" : ""}`}>{num}</span>;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onPick(isPicked ? null : d)}
              aria-pressed={isPicked}
              aria-label={label}
              title={label}
              className={`mx-auto flex h-8 w-9 flex-col items-center justify-start rounded-md pt-1 text-meta font-semibold ${isPicked ? "bg-brand text-white" : "hover:bg-surface"} ${today === d && !isPicked ? "ring-1 ring-line" : ""}`}
            >
              {num}
              {/* One dot, or up to three for a busy day. */}
              <span aria-hidden="true" className="mt-0.5 flex gap-0.5">
                {Array.from({ length: Math.min(n, 3) }, (_, k) => <span key={k} className={`h-1 w-1 rounded-full ${isPicked ? "bg-white" : "bg-brand"}`} />)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
