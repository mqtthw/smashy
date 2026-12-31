// Tells Bing about new event pages once a day (round 1684, IndexNow: https://www.indexnow.org). Bing passes them on to
// the other search engines that take part (Google isn't one), and is where most sign-ups with a known source came from
// in December 2026. Only pages that weren't there on the last run are sent: sending unchanged ones counts as spam.
import "server-only";
import { acrossReleases } from "./acrossReleases";
import { eventPages } from "./searchPages";
import { siteUrl } from "./siteMeta";
import { createGuestClient } from "./supabase/guest";

/** Not a secret: search engines read the same text at smashy.gg/<key>.txt (public/) to see that the note came from the site. */
export const INDEXNOW_KEY = "511804f288055e7e0eb798f9efeabc13";
const ENDPOINT = "https://www.bing.com/indexnow";
/** IndexNow takes 10,000 in one go. */
const MAX_URLS = 5000;
/** How many days back the last run's list is looked for, so a missed or failed day is caught up on. */
const LOOK_BACK_DAYS = 7;

export type PingResult = "not live" | "nothing new" | { sent: number; status: number };

/**
 * What to send and what to remember. After a failed read the last list is kept too, or its pages would look new next time.
 * New pages past the cap aren't remembered, so they still count as new, and go, the next day.
 */
export function newPages(today: string[], last: string[] | null, failed: boolean): { send: string[]; keep: string[] } {
  const known = new Set(last ?? []);
  const fresh = today.filter((path) => !known.has(path));
  const later = new Set(fresh.slice(MAX_URLS));
  const seen = (failed ? [...new Set([...(last ?? []), ...today])] : today).filter((path) => !later.has(path));
  return { send: fresh.slice(0, MAX_URLS), keep: seen };
}

const dayName = (now: number, back: number) => new Date(now - back * 86400_000).toISOString().slice(0, 10);
const kept = (day: string, read: () => Promise<string[]>) => acrossReleases(`search-ping:v1:${day}`, read, { days: LOOK_BACK_DAYS + 1 });

/** The list kept by the latest run, today's included; null when there's none. */
async function lastList(now: number): Promise<string[] | null> {
  for (let back = 0; back <= LOOK_BACK_DAYS; back++) {
    const list = await kept(dayName(now, back), async () => {
      throw new Error("no run that day"); // a failed read isn't kept
    }).catch(() => null);
    if (list) return list;
  }
  return null;
}

/** Events hosted on Smashy that a signed-out visitor can see. */
async function hostedPages(): Promise<string[] | null> {
  const { data, error } = await createGuestClient().from("hosted_events").select("id").is("removed_at", null).neq("status", "canceled").order("starts_at", { ascending: false }).limit(500);
  return error ? null : (data ?? []).map((e) => `/host/${e.id}`);
}

/** The daily job's step. Only the live site sends anything. */
export async function pingSearchEngines(now = Date.now()): Promise<PingResult> {
  const { origin, host } = siteUrl();
  if (process.env.VERCEL_ENV !== "production" || host !== "smashy.gg") return "not live";
  const [events, hosted, last] = await Promise.all([eventPages(), hostedPages(), lastList(now)]);
  const today = [...events.tournaments, ...events.weeklies, ...events.cities, ...(hosted ?? [])];
  const { send, keep } = newPages(today, last, events.failed || !hosted);
  if (send.length) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${origin}/${INDEXNOW_KEY}.txt`, urlList: send.map((path) => `${origin}${path}`) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    // Today's list isn't kept, so tomorrow sends these again.
    if (!res.ok) throw new Error(`Bing answered ${res.status} to ${send.length} pages: ${(await res.text().catch(() => "")).slice(0, 200)}`);
    await kept(dayName(now, 0), async () => keep);
    return { sent: send.length, status: res.status };
  }
  await kept(dayName(now, 0), async () => keep);
  return "nothing new";
}
