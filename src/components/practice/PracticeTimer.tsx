"use client";
// The practice timer (docs/practice-tool-plan.md): made to sit on a second monitor or beside Dolphin. Big clock,
// the current block and what's next, a hit/miss counter, the goal cues, a chime when a block is up, and keys so
// hands can stay near the controller: Space pause, ← → blocks, J hit, K miss. It covers the site's menus, so
// nothing else competes for attention, and keeps the screen awake while it runs.
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import { addMinute, advanceFrom, blockMs, clearLive, count, endLive, goTo, isStale, pauseLive, startLive, togglePause, totalMs, useLive } from "@/lib/practiceLive";
import { plannedFor } from "@/lib/practice";
import { logSession, usePractice } from "@/lib/practiceStore";
import GameTracker from "./GameTracker";
import { hitSpark } from "@/lib/hitSpark";
import { useCoversPage, useDraft } from "./practiceHooks";
import { clock, Cues, pctText, PracticeLink, routineMinutes } from "./shared";

/** An on/off setting kept in this browser (sound, moving on by itself). */
function flagStore(key: string, fallback: boolean) {
  const listeners = new Set<() => void>();
  return {
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    get: () => {
      const v = window.localStorage.getItem(key);
      return v === null ? fallback : v === "1";
    },
    set: (on: boolean) => {
      window.localStorage.setItem(key, on ? "1" : "0");
      for (const l of listeners) l();
    },
  };
}
const soundStore = flagStore("smashy.practice.sound", true);
const autoStore = flagStore("smashy.practice.auto", false);

// One sound player for the page. Browsers (iPhones most of all) only let it play after a tap or key press on the
// page, so the first one unlocks it. Sounds are booked ahead on its own clock, so they come on time even when the
// window sits behind the game and the page's timers slow down.
let audio: AudioContext | null = null;
function audioCtx(): AudioContext | null {
  if (audio) return audio;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    audio = Ctx ? new Ctx() : null;
  } catch {
    audio = null;
  }
  return audio;
}
/** Books tones `inSec` seconds from now; returns a function that cancels them. */
function tones(inSec: number, notes: number[], gap = 0.18): () => void {
  const ctx = audioCtx();
  if (!ctx) return () => {};
  const start = ctx.currentTime + Math.max(0, inSec);
  const nodes = notes.map((hz, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const at = start + i * gap;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g).connect(ctx.destination);
    o.start(at);
    o.stop(at + 0.32);
    return o;
  });
  return () => nodes.forEach((o) => { try { o.stop(); } catch { /* already done */ } });
}
const CHIME = [660, 880, 1320];
const WARN = [880];

/** Says the next block's name, where the browser can. */
function say(text: string) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    /* no voice here */
  }
}

/** Keeps the screen on while a session runs, where the browser allows it. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const get = () => {
      void navigator.wakeLock.request("screen").then((l) => {
        if (live) lock = l;
        else void l.release();
      }).catch(() => {});
    };
    get();
    const again = () => document.visibilityState === "visible" && get();
    document.addEventListener("visibilitychange", again);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", again);
      void lock?.release();
    };
  }, [on]);
}

export default function PracticeTimer() {
  const t = useT();
  const p = usePractice();
  const live = useLive();
  const [now, setNow] = useState(0); // set in the browser: the page is built ahead of time, with no clock
  const [ending, setEnding] = useState(false);
  const [note, setNote] = useDraft("session.note"); // kept through a reload (round 1625)
  const cover = useRef<HTMLDivElement>(null);
  useCoversPage(cover);
  const savedTitle = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState<null | "ok" | "failed">(null);
  const [busy, setBusy] = useState(false);
  const [wasRunning, setWasRunning] = useState(false);
  // A session left open (hours idle) or a different routine asked for: ask before carrying on.
  const [ask, setAsk] = useState<null | "stale" | "other">(null);
  const [locked, setLocked] = useState(false);
  /** The session the player already answered that question for (asked once per session). */
  const [answered, setAnswered] = useState<string | null>(null);
  const sound = useSyncExternalStore(soundStore.subscribe, soundStore.get, () => true);
  const auto = useSyncExternalStore(autoStore.subscribe, autoStore.get, () => false);
  const said = useRef("");

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  // ?start=<routine id> or ?start=free from the Practice page: start it (unless a session is already running).
  useEffect(() => {
    if (!p.ready) return;
    const url = new URL(window.location.href);
    const want = url.searchParams.get("start");
    if (!want) return;
    url.searchParams.delete("start");
    history.replaceState(null, "", url.pathname + url.search);
    const wantId = want === "free" ? null : want;
    if (live) {
      if ((live.routineId ?? null) !== wantId) setTimeout(() => setAsk("other"), 0);
      return;
    }
    startLive(p.doc.routines.find((r) => r.id === wantId) ?? null, t("practice.runningFree"));
  }, [p.ready, p.doc.routines, live, t]);

  // Opened on a session nobody has touched for hours: ask, rather than count all that time.
  const staleNow = live !== null && now > 0 && !ending && answered !== live.id && isStale(live, now);
  useEffect(() => {
    if (staleNow && !ask) {
      const id = setTimeout(() => setAsk("stale"), 0);
      return () => clearTimeout(id);
    }
  }, [staleNow, ask]);

  // The first tap or key press lets sounds play (browsers block them before that).
  useEffect(() => {
    const unlock = () => {
      const ctx = audioCtx();
      if (ctx && ctx.state !== "running") void ctx.resume().then(() => setLocked(false));
    };
    const check = setTimeout(() => setLocked(audioCtx()?.state === "suspended"), 0);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      clearTimeout(check);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // The one good moment: the session is in the log. The heading takes the cursor, since the form that had it is gone.
  const savedNow = saved === "ok" && !live;
  useEffect(() => {
    if (!savedNow) return;
    savedTitle.current?.focus();
    hitSpark(savedTitle.current, { big: true });
  }, [savedNow]);

  useWakeLock(live !== null && live.since !== null);

  const block = live ? live.blocks[live.index] : null;
  const spent = live ? blockMs(live, live.index, now) : 0;
  const limit = block ? block.minutes * 60000 : 0;
  const timeUp = Boolean(block && limit > 0 && spent >= limit);

  // Sounds booked ahead while a timed block runs: a beep 30 seconds before the end (blocks of 2 minutes or more)
  // and the chime when it's up. Booked again whenever the block, its time or pause changes.
  const running = live !== null && live.since !== null && !ending && !ask;
  const bookKey = running && limit > 0 && sound ? `${live!.id}:${live!.index}:${limit}:${live!.since}:${live!.spent[live!.index]}` : "";
  useEffect(() => {
    if (!bookKey || !live) return;
    const leftMs = limit - blockMs(live, live.index, Date.now());
    if (leftMs <= 0) return;
    const cancel = [tones(leftMs / 1000, CHIME)];
    if (limit >= 120000 && leftMs > 30000) cancel.push(tones((leftMs - 30000) / 1000, WARN));
    return () => cancel.forEach((c) => c());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- booked once per bookKey (which covers live and limit)
  }, [bookKey]);

  // Moving on by itself (if switched on): to the next block from the moment time ran out, saying its name.
  useEffect(() => {
    if (!auto || !live || !timeUp || live.since === null || ending || ask) return;
    const nextBlock = live.blocks[live.index + 1];
    if (!nextBlock) return;
    const endedAt = live.since + (limit - live.spent[live.index]);
    advanceFrom(live.index, endedAt);
    const k = `${live.id}:${live.index}`;
    if (sound && said.current !== k) {
      said.current = k;
      say(nextBlock.title);
    }
  }, [auto, live, timeUp, limit, ending, ask, sound]);

  // Keys, so hands stay near the controller.
  useEffect(() => {
    if (!live || ending || ask) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Held keys count once, and Space on a focused button doesn't press it as well.
      if (e.repeat) return e.preventDefault();
      if (el?.tagName === "BUTTON" || el?.tagName === "A") el.blur();
      if (e.key === " ") togglePause();
      else if (e.key === "ArrowRight") goTo(live.index + 1);
      else if (e.key === "ArrowLeft") goTo(live.index - 1);
      // J and K count only in blocks that count, so a stray press elsewhere isn't logged.
      else if ((e.key === "j" || e.key === "J") && live.blocks[live.index]?.count) count("hits");
      else if ((e.key === "k" || e.key === "K") && live.blocks[live.index]?.count) count("misses");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [live, ending, ask]);

  const shell = (children: React.ReactNode) => (
    <div ref={cover} className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">{children}</div>
    </div>
  );

  if (savedNow)
    return shell(
      <div className="m-auto flex flex-col items-center gap-3 text-center">
        <h1 ref={savedTitle} tabIndex={-1} className="cheer text-2xl font-bold outline-none"><Icon name="check" /> {t("practice.run.saved")}</h1>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/practice#log" className="btn btn-md btn-primary">{t("practice.tab.log")}</Link>
          <Link href="/practice" className="btn btn-md btn-outline">{t("practice.run.back")}</Link>
        </div>
      </div>,
    );

  if (!live)
    return shell(
      <>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t("practice.run.title")}</h1>
          <Link href="/practice" className="btn btn-sm btn-ghost"><Icon name="close" /> {t("practice.run.back")}</Link>
        </div>
        <h2 className="font-semibold">{t("practice.run.pick")}</h2>
        {!p.ready ? (
          <p className="text-muted" role="status">{t("practice.loading")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(plannedFor(p.doc) ? [plannedFor(p.doc)!, ...p.doc.routines.filter((r) => r.id !== plannedFor(p.doc)!.id)] : p.doc.routines).map((r) => (
              <li key={r.id}>
                <button type="button" className="flex w-full items-center justify-between gap-3 card px-4 py-3 text-left hover:bg-surface" onClick={() => startLive(r, t("practice.runningFree"))}>
                  <span className="font-semibold"><Icon name="triangleRight" /> {r.name}{r.id === plannedFor(p.doc)?.id && <span className="ml-2 text-meta font-normal text-brand">{t("practice.week.today")}</span>}</span>
                  <span className="text-meta text-muted">{routineMinutes(r) ? t("practice.start.mins", { n: Math.round(routineMinutes(r)) }) : t("practice.start.open")}</span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="flex w-full items-center justify-between gap-3 card px-4 py-3 text-left hover:bg-surface" onClick={() => startLive(null, t("practice.runningFree"))}>
                <span className="shrink-0 font-semibold"><Icon name="triangleRight" /> {t("practice.start.free")}</span>
                <span className="text-meta text-muted">{t("practice.start.freeHint")}</span>
              </button>
            </li>
          </ul>
        )}
        {p.ready && !p.doc.routines.length && <p className="text-sm text-muted">{t("practice.start.noRoutines")} <Link href="/practice#routines" className="link">{t("practice.tab.routines")}</Link></p>}
      </>,
    );

  /** The end screen: the clock stops while the note is written. */
  const startEnding = () => {
    setWasRunning(live.since !== null && !isStale(live));
    pauseLive();
    setEnding(true);
  };

  if (ask)
    return shell(
      <div className="m-auto flex w-full max-w-lg flex-col gap-3">
        <h1 className="text-xl font-bold">{t(ask === "stale" ? "practice.run.staleTitle" : "practice.run.otherTitle")}</h1>
        <p className="text-muted">{t("practice.run.staleBody", { name: live.name ?? t("practice.runningFree"), when: new Date(live.startedAt).toLocaleString() })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-md btn-primary" onClick={() => { setAnswered(live.id); setAsk(null); startEnding(); }}>{t("practice.run.end")}</button>
          {ask === "other" && <button type="button" className="btn btn-md btn-outline" onClick={() => { setAnswered(live.id); setAsk(null); }}>{t("practice.run.keepGoing")}</button>}
          <button type="button" className="btn btn-md btn-ghost text-danger" onClick={() => { if (window.confirm(t("practice.run.discardConfirm"))) { clearLive(); setNote(""); setAsk(null); } }}>{t("practice.run.discard")}</button>
        </div>
      </div>,
    );

  const c = live.counts[live.index] ?? { hits: 0, misses: 0 };
  const tries = c.hits + c.misses;
  const next = live.blocks[live.index + 1];
  const paused = live.since === null;

  if (ending) {
    const minutes = Math.round(totalMs(live, now) / 60000);
    return shell(
      <form
        className="m-auto flex w-full max-w-lg flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const session = endLive(note, t("practice.games.title"), (cue) => t("practice.games.cueBlock", { cue }));
          if (!session) return;
          setBusy(true);
          setSaved(null);
          const ok = await logSession(session).catch(() => false);
          setBusy(false);
          if (ok) {
            clearLive();
            setEnding(false);
            setNote("");
          }
          setSaved(ok ? "ok" : "failed");
        }}
      >
        <h1 className="text-2xl font-bold">{t("practice.run.endTitle")}</h1>
        <p className="text-muted">{t("practice.run.endBody", { m: minutes })}</p>
        {(live.games?.length ?? 0) > 0 && (
          <p className="text-sm font-semibold">
            {t("practice.games.title")}: <span className="font-mono tabular-nums">{live.games!.filter((g) => g.won).length}–{live.games!.filter((g) => !g.won).length}</span>
          </p>
        )}
        <ul className="flex flex-col gap-1 text-sm">
          {live.blocks.map((b, i) => {
            const k = live.counts[i];
            const ms = blockMs(live, i, now);
            if (ms < 6000 && !(k && k.hits + k.misses)) return null;
            return (
              <li key={b.id} className="flex justify-between gap-2">
                <span>{b.title}</span>
                <span className="tabular-nums text-muted">
                  {clock(ms)}
                  {k && k.hits + k.misses > 0 && ` · ${k.hits}/${k.hits + k.misses}`}
                </span>
              </li>
            );
          })}
        </ul>
        <textarea className="field" rows={3} autoFocus maxLength={1000} placeholder={t("practice.run.notePh")} aria-label={t("practice.run.notePh")} value={note} onChange={(e) => setNote(e.target.value)} />
        {saved === "failed" && <p className="text-meta text-danger" role="alert">{t("practice.log.failed")}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-md btn-primary" disabled={busy}>{busy ? t("common.saving") : t("practice.run.save")}</button>
          <button
            type="button"
            className="btn btn-md btn-outline"
            onClick={() => {
              if (wasRunning) togglePause();
              setEnding(false);
            }}
          >
            {t("practice.run.keepGoing")}
          </button>
          <button
            type="button"
            className="btn btn-md btn-ghost text-danger"
            onClick={() => {
              if (!window.confirm(t("practice.run.discardConfirm"))) return;
              clearLive();
              setEnding(false);
              setNote("");
            }}
          >
            {t("practice.run.discard")}
          </button>
        </div>
      </form>,
    );
  }

  return shell(
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold">{live.name ?? t("practice.runningFree")}</span>
        <span className="flex items-center gap-1">
          <span className="tabular-nums text-muted">{t("practice.run.total", { time: clock(totalMs(live, now)) })}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            aria-pressed={sound}
            title={t("practice.run.sound")}
            onClick={() => soundStore.set(!sound)}
          >
            {sound ? <Icon name="bell" /> : <Icon name="bellOff" />} <span className="sr-only">{t("practice.run.sound")}</span>
          </button>
          {live.blocks.length > 1 && (
            <button type="button" className={`btn btn-sm ${auto ? "btn-outline" : "btn-ghost"}`} aria-pressed={auto} title={t("practice.run.autoHint")} onClick={() => autoStore.set(!auto)}>
              <Icon name="skipForward" /> {t("practice.run.auto")}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-ghost" title={t("practice.run.fullscreen")} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
            <Icon name="expand" /> <span className="sr-only">{t("practice.run.fullscreen")}</span>
          </button>
          <Link href="/practice" className="btn btn-sm btn-ghost" aria-label={t("practice.run.leave")} title={t("practice.run.leave")}><Icon name="close" /></Link>
        </span>
      </div>

      {live.blocks.length > 1 && (
        <div className="flex gap-1" aria-hidden="true">
          {live.blocks.map((b, i) => (
            <button key={b.id} type="button" tabIndex={-1} title={b.title} onClick={() => goTo(i)} className="flex h-6 flex-1 items-center">
              <span className={`h-1.5 w-full rounded-[1px] ${i < live.index ? "bg-brand/60" : i === live.index ? "bg-brand" : "bg-surface-2"}`} />
            </button>
          ))}
        </div>
      )}

      <section className={`card flex flex-col items-center gap-1.5 p-4 text-center sm:gap-2 sm:p-5 ${timeUp ? "border-warning" : ""}`}>
        {/* Said once each (round 1625): the whole card used to be read out again with every second of the clock. */}
        <p className="sr-only" aria-live="polite">{timeUp ? t("practice.run.timeUp") : paused ? t("practice.run.paused") : block!.title}</p>
        {live.blocks.length > 1 && <p className="text-meta text-muted">{t("practice.run.block", { i: live.index + 1, n: live.blocks.length })}</p>}
        <h1 className="title-plain text-2xl font-bold leading-tight sm:text-3xl">{block!.title}</h1>
        <p className={`font-mono text-6xl font-bold tabular-nums sm:text-8xl ${timeUp ? "text-warning" : paused ? "text-muted" : ""}`} role="timer">
          {limit > 0 ? (timeUp ? `+${clock(spent - limit)}` : clock(limit - spent)) : clock(spent)}
        </p>
        {limit > 0 && (
          <div className="h-2 w-full max-w-md overflow-hidden rounded-[1px] bg-surface-2">
            <div className="h-full bg-brand" style={{ width: `${Math.min(100, (spent / limit) * 100)}%` }} />
          </div>
        )}
        {paused && <p className="font-semibold text-muted">{t("practice.run.paused")}</p>}
        {timeUp && <p className="font-semibold text-warning">{t("practice.run.timeUp")}</p>}
        {limit > 0 && <button type="button" className="btn btn-sm btn-ghost" onClick={addMinute}>+1 {t("practice.run.min")}</button>}
        {sound && locked && <p className="text-meta text-muted">{t("practice.run.soundLocked")}</p>}
        {block!.note && <p className="max-w-xl text-body">{block!.note}</p>}
        {block!.link && <PracticeLink href={block!.link}>{t("practice.run.openLink")}</PracticeLink>}
      </section>

      <section className="card flex flex-col gap-1 px-4 py-3">
        <h2 className="text-sm font-bold text-muted">{t("practice.run.cues")}</h2>
        <Cues goals={p.doc.goals} big />
      </section>

      {block!.count && (
        <section className="grid grid-cols-2 gap-3">
          <button type="button" className="hit-key flex-col gap-0 py-2 text-success sm:py-4" onClick={() => count("hits")}>
            <span className="text-4xl font-bold tabular-nums">{c.hits}</span>
            <span className="text-sm">{t("practice.run.hit")} (J)</span>
          </button>
          <button type="button" className="hit-key flex-col gap-0 py-2 text-danger sm:py-4" onClick={() => count("misses")}>
            <span className="text-4xl font-bold tabular-nums">{c.misses}</span>
            <span className="text-sm">{t("practice.run.miss")} (K)</span>
          </button>
          <p className="col-span-2 flex items-center justify-center gap-3 text-sm text-muted">
            {tries > 0 && <span className="tabular-nums">{t("practice.run.rate", { rate: pctText(c.hits / tries), n: tries })}</span>}
            {(c.best ?? 0) > 1 && <span className="tabular-nums">{t("practice.run.streak", { n: c.run ?? 0, best: c.best ?? 0 })}</span>}
            {c.hits > 0 && <button type="button" className="link" onClick={() => count("hits", -1)}>{t("practice.run.undo")} {t("practice.run.hit")}</button>}
            {c.misses > 0 && <button type="button" className="link" onClick={() => count("misses", -1)}>{t("practice.run.undo")} {t("practice.run.miss")}</button>}
          </p>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className="btn btn-md btn-outline" disabled={live.index === 0} onClick={() => goTo(live.index - 1)}><Icon name="arrowLeft" /> {t("practice.run.prev")}</button>
        <button type="button" className="btn btn-md btn-outline min-w-28" onClick={togglePause}>{paused ? <><Icon name="triangleRight" /> {t("practice.run.resume")}</> : <><Icon name="pause" /> {t("practice.run.pause")}</>}</button>
        {next ? (
          <button type="button" className={`btn btn-md ${timeUp ? "btn-primary" : "btn-outline"}`} onClick={() => goTo(live.index + 1)}>{t("practice.run.next")} <Icon name="arrowRight" /></button>
        ) : (
          <button type="button" className={`btn btn-md ${timeUp ? "btn-primary" : "btn-outline"}`} onClick={startEnding}>{t("practice.run.end")}</button>
        )}
      </div>
      <p className="text-center text-meta text-muted">
        {next ? t("practice.run.nextUp", { title: next.title }) : live.blocks.length > 1 ? t("practice.run.last") : ""}
      </p>
      {next && (
        <button type="button" className="btn btn-sm btn-outline self-center" onClick={startEnding}>
          <Icon name="stop" /> {t("practice.run.end")}
        </button>
      )}

      <GameTracker live={live} />

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
        <p className="hidden text-meta text-muted sm:block">{t("practice.keys")}</p>

      </div>
    </>,
  );
}
