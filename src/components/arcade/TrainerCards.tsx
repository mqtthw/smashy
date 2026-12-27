"use client";
// What the ten-try trainers share around a round (round 1625): the card before it, the score card after it, and the
// button that goes on (Next, Play again). Before, each trainer had its own copy, and going on needed the mouse, a
// thumb on the button or the keyboard: a controller had to be handed to the page with Start after every single try.
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Confetti, Pips } from "@/components/arcade/ArcadeBits";
import Icon from "@/components/ui/Icon";
import { listen } from "@/lib/controllerHub";
import { padEdges, toPad } from "@/lib/gamepad";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";

/** The line a result's button reads out when it takes the focus (put this id on the result's words). */
export const SAID = "arcade-said";
const STAGE = ".arcade-stage-screen";

/**
 * The button that goes on. It takes the focus when it appears (unless `quiet`), so Enter and Space go on; so do a
 * controller's buttons and, with `stage`, a tap on the picture. For the first `guard` milliseconds, and while a key is
 * still held down, none of those count: the press that ended the try must not also skip what it says about it. Once
 * the button is gone the focus moves to the picture rather than back to the top of the page.
 */
export function GoButton({ onGo, guard = 300, quiet = false, stage = false, describedBy, className, children }: { onGo: () => void; guard?: number; quiet?: boolean; stage?: boolean; describedBy?: string; className: string; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(onGo);
  useLayoutEffect(() => {
    latest.current = onGo;
  });
  // Before the browser can send another key: the button has the focus from the moment it's drawn.
  useLayoutEffect(() => {
    const shownAt = performance.now();
    const tooSoon = () => performance.now() - shownAt < guard;
    let gone = false;
    // Drawn at once: a controller is read inside a screen frame, and the old try's own frame loop must be stopped
    // before it takes the new one for its own.
    const go = () => {
      if (gone) return;
      gone = true;
      flushSync(() => latest.current());
    };
    let pressed = false; // whether Space went down since the button showed
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.ctrlKey || e.metaKey || e.altKey) return;
      const on = e.target instanceof HTMLElement ? e.target.closest("a, button, input, select, textarea, summary") : null;
      if (on && on !== button.current && !on.matches(STAGE)) return; // another control has the focus
      if (e.repeat || tooSoon()) {
        e.preventDefault();
        return;
      }
      pressed = true;
      if (on !== button.current) {
        e.preventDefault();
        go();
      }
    };
    // Letting go of Space presses a focused button, even when the key went down before the button was there.
    const onLift = (e: KeyboardEvent) => {
      if (e.key === " " && e.target === button.current && !pressed) e.preventDefault();
    };
    const stop = listen("game", (now, was) => {
      const edge = padEdges(toPad(now), toPad(was));
      if ((edge.a || edge.other) && !tooSoon()) go();
    });
    if (!quiet) {
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onLift, true);
    }
    // A tap on the picture, begun after the result showed (lifting the press that ended the try isn't one).
    const picture = stage ? document.querySelector(STAGE) : null;
    let tapped = false;
    const onDown = () => {
      tapped = !tooSoon();
    };
    const onTap = () => tapped && go();
    picture?.addEventListener("pointerdown", onDown);
    picture?.addEventListener("click", onTap);
    return () => {
      stop();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onLift, true);
      picture?.removeEventListener("pointerdown", onDown);
      picture?.removeEventListener("click", onTap);
    };
  }, [guard, quiet, stage]);
  useLayoutEffect(() => {
    const b = button.current;
    return () => {
      if (document.activeElement !== b) return;
      queueMicrotask(() => {
        if (document.activeElement === document.body) document.querySelector<HTMLElement>(STAGE)?.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <button ref={button} type="button" onClick={onGo} autoFocus={!quiet} aria-describedby={describedBy} className={className}>
      {children}
    </button>
  );
}

/**
 * Calls back when the tab is shown again after being hidden. The browser stops drawing a hidden tab, so a try left
 * half way came back as a miss; the trainers deal a new one instead.
 */
export function useBackFromAway(onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    let away = document.hidden;
    const change = () => {
      const back = away && !document.hidden;
      away = document.hidden;
      if (back) flushSync(() => latest.current()); // before the next screen frame judges the old try
    };
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
}

/** Before a round: Play first, then how it goes, so a small phone shows the button without scrolling. */
export function StartCard({ how, best, total, onPlay, style, children }: { how: string; best: number; total: number; onPlay: () => void; style: CSSProperties; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
      <div className="flex flex-wrap items-center gap-3">
        <GoButton onGo={onPlay} quiet className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} <Icon name="arrowRight" /></GoButton>
        {best > 0 && <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: best, total })}</span>}
        {children}
      </div>
      <p className="text-sm">{how}</p>
    </div>
  );
}

/** "New best!", with sparks. */
export function NewBest() {
  const t = useT();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => hitSpark(ref.current, { big: true }), []);
  return <p ref={ref} className="cheer badge mt-2 border border-success text-success">{t("history.arcade.hl.newBest")}</p>;
}

/** After a round: the score, a new best if it is one (`before`: the best when the round began), and the tries. */
export function EndCard({ results, rank, detail, best, before, onAgain, onShare, style, actions, children }: { results: boolean[]; rank: string; detail?: ReactNode; best: number; before: number; onAgain: () => void; onShare: () => void; style: CSSProperties; actions?: ReactNode; children: ReactNode }) {
  const t = useT();
  const total = results.length;
  const score = results.filter(Boolean).length;
  return (
    <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" style={style}>
      {score >= 8 && <Confetti />}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div id={SAID} role="status">
          <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{total}</span></p>
          <p className="mt-1 text-lg font-bold">{rank}</p>
          {detail}
          {before > 0 && best > before && <NewBest />}
        </div>
        <Pips results={results} total={total} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <GoButton onGo={onAgain} guard={700} describedBy={SAID} className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} <Icon name="arrowRight" /></GoButton>
        <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: best, total })}</span>
        <button type="button" onClick={onShare} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
        {actions}
      </div>
      <ul className="flex flex-col gap-0.5 text-sm">{children}</ul>
    </div>
  );
}
