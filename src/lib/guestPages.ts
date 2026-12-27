// A limit on how fast one visitor who isn't signed in may open the pages that read start.gg.
//
// Why: opening a bracket, a tournament or a weekly asks start.gg for data, and start.gg allows the
// whole site 80 requests a minute. On the day smashy.gg went live, crawlers walked bracket page
// after bracket page and used the allowance up, so members got "start.gg is busy" on their own
// pages. A person browsing never gets near this limit; one address opening page after page does,
// and gets "429 Too Many Requests" with a time to come back, which crawlers understand.
//
// Counted in this server's memory (like the other per-address limits), so it's approximate across
// servers: the live site runs two or three, each with its own count, so the real ceiling is two or
// three times the number below. Enough to stop a runaway. Nothing is stored about anyone.
// Signed-in members aren't limited.
//
// The limit alone didn't stop that day's crawlers, though: they were slow (a page every couple of
// minutes each) and the cost was in the pages, since one bracket can take dozens of start.gg
// requests. So crawlers that say they're crawlers are also turned away from the pages robots.txt
// asks them to skip (`crawlerOffLimits`), which costs nothing and takes effect at once.

/** Pages one address may open per window, signed out. */
export const GUEST_PAGES = 40;
export const GUEST_PAGES_WINDOW_MS = 5 * 60_000;
/** What a refused visitor is told to wait, in seconds. */
export const GUEST_PAGES_RETRY_S = 120;

/**
 * Pages whose data comes from start.gg (or parry.gg) when they're opened: brackets from other
 * sites (with their commentator, path and seeding pages), tournament pages and their calendar files,
 * predicted weeklies, and set pages. Smashy's own
 * pages (hosted events and their brackets, the feed, profiles) aren't here: they only read Smashy.
 */
export function readsOutside(path: string): boolean {
  return (
    /^\/brackets\/[^/]+\/[^/]+(\/(commentary|path|seeding))?\/?$/.test(path) ||
    /^\/sets\/[^/]+\/[^/]+\/?$/.test(path) ||
    /^\/events\/weekly\/[^/]+\/?$/.test(path) ||
    /^\/events\/[^/]+(\/calendar\.ics)?\/?$/.test(path)
  );
}

/**
 * The pages robots.txt keeps crawlers out of because each one costs start.gg requests: brackets
 * from other sites, set pages, player lookups and calendar files. (Tournament and weekly pages
 * stay open to search engines.)
 */
export function crawlerOffLimits(path: string): boolean {
  // Round 656: and their share pictures (a set's card, an event's Top 8 graphic). In the week to Nov 21
  // something walked ~1,900 set cards, each drawn from scratch; link previews and browsers showing the
  // graphic on a page still get them.
  // Round 791: a player's own page (/players/<number>) is open to search engines now; the compare page isn't.
  // A bracket's commentator, path and seeding pages ask start.gg as well. Not its /overlay: streaming apps load that.
  return /^\/(brackets|sets)\/[^/]+\/[^/]+\/?(opengraph-image|top8\.png)?$/.test(path) || /^\/brackets\/[^/]+\/[^/]+\/(commentary|path|seeding)\/?$/.test(path) || (/^\/players\/[^/]+\/?$/.test(path) && !isPlayerPage(path)) || /\/calendar\.ics$/.test(path);
}

/**
 * A start.gg player's page (docs/searchable-player-pages-plan.md, step S5). Open to crawlers that say who
 * they are, at the crawler pace below; a visitor who isn't signed in sees Smashy's saved copy or keeps to the
 * site-wide guest pace (guestBudget.ts), so a crawl can't use up start.gg's allowance. Scrapers that pose as
 * a browser but don't load pages like one are still turned away here (round 475).
 */
export function isPlayerPage(path: string): boolean {
  return /^\/players\/\d{1,12}\/?$/.test(path);
}

// Fetchers that build a link preview when someone shares a link (Discord, X, Slack and so on):
// they call themselves bots, but they're a person sharing a bracket, so they're let through.
const LINK_PREVIEW = /discordbot|twitterbot|slackbot|slack-imgproxy|facebookexternalhit|whatsapp|telegrambot|linkedinbot|redditbot|embedly|iframely|mastodon|bluesky|skypeuripreview/i;
// Names crawlers and scrapers give themselves: "…bot/1.0", "…Bot;", crawler, spider and a few tools.
const CRAWLER = /bot[/;)]|bot$|crawler|spider|slurp|externalagent|scrapy|headlesschrome|python-requests|go-http-client/i;

/**
 * Not a browser (round 475). Every browser smashy.gg supports (Chrome, Edge, Firefox, Safari 16.4+,
 * and the apps' web views) marks a page load with "sec-fetch-dest" / "sec-fetch-mode"; scrapers that
 * pose as a browser by name almost never do. On 2026-11-17 one walked old set pages from many
 * addresses (each under the per-address limit) and used up the start.gg allowance, so guests got
 * "Player lookup is busy". Link-preview fetchers send neither mark either, so they're let through by name.
 */
export function notABrowser(userAgent: string | null, header: (name: string) => string | null): boolean {
  if (LINK_PREVIEW.test(userAgent ?? "")) return false;
  return !header("sec-fetch-dest") && !header("sec-fetch-mode");
}

/**
 * AI training crawlers (round 655). In the week to 2026-11-21 ClaudeBot, GPTBot, Meta's and Amazon's
 * crawlers opened the matchup pages ~67,000 times (people: ~700), and those pages used more CPU than
 * anything else on Smashy. They gather text to train AI models and send no visitors, so robots.txt asks
 * them to stay off the whole site and the proxy turns them away with a cheap 403. AI *search* fetchers
 * (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot) answer a person's question
 * and can link back, so they're not on this list; neither are search engines (Googlebot, Bingbot).
 */
export const AI_TRAINING_CRAWLERS = ["GPTBot", "ClaudeBot", "anthropic-ai", "meta-externalagent", "Amazonbot", "CCBot", "Bytespider", "Applebot-Extended", "cohere-training-data-crawler", "Diffbot", "Timpibot", "ImagesiftBot", "omgili"];
const AI_TRAINING = new RegExp(AI_TRAINING_CRAWLERS.join("|"), "i");

export function isAiTrainingCrawler(userAgent: string | null): boolean {
  return AI_TRAINING.test(userAgent ?? "");
}

/**
 * Crawlers of link-research tools sold to marketers (round 1669). They list who links to whom for their paying
 * customers and send Smashy nobody. On 2026-12-27 SERankingBacklinksBot was opening about 1,100 player pages an hour,
 * a different player each time: 417 of the 444 player pages opened in 24 minutes, and over three quarters of
 * everything the site asked its database. Turned away everywhere, like the AI training crawlers above.
 */
export const LINK_TOOL_CRAWLERS = ["SERankingBacklinksBot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "DataForSeoBot", "BLEXBot", "serpstatbot", "Barkrowler"];
const LINK_TOOL = new RegExp(LINK_TOOL_CRAWLERS.join("|"), "i");

export function isLinkToolCrawler(userAgent: string | null): boolean {
  return LINK_TOOL.test(userAgent ?? "");
}

/** A crawler or scraper going by the name it gives itself (link-preview fetchers aren't counted as one). */
export function isCrawler(userAgent: string | null): boolean {
  const ua = userAgent ?? "";
  return !LINK_PREVIEW.test(ua) && CRAWLER.test(ua);
}

const seen = new Map<string, number[]>();

/**
 * Count one page for this address. `ok` false = it has opened too many for now (refusals don't
 * count); `left` = how many more it may open in this window.
 */
export function takeGuestPage(address: string, now: number): { ok: boolean; left: number } {
  const times = (seen.get(address) ?? []).filter((t) => now - t < GUEST_PAGES_WINDOW_MS);
  if (times.length >= GUEST_PAGES) {
    seen.set(address, times);
    return { ok: false, left: 0 };
  }
  if (seen.size > 5000) seen.clear();
  seen.set(address, [...times, now]);
  return { ok: true, left: GUEST_PAGES - times.length - 1 };
}

/**
 * A slower pace for crawlers that say who they are, on the pages that read start.gg (round 771). Tournament
 * pages stay open to search engines, but one crawler mustn't use up the site's start.gg allowance: on
 * 2026-11-23 ExaSearchBot opened about 90 different tournament pages in seven minutes (each asks start.gg two
 * or three things the first time), and members got "start.gg is busy" on the Events list. A crawler comes
 * from many addresses, so the per-address limit above never sees it; this one counts by the crawler's name.
 * Past the pace it gets "429" with a time to come back, which search crawlers take as "slow down".
 * Counted per server like the limit above (two or three servers: about 4 to 6 pages a minute per crawler).
 */
export const CRAWLER_PAGES = 10;

/** The name a crawler gives itself ("exasearchbot", "googlebot"), to count its pages under; null for anyone else. */
export function crawlerName(userAgent: string | null): string | null {
  if (!isCrawler(userAgent)) return null;
  const ua = userAgent ?? "";
  return (ua.match(/[\w.-]*(?:bot|crawler|spider|indexer|slurp|agent)[\w-]*/i)?.[0] ?? ua.match(/headlesschrome|scrapy|python-requests|go-http-client/i)?.[0] ?? "crawler").toLowerCase();
}

/**
 * The big search engines (round 1523). They're never told "429, slow down": Google counts that as a server error,
 * and from 23 November the pace above refused about 1 in 5 of its visits, so it stopped crawling and moved all of
 * Smashy down its results (from about 10th place to about 42nd, read in Search Console on 11 December). Tournament
 * pages are saved and shared for hours (`getTournament`), and search engines set their own pace from how fast the
 * site answers, so they cost start.gg little. Someone only borrowing one of these names is stopped first by Vercel's
 * Bot Protection, which lets through only the real, verified search engines.
 */
const SEARCH_ENGINES = new Set(["googlebot", "bingbot", "applebot", "duckduckbot"]);

export function isSearchEngine(name: string | null): boolean {
  return !!name && SEARCH_ENGINES.has(name);
}

/** Count one start.gg-backed page for this crawler. `ok` false = it's over the pace for now. */
export function takeCrawlerPage(name: string, now: number): { ok: boolean } {
  const key = `crawler:${name}`;
  const times = (seen.get(key) ?? []).filter((t) => now - t < GUEST_PAGES_WINDOW_MS);
  if (times.length >= CRAWLER_PAGES) {
    seen.set(key, times);
    return { ok: false };
  }
  seen.set(key, [...times, now]);
  return { ok: true };
}

/**
 * Whether this request counts toward the limit, from its path and headers:
 * - only pages that read start.gg
 * - not signed-in members (a login Supabase verified; round 631: a made-up login cookie used to be enough)
 * - only whole page loads. Moving around inside the site, and the site quietly preloading the
 *   links a visitor can see, are background requests made by the page (the browser marks them
 *   "sec-fetch-dest: empty"); counting those would use a visitor's allowance up just by scrolling
 *   a list of events. Crawlers load whole pages, and most send no such mark at all.
 * - not a browser preparing a page ahead of time ("sec-purpose: prefetch")
 */
export function countsAsGuestPage(path: string, signedIn: boolean, header: (name: string) => string | null): boolean {
  if (!readsOutside(path)) return false;
  if (signedIn) return false;
  return wholePageLoad(header);
}

/**
 * Whether a named crawler's request counts toward its pace: a whole page load of a start.gg-backed page.
 * Not player pages any more (round 1159): a crawler's player page is built only from what Smashy has saved
 * (app/players/[id]/page.tsx), so it costs start.gg nothing and needs no pace. The "429" the pace gave was what
 * Google met on about 4,600 player pages in the week to 30 November: Search Console counted them as server
 * errors, marked the site as having problems, stopped crawling, and Smashy fell out of its results.
 */
export function countsAsCrawlerPage(path: string, header: (name: string) => string | null): boolean {
  return readsOutside(path) && wholePageLoad(header);
}

function wholePageLoad(header: (name: string) => string | null): boolean {
  const dest = header("sec-fetch-dest");
  if (dest && dest !== "document") return false;
  if (/prefetch/i.test(header("purpose") ?? "") || /prefetch/i.test(header("sec-purpose") ?? "")) return false;
  return true;
}

/** For tests: forget every address. */
export function resetGuestPages() {
  seen.clear();
}
