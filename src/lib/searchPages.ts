// The event pages search engines should know about, from the saved lists: for sitemap.xml and for the daily note to
// Bing (searchPing.ts). Only public slugs and dates are used.
import "server-only";
import { busyCities, cityPath } from "./cityEvents";
import { getExpectedWeeklyIds, savedEventLists } from "./events";
import { isRegion } from "./regions";

export type EventPages = {
  /** Upcoming tournaments ("/events/genesis-x4"). */
  tournaments: string[];
  /** Regions with one of those coming up ("US-AZ"). */
  regions: string[];
  /** Cities with regular tournaments (round 1684): "smash locals in Houston". */
  cities: string[];
  /** Locals expected but not posted yet. */
  weeklies: string[];
  /** A list couldn't be read, so pages are missing. */
  failed: boolean;
};

export async function eventPages(): Promise<EventPages> {
  // From the copies the event pages keep (round 1657), so only lists saved since are read from the database.
  const [{ lists, failed }, ids] = await Promise.all([savedEventLists(), getExpectedWeeklyIds().catch(() => null)]);
  const now = Math.floor(Date.now() / 1000);
  const slugs = new Set<string>();
  const regions = new Set<string>();
  const cities = new Set<string>();
  for (const list of lists) {
    if (isRegion(list.region)) for (const c of busyCities(list)) cities.add(cityPath(list.region, c.slug));
    for (const t of list.tournaments) {
      const end = Number(t.endAt ?? 0) || Number(t.startAt ?? 0) + 12 * 3600;
      if (t.slug && /^[a-z0-9-]+$/i.test(t.slug) && end > now) {
        slugs.add(t.slug);
        if (isRegion(list.region)) regions.add(list.region);
      }
    }
  }
  return {
    tournaments: [...slugs].slice(0, 5000).map((slug) => `/events/${slug}`),
    regions: [...regions].sort(),
    cities: [...cities],
    weeklies: (ids ?? []).map((id) => `/events/weekly/${id}`),
    failed: failed || !ids,
  };
}
