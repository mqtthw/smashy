// Fetching every offline Melee event since 2024 (round 1700, docs/luckystats-parity-plan.md R1; Matthew 2026-11-28: "Melee
// offline sets since 2024", on Vercel). Part of the history fill chain (api/cron/history-fill), a few minutes a run, one
// week of events after another:
//   1. find the week's events on start.gg;  2. save each one's finished sets;  3. work out that week's ratings.
// It asks start.gg every two seconds and gives way when visitors need it. Each step is one request to the database that
// answers with next to nothing (the free plan counts what it sends out), and happens whole or not at all
// (supabase/migrations/20270126140000_melee_results.sql), so a run that is cut off is simply picked up by the next.
import "server-only";
import { SETTLED_RD, weekOf, weekStart } from "./majorRatings";
import { countsForRatings, MELEE_ID, meleeSet, rateWeek, type MeleeSet, type RawEvent, type RawSet, type SeenPlayer, type WeekToRate } from "./meleeResults";
import { errorText } from "./savedRead";
import { isTooComplex, startggLoad, startggQuery } from "./startgg";
import { createAdminClient } from "./supabase/admin";

const EVERY_MS = 2000;
const BUSY_LOAD = 32; // of start.gg's 80 a minute, this fill's own 30 included
const SETTLED_MS = 2 * 86400_000; // events this recent may still be fixing their brackets
const TOURNAMENTS_PER_PAGE = 50;
const SETS_PER_PAGE = 50; // halved when start.gg says a page is too big (sets with characters are bigger)
const SAVE_AT = { events: 20, sets: 1000 };
const MARGIN_MS = 15_000;

/** What a run did: weeks found, events saved, sets saved, weeks rated. */
export type MeleeFill = { weeks: number; events: number; sets: number; rated: number };
class OutOfRoom extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fills until `until` (ms). Does nothing while another server is at it, or when the database is nearly full. `every` is a stand-in for tests. */
export async function fillMeleeResults({ until, every = EVERY_MS }: { until: number; every?: number }): Promise<MeleeFill> {
  const did: MeleeFill = { weeks: 0, events: 0, sets: 0, rated: 0 };
  const db = createAdminClient();
  const call = async <T>(answer: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> => {
    const { data, error } = await answer;
    if (error) throw new Error(`Melee results: ${error.message}`);
    return data as T;
  };
  const now = () => Date.now();
  const room = () => now() < until - MARGIN_MS;
  let last = 0;
  const ask = async <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
    await sleep(Math.max(0, last + every - now()));
    if (!room() || startggLoad() > BUSY_LOAD) throw new OutOfRoom();
    last = now();
    return startggQuery<T>(query, variables);
  };
  type Page<N> = { pageInfo: { totalPages: number | null } | null; nodes: N[] | null } | null | undefined;
  /** Every page of a list from `at` on, in smaller pages when start.gg says they're too big. `at` moves along, so it says where a cut off read got to. */
  const pages = async <N>(at: { page: number; per: number }, read: (page: number, per: number) => Promise<Page<N>>, each: (nodes: N[]) => void): Promise<void> => {
    for (let total = at.page; at.page <= Math.min(total, 1000); ) {
      try {
        const got = await read(at.page, at.per);
        each(got?.nodes ?? []);
        total = got?.pageInfo?.totalPages ?? 1;
        at.page++;
      } catch (e) {
        if (!isTooComplex(e) || at.per <= 1) throw e;
        const half = Math.floor(at.per / 2);
        // Back to the first page that isn't whole yet (a set read twice is saved once).
        at.page = Math.floor(((at.page - 1) * at.per) / half) + 1;
        at.per = half;
        total = Math.max(total, at.page);
      }
    }
  };

  const findWeek = async (week: number) => {
    type Tournament = { slug: string | null; name: string | null; startAt: number | null; countryCode: string | null; addrState: string | null; events: RawEvent[] | null };
    const from = weekStart(week) / 1000;
    const to = weekStart(week + 1) / 1000;
    const list: Tournament[] = [];
    await pages<Tournament>({ page: 1, per: TOURNAMENTS_PER_PAGE }, async (page, per) => (await ask<{ tournaments: { pageInfo: { totalPages: number | null }; nodes: Tournament[] | null } | null }>(
      `query MeleeWeek($page: Int!, $per: Int!, $after: Timestamp!, $before: Timestamp!) {
        tournaments(query: { page: $page, perPage: $per, sortBy: "startAt asc", filter: { videogameIds: [${MELEE_ID}], past: true, afterDate: $after, beforeDate: $before } }) {
          pageInfo { totalPages }
          nodes { slug name startAt countryCode addrState events(filter: { videogameId: [${MELEE_ID}] }) { id name startAt numEntrants isOnline teamRosterSize { maxPlayers } } } } }`,
      // A day either side: events keep the week they start in, which may not be their tournament's.
      { page, per, after: from - 86400, before: to + 86400 },
    )).tournaments, (nodes) => list.push(...nodes));
    const events = list.flatMap((t) => (t.events ?? []).filter((e) => t.slug && countsForRatings(e)).map((e) => {
      const at = e.startAt ?? t.startAt ?? 0;
      return { at, event_id: Number(e.id), slug: t.slug!.replace(/^tournament\//, ""), tournament: t.name ?? t.slug!, name: e.name ?? "Melee Singles", start_at: new Date(at * 1000).toISOString(), entrants: e.numEntrants ?? 0, country: t.countryCode, region: t.addrState };
    })).filter((e) => e.at >= from && e.at < to);
    await call(db.rpc("melee_found", { week, events }));
  };

  const readSets = (id: number, at: { page: number; per: number }, each: (nodes: RawSet[]) => void) => pages<RawSet>(at, async (page, per) => (await ask<{ event: { sets: { pageInfo: { totalPages: number | null }; nodes: RawSet[] | null } | null } | null }>(
    `query MeleeSets($id: ID!, $page: Int!, $per: Int!) { event(id: $id) { sets(page: $page, perPage: $per, sortType: STANDARD, filters: { hideEmpty: true }) { pageInfo { totalPages }
      nodes { id winnerId slots { entrant { id participants { gamerTag prefix player { id } } } standing { stats { score { value } } } } games { selections { entrant { id } character { name } } } } } } }`,
    { id, page, per },
  )).event?.sets, each);

  /** Saves these events' sets, a few events per request. False when it had to stop. */
  const saveEvents = async (events: { event_id: number; page: number | null; per: number | null }[]): Promise<boolean> => {
    let done: number[] = [];
    let failed: number[] = [];
    let sets: MeleeSet[] = [];
    let players = new Map<number, SeenPlayer>();
    let misses = 0; // in a row: start.gg itself is down, so nobody's event is to blame
    const save = async (part: { event_id: number; page: number; per: number } | null = null) => {
      if (!done.length && !failed.length && !part) return;
      await call(db.rpc("melee_save", { done, sets, players: [...players.values()], failed, part }));
      did.events += done.length;
      did.sets += sets.length;
      [done, failed, sets, players] = [[], [], [], new Map()];
    };
    for (const { event_id: id, page, per } of events) {
      const at = { page: page ?? 1, per: per ?? SETS_PER_PAGE };
      try {
        await readSets(id, at, (nodes) => {
          for (const r of nodes.flatMap((s) => meleeSet(s, id) ?? [])) {
            sets.push(r.row);
            for (const p of r.players) players.set(p.player_id, p);
          }
        });
        done.push(id);
        misses = 0;
      } catch (e) {
        if (!(e instanceof OutOfRoom)) console.error(`Melee results: event ${id}:`, errorText(e));
        const stop = e instanceof OutOfRoom || /rate limited|busy/i.test(errorText(e));
        if (!stop) failed.push(id);
        if (stop || ++misses >= 3) {
          if (!stop) failed = failed.slice(0, -misses);
          // Too big for what was left of this run: the next one goes on from here.
          await save(stop && at.page > 1 ? { event_id: id, ...at } : null);
          return false;
        }
      }
      if (done.length >= SAVE_AT.events || sets.length >= SAVE_AT.sets) await save();
    }
    await save();
    return true;
  };

  const at = await call<{ found: number; rated: number } | null>(db.rpc("melee_fill_start", { seconds: Math.ceil((until - now()) / 1000) + 30 }));
  if (!at) {
    console.log("Melee results: not now (another run is at it, or the database is over 420 MB)");
    return did;
  }
  try {
    while (room()) {
      const todo = await call<{ event_id: number; page: number | null; per: number | null }[]>(db.from("melee_events").select("event_id, page, per").eq("state", 0).order("start_at").limit(200));
      if (todo.length) {
        if (!(await saveEvents(todo))) break;
      } else if (at.rated < at.found) {
        const week = at.rated + 1;
        const data = await call<WeekToRate | null>(db.rpc("melee_week", { week }));
        if (!data) break;
        await call(db.rpc("melee_rated", { week, ratings: rateWeek(week, data, SETTLED_RD), sure: SETTLED_RD }));
        at.rated = week;
        did.rated++;
      } else if (at.found + 1 < weekOf(now() - SETTLED_MS)) {
        await findWeek(at.found + 1);
        at.found++;
        did.weeks++;
      } else break; // up to date
    }
  } catch (e) {
    if (!(e instanceof OutOfRoom)) console.error(errorText(e));
  } finally {
    await db.from("melee_fill").update({ busy_until: null }).eq("id", 1);
  }
  return did;
}
