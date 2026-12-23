"use client";

import IntentLink from "@/components/ui/IntentLink";
import { DOCK_FIXED, DOCK_KEY, NAV_TABS, SIDE_MENU, SIDE_TOP, isGroup, readDock, type NavTab } from "@/lib/navTabs";
import { useStoredState } from "@/lib/useStoredState";
import { isMenuActive, isTabActive, navSection } from "@/lib/navActive";
import { usePathname } from "next/navigation";
import { useNavSpot } from "./NavSpot";
import { Suspense, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import LanguageSwitch from "./LanguageSwitch";
import { DISCORD_INVITE } from "@/lib/contact";
import Icon from "@/components/ui/Icon";
import NavIcon from "@/components/ui/NavIcon";
import { useT } from "@/lib/i18n/client";
import NotificationBadge from "./social/NotificationBadge";
import MessageBadge from "./messages/MessageBadge";

// The tabs are in lib/navTabs.ts: phones show the ones picked for the bottom bar (round 1039), bigger screens the
// grouped side bar (round 1311).
// How it all looks (the gold plate, the joined buttons, the indented groups) is in app/look/nav.css.

function TabList({ pathname }: { pathname: string | null }) {
  const t = useT();
  // The tapped tab lights up the moment it's tapped (round 553), not when its page has arrived. It
  // remembers which page it was tapped on, so once the address changes the real one takes over.
  const [tapped, setTapped] = useState<{ href: string; on: string | null } | null>(null);
  const shown = tapped && tapped.on === pathname ? tapped.href : pathname;
  const spot = useNavSpot();
  const [stored] = useStoredState(DOCK_KEY, "");
  const dock = readDock(stored || null);
  // The side bar's "Learn" and "Watch" (round 1311): open while you're on one of their pages, or once clicked.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const tap = (href: string) => () => setTapped({ href, on: pathname });

  const sideLink = (tab: NavTab) => (
    <li key={tab.href}>
      <IntentLink href={tab.href} onClick={tap(tab.href)} title={t(tab.label)} aria-current={isMenuActive(shown, tab.href, spot) ? "page" : undefined} className="nav-row">
        <NavIcon icon={tab.icon} className="nav-ico" />
        <span className="nav-label">{t(tab.label)}</span>
      </IntentLink>
    </li>
  );

  return (
    <>
      {/* Phones: the bottom bar, the tabs each person picked (round 1039) and Profile. */}
      <ul className="dock-list">
        {NAV_TABS.filter((tab) => tab.href === DOCK_FIXED || dock.includes(tab.href)).map((tab) => (
          <li key={tab.href}>
            <IntentLink href={tab.href} onClick={tap(tab.href)} title={t(tab.label)} aria-current={isMenuActive(shown, tab.href, spot) ? "page" : undefined} className="dock-tab">
              <span className="dock-ico">
                <NavIcon icon={tab.icon} className="nav-ico" />
                {tab.href === "/profile" && <NotificationBadge className="nav-badge" />}
                {tab.href === "/messages" && <MessageBadge className="nav-badge" />}
              </span>
              <span className="dock-label">{t(tab.label)}</span>
            </IntentLink>
          </li>
        ))}
      </ul>
      {/* Bigger screens: Search, Messages and Profile as one three-part bar, then the short list. */}
      <ul className="nav-top">
        {SIDE_TOP.map((tab) => (
          <li key={tab.href}>
            <IntentLink href={tab.href} onClick={tap(tab.href)} title={t(tab.label)} aria-current={isMenuActive(shown, tab.href, spot) ? "page" : undefined} className="nav-key">
              <NavIcon icon={tab.icon} className="nav-ico" />
              <span className="sr-only">{t(tab.label)}</span>
              {tab.href === "/profile" && <NotificationBadge className="nav-badge" />}
              {tab.href === "/messages" && <MessageBadge className="nav-badge" />}
            </IntentLink>
          </li>
        ))}
      </ul>
      <ul className="nav-list">
        {SIDE_MENU.map((entry) => {
          if (!isGroup(entry)) return sideLink(entry);
          const inside = entry.children.some((c) => isTabActive(shown, c.href));
          const open = toggled[entry.label] ?? inside;
          return (
            <li key={entry.label}>
              {/* Closed around the page you're on, the group itself takes the gold plate (data-on); open, its entry does. */}
              <button
                type="button"
                title={t(entry.label)}
                aria-expanded={open}
                data-inside={inside || undefined}
                data-on={(inside && !open) || undefined}
                onClick={() => setToggled((was) => ({ ...was, [entry.label]: !open }))}
                className="nav-row"
              >
                <NavIcon icon={entry.icon} className="nav-ico" />
                <span className="nav-label">{t(entry.label)}</span>
                <span aria-hidden="true" className="nav-caret" />
              </button>
              {open && <ul className="nav-sub">{entry.children.map(sideLink)}</ul>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// Reading the URL can't happen at build time on pages like /events/[slug], so the bar with its highlighted tab
// streams in; until then it's drawn with nothing highlighted.
function ActiveNavBar({ accounts }: { accounts?: React.ReactNode }) {
  return <NavBar pathname={usePathname()} accounts={accounts} />;
}

/** `accounts`: other saved accounts for one-tap switching (server-rendered, round 701; empty when none). */
export default function AppNav({ accounts }: { accounts?: React.ReactNode }) {
  return (
    <Suspense fallback={<NavBar pathname={null} />}>
      <ActiveNavBar accounts={accounts} />
    </Suspense>
  );
}

function NavBar({ pathname, accounts }: { pathname: string | null; accounts?: React.ReactNode }) {
  const t = useT();
  // Phones: the floating dock's own height, as --dock-h, so full-screen pages like Reels end right
  // above it (the h-above-dock rule in globals.css). It varies with the phone's text size, so it's
  // measured instead of guessed (rounds 714–715). Only its height: where it sits is worked out in CSS,
  // which is more reliable in the iPhone app than reading positions here.
  const navRef = useRef<HTMLElement>(null);
  const spot = useNavSpot();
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
      // Which part of the site this is: the background takes its colour from it (look/background.css).
      data-section={pathname === null ? undefined : (pathname.startsWith("/post/") && spot) || navSection(pathname)}
      // Phones: a bar floating above the home-bar strip. Bigger screens: a side bar.
      className="app-dock fixed inset-x-3 bottom-(--dock-gap) z-10 print:hidden
                 md:sticky md:flex md:flex-col md:top-0 md:bottom-auto md:inset-x-auto md:h-screen md:w-20 md:shrink-0 md:border-r md:border-line lg:w-60"
    >
      <IntentLink href="/" aria-label={t("nav.home")} className="nav-logo">
        <span className="inline-block text-3xl lg:hidden"><Logo markOnly className="" /></span>
        <span className="hidden text-4xl lg:inline-block"><Logo className="" /></span>
      </IntentLink>
      <TabList pathname={pathname} />
      <div className="nav-foot">
        {/* The Smashy Discord (round 812), for everyone: a new member had to ask whether there was one. */}
        <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" title={t("people.profile.discord")} className="nav-foot-row">
          <Icon name="chat" className="text-lg" />
          <span className="md:max-lg:sr-only">{t("people.profile.discord")}&nbsp;<Icon name="external" /></span>
        </a>
        {accounts}
        {/* The language choice, for everyone: no account needed. In the narrow icon sidebar (tablets) only the globe
            shows; the language list sits invisibly over it. */}
        <LanguageSwitch className="nav-foot-row relative" selectClassName="md:max-lg:absolute md:max-lg:inset-0 md:max-lg:max-w-none md:max-lg:opacity-0" />
      </div>
    </nav>
  );
}
