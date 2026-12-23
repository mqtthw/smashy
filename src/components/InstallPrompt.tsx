"use client";

import Icon from "@/components/ui/Icon";
import { inNativeApp } from "@/lib/nativeApp";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { inFrame } from "@/lib/embed";
import { useT } from "@/lib/i18n/client";
import { getStreamDock, getStreamDockOnServer, subscribeStreamDock } from "@/lib/streamDock";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/contact";

const VISITS_KEY = "smashy-visits";
const DISMISSED_KEY = "smashy-install-dismissed"; // when it was closed (ms); asks again after 30 days
const SHOW_FROM_VISIT = 3; // round 887: from the 3rd visit (was 2nd); with the tab bar it covered a quarter of a phone screen
/**
 * The only pages it shows on (round 826): the Feed and the Events list, the two people come back to.
 * On every page it stacked on the bottom menu and covered a fifth of a phone screen, over clips on
 * Reels and over buttons elsewhere.
 */
export const SHOWS_ON = /^\/(events)?$/;

/** Which store this phone gets apps from: iPhones and iPads (any browser) the App Store, Android Google Play. */
export function storeFor(ua: string, maxTouchPoints = 0): "apple" | "google" | null {
  if (/iPhone|iPad|iPod/.test(ua)) return "apple";
  // iPads ask for the desktop site and say "Macintosh"; only they have a touch screen.
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return "apple";
  if (/Android/.test(ua)) return "google";
  return null;
}

/**
 * "Get the Smashy app" for phone users from their second visit (round 642, Matthew: the store apps
 * replace "add it to your home screen"): a button to the App Store on iPhones and iPads, to Google Play
 * on Android. Never shown inside the app, and closing it hides it for 30 days.
 */
export default function InstallPrompt() {
  const t = useT();
  const pathname = usePathname();
  const { stream } = useSyncExternalStore(subscribeStreamDock, getStreamDock, getStreamDockOnServer);
  const [store, setStore] = useState<null | "apple" | "google">(null);

  useEffect(() => {
    const phone = window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 768;
    if (!phone || inFrame() || inNativeApp()) return;
    const which = storeFor(navigator.userAgent, navigator.maxTouchPoints);
    if (!which) return;
    // The browser's own "Install" mini-bar would offer the home screen shortcut instead of the app.
    const quiet = (e: Event) => e.preventDefault();
    window.addEventListener("beforeinstallprompt", quiet);
    // Count visits (once per browser session).
    let visits = 0;
    try {
      visits = Number(window.localStorage.getItem(VISITS_KEY) ?? 0) || 0;
      if (!window.sessionStorage.getItem(VISITS_KEY)) {
        window.sessionStorage.setItem(VISITS_KEY, "1");
        visits += 1;
        window.localStorage.setItem(VISITS_KEY, String(visits));
      }
    } catch {}
    let dismissed = 0;
    try {
      dismissed = Number(window.localStorage.getItem(DISMISSED_KEY) ?? 0) || 0;
    } catch {}
    const timer = visits >= SHOW_FROM_VISIT && Date.now() - dismissed >= 30 * 86400e3 ? setTimeout(() => setStore(which), 4000) : null;
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", quiet);
    };
  }, []);

  // Nor on top of a stream playing in the corner (round 1625): both sit just above the bottom menu.
  if (!store || stream || !SHOWS_ON.test(pathname ?? "")) return null;
  const close = () => {
    setStore(null);
    try {
      window.localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {}
  };

  return (
    // One compact row (round 826): the title, and the reason in one line that trims itself on narrow phones.
    // It sits on the menu's measured height, so large text doesn't push the menu under it (round 1625). Not a
    // "dialog" to screen readers: it opens by itself and the page stays usable.
    <div role="region" aria-label={t("ui.install.title")} className="fixed inset-x-3 bottom-[calc(var(--dock-gap)+var(--dock-h,4.5rem)+0.5rem)] toast-in z-40 flex items-center gap-2.5 pop-panel px-2.5 py-2 md:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-[4px] max-[359px]:hidden" />
      {/* Large text or a small phone: the button drops under the words instead of covering them (round 1625). */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-20 leading-tight">
          <p className="text-sm font-bold">{t("ui.install.title")}</p>
          <p className="truncate text-xs text-muted max-[359px]:hidden">{t("ui.install.storeBody")}</p>
        </div>
        <a href={store === "apple" ? APP_STORE_URL : PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={close} className="btn btn-sm btn-primary shrink-0">
          {store === "apple" ? t("ui.getApp.appStore") : t("ui.getApp.googlePlay")}
        </a>
      </div>
      {/* A thumb-sized target (40 px, round 1022; it was about 24 px), pulled in with negative margins so the
          banner doesn't grow. */}
      <button type="button" onClick={close} aria-label={t("ui.install.notNow")} className="-my-2 -mr-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-[3px] text-muted hover:bg-surface"><Icon name="close" /></button>
    </div>
  );
}
