// Which bottom-bar / side-bar tab is lit for a page. A tab covers its own path and the pages under it
// ("/events" lights for "/events/genesis-x4"), but not other paths that only start with the same
// letters ("/play" must not light for "/players/16105").
export function isTabActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The parts of the site, each with its own colour in the background (look/background.css). */
export type NavSection = "feed" | "discuss" | "events" | "play" | "learn" | "watch" | "history" | "other";

const SECTIONS: [NavSection, string[]][] = [
  ["feed", ["/", "/post", "/tags"]],
  ["discuss", ["/discuss"]],
  ["events", ["/events", "/brackets", "/host", "/leagues", "/seasons", "/pickem", "/my-sets", "/sets", "/scenes", "/seeding"]],
  ["play", ["/play", "/ladder", "/online", "/strike", "/rulesets"]],
  ["learn", ["/new", "/improve", "/games", "/practice", "/frame-data", "/glossary", "/arcade"]],
  ["watch", ["/reels", "/videos", "/vods", "/clips", "/highlights", "/replays"]],
  ["history", ["/history", "/rankings", "/players"]],
];

/**
 * The menu's own version: History also lights for the pages reached from it that live elsewhere (Rankings, a player),
 * Events for a bracket or a hosted event, and Play for the ladder. A post (/post/…) lights Feed or Discuss once the page has said which it
 * is (`spot`, components/NavSpot.tsx), and nothing until then.
 */
export function isMenuActive(pathname: string | null, href: string, spot: NavSection | null = null): boolean {
  if (pathname && isTabActive(pathname, "/post")) return (href === "/" && spot === "feed") || (href === "/discuss" && spot === "discuss");
  if (["/history", "/events", "/play"].includes(href) && pathname) return navSection(pathname) === href.slice(1);
  return isTabActive(pathname, href);
}

/** Which part of the site a page is in; "other" for the rest (search, messages, profiles, settings). */
export function navSection(pathname: string): NavSection {
  return SECTIONS.find(([, paths]) => paths.some((p) => isTabActive(pathname, p)))?.[0] ?? "other";
}
