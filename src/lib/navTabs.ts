// The site's main tabs: every one in the side bar on bigger screens; on phones, the ones each person picked for
// the bottom bar (round 1039, from a player in the Discord: "maybe add the feature to customize ur hotbar"), with
// Profile always last. The pick is kept in this browser only.
import type { MessageKey } from "./i18n/base";
import { NAV_ICONS, type NavIconArt } from "./navIcons";

export type NavTab = { href: string; label: MessageKey; icon: NavIconArt };

export const NAV_TABS: NavTab[] = [
  { href: "/", label: "nav.feed", icon: NAV_ICONS.feed },
  // Search, from every page (round 956, Matthew: "I had to leave smashy to pull up this bracket"); phones also have
  // it in the bar at the top of every page.
  { href: "/search", label: "feed.search", icon: NAV_ICONS.search },
  // Discussions; on phones also a tab at the top of the feed.
  { href: "/discuss", label: "nav.discuss", icon: NAV_ICONS.discuss },
  { href: "/events", label: "nav.events", icon: NAV_ICONS.events },
  { href: "/reels", label: "nav.reels", icon: NAV_ICONS.reels },
  { href: "/play", label: "nav.play", icon: NAV_ICONS.play },
  // The Arcade (round 1038, from a player in the Discord: "it should be a option on the hotbar on the bottom").
  { href: "/arcade", label: "history.arcade.title", icon: NAV_ICONS.arcade },
  { href: "/new", label: "nav.new", icon: NAV_ICONS.newPlayers },
  // Getting better at Melee (round 1260, Matthew: "Yes, add to menu"): for players past the basics.
  { href: "/improve", label: "nav.improve", icon: NAV_ICONS.improve },
  // The practice tool (docs/practice-tool-plan.md): goals, routines, timer, log.
  { href: "/practice", label: "nav.practice", icon: NAV_ICONS.practice },
  // Smash history (Matthew: "the history tab"); on phones also in Feed's More menu (round 531).
  { href: "/history", label: "history.navLink", icon: NAV_ICONS.history },
  // Messages; on phones also the ✉️ button at the top of the feed.
  { href: "/messages", label: "nav.messages", icon: NAV_ICONS.messages },
  { href: "/profile", label: "nav.profile", icon: NAV_ICONS.profile },
];

// The side bar on bigger screens (round 1311, docs/ui-ux-overhaul-plan.md step 8, Matthew's choice): three buttons
// at the top, then a short list where "Learn" and "Watch" open to show their pages. Twelve entries had become a
// wall; phones are unchanged (the bar below, picked per person).
const tab = (href: string): NavTab => {
  const found = NAV_TABS.find((t) => t.href === href);
  if (!found) throw new Error(`No tab for ${href}`);
  return found;
};

export type SideGroup = { label: MessageKey; icon: NavIconArt; children: NavTab[] };
export type SideEntry = NavTab | SideGroup;
export const isGroup = (e: SideEntry): e is SideGroup => "children" in e;

/** Search, Messages and Profile: a row of buttons above the list. */
export const SIDE_TOP: NavTab[] = [tab("/search"), tab("/messages"), tab("/profile")];

export const SIDE_MENU: SideEntry[] = [
  tab("/"),
  tab("/discuss"),
  tab("/events"),
  tab("/play"),
  {
    label: "nav.learn",
    icon: NAV_ICONS.learn,
    children: [
      tab("/new"),
      tab("/improve"),
      { href: "/games", label: "media.games.title", icon: NAV_ICONS.characters },
      tab("/practice"),
      // Melee's frame data (round 1689).
      { href: "/frame-data", label: "frames.short", icon: NAV_ICONS.frames },
      { href: "/glossary", label: "nav.glossary", icon: NAV_ICONS.glossary },
      tab("/arcade"),
    ],
  },
  {
    label: "nav.watch",
    icon: NAV_ICONS.watch,
    children: [
      tab("/reels"),
      // The week's trending YouTube videos (round 1642).
      { href: "/videos", label: "media.videos.title", icon: NAV_ICONS.trending },
      { href: "/vods", label: "media.vods.title", icon: NAV_ICONS.vods },
    ],
  },
  tab("/history"),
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
