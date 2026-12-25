"use client";

import { shortBracketNames } from "@/lib/bracketNames";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import GameBadge from "@/components/GameBadge";
import OverflowRow from "@/components/ui/OverflowRow";
import LocalTime from "@/components/ui/LocalTime";
import StartsIn from "@/components/host/StartsIn";
import { GAMES, GAME_KEYS, type GameKey } from "@/lib/games";
import { useStoredState } from "@/lib/useStoredState";
import { useViewerLocale, useViewerTimeZone } from "@/lib/viewerTimeZone";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import NewTab from "@/components/ui/NewTab";
import { useT } from "@/lib/i18n/client";

export type OnlineRow = {
  key: string;
  href: string;
  name: string;
  startAt: number; // unix seconds
  games: { game: GameKey; entrants: number | null }[];
  signupsOpen: boolean;
  onSmashy: boolean; // hosted on Smashy (sign up right here)
  /** Runs on its own site, listed by hand (round 772): the row opens that site, and says so. */
  elsewhere?: string; // "junglemelee.com"
  live?: boolean; // running now (a Smashy bracket can start before the listed time; a start.gg one has passed its start)
  finished?: boolean; // over (still listed for a while so people can find the results)
  friends?: string | null; // "Fox + 1 you follow"
  brackets: { name: string; startAt: number | null }[];
};

const ALL = "all";

/** A row's link: a page on Smashy, or (a series listed by hand) its own site in a new tab. */
function RowLink({ row, children }: { row: OnlineRow; children: React.ReactNode }) {
  const className = "sched-row sched-row-online";
  return row.elsewhere ? (
    <a href={row.href} target="_blank" rel="noopener noreferrer" className={className} data-live={row.live ? "" : undefined}>{children}</a>
  ) : (
    <Link href={row.href} className={className} data-live={row.live ? "" : undefined}>{children}</Link>
  );
}

/**
 * Online brackets anyone can enter, soonest first, grouped by day in the viewer's own time zone
 * (online events have no venue, so local times are what people need). Filter by game, or to ones
 * still taking sign-ups.
 */
export default function OnlineEventsList({ rows }: { rows: OnlineRow[] }) {
  const [game, setGame] = useStoredState("smashy.online.game", ALL);
  const [openOnly, setOpenOnly] = useStoredState("smashy.online.open", "no");
  const [smashyOnly, setSmashyOnly] = useStoredState("smashy.online.smashy", "no");
  const t = useT();
  // The filter bar wraps onto a second line when it doesn't fit (round 773), so the day headings
  // that stick under it follow its real height.
  const bar = useRef<HTMLDivElement | null>(null);
  const [barHeight, setBarHeight] = useState(52);
  useEffect(() => {
    const el = bar.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setBarHeight(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const tz = useViewerTimeZone();
  const locale = useViewerLocale();
  const shownGames = GAME_KEYS.filter((g) => !GAMES[g].legacy || rows.some((r) => r.games.some((x) => x.game === g)));
  const gameNow = game === ALL || shownGames.includes(game as GameKey) ? game : ALL;
  const visible = rows.filter((r) => (gameNow === ALL || r.games.some((g) => g.game === gameNow)) && (openOnly !== "yes" || r.signupsOpen) && (smashyOnly !== "yes" || r.onSmashy));

  const dayKey = (sec: number) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(sec * 1000);
  const fullDay = (sec: number) => new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: "long", month: "short", day: "numeric" }).format(sec * 1000);
  // "Today · Monday, Nov 9" / "Tomorrow · …" (the viewer's own calendar day). Before the page knows the
  // time (first paint) it shows the plain date.
  const [nowSec, setNowSec] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNowSec(Math.floor(Date.now() / 1000));
    tick();
    const id = setInterval(tick, 10 * 60_000); // keeps "Today" right past midnight
    return () => clearInterval(id);
  }, []);
  const dayLabel = (sec: number) => {
    if (nowSec !== null) {
      if (dayKey(sec) === dayKey(nowSec)) return t("browse.online.today", { day: fullDay(sec) });
      if (dayKey(sec) === dayKey(nowSec + 86400)) return t("browse.online.tomorrow", { day: fullDay(sec) });
    }
    return fullDay(sec);
  };
  const days: { key: string; label: string; rows: OnlineRow[] }[] = [];
  for (const r of visible) {
    const k = dayKey(r.startAt);
    const last = days[days.length - 1];
    if (last && last.key === k) last.rows.push(r);
    else days.push({ key: k, label: dayLabel(r.startAt), rows: [r] });
  }

  return (
    <div>
      {/* One line of filters; what doesn't fit is under More, and a filter that's on stays in the row (round 853). */}
      <div ref={bar} className="sticky top-0 z-[5] border-b border-line glass-sticky px-4 py-3">
        <OverflowRow label={t("browse.list.filterGame")}>
        {[ALL, ...shownGames].map((g) => (
          <button key={g} type="button" onClick={() => setGame(g)} aria-pressed={gameNow === g} className="chip shrink-0">
            {g === ALL ? t("browse.list.allGames") : GAMES[g as GameKey].short}
          </button>
        ))}
        <button type="button" onClick={() => setOpenOnly(openOnly === "yes" ? "no" : "yes")} aria-pressed={openOnly === "yes"} className="chip shrink-0">
          {t("event.status.open")}
        </button>
        <button type="button" onClick={() => setSmashyOnly(smashyOnly === "yes" ? "no" : "yes")} aria-pressed={smashyOnly === "yes"} className="chip shrink-0" title={t("browse.online.onSmashyHint")}>
          {t("browse.online.onSmashy")}
        </button>
        </OverflowRow>
      </div>
      <p role="status" className="sr-only">{t("browse.online.bracketCount", { n: visible.length })}</p>
      <p className="px-4 pt-2 text-meta text-muted">
        {t("browse.online.count", { n: visible.length })}
      </p>
      {visible.length === 0 ? (
        <div className="p-3">
          <EmptyState
            game={gameNow}
            title={smashyOnly === "yes" ? t("browse.online.emptySmashy") : openOnly === "yes" ? t("browse.online.emptyOpen") : t("browse.online.empty")}
            action={
              smashyOnly !== "yes" && (openOnly === "yes" || gameNow !== ALL) && rows.length > 0 ? (
                <button type="button" onClick={() => { setGame(ALL); setOpenOnly("no"); }} className="btn btn-md btn-primary">{t("browse.list.clear")}</button>
              ) : (
                <Link href="/host/new" className="btn btn-md btn-primary">{t("browse.events.hostIt")}</Link>
              )
            }
          />
        </div>
      ) : (
        days.map((d) => (
          <section key={d.key} aria-label={d.label}>
            {/* Under the filters, which start below the clock in the phone app (globals.css moves them down). */}
            <h2 style={{ top: `calc(${barHeight}px + env(safe-area-inset-top, 0px))` }} className="sched-head glass-sticky">{d.label}</h2>
            <ul className="card mx-3 divide-y divide-line sm:mx-4">
              {d.rows.map((r) => (
                <li key={r.key}>
                  <RowLink row={r}>
                    <span className="whitespace-nowrap text-sm font-bold tabular-nums">
                      <LocalTime iso={new Date(r.startAt * 1000).toISOString()} style="time" />
                      {r.live ? (
                        <span className="badge mt-1 flex w-fit bg-[var(--action)] text-white">{t("browse.live")}</span>
                      ) : r.finished ? (
                        // "Finished · Results" is wider than the time column and ran into the game badge
                        // (round 767): one word per line.
                        t("browse.online.finished")
                          .split(" · ")
                          .map((word) => (
                            <span key={word} className="block text-meta font-normal leading-tight text-muted">{word}</span>
                          ))
                      ) : (
                        <StartsIn iso={new Date(r.startAt * 1000).toISOString()} within={24 * 3600_000} prefix={t("event.in")} className="block text-meta font-semibold text-muted" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="line-clamp-2 min-w-0 font-bold wrap-anywhere">{r.name}</span>
                        {r.onSmashy && <span className="shrink-0 badge border border-line">{t("browse.online.onSmashy")}</span>}
                        {r.elsewhere && <span className="shrink-0 badge border border-line font-normal">{r.elsewhere} <NewTab /></span>}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-meta">
                        {r.games.map((g) => <GameBadge key={g.game} game={g.game} entrants={g.entrants} />)}
                        {r.signupsOpen && <span className="font-semibold text-success">{t("event.status.open")}</span>}
                        {r.friends && <span className="text-muted"><Icon name="user" /> {r.friends}</span>}
                      </span>
                      {/* Only the part of each bracket's name after the tournament's, and just a count for a
                          season series with many weekly brackets ("#1 · #2 · #3…" said nothing; round 840). */}
                      {shortBracketNames(r.name, r.brackets.map((b) => b.name)).length > 1 && (
                        <span className="mt-1 block truncate text-meta text-muted">
                          {r.brackets.length > 4 ? t("browse.online.bracketCount", { n: r.brackets.length }) : shortBracketNames(r.name, r.brackets.map((b) => b.name)).join(" · ")}
                        </span>
                      )}
                    </span>
                  </RowLink>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
