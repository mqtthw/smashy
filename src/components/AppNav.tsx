"use client";

import IntentLink from "@/components/ui/IntentLink";
import { DOCK_FIXED, DOCK_KEY, NAV_TABS, readDock } from "@/lib/navTabs";
import { useStoredState } from "@/lib/useStoredState";
import { isTabActive } from "@/lib/navActive";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import LanguageSwitch from "./LanguageSwitch";
import { DISCORD_INVITE } from "@/lib/contact";
import Icon from "@/components/ui/Icon";
import { ThemeButton } from "./ui/ThemeToggle";
import { useT } from "@/lib/i18n/client";
import NotificationBadge from "./social/NotificationBadge";
import MessageBadge from "./messages/MessageBadge";

// The tabs are in lib/navTabs.ts; on phones only the ones picked for the bottom bar show (round 1039).

function TabList({ pathname }: { pathname: string | null }) {
  const t = useT();
  // The tapped tab lights up the moment it's tapped (round 553), not when its page has arrived. It
  // remembers which page it was tapped on, so once the address changes the real one takes over.
  const [tapped, setTapped] = useState<{ href: string; on: string | null } | null>(null);
  const shown = tapped && tapped.on === pathname ? tapped.href : pathname;
  const [stored] = useStoredState(DOCK_KEY, "");
  const dock = readDock(stored || null);
  return (
    <ul className="flex justify-around md:flex-col md:gap-1 md:px-3">
      {NAV_TABS.map((tab) => {
        const active = isTabActive(shown, tab.href);
        return (
          <li key={tab.href} className={tab.href === DOCK_FIXED || dock.includes(tab.href) ? undefined : "hidden md:block"}>
            <IntentLink
              href={tab.href}
              onClick={() => setTapped({ href: tab.href, on: pathname })}
              title={t(tab.label)}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 px-2 py-1.5 text-xs md:justify-center md:rounded-full md:py-2 md:hover:bg-surface lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base ${
                active ? "font-bold text-foreground" : "text-muted"
              }`}
            >
              {/* The current tab's icon sits in a glossy red bubble (round 487). */}
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full ${
                  active ? "bg-[#d4231a] text-white" : ""
                }`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className={active ? "h-5 w-5 fill-current" : "h-6 w-6 fill-current"}>
                  <path d={tab.icon} fillRule="evenodd" />
                </svg>
              </span>
              <span className="md:sr-only lg:not-sr-only">{t(tab.label)}</span>
              {tab.href === "/profile" && <NotificationBadge className="absolute -mt-1 ml-5 md:ml-6 lg:static lg:ml-auto" />}
              {tab.href === "/messages" && <MessageBadge className="absolute -mt-1 ml-5 md:ml-6 lg:static lg:ml-auto" />}
            </IntentLink>
          </li>
        );
      })}
    </ul>
  );
}

// Reading the URL can't happen at build time on pages like /events/[slug],
// so the highlighted tab streams in; until then the tabs render unhighlighted.
function ActiveTabList() {
  return <TabList pathname={usePathname()} />;
}

/** `accounts`: other saved accounts for one-tap switching (server-rendered, round 701; empty when none). */
export default function AppNav({ accounts }: { accounts?: React.ReactNode }) {
  const t = useT();
  // Phones: the floating dock's own height, as --dock-h, so full-screen pages like Reels end right
  // above it (the h-above-dock rule in globals.css). It varies with the phone's text size, so it's
  // measured instead of guessed (rounds 714–715). Only its height: where it sits is worked out in CSS,
  // which is more reliable in the iPhone app than reading positions here.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--dock-h", `${Math.ceil(nav.getBoundingClientRect().height)}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);
  return (
    <nav
      ref={navRef}
      aria-label={t("nav.main")}
      // Phones: a floating frosted-glass dock above the home-bar strip. Bigger screens: a side bar.
      className="app-dock fixed inset-x-3 bottom-(--dock-gap) z-10 rounded-3xl glass-bar shadow-[0_10px_26px_rgb(80_10_8/0.25)] print:hidden
                 md:sticky md:flex md:flex-col md:top-0 md:bottom-auto md:inset-x-auto md:h-screen md:w-20 md:shrink-0 md:rounded-none md:border-0 md:border-r md:border-line md:bg-transparent md:shadow-none md:backdrop-blur-none lg:w-56"
    >
      <IntentLink href="/" aria-label={t("nav.home")} className="hidden py-6 text-center md:block lg:px-5 lg:text-left">
        <span className="inline-block text-3xl lg:hidden"><Logo markOnly className="" /></span>
        <span className="hidden text-4xl lg:inline-block"><Logo className="" /></span>
      </IntentLink>
      <Suspense fallback={<TabList pathname={null} />}>
        <ActiveTabList />
      </Suspense>
      <div className="hidden md:mt-auto md:flex md:flex-col">
        {/* The Smashy Discord (round 812), for everyone: a new member had to ask whether there was one. */}
        <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" title={t("people.profile.discord")} className="flex items-center justify-center gap-2 p-3 text-sm font-semibold text-muted hover:text-foreground lg:justify-start lg:px-5 lg:py-2">
          <Icon name="chat" className="text-lg" />
          <span className="md:max-lg:sr-only">{t("people.profile.discord")} ↗︎</span>
        </a>
        {accounts}
        {/* In the narrow icon sidebar (tablets) only the globe shows; the language list sits invisibly over it. */}
        {/* Language and light/dark together (round 773), for everyone: no account needed for either. */}
        <div className="md:mb-4 md:flex md:flex-col md:items-center lg:mb-0 lg:flex-row lg:justify-between lg:px-5 lg:pb-4 lg:pt-4">
          <LanguageSwitch
            className="md:relative md:justify-center md:p-3 lg:justify-start lg:p-0"
            selectClassName="md:max-lg:absolute md:max-lg:inset-0 md:max-lg:max-w-none md:max-lg:opacity-0"
          />
          {/* The menu skin is one dark look, so the Light/Dark button hides under it (round 932). */}
          <ThemeButton className="skin-old md:p-3 lg:p-0" labelClassName="md:max-lg:sr-only" />
        </div>
      </div>
    </nav>
  );
}
