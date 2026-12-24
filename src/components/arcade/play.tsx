"use client";
// Small helpers the Arcade's puzzles and quizzes share (round 1625): where the keyboard goes when a question or a
// result appears, the sparks on a right answer, sharing a result, and the next game after one ends.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { markShared } from "@/lib/signupSource";
import { showToast } from "@/components/ui/Toaster";
import { dayNumber } from "@/lib/arcade";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";

/** How a scroll moves: at once for people who ask for less motion (scripts ignore the stylesheet's rule). */
export const glide = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * Text that takes the focus when it appears: the button just pressed is gone by then, which sent a keyboard back to
 * the top of the page and told a screen reader nothing. It scrolls into view too, or the box around it marked data-land.
 */
export function Land({ as = "div", on = true, scroll = true, className = "", children }: { as?: "div" | "h2" | "p"; on?: boolean; scroll?: boolean; className?: string; children: ReactNode }) {
  const Tag = as as "div";
  const ref = useRef<HTMLDivElement>(null);
  const wanted = useRef(on); // decided as it appears
  useEffect(() => {
    const el = ref.current;
    if (!wanted.current || !el) return;
    el.focus({ preventScroll: true });
    if (scroll) (el.closest("[data-land]") ?? el).scrollIntoView({ block: "nearest", behavior: glide() });
  }, [scroll]);
  return (
    // No ring: it isn't something to press (inline, over the site's own focus ring).
    <Tag ref={ref} tabIndex={-1} style={{ outline: "none" }} className={`arcade-reveal ${className}`}>
      {children}
    </Tag>
  );
}

/** Brings the newest guess and its hints into view: on a phone they landed behind the menu bar once the keyboard closed. */
export function useShowLast(count: number, on: boolean) {
  const last = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!on || !count) return;
    // After the keyboard and the room kept for the suggestions (useLift) are gone.
    const id = window.setTimeout(() => last.current?.scrollIntoView({ block: "nearest", behavior: glide() }), 350);
    return () => clearTimeout(id);
  }, [count, on]);
  return last;
}

/** Shares a result: the phone's own share sheet on a touch screen (as ui/ShareButton does), else copied. */
export async function shareResult(plain: string, copied: string, failed: string) {
  const text = markShared(plain);
  if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // closed the sheet
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast(copied);
  } catch {
    showToast(failed);
  }
}

/** A tab left open overnight gets the new day's puzzles when it's looked at again. `hold`: not in the middle of one. */
export function useFreshDay(day: number, hold = false) {
  const router = useRouter();
  useEffect(() => {
    const look = () => {
      if (!hold && document.visibilityState === "visible" && dayNumber(Date.now()) > day) router.refresh();
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [day, hold, router]);
}

// What to play after a game, in the shelves' order; the last leads back to the first.
const LOOPS: [string, MessageKey][][] = [
  [
    ["/arcade/sets", "history.arcade.sets.title"],
    ["/arcade/higher-lower", "history.arcade.hl.title"],
    ["/arcade/name", "history.arcade.name.title"],
    ["/arcade/stage", "history.arcade.stage.title"],
    ["/arcade/kill", "history.arcade.fq.kill.title"],
    ["/arcade/move", "history.arcade.fq.move.title"],
    ["/arcade/frames", "history.arcade.fq.frames.title"],
    ["/arcade/shield", "history.arcade.fq.shield.title"],
  ],
  [
    ["/arcade/punish", "history.arcade.punish.title"],
    ["/arcade/exchange", "history.arcade.exchange.title"],
  ],
];

/** A button to the next game, on a game's end card. */
export function NextGame({ after }: { after: string }) {
  const t = useT();
  const loop = LOOPS.find((l) => l.some(([href]) => href === after));
  if (!loop) return null;
  const [href, title] = loop[(loop.findIndex(([h]) => h === after) + 1) % loop.length];
  return (
    <Link href={href} className="btn btn-md btn-outline max-w-full whitespace-normal">
      {t(title)} <Icon name="arrowRight" />
    </Link>
  );
}
