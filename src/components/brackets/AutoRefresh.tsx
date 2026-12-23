"use client";
// Reloads the page's data every `seconds` while the tab is visible (round 1071: the start.gg commentator page follows
// the set on stream as results come in; brackets from start.gg and parry.gg too). Renders nothing.
// Round 1625: unlocking the phone, or getting the connection back, shows what's new at once if it's been that long;
// and nothing is asked for while offline, when a failed refresh would swap the bracket for the browser's error page.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export default function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const last = useRef(0); // kept while the page is hidden behind another one
  useEffect(() => {
    const every = seconds * 1000;
    if (!last.current) last.current = Date.now(); // the page has just loaded: it's fresh
    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last.current < every - 500) return;
      last.current = Date.now();
      router.refresh();
    };
    check();
    const t = setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [router, seconds]);
  return null;
}
