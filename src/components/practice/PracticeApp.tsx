"use client";
// The practice tool's main page (docs/practice-tool-plan.md): the Board (a chalkboard to draw and pin on), Today (start, cues, streak, where to start), Goals,
// Routines, Log and Reminder. The tab is in the address (#goals), so other pages can link straight to one.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import Hint from "@/components/ui/Hint";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { CHARACTERS } from "@/lib/characters";
import { MELEE_LESSON_TOPICS } from "@/lib/meleeLessonTopics";
import { cleanGoal, lastSevenDays, newId, plannedFor, streak, type Goal } from "@/lib/practice";
import { useLive, totalMs } from "@/lib/practiceLive";
import { clearLegacy, updateDoc, usePractice } from "@/lib/practiceStore";
import { breakDays } from "@/lib/practiceBreak";
import BoardTab from "./BoardTab";
import { BreakBanner, BreakStart } from "./Break";
import { FocusCard } from "./Focus";
import GoalsTab, { GoalIdeas } from "./GoalsTab";
import LogTab from "./LogTab";
import RemindTab from "./RemindTab";
import RoutinesTab, { Starters } from "./RoutinesTab";
import { SampleCard, SampleLink } from "./Sample";
import TreeTab, { NowInTree } from "./TreeTab";
import { clock, Cues, popOut, routineMinutes } from "./shared";

const TABS = ["board", "tree", "today", "goals", "routines", "log", "remind"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, MessageKey> = { board: "practice.tab.board", tree: "practice.tab.tree", today: "practice.tab.today", goals: "practice.tab.goals", routines: "practice.tab.routines", log: "practice.tab.log", remind: "practice.tab.remind" };

const readHash = (): Tab => {
  const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  if (h.startsWith("r=") || h.startsWith("w=")) return "routines"; // a shared routine or week
  if (h.startsWith("t=")) return "tree"; // a shared branch
  if (h.startsWith("sample=")) return "board"; // the sample plan's card, over the board
  return (TABS as readonly string[]).includes(h) ? (h as Tab) : "board"; // the board is the front page (Matthew 2026-12-10)
};
const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};

/** A ticking "now" for the running-session banner. */
function useNow(on: boolean): number {
  // Starts at 0 (the page is built ahead of time, with no clock); set in the browser right away.
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [on]);
  return now;
}

/** Saves the plan as it is on screen once more. */
const saveAgain = () => updateDoc((d) => ({ ...d }));

export default function PracticeApp() {
  const t = useT();
  const p = usePractice();
  const tab = useSyncExternalStore(subscribeHash, readHash, () => "board" as Tab);
  const live = useLive();
  const now = useNow(live !== null);

  // Round 1262's fixed focuses become ordinary goals, once.
  useEffect(() => {
    if (!p.ready || !p.legacyFocuses.length) return;
    const goals: Goal[] = [];
    for (const f of p.legacyFocuses) {
      const [kind, key] = f.split(":");
      const topic = kind === "topic" ? MELEE_LESSON_TOPICS.find((x) => x.key === key) : null;
      const who = kind === "vs" ? CHARACTERS.melee.find((c) => c.key === key) : null;
      const g = topic
        ? cleanGoal({ text: t(topic.title), link: `/games/melee?topic=${key}#topic-${key}` })
        : who
          ? cleanGoal({ text: t("media.plan.vsTitle", { name: who.name }), link: `/games/melee/${key}#matchups` })
          : null;
      if (g) goals.push({ ...g, id: newId() });
    }
    clearLegacy();
    if (goals.length) updateDoc((d) => ({ ...d, goals: [...goals, ...d.goals] }));
  }, [p.ready, p.legacyFocuses, t]);

  // A save that failed is tried again when the connection or the player comes back (round 1625). Before the store's own
  // "read the plan again" on coming back, which would put the older copy over what's here.
  const failed = p.saving === "error";
  useEffect(() => {
    if (!failed) return;
    const again = () => document.visibilityState === "visible" && saveAgain();
    window.addEventListener("online", again);
    window.addEventListener("visibilitychange", again, true);
    return () => {
      window.removeEventListener("online", again);
      window.removeEventListener("visibilitychange", again, true);
    };
  }, [failed]);

  const go = (next: Tab) => {
    history.replaceState(null, "", next === "board" ? location.pathname : `#${next}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <header className="flex flex-col gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">{t("practice.title")}<Hint>{t("practice.intro")}</Hint></h1>
        <p className="text-meta text-muted">
          {p.userId ? t("practice.where.account") : t("practice.where.device")}{" "}
          {!p.userId && p.ready && <Link prefetch={false} href="/signin?next=/practice" className="link">{t("practice.where.signIn")}</Link>}
          {p.userId && p.saving === "saving" && <span role="status">{t("practice.saving")}</span>}
          {p.userId && p.saving === "saved" && <span role="status">{t("practice.saved")}</span>}
        </p>
        {p.saving === "error" && <p className="text-meta text-danger" role="alert">{t("practice.saveError")} <button type="button" className="link font-semibold" onClick={saveAgain}>{t("ui.error.retry")}</button></p>}
        {p.saving === "offline" && <p className="text-meta text-danger" role="alert">{t("practice.saveOffline")}</p>}
        {p.saving === "conflict" && <p className="text-meta text-warning" role="status">{t("practice.saveConflict")}</p>}
        {p.saving === "merged" && <p className="text-meta text-muted" role="status">{t("practice.saveMerged")}</p>}
      </header>

      {live && (
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-sm font-semibold">
            {t("practice.running", { name: live.name ?? t("practice.runningFree") })} · <span className="tabular-nums">{clock(totalMs(live, now))}</span>
          </span>
          <Link href="/practice/session" className="btn btn-sm btn-primary">{t("practice.openTimer")}</Link>
        </div>
      )}

      <nav aria-label={t("practice.title")} className="flex flex-wrap gap-1.5">
        {TABS.map((k) => (
          <a
            key={k}
            href={k === "board" ? "/practice" : `#${k}`}
            aria-current={tab === k ? "page" : undefined}
            className="chip"
            onClick={(e) => {
              e.preventDefault();
              go(k);
            }}
          >
            {t(TAB_LABEL[k])}
          </a>
        ))}
      </nav>

      {p.ready && <BreakBanner />}
      <SampleCard />

      {/* A new key per account: the tabs start over when someone signs in or out, so nothing of one member stays for the next. */}
      <Fragment key={p.userId ?? "device"}>
        {!p.ready ? (
          <p className="text-muted" role="status">{t("practice.loading")}</p>
        ) : tab === "board" ? (
          <BoardTab onStart={() => go("today")} />
        ) : tab === "tree" ? (
          <TreeTab />
        ) : tab === "goals" ? (
          <GoalsTab />
        ) : tab === "routines" ? (
          <RoutinesTab />
        ) : tab === "log" ? (
          <LogTab />
        ) : tab === "remind" ? (
          <RemindTab />
        ) : (
          <Today goTab={go} />
        )}
      </Fragment>
    </div>
  );
}

function Today({ goTab }: { goTab: (t: Tab) => void }) {
  const t = useT();
  const p = usePractice();
  const s = streak(p.sessions, new Date(), breakDays(p.doc));
  const week = lastSevenDays(p.sessions);
  const fresh = p.doc.goals.filter((g) => !g.done).length === 0 || p.doc.routines.length === 0;
  const planned = plannedFor(p.doc);
  // Today's planned routine first (the week on the Routines tab), then the rest.
  const routines = planned ? [planned, ...p.doc.routines.filter((r) => r.id !== planned.id)] : p.doc.routines;
  return (
    <div className="flex flex-col gap-4">
      <FocusCard onSwap={() => goTab("goals")} />
      <NowInTree onOpen={() => goTab("tree")} />
      {fresh && (
        <section aria-labelledby="lost" className="card flex flex-col gap-3 p-4">
          <div>
            <h2 id="lost" className="font-bold">{t("practice.lost.title")}</h2>
            <p className="text-sm text-muted">{t("practice.lost.body")}</p>
          </div>
          <p className="text-sm">
            <SampleLink className="link" />
          </p>
          {!p.doc.routines.length && <Starters limit={3} />}
          {p.doc.goals.filter((g) => !g.done).length === 0 && <GoalIdeas limit={5} />}
        </section>
      )}
      <section aria-labelledby="start" className="card flex flex-col gap-3 p-4">
        <h2 id="start" className="flex items-center gap-2 font-bold">
          {t("practice.start.title")}
          <span className="hidden sm:inline"><Hint><span>{t("practice.popoutHint")}</span><span>{t("practice.glanceHint")}</span><span>{t("practice.keys")}</span></Hint></span>
        </h2>
        <ul className="flex flex-col gap-2">
          {routines.map((r) => {
            const mins = routineMinutes(r);
            const today = r.id === planned?.id;
            return (
              <li key={r.id}>
                <Link href={`/practice/session?start=${r.id}`} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 hover:bg-surface ${today ? "border-brand bg-brand/10" : "border-line"}`}>
                  <span className="min-w-0 truncate font-semibold">
                    <Icon name="triangleRight" /> {r.name}
                    {today && <span className="ml-2 text-meta font-normal text-brand">{t("practice.week.today")}</span>}
                  </span>
                  <span className="shrink-0 text-meta text-muted">
                    {t("practice.routines.blocks", { n: r.blocks.length })} · {mins ? t("practice.start.mins", { n: Math.round(mins) }) : t("practice.start.open")}
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <Link href="/practice/session?start=free" className="flex items-center justify-between gap-3 card px-3 py-2.5 hover:bg-surface">
              <span className="shrink-0 font-semibold"><Icon name="triangleRight" /> {t("practice.start.free")}</span>
              <span className="text-meta text-muted">{t("practice.start.freeHint")}</span>
            </Link>
          </li>
        </ul>

        <div className="hidden flex-wrap gap-2 sm:flex">
          <button type="button" className="btn btn-sm btn-outline" title={t("practice.popoutHint")} onClick={() => popOut("/practice/session")}>
            <Icon name="expand" /> {t("practice.popout")}
          </button>
          <button type="button" className="btn btn-sm btn-outline" title={t("practice.glanceHint")} onClick={() => popOut("/practice/glance")}>
            <Icon name="expand" /> {t("practice.glance")}
          </button>
        </div>
      </section>

      {p.doc.goals.some((g) => !g.done) && (
      <section aria-labelledby="cues" className="card flex flex-col gap-2 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="cues" className="font-bold">{t("practice.cues.title")}</h2>
          <button type="button" className="link text-meta" onClick={() => goTab("goals")}>{t("practice.goals.edit")}</button>
        </div>
        <Cues goals={p.doc.goals} />
      </section>
      )}

      {/* Only days that were practiced are counted out loud (round 1625): no "no streak yet", no "nothing today". */}
      <section className={`today-strip ${s.current > 0 ? "" : "grid-cols-2!"}`} aria-label={t("practice.tab.log")}>
        {s.current > 0 && (
          <div>
            <p className="text-lg font-bold">{t("practice.stats.streak", { n: s.current })}</p>
            <p className="text-meta text-muted">{t("practice.stats.best", { n: s.best })}</p>
          </div>
        )}
        <div>
          <p className="text-lg font-bold tabular-nums">{t("practice.log.mins", { n: week.minutes })}</p>
          <p className="text-meta text-muted">{t("practice.stats.week", { m: week.minutes, d: week.days })}</p>
        </div>
        <div>
          {s.today && <p className="text-sm"><Icon name="check" /> {t("practice.stats.todayDone")}</p>}
          <button type="button" className="link text-meta" onClick={() => goTab("log")}>{t("practice.tab.log")} <Icon name="arrowRight" /></button>
        </div>
      </section>
      <p>
        <SampleLink />
      </p>
      <BreakStart />
    </div>
  );
}
