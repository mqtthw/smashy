"use client";
// Coming back to the Feed (or the Arcade, Events, Play) puts you where you were, like a phone app's tabs (round 1018; a
// tester on Android went Feed → Arcade → a game → the Feed tab and had to scroll all the way down again). The pages
// stay alive between visits, but following a link always scrolled to the top. This keeps each of those pages' last
// resting place for this tab (half an hour), and puts it back when you arrive from another page. Tapping the tab
// you're already on still does what it did. A fresh load of the page, and the browser's own back button, are left to
// the browser.
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** The pages that remember their place: the ones you go back to from somewhere else. */
const PLACES = new Set(["/", "/events", "/play", "/arcade"]);
const KEEP_MS = 30 * 60 * 1000;
const KEY = "smashy-scroll";

type Saved = Record<string, { y: number; at: number }>;
function read(): Saved {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

export default function ScrollMemory() {
  const pathname = usePathname();
  const before = useRef<string | null>(null);
  const popped = useRef(false);

  // Remember where each of those pages comes to rest (a pause after scrolling, so the jump to the top of the next
  // page right after a tap never counts for the page you left).
  useEffect(() => {
    let timer = 0;
    const settle = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const path = location.pathname;
        if (!PLACES.has(path)) return;
        const saved = read();
        saved[path] = { y: Math.round(window.scrollY), at: Date.now() };
        try {
          sessionStorage.setItem(KEY, JSON.stringify(saved));
        } catch {}
      }, 250);
    };
    const pop = () => (popped.current = true);
    window.addEventListener("scroll", settle, { passive: true });
    window.addEventListener("popstate", pop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", settle);
      window.removeEventListener("popstate", pop);
    };
  }, []);

  useEffect(() => {
    const from = before.current;
    before.current = pathname;
    const wasPop = popped.current;
    popped.current = false;
    if (from === null || from === pathname || wasPop || !PLACES.has(pathname)) return;
    const spot = read()[pathname];
    if (!spot || spot.y < 40 || Date.now() - spot.at > KEEP_MS) return;
    // Put it back once the page is tall enough, trying for up to a second; a touch, wheel or key stops it, so it
    // never fights someone who has already started scrolling.
    let stop = false;
    const quit = () => (stop = true);
    const opts = { passive: true, once: true } as const;
    window.addEventListener("touchstart", quit, opts);
    window.addEventListener("wheel", quit, opts);
    window.addEventListener("keydown", quit, opts);
    const until = performance.now() + 1000;
    let id = requestAnimationFrame(function go() {
      if (stop) return;
      if (document.documentElement.scrollHeight - window.innerHeight >= spot.y - 2) window.scrollTo(0, spot.y);
      if (Math.abs(window.scrollY - spot.y) > 2 || performance.now() < until - 700) {
        if (performance.now() < until) id = requestAnimationFrame(go);
      }
    });
    return () => {
      stop = true;
      cancelAnimationFrame(id);
      window.removeEventListener("touchstart", quit);
      window.removeEventListener("wheel", quit);
      window.removeEventListener("keydown", quit);
    };
  }, [pathname]);

  return null;
}
