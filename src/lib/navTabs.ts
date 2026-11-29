// The site's main tabs: every one in the side bar on bigger screens; on phones, the ones each person picked for
// the bottom bar (round 1039, from a player in the Discord: "maybe add the feature to customize ur hotbar"), with
// Profile always last. The pick is kept in this browser only.
import { GAMECUBE_PATH } from "./gamecubeIcon";
import type { MessageKey } from "./i18n/base";

export type NavTab = { href: string; label: MessageKey; icon: string };

export const NAV_TABS: NavTab[] = [
  { href: "/", label: "nav.feed", icon: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" },
  // Search, from every page (round 956, Matthew: "I had to leave smashy to pull up this bracket"); phones also have
  // it in the bar at the top of every page.
  { href: "/search", label: "feed.search", icon: "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" },
  // Discussions; on phones also a tab at the top of the feed.
  { href: "/discuss", label: "nav.discuss", icon: "M3 4h13v9H8l-5 4zm15 4h3v12l-4-3h-8v-2h9z" },
  { href: "/events", label: "nav.events", icon: "M7 3v2H4v16h16V5h-3V3h-2v2H9V3zm-1 7h12v9H6z" },
  { href: "/reels", label: "nav.reels", icon: "M4 4h16v16H4zm6 4v8l6-4z" },
  // GameCube-style controller (lib/gamecubeIcon.ts).
  { href: "/play", label: "nav.play", icon: GAMECUBE_PATH },
  // The Arcade (round 1038, from a player in the Discord: "it should be a option on the hotbar on the bottom"): an
  // arcade stick.
  { href: "/arcade", label: "history.arcade.title", icon: "M12 2.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M11 10h2v5h-2zM5 15h14a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1m2 2.5v2h3v-2z" },
  { href: "/new", label: "nav.new", icon: "M11 21v-7.1C7.6 13.6 5 11 5 7.5V6h1.5c2.3 0 4.3 1.2 5.4 3 .8-2.9 3.4-5 6.6-5H20v1.5c0 3.8-3 6.9-6.8 7V21z" },
  // Smash history (Matthew: "the history tab"); on phones also in Feed's More menu (round 531).
  { href: "/history", label: "history.navLink", icon: "M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-2.05-4.95L14 10h7V3l-2.64 2.64A8.97 8.97 0 0 0 12 3m-1 5v5l4.25 2.52.77-1.28-3.52-2.09V8z" },
  // Messages; on phones also the ✉️ button at the top of the feed.
  { href: "/messages", label: "nav.messages", icon: "M3 5h18v14H3zm2 2v.5l7 4.5 7-4.5V7l-7 4.5z" },
  { href: "/profile", label: "nav.profile", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-8 9a8 8 0 0 1 16 0z" },
];

/** Profile is always in the phone's bar, at the end: notifications and settings live there. */
export const DOCK_FIXED = "/profile";
/** The tabs a phone's bar can be made of, besides Profile. */
export const DOCK_CHOICES = NAV_TABS.map((t) => t.href).filter((h) => h !== DOCK_FIXED);
/** How many can be picked: five and Profile, as many as fit on a small phone. */
export const DOCK_MAX = 5;
/** The phone bar before anyone changes it. */
export const DOCK_DEFAULT = ["/", "/events", "/reels", "/play", "/arcade"];
/** Where the pick is kept in this browser. */
export const DOCK_KEY = "smashy-dock";

/** The saved pick, cleaned: known tabs only, no repeats, at most DOCK_MAX, in the bar's order; the default if none. */
export function readDock(stored: string | null): string[] {
  try {
    const v: unknown = stored ? JSON.parse(stored) : null;
    if (!Array.isArray(v)) return DOCK_DEFAULT;
    const picked = DOCK_CHOICES.filter((h) => v.includes(h)).slice(0, DOCK_MAX);
    return picked.length ? picked : DOCK_DEFAULT;
  } catch {
    return DOCK_DEFAULT;
  }
}

/** The pick after tapping a tab: in if there's room, out if it's in (the last one can't be taken out). */
export function toggleDock(dock: string[], href: string): string[] {
  if (!DOCK_CHOICES.includes(href)) return dock;
  if (dock.includes(href)) return dock.length > 1 ? dock.filter((h) => h !== href) : dock;
  if (dock.length >= DOCK_MAX) return dock;
  return DOCK_CHOICES.filter((h) => h === href || dock.includes(h));
}
