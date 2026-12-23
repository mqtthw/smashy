"use client";
// Small helpers for the practice screens (round 1625): keeping half-written words, and full-screen pages that really
// cover the site for everyone.
import { useCallback, useEffect, useState, type RefObject } from "react";

const PRE = "smashy.practice.draft.";

/** Something half-written, kept until this browser tab closes: another practice tab or a reload doesn't lose it. */
export function readDraft<T>(key: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(PRE + key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
export function keepDraft(key: string, value: unknown) {
  try {
    if (value === null || value === "") window.sessionStorage.removeItem(PRE + key);
    else window.sessionStorage.setItem(PRE + key, JSON.stringify(value));
  } catch {
    /* not kept */
  }
}

/** A text box's words, kept as a draft under `key` (null: an ordinary state). Setting "" forgets it. */
export function useDraft(key: string | null, initial = ""): [string, (v: string) => void] {
  const [text, setText] = useState(() => {
    const was = key && typeof window !== "undefined" ? readDraft<unknown>(key) : null;
    return typeof was === "string" ? was : initial;
  });
  const set = useCallback(
    (v: string) => {
      setText(v);
      if (key) keepDraft(key, v);
    },
    [key],
  );
  return [text, set];
}

/**
 * The timer and the glance window lie over the whole site. While one is open, what's behind it can't be reached with
 * Tab or read out: before, the keyboard went into menus nobody could see.
 */
export function useCoversPage(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const covered: HTMLElement[] = [];
    // Once the page has settled: marking parts React is still waking up makes it complain that they changed.
    let timer = 0;
    const settle = () => (timer = window.setTimeout(cover, 500));
    const cover = () => {
      for (let el: HTMLElement | null = ref.current; el && el !== document.body; el = el.parentElement) {
        for (const other of el.parentElement?.children ?? []) {
          if (other === el || !(other instanceof HTMLElement) || other.inert || !(other.matches("a[href]") || other.querySelector("a[href]"))) continue;
          other.setAttribute("inert", "");
          covered.push(other);
        }
      }
    };
    if (document.readyState === "complete") settle();
    else window.addEventListener("load", settle, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", settle);
      covered.forEach((el) => el.removeAttribute("inert"));
    };
  }, [ref, on]);
}
