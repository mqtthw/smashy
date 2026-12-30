// A city's Smash scene, worked out from its region's saved list (round 1684): "smash locals in Houston" is what people
// type into a search engine, and it had no page. Everything here comes from tournaments that happened or are posted;
// a city with fewer than CITY_MIN of them in the last two months isn't offered to search engines. Pure functions.
import { displayCity, normalizeCity } from "./cityMatch";
import { NEAR_KM, kmBetween, type Point } from "./distance";
import { eventRows, type EventRow } from "./eventRows";
import type { GameKey } from "./games";
import { regionName } from "./regions";
import type { SmashyTournament } from "./startgg";
import { postedEditions, postedFor, predictWeeklies } from "./weeklies";

/** Tournaments (finished in the last 8 weeks, or posted) a city needs before search engines are told about its page. */
export const CITY_MIN = 4;

type Lists = { tournaments: SmashyTournament[]; recent: SmashyTournament[] };

/** A city's part of an address: "San Antonio, TX" -> "san-antonio", "Ciudad de México" -> "ciudad-de-mexico", "台東区" as it is. */
export function citySlugFor(city: string | null | undefined): string {
  return normalizeCity(city)
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "") // accents
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

/** "/events/in/us-tx/houston" */
export function cityPath(region: string, slug: string): string {
  return `/events/in/${region.toLowerCase()}/${encodeURIComponent(slug)}`;
}

/** "Houston, Texas"; a city named like its region isn't said twice ("Singapore"). */
export function cityPlace(name: string, region: string): string {
  const place = regionName(region);
  return place.toLowerCase().startsWith(name.toLowerCase()) ? place : `${name}, ${place}`;
}

export type City = { slug: string; name: string; total: number; at: Point | null };

/** The spelling most of its tournaments use, without what follows a comma. All small or all capitals is tidied. */
function spelling(cities: string[]): string {
  const counts = new Map<string, number>();
  for (const c of cities) {
    const name = c.split(",")[0].replace(/\s+/g, " ").trim();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  // A nickname ("SATX") is written out, as the address is.
  const nickname = normalizeCity(best) !== best.toLowerCase();
  return nickname || (best === best.toLowerCase() || (best.length > 3 && best === best.toUpperCase())) ? displayCity(best) : best;
}

const middle = (nums: number[]) => [...nums].sort((a, b) => a - b)[Math.floor(nums.length / 2)];

/** Each city in a saved list, the busiest first. */
export function citiesIn({ tournaments, recent }: Lists): City[] {
  const bySlug = new Map<string, Map<string, SmashyTournament>>();
  for (const t of [...recent, ...tournaments]) {
    const slug = citySlugFor(t.city);
    if (!slug) continue;
    const list = bySlug.get(slug) ?? new Map<string, SmashyTournament>();
    list.set(t.id, t); // one that finished since the list was saved can be in both
    bySlug.set(slug, list);
  }
  return [...bySlug]
    .map(([slug, byId]) => {
      const list = [...byId.values()];
      const mapped = list.filter((t) => typeof t.lat === "number" && typeof t.lng === "number");
      return {
        slug,
        name: spelling(list.map((t) => t.city!)),
        total: list.length,
        // The middle venue, so one wrong pin on the map doesn't move the city.
        at: mapped.length ? { lat: middle(mapped.map((t) => t.lat!)), lng: middle(mapped.map((t) => t.lng!)) } : null,
      };
    })
    .sort((a, b) => b.total - a.total || a.slug.localeCompare(b.slug));
}

/** The cities worth telling search engines about, and worth linking to. */
export const busyCities = (lists: Lists): City[] => citiesIn(lists).filter((c) => c.total >= CITY_MIN);

/** A local that runs every week or every other week. */
export type CityWeekly = {
  id: string;
  href: string;
  name: string;
  venueName: string | null;
  startAt: number; // the next one, unix seconds
  timezone: string;
  intervalDays: 7 | 14;
  games: { game: GameKey; entrants: number | null }[];
  /** How many players it usually gets; 0 when start.gg doesn't say. */
  players: number;
};
export type CityResult = { slug: string; name: string; startAt: number; timezone: string | null; players: number | null };
export type CityPage = { city: City; weeklies: CityWeekly[]; coming: EventRow[]; results: CityResult[]; nearby: { slug: string; name: string; km: number }[] };

/** What a city's page shows, at `now` (unix seconds). Null for a city with no tournaments in the list. */
export function cityPage(lists: Lists, slug: string, now: number): CityPage | null {
  const cities = citiesIn(lists);
  const city = cities.find((c) => c.slug === slug);
  if (!city) return null;
  const here = (t: { city: string | null }) => citySlugFor(t.city) === slug;
  const ended = (t: SmashyTournament) => (t.endAt ?? t.startAt + 12 * 3600) < now;
  const recent = lists.recent.filter(here);
  const posted = lists.tournaments.filter(here);
  const coming = posted.filter((t) => !ended(t));
  // In a list a few days old, last week's local is still among the posted ones: it counts as history, or a weekly
  // looks like it stopped.
  const finished = new Map<string, SmashyTournament>();
  for (const t of [...recent, ...posted]) if (ended(t)) finished.set(t.id, t);
  // One going on right now counts too, or the weekly would be missing from its own page that evening.
  const started = new Map(finished);
  for (const t of posted) if (t.startAt <= now) started.set(t.id, t);

  // Every regular local, also one whose next sign-up page is posted (the Events list only predicts the others).
  const expected = predictWeeklies(recent, posted, now); // as the weekly's own page works it out
  const editions = postedEditions(coming, now);
  const weeklies = predictWeeklies([...started.values()], [], now, 15).map((w): CityWeekly => {
    const next = postedFor(w.id, editions);
    return {
      id: w.id,
      // Its own page exists only while it's expected within days and not posted yet.
      href: next ? `/events/${next}` : expected.some((e) => e.id === w.id) ? `/events/weekly/${w.id}` : `/events/${w.lastEdition.slug}`,
      name: w.seriesName,
      venueName: w.venueName,
      startAt: w.startAt,
      timezone: w.timezone,
      intervalDays: w.intervalDays,
      games: w.games.map((g) => ({ game: g.game, entrants: null })),
      players: Math.max(0, ...w.games.map((g) => g.typicalEntrants)),
    };
  });

  const at = city.at;
  return {
    city,
    weeklies,
    coming: eventRows(coming, expected, now),
    results: [...finished.values()]
      .sort((a, b) => b.startAt - a.startAt)
      .slice(0, 6)
      .map((t) => ({ slug: t.slug, name: t.name, startAt: t.startAt, timezone: t.timezone, players: t.numAttendees })),
    nearby: at
      ? cities
          .filter((c) => c.slug !== slug && c.total >= CITY_MIN && c.at)
          .map((c) => ({ slug: c.slug, name: c.name, km: kmBetween(at, c.at!) }))
          .filter((c) => c.km <= NEAR_KM)
          .sort((a, b) => a.km - b.km)
          .slice(0, 6)
      : [],
  };
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** The venue's own day of the week, Monday first. */
const weekday = (w: { startAt: number; timezone: string }) => DAYS.indexOf(new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: w.timezone }).format(new Date(w.startAt * 1000)));

const nameList = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The page's title and description for search engines, in the words people type. English, like the other event pages. */
export function cityText(page: CityPage, region: string): { title: string; description: string } {
  const place = cityPlace(page.city.name, region);
  // The days, not the locals' names: which locals to put forward isn't this page's call.
  const nights = [...page.weeklies].sort((a, b) => weekday(a) - weekday(b)).map((w) => DAYS[weekday(w)]);
  const days = [...new Set(nights)];
  const n = page.coming.length;
  return {
    title: `Smash Bros. locals and tournaments in ${place}`,
    description: [
      days.length ? `Regular Super Smash Bros. locals in ${place} on ${days.length === 7 ? "every day of the week" : nameList(days)}.` : `Super Smash Bros. tournaments in ${place}.`,
      n > 0 ? `${n} coming up, with dates, venues and sign-ups` : "Dates, venues and recent results",
    ].join(" ") + " for Ultimate, Melee and more.",
  };
}
