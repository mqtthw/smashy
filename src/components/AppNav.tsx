"use client";

import IntentLink from "@/components/ui/IntentLink";
import { DOCK_FIXED, DOCK_KEY, NAV_TABS, SIDE_MENU, SIDE_TOP, isGroup, readDock, type NavTab } from "@/lib/navTabs";
import { useStoredState } from "@/lib/useStoredState";
import { isTabActive } from "@/lib/navActive";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import LanguageSwitch from "./LanguageSwitch";
import { DISCORD_INVITE } from "@/lib/contact";
import Icon from "@/components/ui/Icon";
import { useT } from "@/lib/i18n/client";
import NotificationBadge from "./social/NotificationBadge";
import MessageBadge from "./messages/MessageBadge";

// The tabs are in lib/navTabs.ts: phones show the ones picked for the bottom bar (round 1039), bigger screens the
// grouped side bar (round 1311).

function TabIcon({ path, active, small = false }: { path: string; active: boolean; small?: boolean }) {
  // The current tab's icon sits in a glossy red bubble (round 487).
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${small ? "h-7 w-7" : "h-9 w-9"} ${active ? "bg-[#d4231a] text-white" : ""}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`fill-current ${small ? "h-4 w-4" : active ? "h-5 w-5" : "h-6 w-6"}`}>
        <path d={path} fillRule="evenodd" />
      </svg>
    </span>
  );
}

const SIDE_ROW = "flex w-full items-center justify-center gap-3 rounded-full px-2 py-2 hover:bg-surface lg:justify-start lg:px-3 lg:text-base";

function TabList({ pathname }: { pathname: string | null }) {
  const t = useT();
  // The tapped tab lights up the moment it's tapped (round 553), not when its page has arrived. It
  // remembers which page it was tapped on, so once the address changes the real one takes over.
  const [tapped, setTapped] = useState<{ href: string; on: string | null } | null>(null);
  const shown = tapped && tapped.on === pathname ? tapped.href : pathname;
  const [stored] = useStoredState(DOCK_KEY, "");
  const dock = readDock(stored || null);
  // The side bar's "Learn" and "Watch" (round 1311): open while you're on one of their pages, or once clicked.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const tap = (href: string) => () => setTapped({ href, on: pathname });

  const sideLink = (tab: NavTab, child = false) => {
    const active = isTabActive(shown, tab.href);
    return (
      <li key={tab.href}>
        <IntentLink
          href={tab.href}
          onClick={tap(tab.href)}
          title={t(tab.label)}
          aria-current={active ? "page" : undefined}
          className={`${SIDE_ROW} ${child ? "lg:py-1 lg:pl-6 lg:text-sm" : ""} ${active ? "font-bold text-foreground" : "text-muted"}`}
        >
          <TabIcon path={tab.icon} active={active} small={child} />
          <span className="sr-only lg:not-sr-only">{t(tab.label)}</span>
        </IntentLink>
      </li>
    );
  };

  return (
    <>
      {/* Phones: the bottom bar, the tabs each person picked (round 1039) and Profile. */}
      <ul className="flex justify-around md:hidden">
        {NAV_TABS.filter((tab) => tab.href === DOCK_FIXED || dock.includes(tab.href)).map((tab) => {
          const active = isTabActive(shown, tab.href);
          return (
            <li key={tab.href}>
              <IntentLink
                href={tab.href}
                onClick={tap(tab.href)}
                title={t(tab.label)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 text-xs ${active ? "font-bold text-foreground" : "text-muted"}`}
              >
                <TabIcon path={tab.icon} active={active} />
                <span>{t(tab.label)}</span>
                {tab.href === "/profile" && <NotificationBadge className="absolute -mt-1 ml-5" />}
                {tab.href === "/messages" && <MessageBadge className="absolute -mt-1 ml-5" />}
              </IntentLink>
            </li>
          );
        })}
      </ul>
      {/* Bigger screens: Search, Messages and Profile as three buttons, then the short list. */}
      <ul className="hidden md:flex md:flex-col md:items-center md:gap-1 md:px-3 md:pb-2 lg:flex-row lg:gap-2 lg:px-4">
        {SIDE_TOP.map((tab) => {
          const active = isTabActive(shown, tab.href);
          return (
            <li key={tab.href}>
              <IntentLink
                href={tab.href}
                onClick={tap(tab.href)}
                title={t(tab.label)}
                aria-label={t(tab.label)}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-11 w-11 items-center justify-center rounded-full border border-line hover:bg-surface ${active ? "text-foreground" : "text-muted"}`}
              >
                <TabIcon path={tab.icon} active={active} />
                {tab.href === "/profile" && <NotificationBadge className="absolute -right-1 -top-1" />}
                {tab.href === "/messages" && <MessageBadge className="absolute -right-1 -top-1" />}
              </IntentLink>
            </li>
          );
        })}
      </ul>
      <ul className="hidden min-h-0 md:flex md:flex-col md:gap-1 md:overflow-y-auto md:px-3">
        {SIDE_MENU.map((entry) => {
          if (!isGroup(entry)) return sideLink(entry);
          const inside = entry.children.some((c) => isTabActive(shown, c.href));
          const open = toggled[entry.label] ?? inside;
          return (
            <li key={entry.label}>
              <button
                type="button"
                title={t(entry.label)}
                aria-expanded={open}
                onClick={() => setToggled((was) => ({ ...was, [entry.label]: !open }))}
                className={`${SIDE_ROW} ${inside ? "font-bold text-foreground" : "text-muted"}`}
              >
                <TabIcon path={entry.icon} active={inside && !open} />
                <span className="sr-only lg:not-sr-only">{t(entry.label)}</span>
                <span aria-hidden="true" className={`ml-auto hidden text-xs transition-transform lg:block ${open ? "rotate-90" : ""}`}>▶</span>
              </button>
              {open && <ul className="flex flex-col md:max-lg:rounded-3xl md:max-lg:bg-surface/60">{entry.children.map((c) => sideLink(c, true))}</ul>}
            </li>
          );
        })}
      </ul>
    </>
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
      <IntentLink href="/" aria-label={t("nav.home")} className="hidden py-5 text-center md:block lg:px-5 lg:text-left">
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
        {/* The language choice, for everyone: no account needed. */}
        <div className="md:mb-4 md:flex md:flex-col md:items-center lg:mb-0 lg:flex-row lg:justify-between lg:px-5 lg:pb-4 lg:pt-4">
          <LanguageSwitch
            className="md:relative md:justify-center md:p-3 lg:justify-start lg:p-0"
            selectClassName="md:max-lg:absolute md:max-lg:inset-0 md:max-lg:max-w-none md:max-lg:opacity-0"
          />
        </div>
      </div>
    </nav>
  );
}
