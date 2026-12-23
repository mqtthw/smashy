"use client";
// Moving between pages (round 1625). Two quiet things, both only after a tap on a link:
// - the new page fades up from half strength in under a fifth of a second, so it doesn't snap in;
// - if the page takes a moment, a thin red-to-gold bar runs along the top, so a tap never seems ignored.
// Mounted once in the layout, in Suspense: it reads the page's address.
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { startsPageChange } from "@/lib/pageWait";

/** Give up on the bar after this long: the tap led nowhere, or the connection is gone. */
const GIVE_UP_MS = 12_000;

export default function PageMotion() {
  const pathname = usePathname();
  const address = `${pathname}?${useSearchParams()}`;
  // The address the bar was started on: once it changes, the page has arrived and the bar is over.
  const [waitingOn, setWaitingOn] = useState<string | null>(null);
  // Forgotten on arrival, or Back to that page within the give-up time would show the bar again.
  if (waitingOn !== null && waitingOn !== address) setWaitingOn(null);
  const shown = useRef(pathname);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      const modified = e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (startsPageChange({ href: a.href, target: a.target, download: a.hasAttribute("download"), modified, handled: e.defaultPrevented }, location.href)) setWaitingOn(address);
    };
    // On window, after React has had the click: by then a <Link> has taken it over.
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [address]);

  useEffect(() => {
    if (waitingOn === null) return;
    const timer = setTimeout(() => setWaitingOn(null), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [waitingOn]);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Opacity only: moving <main> would drag along anything fixed inside it.
    document.getElementById("main")?.animate?.([{ opacity: 0.5 }, { opacity: 1 }], { duration: 170, easing: "ease-out" });
  }, [pathname]);

  return waitingOn === address ? <div className="page-wait" aria-hidden="true" /> : null;
}
