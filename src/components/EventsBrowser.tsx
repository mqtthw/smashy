"use client";

import Link from "next/link";
import Toolbar from "@/components/ui/Toolbar";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import GameBadge from "@/components/GameBadge";
import EventTimes, { weekdayLabel, zoneLabel } from "@/components/events/EventTimes";
import { rememberPickedRegion } from "@/components/events/AllEventsLink";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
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
  useEffect(rememberPickedRegion, [region]); // an event's "All events" link comes back to this region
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
  const [locating, setLocating] = useState<"idle" | "busy" | "failed" | "blocked">("idle");
  // How far "Near me" reaches (round 1062, like Lucky Stats' Local Finder): remembered on this device.
  const [radiusRaw, setRadius] = useStoredState("smashy.events.radius", String(NEAR_KM));
  const radius = (NEAR_CHOICES_KM as readonly number[]).includes(Number(radiusRaw)) ? Number(radiusRaw) : NEAR_KM;
  const canNear = rows.some((r) => typeof r.lat === "number");
  const asked = useRef(0); // the latest pick: a location that arrives after another one changes nothing
  const pickCity = (value: string) => {
    const mine = ++asked.current;
    if (value !== NEAR) { setLocating("idle"); return setCity(value); }
    if (!("geolocation" in navigator)) return setLocating("failed");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (mine !== asked.current) return;
        setHereRaw(`${pos.coords.latitude.toFixed(3)},${pos.coords.longitude.toFixed(3)}`);
        setCity(NEAR);
        setLocating("idle");
      },
      // Blocked is worth saying apart: trying again does nothing until the browser's setting changes.
      (err) => {
        if (mine === asked.current) setLocating(err.code === err.PERMISSION_DENIED ? "blocked" : "failed");
      },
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
  // Each day's tournaments by their game, for the calendar's marks (the game picked, else the biggest one there).
  const days = new Map<string, (GameKey | undefined)[]>();
  for (const r of matching) {
    const key = dayKey(r.startAt, r.timezone);
    const game = shownGame !== ALL ? (shownGame as GameKey) : [...r.games].sort((a, b) => (b.entrants ?? 0) - (a.entrants ?? 0))[0]?.game;
    days.set(key, [...(days.get(key) ?? []), game]);
  }
  const day = calendar === "on" && picked && days.has(picked) ? picked : null;
  const visible = day ? matching.filter((r) => dayKey(r.startAt, r.timezone) === day) : matching;
  const byDay: { day: string; rows: EventRow[] }[] = [];
  for (const r of visible) {
    const key = dayKey(r.startAt, r.timezone);
    const group = byDay.find((d) => d.day === key);
    if (group) group.rows.push(r);
    else byDay.push({ day: key, rows: [r] });
  }
  // The calendar is only there when it has a day to show.
  const calendarOpen = calendar === "on" && days.size > 0;
  const filtered = shownGame !== ALL || shownCity !== ALL;
  const clearFilters = () => {
    setGame(ALL);
    pickCity(ALL);
  };
  // Nothing within reach: the next distance that does have something, one tap away.
  const wider = nearPoint && !visible.length
    ? NEAR_CHOICES_KM.find((km) => km > radius && rows.some((r) => (shownGame === ALL || r.games.some((g) => g.game === shownGame)) && isNear(nearPoint, r.lat, r.lng, km)))
    : undefined;
  const calendarBox = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null); // takes the keyboard when an empty list's button brings tournaments back
  const showAllDates = () => {
    // The button goes away with the day: keep the keyboard on the calendar, on the day it was showing.
    calendarBox.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    setPicked(null);
  };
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
          <button type="button" onClick={() => setCalendar(calendar === "on" ? "off" : "on")} aria-expanded={calendarOpen} disabled={!days.size} className="btn btn-sm btn-outline shrink-0">
            {t("browse.cal.toggle")} <span aria-hidden="true" className={`inline-block transition-transform ${unset ? "md:rotate-180" : calendar === "on" ? "rotate-180" : ""}`}><Icon name="chevronDown" /></span>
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
        <div className="flex flex-wrap items-center gap-2">
          {/* Its own button (round 1625): inside the city menu, few would find it. */}
          {canNear && (
            <button type="button" onClick={() => pickCity(shownCity === NEAR ? ALL : NEAR)} aria-pressed={shownCity === NEAR} aria-busy={locating === "busy"} className="chip shrink-0">
              <Icon name="pin" /> {t("browse.list.nearMe")}
            </button>
          )}
        <label className="flex min-w-0 items-center gap-2 text-sm text-muted">
          {t("browse.list.city")}
          <select
            value={shownCity}
            onChange={(e) => pickCity(e.target.value)}
            className="field min-w-0 px-2 py-1"
          >
            <option value={ALL}>{t("browse.list.allOf", { region: regionLabel })}</option>
            {shownCity === NEAR && <option value={NEAR}>{t("browse.list.nearMe")}</option>}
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
        {(locating === "failed" || locating === "blocked") && (
          <p role="alert" className="text-sm">{t(locating === "blocked" ? "browse.list.nearBlocked" : "browse.list.nearFailed")}</p>
        )}
          </>
        }
      >
        {picker}
      </Toolbar>

      {/* Filters and days change the list without a new page: say how many are left. */}
      <p role="status" className="sr-only">{t("browse.cal.count", { n: visible.length })}</p>
      {(unset || calendar === "on") && days.size > 0 && (
        <div ref={calendarBox} className={unset ? "hidden md:block" : undefined}>
          <EventCalendar days={days} picked={day} onPick={setPicked} />
        </div>
      )}
      {day && (
        <p className="flex flex-wrap items-center gap-2 px-4 pt-3 text-sm">
          <span className="font-semibold">{dayDate(day).toLocaleDateString(lang, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}</span>
          <button type="button" onClick={showAllDates} className="btn btn-sm btn-outline">{t("browse.cal.showAll")}</button>
        </p>
      )}

      <div ref={list} tabIndex={-1} className="outline-none">
      {visible.length === 0 ? (
        <div className="p-3">
          <EmptyState
            game={shownGame}
            title={filtered && rows.length > 0 ? t("browse.list.noMatch") : t("browse.list.none", { region: regionLabel })}
            action={
              wider ? (
                <button type="button" onClick={() => { list.current?.focus({ preventScroll: true }); setRadius(String(wider)); }} className="btn btn-md btn-primary">{t("browse.list.withinValue", { distance: distanceLabel(wider, lang) })}</button>
              ) : filtered && rows.length > 0 ? (
                <button type="button" onClick={() => { list.current?.focus({ preventScroll: true }); clearFilters(); }} className="btn btn-md btn-primary">{t("browse.list.clear")}</button>
              ) : (
                <Link href={`/events?view=online&region=${encodeURIComponent(region)}`} className="btn btn-md btn-primary">{t("browse.list.seeOnline")}</Link>
              )
            }
          />
        </div>
      ) : (
        <>
        <p className="px-4 pt-2 text-meta text-muted">{zoneNote}</p>
        {/* One schedule: a column of dates that stays beside its day's tournaments while they scroll. */}
        <div className="card sched">
          {byDay.map((d) => {
            const at = d.rows[0];
            const weekday = weekdayLabel(at.startAt, at.timezone, lang);
            const tile = dateBadgeParts(at.startAt, at.timezone, lang);
            return (
              <section key={d.day} className="sched-day">
                <h2 className="sr-only">{formatEventDate(at.startAt, at.timezone, lang)}</h2>
                <div className="sched-date" aria-hidden="true">
                  <div>
                    <span>{weekday}</span>
                    <b>{tile.day}</b>
                    <span>{tile.month}</span>
                  </div>
                </div>
                <ul>
                  {d.rows.map((r) => (
                    <li key={r.key}>
                      <Link href={r.href} className="sched-row" data-live={r.live ? "" : undefined}>
                        <span className="flex items-start gap-2">
                          {r.live && <span className="badge mt-0.5 shrink-0 bg-[var(--action)] text-white">{t("browse.live")}</span>}
                          <h3 className="line-clamp-2 min-w-0 wrap-anywhere">{r.name}</h3>
                          {r.expected && <span className="badge mt-0.5 shrink-0 border border-line font-normal">{t(r.holiday ? "browse.expectedHoliday" : "browse.expected")}</span>}
                        </span>
                        <span className="sched-games">
                          {r.games.map(({ game: g, entrants }) => <GameBadge key={g} game={g} entrants={entrants} />)}
                        </span>
                        <span className="flex min-w-0 gap-1 text-sm text-muted">
                          <span className="truncate">{[r.city, r.venueName].filter(Boolean).join(" · ") || t("browse.locationTba")}</span>
                          {/* Outside the cut-off part: a long venue name used to hide it. */}
                          {away(r) !== null && <span className="shrink-0 font-semibold text-foreground">· {distanceLabel(away(r)!, lang)}</span>}
                        </span>
                        {/* When each bracket starts (singles, doubles...), so nobody has to open the event to find out. */}
                        {r.events.some((e) => e.startAt && (shownGame === ALL || e.game === shownGame)) && (
                          <div className="sched-times">
                            <EventTimes events={shownGame === ALL ? r.events : r.events.filter((e) => e.game === shownGame)} timezone={r.timezone} compact t={t} lang={lang} />
                          </div>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        </>
      )}
      </div>
    </div>
  );
}

/**
 * One month at a time, a mark on each day per tournament matching the filters, in its game's color. Pressing such
 * a day shows just that day's tournaments in the list below; pressing it again shows them all.
 */
function EventCalendar({ days, picked, onPick }: { days: Map<string, (GameKey | undefined)[]>; picked: string | null; onPick: (day: string | null) => void }) {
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
  // aria-disabled, not disabled: reaching the last month would otherwise drop the keyboard off the button.
  const arrow = "btn btn-ghost size-10 p-0";
  const turn = (by: number, stop: boolean) => ({ onClick: () => { if (!stop) setMonth(shiftMonth(shown, by)); }, "aria-disabled": stop || undefined });
  // Arrow keys go from one tournament day to the next: sideways to the nearest, up and down about a week.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number | undefined>)[e.key];
    const from = (e.target as HTMLElement).dataset.day;
    if (!by || !from || e.altKey || e.ctrlKey || e.metaKey) return; // Alt+← is the browser's Back
    e.preventDefault();
    const at = Number(from.slice(8));
    const ahead = sorted.filter((d) => monthOf(d) === shown && (by > 0 ? d > from : d < from));
    const to = ahead.sort((a, b) => Math.abs(Number(a.slice(8)) - at - by) - Math.abs(Number(b.slice(8)) - at - by))[0];
    if (to) e.currentTarget.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
  };
  return (
    <section aria-label={t("browse.cal.label")} className="card cal">
      <div className="cal-top">
        <h2 aria-live="polite">{title}</h2>
        <button type="button" {...turn(-1, shown <= first)} aria-label={t("browse.cal.prev")} className={arrow}>
          <Icon name="chevronLeft" />
        </button>
        <button type="button" {...turn(1, shown >= last)} aria-label={t("browse.cal.next")} className={arrow}>
          <Icon name="chevronRight" />
        </button>
      </div>
      <div className="cal-grid cal-week" aria-hidden="true">
        {weekdays.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="cal-grid" onKeyDown={onKeyDown}>
        {weeks.flat().map((d, i) => {
          if (!d) return <span key={i} />;
          const games = days.get(d);
          const num = <span className="cal-num">{Number(d.slice(8))}</span>;
          const now = today === d ? "" : undefined;
          if (!games) return <span key={d} className="cal-day" data-today={now}>{num}</span>;
          const label = `${dayDate(d).toLocaleDateString(lang, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}: ${t("browse.cal.count", { n: games.length })}`;
          return (
            <button
              key={d}
              data-day={d}
              type="button"
              aria-current={today === d ? "date" : undefined}
              onClick={() => onPick(picked === d ? null : d)}
              aria-pressed={picked === d}
              aria-label={label}
              title={label}
              className={`cal-day ${picked === d ? "hit-pop" : ""}`}
              data-today={now}
            >
              {num}
              {/* One mark per tournament, up to four for a busy day. */}
              <span aria-hidden="true" className="cal-marks">
                {games.slice(0, 4).map((g, k) => <span key={k} style={g && { background: `var(--${g})` }} />)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
