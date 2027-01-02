// What the Events tab shows: posted start.gg tournaments plus expected weeklies.
//
// The two start.gg searches behind it take ~7 seconds, so the page doesn't wait on them: the
// scheduled job (api/cron/refresh, every 3 hours) and, as a backup, page views once the copy is
// 3+ hours old, save the results in the database (events_sync). The page reads that saved copy.
// Only when there's no copy yet (or it's over a day old) does a visitor wait for start.gg.
import "server-only";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { runRefresh } from "./refreshJobs";
import { logFailure } from "./pageLoadLog";
import { acrossReleases } from "./acrossReleases";
import { errorText, isUnreadable, orThrow, unreadable, type Unreadable } from "./savedRead";
import { getRecentRegionTournaments, getRecentTexasTournaments, getRegionTournaments, getTexasTournaments, type SmashyTournament } from "./startgg";
import { CITY_MIN, citiesIn, cityPage, type City, type CityPage } from "./cityEvents";
import { weekAhead, type Week } from "./localsPost";
import { HOME_REGION, isRegion } from "./regions";
import { createAdminClient } from "./supabase/admin";
import { citySlug, postedEditions, postedFor, predictWeeklies, weeklyCity, type ExpectedWeekly } from "./weeklies";

/** `recent`: tournaments in the region that finished in the last 7 days, latest day first and biggest first within a day (from the saved list, no extra start.gg request). */
export type TexasEvents = { tournaments: SmashyTournament[]; expected: ExpectedWeekly[]; recent: SmashyTournament[] };
/** A kept answer also says when it was worked out (unix seconds), so a later step can tell what was over by then without reading the clock again. */
type KeptEvents = TexasEvents & { asOf: number };
/** `cities`: every city in the list, saved with it since round 1656 (`citiesOf`). */
type Snapshot = { tournaments: SmashyTournament[]; recent: SmashyTournament[]; cities?: string[] };
const NOTHING_SAVED: Snapshot = { tournaments: [], recent: [] };

export const EVENTS_REFRESH_MINUTES = 3 * 60;
const MAX_SNAPSHOT_AGE_MS = 24 * 60 * 60 * 1000;
/**
 * How long a server keeps a saved list before reading it again (round 1263). The lists change every few hours
 * (EVENTS_REFRESH_MINUTES), but were re-read every 2 minutes: Texas's is 400 KB and a region's about 75 KB, and those
 * reads were a large part of the database's outgoing data, which went past the free plan's 5 GB a month.
 */
const SAVED_COPY_LIFE = { stale: 300, revalidate: 900, expire: 3600 };
/**
 * The upcoming part alone, for "More smash near" and the public API (round 1654): asked about by far more regions
 * than the whole lists are, and finished events are dropped after it's read, so a few hours is fresh enough (the
 * lists themselves are only saved every few hours; four since round 1657).
 */
const SAVED_UPCOMING_LIFE = { stale: 300, revalidate: 4 * 3600, expire: 12 * 3600 };

/**
 * A saved list as it was saved at `savedAt` (round 1654). Whoever shows a list checks when it was last saved (a few
 * bytes) every 15 minutes, and only a newer save is read in full: the lists change every few hours at most, and
 * reading them whole each time was still the largest part of the database's outgoing data. `savedAt` isn't used in
 * the read; it's here so a new save has its own kept copy.
 */
async function savedSnapshot(region: string, savedAt: string): Promise<Snapshot> {
  return orThrow(await keptSnapshot(region, savedAt)).snapshot;
}

/** The kept part of `savedSnapshot`. Wrapped in `{ snapshot }` so a list can't look like the failure marker. */
async function keptSnapshot(region: string, savedAt: string): Promise<{ snapshot: Snapshot } | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  try {
    // Kept when a new version of the site goes live too: all the lists together are 8 MB (round 1657).
    const snapshot = await acrossReleases(`event-list:v1:${region}:${savedAt}`, async () => {
      const db = createAdminClient({ forPage: true });
      const { data: row, error } = region === HOME_REGION
        ? await db.from("events_sync").select("data").eq("id", 1).maybeSingle()
        : await db.from("region_events").select("data").eq("region", region).maybeSingle();
      if (error || !row?.data) throw new Error(error?.message ?? "nothing there");
      return row.data as Snapshot;
    }, { days: 7 });
    cacheLife({ stale: 300, revalidate: 24 * 3600, expire: 48 * 3600 });
    return { snapshot };
  } catch (e) {
    cacheLife("seconds");
    return unreadable(`${region} saved ${savedAt}: ${errorText(e)}`);
  }
}

async function fetchFromStartgg(): Promise<Snapshot> {
  const [tournaments, recent] = await Promise.all([getTexasTournaments(), getRecentTexasTournaments()]);
  return { tournaments, recent };
}

/** Fetches Texas events from start.gg and saves them (the refresh job). */
export async function syncTexasEvents() {
  const snapshot = await fetchFromStartgg();
  // An empty answer is almost certainly a start.gg hiccup: keep the last good copy instead.
  if (snapshot.tournaments.length === 0 && snapshot.recent.length === 0) throw new Error("start.gg returned no Texas events");
  const { error } = await createAdminClient().from("events_sync").update({ data: snapshot, saved_at: new Date().toISOString() }).eq("id", 1);
  if (error) throw error;
}

/** Refreshes the saved copy in the background if it's due (call with after()). */
export async function refreshEventsIfStale(minutes = EVENTS_REFRESH_MINUTES) {
  await runRefresh("events", minutes, syncTexasEvents, { fromPageView: true });
}

export async function getTexasEvents(): Promise<TexasEvents> {
  return readTexasEvents();
}

async function readTexasEvents(): Promise<KeptEvents> {
  return orThrow(await keptTexasEvents());
}

/** What a page shows of a saved list, worked out at `now` (milliseconds). */
function shownEvents(snapshot: Snapshot, now: number): KeptEvents {
  const asOf = Math.floor(now / 1000);
  return { tournaments: snapshot.tournaments, expected: predictWeeklies(snapshot.recent, snapshot.tournaments, asOf), recent: finishedThisWeek(snapshot, asOf), asOf };
}

async function keptTexasEvents(): Promise<KeptEvents | Unreadable> {
  "use cache: remote"; // shared by every server (round 563): a fresh server took 3-11 s on Events
  // Exactly one cacheLife call may run per call, so each path sets its own.
  const { data: row, error: readError } = await createAdminClient({ forPage: true }).from("events_sync").select("saved_at").eq("id", 1).maybeSingle();
  // A failed read (the database busy past the time limit) is a failure, not "no saved copy yet":
  // never fetch everything from start.gg and keep it for hours because of a slow moment (round 588).
  // Not thrown here (round 1550, lib/savedRead.ts): kept a few seconds, then read again.
  if (readError) {
    cacheLife("seconds");
    return unreadable(`Saved events unreadable: ${readError.message}`);
  }
  const savedAt = row?.saved_at ? Date.parse(row.saved_at) : 0;
  const now = Date.now();

  let snapshot: Snapshot;
  if (row?.saved_at && now - savedAt < MAX_SNAPSHOT_AGE_MS) {
    // Checked every 15 minutes (round 1263), read again only after a new save (round 1654).
    const kept = await keptSnapshot(HOME_REGION, row.saved_at);
    if (isUnreadable(kept)) {
      cacheLife("seconds");
      return { unreadable: `Saved events unreadable: ${kept.unreadable}` };
    }
    cacheLife(SAVED_COPY_LIFE);
    snapshot = kept.snapshot;
  } else {
    snapshot = await fetchFromStartgg();
    // No saved copy yet: ask start.gg directly (slow) and keep the answer a while. An empty answer is
    // most likely a start.gg hiccup (as syncTexasEvents says): kept minutes, not hours (round 636).
    if (snapshot.tournaments.length || snapshot.recent.length) cacheLife("hours");
    else cacheLife("minutes");
  }
  return shownEvents(snapshot, now);
}

/**
 * A region's events (any region in lib/regions.ts; Texas uses the original saved copy). Other regions
 * are saved in region_events: the first visitor from a new region waits for start.gg once, and the
 * scheduled job keeps regions with members fresh.
 */
export async function getRegionEvents(region: string): Promise<TexasEvents> {
  const events = !isRegion(region) || region === HOME_REGION ? await getTexasEvents() : await readRegionEvents(region);
  // The saved list can be hours old: drop tournaments that have finished since it was saved.
  return { ...events, tournaments: dropFinished(events.tournaments, Math.floor(Date.now() / 1000)) };
}

/**
 * Tournaments that haven't finished yet. Finished = past its end time (or, with no end time, 12 hours
 * after it started), plus a 2-hour grace so a running bracket doesn't vanish early.
 */
export function dropFinished<T extends { startAt: number; endAt: number | null }>(tournaments: T[], nowSec: number): T[] {
  return tournaments.filter((t) => (t.endAt ?? t.startAt + 12 * 3600) + 2 * 3600 > nowSec);
}

async function readRegionEvents(region: string): Promise<KeptEvents> {
  return orThrow(await keptRegionEvents(region));
}

async function keptRegionEvents(region: string): Promise<KeptEvents | Unreadable> {
  "use cache: remote"; // shared by every server (round 563): a fresh server took 3-11 s on Events
  const db = createAdminClient({ forPage: true }); // reading for a page (round 588)
  const { data: row, error: readError } = await db.from("region_events").select("saved_at").eq("region", region).maybeSingle();
  if (readError) { // as above (rounds 588, 1550)
    cacheLife("seconds");
    return unreadable(`Saved region events unreadable: ${readError.message}`);
  }
  const savedAt = row?.saved_at ? Date.parse(row.saved_at) : 0;
  const now = Date.now();
  let snapshot: Snapshot;
  if (row?.saved_at && now - savedAt < MAX_SNAPSHOT_AGE_MS) {
    const kept = await keptSnapshot(region, row.saved_at); // read in full only after a new save (round 1654)
    if (isUnreadable(kept)) {
      cacheLife("seconds");
      return { unreadable: `Saved region events unreadable: ${kept.unreadable}` };
    }
    cacheLife(SAVED_COPY_LIFE);
    snapshot = kept.snapshot;
  } else {
    // The saved list is old: ask start.gg now. If start.gg is slow or sends nothing back, show the old
    // list (or none) for a couple of minutes instead of failing the page, and try again after that.
    try {
      snapshot = await syncRegionEvents(region);
      cacheLife("hours");
    } catch (e) {
      logFailure(e)("Region events refresh failed", region, e instanceof Error ? e.message : e);
      snapshot = row?.saved_at ? await savedSnapshot(region, row.saved_at).catch(() => NOTHING_SAVED) : NOTHING_SAVED;
      cacheLife({ stale: 60, revalidate: 120, expire: 600 });
    }
  }
  return shownEvents(snapshot, now);
}

/**
 * Every city in a saved list, spelled as a weekly's address spells it. Saved with the list (round 1656), so the weekly
 * index knows which region a city is in from a few bytes, also once the list is too old to read in full.
 */
function citiesOf(snapshot: Snapshot): string[] {
  const cities = new Set<string>();
  for (const t of [...(snapshot.recent ?? []), ...(snapshot.tournaments ?? [])]) if (t.city) cities.add(citySlug(t.city));
  return [...cities].sort();
}

/**
 * Fetches one region's events from start.gg and saves them. An empty answer when there was a list before
 * is almost certainly a start.gg hiccup: the old list is kept (and returned) instead.
 */
export async function syncRegionEvents(region: string): Promise<Snapshot> {
  const db = createAdminClient();
  const [tournaments, recent] = await Promise.all([getRegionTournaments(region), getRecentRegionTournaments(region)]);
  const now = new Date().toISOString();
  if (!tournaments.length && !recent.length) {
    const { data: old } = await db.from("region_events").select("data").eq("region", region).maybeSingle();
    const prev = old?.data as Snapshot | null;
    if (prev && (prev.tournaments?.length || prev.recent?.length)) {
      await db.from("region_events").update({ last_run: now, running_since: null }).eq("region", region);
      return prev;
    }
  }
  const { error } = await db
    .from("region_events")
    .upsert({ region, data: { tournaments, recent, cities: citiesOf({ tournaments, recent }) }, saved_at: now, last_run: now, running_since: null }, { onConflict: "region" });
  if (error) console.error("Saving region events failed", region, error.message);
  return { tournaments, recent };
}

/**
 * Page views keep a region's saved list fresh (like Texas): if it's over 3 hours old and nobody else is
 * refreshing it right now, refresh it in the background (call with after()).
 */
export async function refreshRegionIfStale(region: string, minutes = EVENTS_REFRESH_MINUTES) {
  if (!isRegion(region) || region === HOME_REGION) return refreshEventsIfStale(minutes);
  const db = createAdminClient();
  const due = new Date(Date.now() - minutes * 60_000).toISOString();
  const stuck = new Date(Date.now() - 10 * 60_000).toISOString();
  // Claim the refresh (one at a time per region): only rows that are due and not already being refreshed.
  const { data: claimed } = await db
    .from("region_events")
    .update({ running_since: new Date().toISOString() })
    .eq("region", region)
    .lt("last_run", due)
    .or(`running_since.is.null,running_since.lt.${stuck}`)
    .select("region");
  if (!claimed?.length) return;
  try {
    await syncRegionEvents(region);
  } catch (e) {
    // The claim is left in place: it counts as stuck after 10 minutes, and only then do page views
    // try again (not on the very next view while start.gg is failing).
    logFailure(e)("Region events refresh failed", region, e instanceof Error ? e.message : e);
  }
}

/**
 * The scheduled job: refreshes the saved events of every region someone on Smashy plays in (Texas has
 * its own job), oldest first, a few per run so the job stays quick.
 */
export async function syncActiveRegions(maxRegions = 20): Promise<number> {
  const db = createAdminClient();
  const { data: people } = await db.from("profiles").select("region").not("region", "is", null).neq("region", HOME_REGION).limit(5000);
  const active = [...new Set((people ?? []).map((p) => p.region as string))].filter(isRegion);
  if (!active.length) return 0;
  const { data: saved } = await db.from("region_events").select("region, saved_at").in("region", active);
  const savedAt = new Map((saved ?? []).map((r) => [r.region as string, r.saved_at ? Date.parse(r.saved_at) : 0]));
  const due = active
    .filter((r) => Date.now() - (savedAt.get(r) ?? 0) > EVENTS_REFRESH_MINUTES * 60_000)
    .sort((a, b) => (savedAt.get(a) ?? 0) - (savedAt.get(b) ?? 0))
    .slice(0, maxRegions);
  for (const region of due) {
    try {
      await syncRegionEvents(region);
    } catch (e) {
      logFailure(e)("Region events refresh failed", region, e instanceof Error ? e.message : e);
    }
  }
  return due.length;
}

/** Where a weekly's address leads: the expected weekly and the region it's in, or the posted event that took the address over (its slug), or nowhere. */
export type WeeklyLookup = { weekly: ExpectedWeekly; region: string; posted: null } | { weekly: null; region: null; posted: string | null };

/** A city name can be in several regions (Portland, Richmond): how many of them one lookup reads. */
const CITY_REGIONS_READ = 5;

/**
 * Looks up a weekly's address: in Texas first, then in the other regions it can be in. Those come from the index
 * below: the region that listed it when the index was made and, since round 1656, every region that has its city.
 * Each one's own kept list then decides, the same list its Events page shows, so a weekly that page lists is always
 * found. Before, the index alone decided. It's hours behind the lists and left out regions whose list was over a day
 * old, so every weekly in a quiet region led to "Weekly not found" for the first visitors of the day (all six of
 * Arizona's on 2026-12-25), and so did a weekly that was new since the index was made.
 *
 * A list over a day old is read again from start.gg here, as on its region's Events page. A made-up address is still
 * a quick "not found": a city no list has is in no region, so nothing more is read and start.gg isn't asked.
 *
 * The clock is read only inside kept answers (`weeklyRegionIndex`, `readRegionEvents`): a page can only be prepared
 * ahead of a visit that way (round 564). Once per request: a page's title and its body both ask.
 */
export const findWeekly = cache(async (id: string): Promise<WeeklyLookup> => {
  const texas = await readTexasEvents();
  const home = texas.expected.find((e) => e.id === id);
  if (home) return { weekly: home, region: HOME_REGION, posted: null };

  const { index, posted, cities } = await weeklyRegionIndex();
  const lists: KeptEvents[] = [texas];
  // The region that listed it when the index was made: nearly always the answer, so it's asked on its own.
  const listedIn = Object.hasOwn(index, id) ? index[id] : null;
  if (listedIn) {
    const events = await readRegionEvents(listedIn);
    const weekly = events.expected.find((e) => e.id === id);
    if (weekly) return { weekly, region: listedIn, posted: null };
    lists.push(events);
  }
  // Then every other region with its city, together: one whose list is over a day old waits on start.gg.
  const city = weeklyCity(id);
  const withCity = (city !== null && Object.hasOwn(cities, city) ? cities[city] : []).filter((region) => region !== listedIn).slice(0, CITY_REGIONS_READ);
  const answers = await Promise.allSettled(withCity.map((region) => readRegionEvents(region)));
  for (const [i, answer] of answers.entries()) {
    if (answer.status !== "fulfilled") continue;
    const weekly = answer.value.expected.find((e) => e.id === id);
    if (weekly) return { weekly, region: withCity[i], posted: null };
    lists.push(answer.value);
  }
  // A list that couldn't be read isn't "no such weekly": the page shows its error, as before.
  const failed = answers.find((answer): answer is PromiseRejectedResult => answer.status === "rejected");
  if (failed) throw failed.reason;
  // Not expected anywhere: usually because this week's sign-up page is posted (round 1640). The lists just read know
  // that before the index does.
  for (const events of lists) {
    const slug = postedFor(id, postedEditions(events.tournaments, events.asOf));
    if (slug) return { weekly: null, region: null, posted: slug };
  }
  return { weekly: null, region: null, posted: postedFor(id, posted) };
});

/** An expected weekly by its id, or null. */
export async function getExpectedWeekly(id: string): Promise<ExpectedWeekly | null> {
  return (await findWeekly(id)).weekly;
}

/** Every expected weekly's id, for the list search engines read (round 1640). */
export async function getExpectedWeeklyIds(): Promise<string[]> {
  const [{ expected }, { index }] = await Promise.all([getTexasEvents(), weeklyRegionIndex()]);
  return [...new Set([...expected.map((e) => e.id), ...Object.keys(index)])];
}

const INDEX_READS_AT_ONCE = 8;
/** A list saved before round 1656 doesn't carry its cities. Once it's over a day old it's read just for them, for this long after it was saved. */
const OLD_LIST_CITIES_MS = 14 * 24 * 60 * 60 * 1000;
type WeeklyIndex = { index: Record<string, string>; posted: Record<string, string>; cities: Record<string, string[]> };

/**
 * What a weekly's address is looked up in, outside Texas: which region listed each expected weekly (round 1263), each
 * series' posted event (round 1640) and which regions each city is in (round 1656). Building it needs every region's
 * saved list from the last day (about 6 MB), so it's kept 3 hours, shared by every server; `findWeekly` then reads
 * only the regions a weekly can be in. Before round 1263, each weekly page outside Texas read all of them every couple
 * of minutes: about two-thirds of the database's outgoing data. Since round 1654 it asks when each list was saved and
 * takes the lists from the copies the region pages keep (savedSnapshot), so only the ones saved since are read from
 * the database. A list over a day old gives only its cities, which are saved with it (`citiesOf`): a few bytes, and
 * enough to send a weekly's address to that region's own list.
 */
async function weeklyRegionIndex(): Promise<WeeklyIndex> {
  return orThrow(await keptWeeklyRegionIndex());
}

/**
 * The kept part of `weeklyRegionIndex`. Wrapped in `{ index }` so a weekly whose id happens to be "unreadable" can't
 * look like the failure marker.
 */
async function keptWeeklyRegionIndex(): Promise<WeeklyIndex | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  const now = Date.now();
  const { data: rows, error } = await createAdminClient({ forPage: true }).from("region_events").select("region, saved_at, cities:data->cities").not("data", "is", null).limit(300);
  // A busy database isn't "no such weekly", kept for hours (round 636). Not thrown here (round 1591, as in round 1550, lib/savedRead.ts):
  // Next.js logs an error thrown inside a kept answer as a page error even when the caller catches it.
  if (error) {
    cacheLife("seconds");
    return unreadable(`Weekly region index unreadable: ${error.message}`);
  }
  const cities = new Map<string, string[]>();
  const place = (region: string, found: string[]) => {
    for (const city of found) {
      const regions = cities.get(city) ?? [];
      if (!regions.includes(region)) cities.set(city, [...regions, region]);
    }
  };
  // Read in full: every list from the last day and, only for their cities, older ones saved without them.
  const due: { region: string; savedAt: string; fresh: boolean }[] = [];
  const quiet: { region: string; cities: string[] }[] = [];
  for (const r of rows ?? []) {
    if (r.region === HOME_REGION || !r.saved_at) continue;
    const age = now - Date.parse(r.saved_at);
    const saved = Array.isArray(r.cities) ? r.cities.filter((c): c is string => typeof c === "string") : null;
    if (age < MAX_SNAPSHOT_AGE_MS) due.push({ region: r.region, savedAt: r.saved_at, fresh: true });
    else if (saved) quiet.push({ region: r.region, cities: saved });
    else if (age < OLD_LIST_CITIES_MS) due.push({ region: r.region, savedAt: r.saved_at, fresh: false });
  }
  const lists: { region: string; snap: Snapshot }[] = [];
  let missed = false;
  // A few at a time: with nothing kept yet (a new release) this is about 50 reads.
  for (let i = 0; i < due.length; i += INDEX_READS_AT_ONCE) {
    const got = await Promise.all(due.slice(i, i + INDEX_READS_AT_ONCE).map(async (d) => ({ ...d, kept: await keptSnapshot(d.region, d.savedAt) })));
    for (const { region, fresh, kept } of got) {
      if (isUnreadable(kept)) {
        // Only an old list's cities were wanted: go on without them and try again in a few minutes.
        if (!fresh) {
          missed = true;
          continue;
        }
        // One missing list would drop its weeklies for hours, so it's a failure, as when the one big read failed. The
        // lists already read are kept, so the next try starts where this one stopped.
        cacheLife("seconds");
        return { unreadable: `Weekly region index unreadable: ${kept.unreadable}` };
      }
      place(region, citiesOf(kept.snapshot));
      if (fresh) lists.push({ region, snap: kept.snapshot });
    }
  }
  for (const q of quiet) place(q.region, q.cities);
  cacheLife(missed ? { stale: 60, revalidate: 300, expire: 3600 } : { stale: 300, revalidate: 3 * 3600, expire: 24 * 3600 });
  const nowSec = Math.floor(now / 1000);
  const index: Record<string, string> = {};
  const saved: SmashyTournament[] = [];
  for (const { region, snap } of lists) {
    for (const w of predictWeeklies(snap.recent ?? [], snap.tournaments ?? [], nowSec)) index[w.id] ??= region;
    saved.push(...(snap.tournaments ?? []));
  }
  return { index, posted: postedEditions(saved, nowSec), cities: Object.fromEntries(cities) };
}

/**
 * A region's recent (finished) tournaments from the saved copy only: no start.gg request. Empty when none is saved.
 * It asks when the list was saved and takes the kept copy (round 1657), not the whole list each time.
 */
export async function getSavedRecentTournaments(region: string): Promise<SmashyTournament[]> {
  const db = createAdminClient();
  const home = !isRegion(region) || region === HOME_REGION;
  const { data } = home
    ? await db.from("events_sync").select("saved_at").eq("id", 1).maybeSingle()
    : await db.from("region_events").select("saved_at").eq("region", region).maybeSingle();
  if (!data?.saved_at) return [];
  const list = await savedSnapshot(home ? HOME_REGION : region, data.saved_at).catch(() => null);
  return list?.recent ?? [];
}

/**
 * Every saved list, Texas's first, from the kept copies (round 1657): for the list for search engines (sitemap.ts) and
 * the social posts' weekly numbers (persona.ts), which read all 8 MB from the database each time before.
 * `failed`: a list couldn't be read and is left out.
 */
export async function savedEventLists(): Promise<{ lists: { region: string; tournaments: SmashyTournament[]; recent: SmashyTournament[] }[]; failed: boolean }> {
  const db = createAdminClient({ forPage: true });
  const [texas, regions] = await Promise.all([
    db.from("events_sync").select("saved_at").eq("id", 1).maybeSingle(),
    db.from("region_events").select("region, saved_at").not("data", "is", null).limit(300),
  ]);
  const wanted = [{ region: HOME_REGION, saved_at: texas.data?.saved_at ?? null }, ...(regions.data ?? []).filter((r) => r.region !== HOME_REGION)];
  const lists: { region: string; tournaments: SmashyTournament[]; recent: SmashyTournament[] }[] = [];
  let failed = !!texas.error || !!regions.error;
  for (let i = 0; i < wanted.length; i += INDEX_READS_AT_ONCE) {
    const got = await Promise.all(wanted.slice(i, i + INDEX_READS_AT_ONCE).map(async (r) => (r.saved_at ? { region: r.region, kept: await keptSnapshot(r.region, r.saved_at) } : null)));
    for (const one of got) {
      if (!one) continue;
      if (isUnreadable(one.kept)) failed = true;
      else lists.push({ region: one.region, tournaments: one.kept.snapshot.tournaments ?? [], recent: one.kept.snapshot.recent ?? [] });
    }
  }
  return { lists, failed };
}

/**
 * A city's page (round 1684), from its region's saved list however old that is: never a start.gg request while someone
 * waits, so search engines walking the city pages can't use up start.gg's limit. Null when the list has nothing there.
 */
export async function getCityPage(region: string, city: string): Promise<CityPage | null> {
  return isRegion(region) ? orThrow(await keptCityPage(region, city)).page : null;
}

/** A region's cities with enough going on for a page worth linking to, the busiest first (round 1684). */
export async function getBusyCities(region: string): Promise<City[]> {
  return (await getCities(region)).filter((c) => c.total >= CITY_MIN);
}

/** Every city in a region's list, the busiest first, with where it is on the map (round 1703: how far a member's next local is). */
export async function getCities(region: string): Promise<City[]> {
  return isRegion(region) ? orThrow(await keptCities(region)).cities : [];
}

/** How long a city's answer is kept: the lists change every few hours, and "coming up" should drop what has finished. */
const CITY_LIFE = { stale: 300, revalidate: 2 * 3600, expire: 24 * 3600 };

/** A region's saved list for the city pages: `none` when nothing was ever saved. A few bytes unless it was saved since (round 1654). */
async function listForCities(region: string): Promise<{ snapshot: Snapshot } | { none: true } | Unreadable> {
  const db = createAdminClient({ forPage: true });
  const { data, error } = region === HOME_REGION
    ? await db.from("events_sync").select("saved_at").eq("id", 1).maybeSingle()
    : await db.from("region_events").select("saved_at").eq("region", region).maybeSingle();
  if (error) return unreadable(`Saved events unreadable for cities: ${error.message}`);
  return data?.saved_at ? keptSnapshot(region, data.saved_at) : { none: true };
}

async function keptCityPage(region: string, city: string): Promise<{ page: CityPage | null } | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  const list = await listForCities(region);
  if (isUnreadable(list)) {
    cacheLife("seconds");
    return list;
  }
  cacheLife(CITY_LIFE);
  return { page: "none" in list ? null : cityPage(listsOf(list.snapshot), city, Math.floor(Date.now() / 1000)) };
}

async function keptCities(region: string): Promise<{ cities: City[] } | Unreadable> {
  "use cache: remote";
  const list = await listForCities(region);
  if (isUnreadable(list)) {
    cacheLife("seconds");
    return list;
  }
  cacheLife(CITY_LIFE);
  return { cities: "none" in list ? [] : citiesIn(listsOf(list.snapshot)) };
}

/**
 * What's on in the next seven days in a region, or around one of its cities, for the weekly Discord post (round 1685).
 * Read as it is now, for sending it; a region nobody has opened yet is fetched first. Null for a city it doesn't have.
 */
export async function readWeekAhead(region: string, city: string | null): Promise<Week | null> {
  if (!isRegion(region)) return null;
  let list = orThrow(await listForCities(region));
  if ("none" in list) {
    await getRegionEvents(region);
    list = orThrow(await listForCities(region));
  }
  return "none" in list ? null : weekAhead(listsOf(list.snapshot), city, Math.floor(Date.now() / 1000));
}

/** The same, kept for a couple of hours: the preview on /events/discord. */
export async function getWeekAhead(region: string, city: string | null): Promise<Week | null> {
  return isRegion(region) ? orThrow(await keptWeekAhead(region, city)).week : null;
}

async function keptWeekAhead(region: string, city: string | null): Promise<{ week: Week | null } | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  const list = await listForCities(region);
  if (isUnreadable(list)) {
    cacheLife("seconds");
    return list;
  }
  cacheLife(CITY_LIFE);
  return { week: "none" in list ? null : weekAhead(listsOf(list.snapshot), city, Math.floor(Date.now() / 1000)) };
}

const listsOf = (s: Snapshot) => ({ tournaments: s.tournaments ?? [], recent: s.recent ?? [] });

/**
 * Tournaments that finished in the last 7 days: the latest day first and, within a day,
 * the biggest first (a Thursday's 99-player local before its 7-player ones). From the saved past
 * list plus ones that were still upcoming when the list was saved and have ended since.
 */
function finishedThisWeek(snapshot: Snapshot, nowSec: number): SmashyTournament[] {
  const ended = (t: SmashyTournament) => (t.endAt ?? t.startAt + 12 * 3600) < nowSec;
  const byId = new Map<string, SmashyTournament>();
  for (const t of [...(snapshot.recent ?? []), ...(snapshot.tournaments ?? [])]) {
    if (t.startAt > nowSec - 7 * 86400 && ended(t)) byId.set(t.id, t);
  }
  const day = (t: SmashyTournament) => {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: t.timezone ?? "UTC" }).format(new Date(t.startAt * 1000)); // "2026-11-12", the venue's day
    } catch {
      return new Date(t.startAt * 1000).toISOString().slice(0, 10);
    }
  };
  return [...byId.values()]
    .sort((a, b) => day(b).localeCompare(day(a)) || (b.numAttendees ?? 0) - (a.numAttendees ?? 0) || b.startAt - a.startAt);
}

/**
 * A region's upcoming tournaments from the saved lists only (round 704, for "More smash near" on event
 * pages and the public API): never a start.gg request, so a busy event page can't use up start.gg's limit.
 * Texas reads its saved copy directly, however old (getTexasEvents would ask start.gg once the copy is
 * over a day old, round 1008); a region with nothing saved yet gives an empty list.
 */
export async function getSavedUpcomingTournaments(region: string): Promise<SmashyTournament[]> {
  if (!isRegion(region)) return [];
  const list = orThrow(region === HOME_REGION ? await readSavedTexasUpcoming() : await readSavedRegionUpcoming(region));
  return dropFinished(list, Math.floor(Date.now() / 1000));
}

async function readSavedRegionUpcoming(region: string): Promise<SmashyTournament[] | Unreadable> {
  "use cache: remote";
  // Only the upcoming part (round 1263): the whole saved list is about 8 times bigger.
  const { data, error } = await createAdminClient({ forPage: true }).from("region_events").select("tournaments:data->tournaments").eq("region", region).maybeSingle();
  if (error) { // round 1550
    cacheLife("seconds");
    return unreadable(`Saved region events unreadable: ${error.message}`);
  }
  cacheLife(SAVED_UPCOMING_LIFE);
  return ((data?.tournaments ?? []) as unknown) as SmashyTournament[];
}

async function readSavedTexasUpcoming(): Promise<SmashyTournament[] | Unreadable> {
  "use cache: remote";
  // Only the upcoming part (round 1263): Texas's whole saved list is about 11 times bigger.
  const { data, error } = await createAdminClient({ forPage: true }).from("events_sync").select("tournaments:data->tournaments").eq("id", 1).maybeSingle();
  if (error) { // round 1550
    cacheLife("seconds");
    return unreadable(`Saved events unreadable: ${error.message}`);
  }
  cacheLife(SAVED_UPCOMING_LIFE);
  return ((data?.tournaments ?? []) as unknown) as SmashyTournament[];
}
