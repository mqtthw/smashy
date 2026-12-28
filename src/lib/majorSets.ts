// Smash history, steps H4 and H5 (docs/archive-plan.md): the sets played at each major, saved once from
// start.gg in `major_sets`, for head-to-head at majors (the player compare page) and the characters
// each top 8 player used (Smash history and hand-added major pages). Facts only, credited to start.gg.
//
// What's saved: each major's main singles bracket per game (its biggest in-person singles event), from
// the final phases only: the phases of 64 players or fewer at the end of the bracket (top 64, top 8),
// or the last phase when there's none that small. A 3,000-player major has ~6,000 sets, nearly all in
// pools between players nobody looks up; its top 64 is ~140 sets, about 6 requests instead of ~250, and
// holds the sets between the players historians compare. Biggest brackets first.
//
// Hand-added majors (2014–2016) whose start.gg tournament round 526 found (`major_events.startgg_tournament`)
// are included: their bracket is the one full standings matched, or the singles event sharing the most
// top 8 players.
//
// Filled slowly in the background (the daily job, and a few requests after someone opens a year on
// Smash history): 1.5 s between requests, stopping when this server has sent 25 of start.gg's 80 a
// minute (live brackets and guests come first), one bracket at a time claimed in the database.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { characterKey } from "./characters";
import { gameOfEvent, type GameKey } from "./games";
import { isManualEvent } from "./handMajors";
import type { MajorEvent, Top8Row } from "./majorEvents";
import { pickMainEvent } from "./mainEvent";
import { isParryggMajor, MAJORS_TAG } from "./majors";
import { linkKey, linkedId, nameKey } from "./playerLinks";
import { errorText, orThrow, unreadable, type Unreadable } from "./savedRead";
import { isTooComplex, startggLoad, startggQuery } from "./startgg";
import { createAdminClient } from "./supabase/admin";
import { allRows } from "./supabase/allRows";
import { createGuestClient } from "./supabase/guest";
import { createClient } from "./supabase/server";

const PAUSE_MS = 1500;
const BUSY_LOAD = 25; // the same give-way point as the top 8 filler (majorEvents.ts)
const FINAL_PHASE_MAX = 64; // phases this small (or smaller) at the end of a bracket are saved
const FIRST_PAGE_SIZE = 32; // sets per request; halved when start.gg says a page is too big
const MAX_PAGES = 40;
const SETTLED_DAYS = 3; // a major that ended this recently may still be fixing its bracket
const MANUAL_SLUGS_PER_READ = 60; // hand-added majors asked about in one request (their names go in its address)

// ---------- start.gg shapes and turning them into rows (pure, tested) ----------

export type RawPhase = { id: string | number; name: string | null; phaseOrder: number | null; numSeeds: number | null };
type RawSlot = {
  entrant: { id: string | number; name: string | null; participants: { gamerTag?: string | null; player: { id: string | number } | null }[] | null } | null;
  standing: { stats: { score: { value: number | null } | null } | null } | null;
};
export type RawMajorSet = {
  id: string | number;
  fullRoundText: string | null;
  round: number | null;
  winnerId: string | number | null;
  completedAt: number | null;
  phaseGroup: { phase: { id: string | number } | null } | null;
  slots: RawSlot[] | null;
  games: { selections: { entrant: { id: string | number } | null; character: { name: string | null } | null }[] | null }[] | null;
};

export type SavedSet = {
  set_id: string;
  major_slug: string;
  event_id: string;
  game: GameKey;
  phase: string | null;
  round: string | null;
  sort_order: number;
  completed_at: string | null;
  p1_id: string | null;
  p1_name: string;
  p1_score: number | null;
  p1_chars: string[];
  p2_id: string | null;
  p2_name: string;
  p2_score: number | null;
  p2_chars: string[];
  winner: 1 | 2;
};

/**
 * The phases whose sets are saved: from the end of the bracket back, every phase of 64 players or
 * fewer (top 64, then top 8); when the last phase is bigger (one big bracket), just that one.
 */
export function finalPhases(phases: RawPhase[]): RawPhase[] {
  const ordered = [...phases].sort((a, b) => (a.phaseOrder ?? 0) - (b.phaseOrder ?? 0));
  const out: RawPhase[] = [];
  for (let i = ordered.length - 1; i >= 0; i--) {
    const seeds = ordered[i].numSeeds;
    if (seeds != null && seeds <= FINAL_PHASE_MAX) out.unshift(ordered[i]);
    else break;
  }
  return out.length ? out : ordered.slice(-1);
}

/** A tag without its sponsor ("C9 | Mang0" → "Mang0"). */
export const tagOnly = (name: string) => name.split(" | ").at(-1)!.trim();

/** One start.gg set → a row, or null for sets that weren't played (byes, DQs, unfinished). */
export function toSavedSet(raw: RawMajorSet, at: { majorSlug: string; eventId: string; game: GameKey; phases: Map<string, RawPhase> }): SavedSet | null {
  const slots = (raw.slots ?? []).filter((s) => s.entrant);
  if (slots.length !== 2 || raw.winnerId == null) return null;
  const scores = slots.map((s) => s.standing?.stats?.score?.value ?? null);
  if (scores.some((v) => v != null && v < 0)) return null; // a DQ isn't a set played
  const [e1, e2] = slots.map((s) => s.entrant!);
  const winner = String(raw.winnerId) === String(e1.id) ? 1 : String(raw.winnerId) === String(e2.id) ? 2 : null;
  if (!winner) return null;
  const solo = (e: NonNullable<RawSlot["entrant"]>) => (e.participants?.length === 1 ? e.participants[0] : null);
  const chars = (entrantId: string | number) =>
    (raw.games ?? []).flatMap((g) => (g.selections ?? []).filter((s) => String(s.entrant?.id) === String(entrantId) && s.character?.name).map((s) => s.character!.name!));
  const phase = raw.phaseGroup?.phase ? at.phases.get(String(raw.phaseGroup.phase.id)) : undefined;
  const round = raw.round ?? 0;
  const idOf = (e: NonNullable<RawSlot["entrant"]>) => {
    const id = solo(e)?.player?.id;
    return id != null && /^\d{1,12}$/.test(String(id)) ? String(id) : null;
  };
  return {
    set_id: String(raw.id),
    major_slug: at.majorSlug,
    event_id: at.eventId,
    game: at.game,
    phase: phase?.name ?? null,
    round: raw.fullRoundText,
    // Phase first, then the round: winners and losers side of the same round next to each other.
    sort_order: (phase?.phaseOrder ?? 0) * 1000 + Math.abs(round) * 2 + (round < 0 ? 1 : 0),
    completed_at: raw.completedAt ? new Date(raw.completedAt * 1000).toISOString() : null,
    p1_id: idOf(e1),
    p1_name: e1.name ?? solo(e1)?.gamerTag ?? "?",
    p1_score: scores[0],
    p1_chars: chars(e1.id),
    p2_id: idOf(e2),
    p2_name: e2.name ?? solo(e2)?.gamerTag ?? "?",
    p2_score: scores[1],
    p2_chars: chars(e2.id),
    winner,
  };
}

/** Characters by how many games they were played in, most first (ties: first played first). */
export function mostPlayed(games: string[]): string[] {
  const count = new Map<string, number>();
  for (const c of games) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

// start.gg names that Smashy's character list spells differently.
const CHARACTER_ALIASES: Record<string, string> = {
  rosalina: "rosalina-and-luma",
  "banjo-kazooie": "banjo-and-kazooie",
  "pyra-mythra": "pyra-and-mythra",
  pyra: "pyra-and-mythra",
  mythra: "pyra-and-mythra",
  "game-and-watch": "mr-game-and-watch",
  "duck-hunt-duo": "duck-hunt",
};
/** A start.gg character name → Smashy's character key (for stock icons). */
export const startggCharacterKey = (name: string) => {
  const key = characterKey(name);
  return CHARACTER_ALIASES[key] ?? key;
};

// startggTournament: a hand-added major's start.gg tournament (round 526, saved in round 533);
// startggEventId: its bracket, when full standings (step H3) already found it there.
export type Candidate = { majorSlug: string; eventId: string; game: GameKey; entrants: number; top8: Top8Row[]; startggTournament?: string | null; startggEventId?: string | null };

/** Each major's main singles bracket per game: its biggest in-person singles event. Biggest first. */
export function mainBrackets(rows: Candidate[]): Candidate[] {
  const best = new Map<string, Candidate>();
  for (const r of rows) {
    const key = `${r.majorSlug}|${r.game}`;
    const had = best.get(key);
    if (!had || r.entrants > had.entrants) best.set(key, r);
  }
  return [...best.values()].sort((a, b) => b.entrants - a.entrants);
}

/** A bracket as the fill reads it: everything the choice needs except its top 8 (round 1662). */
export type BracketRow = { major_slug: string; event_id: string; game: GameKey; entrants: number | null; startgg_tournament: string | null };
const rowKey = (r: { major_slug: string; event_id: string }) => `${r.major_slug}|${r.event_id}`;

/**
 * The hand-added brackets start.gg may hold that aren't done or being saved (`busy`): the only ones whose top 8 is
 * needed (it's how the bracket is found on start.gg), so the only ones it's read for. Exported for tests.
 */
export function openManualBrackets(rows: BracketRow[], busy: ReadonlySet<string>): BracketRow[] {
  return rows.filter((r) => isManualEvent(r.major_slug, r.event_id) && !!r.startgg_tournament && !busy.has(rowKey(r)));
}

/**
 * The brackets to save, biggest first: each major's main bracket per game, unless it's done or being saved (`busy`).
 * A hand-added bracket counts only when start.gg may hold it and its top 8 has players to find it by (`top8s`, read
 * for the open ones only); one that's done was found that way once, so it still counts and isn't asked about again.
 * Exported for tests.
 */
export function bracketsToSave(rows: BracketRow[], busy: ReadonlySet<string>, top8s: ReadonlyMap<string, Top8Row[]>, startggIds: ReadonlyMap<string, string>): Candidate[] {
  const all = rows
    .filter((r) => {
      if (isParryggMajor(r.major_slug)) return false;
      if (!isManualEvent(r.major_slug, r.event_id)) return true;
      return !!r.startgg_tournament && (busy.has(rowKey(r)) || (top8s.get(rowKey(r)) ?? []).some((x) => x.playerId));
    })
    .map((r): Candidate => ({
      majorSlug: r.major_slug,
      eventId: r.event_id,
      game: r.game,
      entrants: r.entrants ?? 0,
      top8: top8s.get(rowKey(r)) ?? [],
      startggTournament: r.startgg_tournament,
      startggEventId: startggIds.get(rowKey(r)) ?? null,
    }));
  return mainBrackets(all).filter((c) => !busy.has(`${c.majorSlug}|${c.eventId}`));
}

// ---------- filling ----------

type Budget = { requests: number; until: number };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class OutOfRoom extends Error {}

/** One start.gg request within the budget: paced, and only while start.gg has room. */
async function ask<T>(budget: Budget, query: string, variables: Record<string, unknown>): Promise<T> {
  if (budget.requests <= 0 || Date.now() > budget.until || startggLoad() > BUSY_LOAD) throw new OutOfRoom();
  budget.requests--;
  await sleep(PAUSE_MS);
  return startggQuery<T>(query, variables);
}

const PHASES = "phases { id name phaseOrder numSeeds }";

/** A hand-added major's bracket on start.gg: the singles event in its game sharing the most top 8 players. */
async function findManualEvent(budget: Budget, c: Candidate): Promise<{ id: string; phases: RawPhase[] } | null> {
  const slug = c.startggTournament;
  if (!slug) return null;
  type Ev = { id: string | number; videogame: { id: number | string } | null; teamRosterSize: { maxPlayers: number | null } | null; phases: RawPhase[] | null; standings: { nodes: { entrant: { participants: { player: { id: number | string } | null }[] | null } | null }[] | null } | null };
  const data = await ask<{ tournament: { events: Ev[] | null } | null }>(
    budget,
    `query T($slug: String!) { tournament(slug: $slug) { events { id name videogame { id } teamRosterSize { maxPlayers } ${PHASES}
      standings(query: { perPage: 8, page: 1 }) { nodes { entrant { participants { player { id } } } } } } } }`,
    { slug },
  );
  const ours = new Set(c.top8.map((r) => r.playerId).filter(Boolean));
  let best: { id: string; phases: RawPhase[]; shared: number } | null = null;
  for (const e of data.tournament?.events ?? []) {
    if (gameOfEvent(e) !== c.game || (e.teamRosterSize?.maxPlayers ?? 1) > 1) continue;
    const shared = (e.standings?.nodes ?? []).filter((n) => n.entrant?.participants?.length === 1 && ours.has(String(n.entrant.participants[0].player?.id))).length;
    if (shared >= 2 && (!best || shared > best.shared)) best = { id: String(e.id), phases: e.phases ?? [], shared };
  }
  return best;
}

const SET_FIELDS = `id fullRoundText round winnerId completedAt phaseGroup { phase { id } }
  slots { entrant { id name participants { gamerTag player { id } } } standing { stats { score { value } } } }
  games { selections { entrant { id } character { name } } }`;

/** Every set of these phases, in pages (halving the page size when start.gg says it's too much). */
async function fetchSets(budget: Budget, eventId: string, phaseIds: string[]): Promise<RawMajorSet[]> {
  const out: RawMajorSet[] = [];
  let size = FIRST_PAGE_SIZE;
  for (let page = 1, total = 1; page <= Math.min(total, MAX_PAGES); ) {
    try {
      const data = await ask<{ event: { sets: { pageInfo: { totalPages: number | null }; nodes: RawMajorSet[] | null } | null } | null }>(
        budget,
        `query S($id: ID!, $page: Int!, $per: Int!, $phases: [ID]) { event(id: $id) {
          sets(page: $page, perPage: $per, sortType: STANDARD, filters: { phaseIds: $phases, hideEmpty: true }) { pageInfo { totalPages } nodes { ${SET_FIELDS} } } } }`,
        { id: eventId, page, per: size, phases: phaseIds },
      );
      out.push(...(data.event?.sets?.nodes ?? []));
      total = data.event?.sets?.pageInfo.totalPages ?? 1;
      page++;
    } catch (e) {
      if (!isTooComplex(e) || size <= 8) throw e;
      // Same sets, smaller pages: what's fetched so far is a whole number of the new pages.
      page = (page - 1) * 2 + 1;
      size /= 2;
    }
  }
  return out;
}

/** Saves one bracket's sets. Returns how many, or throws (the claim then runs out and it's tried again). */
async function saveBracket(budget: Budget, c: Candidate): Promise<number> {
  const db = createAdminClient();
  const done = (fields: { sets: number; startgg_event_id?: string | null; note?: string | null; characters?: Record<string, string[]> }) =>
    db.from("major_set_progress").update({ ...fields, done_at: new Date().toISOString() }).eq("major_slug", c.majorSlug).eq("event_id", c.eventId);

  let found: { id: string; phases: RawPhase[] } | null;
  if (isManualEvent(c.majorSlug, c.eventId) && !c.startggEventId) {
    found = await findManualEvent(budget, c);
  } else {
    const id = isManualEvent(c.majorSlug, c.eventId) ? c.startggEventId : c.eventId;
    const data = await ask<{ event: { id: string | number; phases: RawPhase[] | null } | null }>(budget, `query P($id: ID!) { event(id: $id) { id ${PHASES} } }`, { id });
    found = data.event ? { id: String(data.event.id), phases: data.event.phases ?? [] } : null;
  }
  if (!found || !found.phases.length) {
    await done({ sets: 0, note: found ? "no phases on start.gg" : "not found on start.gg" });
    return 0;
  }
  const phases = finalPhases(found.phases);
  const raw = await fetchSets(budget, found.id, phases.map((p) => String(p.id)));
  const byId = new Map(found.phases.map((p) => [String(p.id), p]));
  const rows = raw.flatMap((s) => toSavedSet(s, { majorSlug: c.majorSlug, eventId: c.eventId, game: c.game, phases: byId }) ?? []);
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("major_sets").upsert(rows.slice(i, i + 200), { onConflict: "set_id" });
    if (error) throw error;
  }
  await done({ sets: rows.length, startgg_event_id: found.id, note: phases.map((p) => p.name).join(", ") || null, characters: bracketCharacters(rows) });
  return rows.length;
}

/**
 * Saves the sets of brackets that don't have them yet, biggest first, until the budget runs out or
 * start.gg is busy. `slugs` limits it to these majors (a year someone opened). Call in the background.
 */
export async function fillMajorSets(opts: { slugs?: string[]; maxRequests?: number; until?: number } = {}): Promise<{ brackets: number; sets: number }> {
  const budget: Budget = { requests: opts.maxRequests ?? 200, until: opts.until ?? Date.now() + 120_000 };
  const db = createAdminClient();
  if (opts.slugs && !opts.slugs.length) return { brackets: 0, sets: 0 };
  // This runs in the daily job and in every run of the fill chain, so it reads as little as it can (round 1662). It
  // used to fetch every bracket's whole top 8 each time (about 1.5 MB, 150 KB on the wire) though only a hand-added
  // bracket still to do needs one, every hand-added major's standings ids, and the finished brackets in one request,
  // which the database cuts at 1,000 rows: past that, a finished bracket looked unsaved and was asked for (and
  // refused) again on every run.
  // Every bracket, a thousand at a time (round 1068: one read stopped at 1,000 of 1,187, so 187 brackets never had
  // their sets saved).
  const settledBefore = new Date(Date.now() - SETTLED_DAYS * 86400_000).toISOString();
  const candidates = (from: number, to: number) => {
    let query = db
      .from("major_events")
      .select("major_slug, event_id, game, entrants, startgg_tournament, major:majors!inner ( hidden )")
      .eq("teams", false)
      .eq("online", false)
      .eq("major.hidden", false)
      .lt("major.end_at", settledBefore);
    if (opts.slugs) query = query.in("major_slug", opts.slugs);
    return query.order("major_slug").order("event_id").range(from, to);
  };
  // Done, or being saved by another server right now (a claim older than 15 minutes counts as dead): only which ones.
  const claimedSince = new Date(Date.now() - 15 * 60_000).toISOString();
  const taken = (from: number, to: number) => {
    let query = db.from("major_set_progress").select("major_slug, event_id").or(`done_at.not.is.null,claimed_at.gt."${claimedSince}"`);
    if (opts.slugs) query = query.in("major_slug", opts.slugs);
    return query.order("major_slug").order("event_id").range(from, to);
  };
  const [data, progress] = await Promise.all([allRows(candidates), allRows(taken)]);
  const rows = data as unknown as BracketRow[];
  const busy = new Set(progress.map(rowKey));
  // Hand-added brackets still to do: their top 8s (who to look for on start.gg), and the bracket full standings
  // already found there (saves looking it up again). None once they're all saved, so then nothing is asked.
  const top8s = new Map<string, Top8Row[]>();
  const startggIds = new Map<string, string>();
  const open = openManualBrackets(rows, busy);
  const openSlugs = [...new Set(open.map((r) => r.major_slug))];
  for (let i = 0; i < openSlugs.length; i += MANUAL_SLUGS_PER_READ) {
    const slugs = openSlugs.slice(i, i + MANUAL_SLUGS_PER_READ);
    const [{ data: lists, error: listsError }, { data: standings }] = await Promise.all([
      db.from("major_events").select("major_slug, event_id, top8").in("major_slug", slugs).not("startgg_tournament", "is", null).limit(1000),
      db.from("major_standings").select("major_slug, event_id, startgg_event_id").like("major_slug", "manual/%").in("major_slug", slugs).not("startgg_event_id", "is", null).limit(1000),
    ]);
    if (listsError) throw listsError;
    for (const r of lists ?? []) top8s.set(rowKey(r), r.top8 as Top8Row[]);
    for (const r of standings ?? []) startggIds.set(rowKey(r), r.startgg_event_id as string);
  }
  const todo = bracketsToSave(rows, busy, top8s, startggIds);

  let brackets = 0;
  let sets = 0;
  for (const c of todo) {
    if (budget.requests < 3 || Date.now() > budget.until - 20_000 || startggLoad() > BUSY_LOAD) break;
    const { data: mine, error: claimError } = await db.rpc("claim_major_set_event", { slug: c.majorSlug, event: c.eventId });
    if (claimError) {
      console.error("Couldn't claim a bracket to save sets for:", claimError.message);
      break;
    }
    if (!mine) continue;
    try {
      sets += await saveBracket(budget, c);
      brackets++;
    } catch (e) {
      if (e instanceof OutOfRoom) break; // the claim runs out and it's tried again next time
      const message = e instanceof Error ? e.message : String(e);
      console.error(`Couldn't save sets for ${c.majorSlug} ${c.eventId}:`, message);
      if (/rate limited|busy/i.test(message)) break;
    }
  }
  return { brackets, sets };
}

// ---------- reading ----------

export type MajorSetRow = SavedSet & { major: { name: string; start_at: string } };

/** Who a side of a set is: their start.gg player id, or the player an admin linked their tag to (in this game). */
export function sideId(id: string | null, name: string, links: Map<string, string>, game?: string): string | null {
  return id ?? linkedId(links, game, nameKey(tagOnly(name))) ?? null;
}

export type MajorMeeting = {
  setId: string;
  majorSlug: string;
  majorName: string;
  startAt: string;
  game: GameKey;
  phase: string | null;
  round: string | null;
  aWon: boolean;
  aScore: number | null;
  bScore: number | null;
  aChars: string[];
  bChars: string[];
};

/** A set between a and b, from a's side (null when it isn't one). */
export function asMeeting(r: MajorSetRow, a: string, b: string, links: Map<string, string>): MajorMeeting | null {
  const s1 = sideId(r.p1_id, r.p1_name, links, r.game);
  const s2 = sideId(r.p2_id, r.p2_name, links, r.game);
  const aFirst = s1 === a && s2 === b;
  if (!aFirst && !(s1 === b && s2 === a)) return null;
  return {
    setId: r.set_id,
    majorSlug: r.major_slug,
    majorName: r.major.name,
    startAt: r.major.start_at,
    game: r.game,
    phase: r.phase,
    round: r.round,
    aWon: r.winner === (aFirst ? 1 : 2),
    aScore: aFirst ? r.p1_score : r.p2_score,
    bScore: aFirst ? r.p2_score : r.p1_score,
    aChars: mostPlayed(aFirst ? r.p1_chars : r.p2_chars),
    bChars: mostPlayed(aFirst ? r.p2_chars : r.p1_chars),
  };
}

const SET_COLUMNS = "set_id, major_slug, event_id, game, phase, round, sort_order, completed_at, p1_id, p1_name, p1_score, p1_chars, p2_id, p2_name, p2_score, p2_chars, winner";

/** Every saved set two players played at majors (hidden majors left out), newest first. */
export async function getMajorHeadToHead(a: string, b: string): Promise<MajorMeeting[]> {
  if (!/^\d{1,12}$/.test(a) || !/^\d{1,12}$/.test(b)) return [];
  const supabase = await createClient();
  const { data: linkRows } = await supabase.from("player_name_links").select("name_key, player_id, game").in("player_id", [a, b]);
  const links = new Map((linkRows ?? []).map((l) => [linkKey(l.name_key as string, (l.game as string) || null), l.player_id as string]));
  // Sets between the two ids, plus (for tags an admin linked) sets where one side has no id: matched by name below.
  const filters = [`and(p1_id.eq.${a},p2_id.eq.${b})`, `and(p1_id.eq.${b},p2_id.eq.${a})`];
  if (links.size) filters.push(`and(p1_id.is.null,p2_id.in.(${a},${b}))`, `and(p2_id.is.null,p1_id.in.(${a},${b}))`);
  // (major_sets links to majors through major_events, so the majors are read on their own.)
  const { data, error } = await supabase.from("major_sets").select(SET_COLUMNS).or(filters.join(",")).limit(1000);
  if (error) throw error;
  const rows = (data ?? []) as unknown as SavedSet[];
  const slugs = [...new Set(rows.map((r) => r.major_slug))];
  const { data: majors, error: majorsError } = slugs.length
    ? await supabase.from("majors").select("slug, name, start_at").in("slug", slugs).eq("hidden", false)
    : { data: [], error: null };
  if (majorsError) throw majorsError;
  const bySlug = new Map((majors ?? []).map((m) => [m.slug as string, { name: m.name as string, start_at: m.start_at as string }]));
  return rows
    .flatMap((r) => {
      const major = bySlug.get(r.major_slug); // hidden majors are left out
      return major ? (asMeeting({ ...r, major }, a, b, links) ?? []) : [];
    })
    .sort((x, y) => y.startAt.localeCompare(x.startAt) || x.setId.localeCompare(y.setId));
}

/**
 * The characters each player used at these majors, from the saved sets, most played first:
 * `${majorSlug}|${eventId}` → player (start.gg id, or "name:<key>" without one) → characters.
 */
export type MajorCharacters = Map<string, Map<string, string[]>>;

/** Each player's characters in one bracket's sets, most played first (saved with the bracket). */
export function bracketCharacters(rows: Pick<SavedSet, "p1_id" | "p1_name" | "p1_chars" | "p2_id" | "p2_name" | "p2_chars">[]): Record<string, string[]> {
  const games = new Map<string, string[]>();
  for (const r of rows) {
    for (const [id, name, chars] of [[r.p1_id, r.p1_name, r.p1_chars], [r.p2_id, r.p2_name, r.p2_chars]] as const) {
      if (!chars.length) continue;
      for (const who of [id, `name:${nameKey(tagOnly(name))}`]) if (who) games.set(who, [...(games.get(who) ?? []), ...chars]);
    }
  }
  return Object.fromEntries([...games].map(([who, list]) => [who, mostPlayed(list)]));
}

const READ_DIRECTLY = 2;

/** The characters played in these majors' saved brackets, keyed "major slug|event id". */
export async function getMajorCharacters(slugs: string[]): Promise<MajorCharacters> {
  const out: MajorCharacters = new Map();
  if (!slugs.length) return out;
  // A year of Smash history, or a player's whole career: from the copy every history page shares, instead of reading
  // the same brackets again for each player (round 1657). One or two majors are asked for directly, so a major's own
  // page has its characters as soon as they're saved.
  if (slugs.length > READ_DIRECTLY) {
    const wanted = new Set(slugs);
    for (const [key, characters] of await allBracketCharacters()) {
      if (wanted.has(key.slice(0, key.lastIndexOf("|")))) out.set(key, new Map(Object.entries(characters)));
    }
    return out;
  }
  // The guest connection: these summaries are public, and kept answers ("use cache": a name's history page)
  // call this, where the sign-in-aware one isn't allowed. There it failed quietly on every load, so a name's
  // start.gg placings showed no characters and the answer was kept for seconds, not minutes (round 770).
  const { data, error } = await createGuestClient()
    .from("major_set_progress")
    .select("major_slug, event_id, characters")
    .in("major_slug", slugs)
    .not("done_at", "is", null);
  if (error) throw error;
  for (const r of data ?? []) out.set(`${r.major_slug}|${r.event_id}`, new Map(Object.entries((r.characters ?? {}) as Record<string, string[]>)));
  return out;
}

/**
 * Every saved bracket's characters, `${majorSlug}|${eventId}` → player → characters (round 1654): one kept copy for
 * every game's history pages. Each of them read the whole list (400 KB) for itself, every hour, about 190 times a day.
 * An admin's history change clears it at once; brackets filled in the background show within a few hours.
 * A failed read throws here, outside the kept answer (round 1661, as in rounds 1550, 1603 and 1660, lib/savedRead.ts).
 */
export async function allBracketCharacters(): Promise<[string, Record<string, string[]>][]> {
  return orThrow(await keptBracketCharacters()).rows;
}

/** The kept part of `allBracketCharacters`. A failed read isn't thrown in here: Next.js logs an error thrown inside a
 *  kept answer as a page error even when the caller catches it (every page reading these does). Wrapped in `{ rows }`
 *  so the answer can't look like the failure marker. Other kept answers call this one directly and pass the marker on
 *  (historyFirsts.ts, round 1675). */
export async function keptBracketCharacters(): Promise<{ rows: [string, Record<string, string[]>][] } | Unreadable> {
  "use cache: remote";
  cacheTag(MAJORS_TAG);
  const db = createGuestClient();
  try {
    // Every row: the database gives at most 1,000 at a time, whatever the limit asked for (round 1657).
    const rows = await allRows<{ major_slug: string; event_id: string; characters: unknown }>((from, to) =>
      db.from("major_set_progress").select("major_slug, event_id, characters").not("done_at", "is", null).order("major_slug").order("event_id").range(from, to),
    );
    // Exactly one cacheLife call may run per call, so each path sets its own.
    cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 24 * 3600 });
    return { rows: rows.map((r) => [`${r.major_slug}|${r.event_id}`, (r.characters ?? {}) as Record<string, string[]>]) };
  } catch (e) {
    cacheLife("seconds"); // kept only briefly: the next visit asks again
    return unreadable(`Bracket characters unreadable: ${errorText(e)}`);
  }
}

/** The player a placing is: its start.gg id, or the player an admin linked its tag to (in the placing's game). */
export const placingId = (row: Top8Row, links?: Map<string, string>, game?: string) =>
  row.playerId ?? (links ? linkedId(links, game, nameKey(tagOnly(row.name))) : undefined) ?? null;

/**
 * The characters one placing used: by its player (id or linked), else its tag; for results added by hand, the
 * ones their source lists. Nothing for players who asked not to be listed (`hidden`; null when that couldn't
 * be checked, which shows nothing).
 */
export function charactersFor(chars: MajorCharacters, majorSlug: string, eventId: string, row: Top8Row, links?: Map<string, string>, hidden?: Set<string> | null, game?: string): string[] {
  if (hidden === null) return [];
  const id = placingId(row, links, game);
  if (id && hidden?.has(id)) return [];
  const m = chars.get(`${majorSlug}|${eventId}`);
  // From start.gg's sets when they were saved; else what a hand-added result's source lists.
  return (m && ((id && m.get(id)) || m.get(`name:${nameKey(tagOnly(row.name))}`))) || row.characters || [];
}

/** The bracket Smash history names a game's winner from: its main in-person singles event (pickMainEvent). */
const winningEvent = (events: MajorEvent[], game: GameKey) =>
  pickMainEvent(events.filter((e) => e.game === game && !e.teams && !e.online && e.top8[0]?.place === 1));

/** The characters a major's winner in one game used. */
export function winnerCharacters(events: MajorEvent[], game: GameKey, chars: MajorCharacters, links?: Map<string, string>, hidden?: Set<string> | null): string[] {
  const best = winningEvent(events, game);
  return best ? charactersFor(chars, best.majorSlug, best.eventId, best.top8[0], links, hidden, game) : [];
}

/** Every winner's player id in these majors' events (to check who asked not to be listed). */
export function winnerIds(events: MajorEvent[], links?: Map<string, string>): string[] {
  return events.flatMap((e) => (e.top8[0]?.place === 1 ? [placingId(e.top8[0], links, e.game)] : [])).filter((x): x is string => !!x);
}

/** A finals set as the Arcade's "Who won this set?" uses it. */
export type FinalsSet = Pick<SavedSet, "set_id" | "major_slug" | "game" | "round" | "p1_id" | "p1_name" | "p1_score" | "p1_chars" | "p2_id" | "p2_name" | "p2_score" | "p2_chars" | "winner">;
const FINALS_ROUND = /^(grand finals?( reset| \(reset\))?|winners finals?|losers finals?)$/i;

/**
 * Every saved winners, losers and grand final with a real score (no walkovers). Shared by every server and
 * refreshed every few hours. Read as a guest: saved sets are public, and a kept answer may not use a sign-in.
 */
export async function finalsSets(): Promise<FinalsSet[]> {
  return orThrow(await keptFinalsSets()).sets;
}

/**
 * The kept part of `finalsSets`. A failed read isn't thrown in here (round 1598, as in round 1550, lib/savedRead.ts):
 * Next.js logs an error thrown inside a kept answer as a page error even when the caller catches it. Wrapped in
 * `{ sets }` so the answer can't look like the failure marker.
 */
async function keptFinalsSets(): Promise<{ sets: FinalsSet[] } | Unreadable> {
  "use cache: remote";
  // Exactly one cacheLife call may run per call, so each path sets its own.
  const { data, error } = await createGuestClient()
    .from("major_sets")
    .select("set_id, major_slug, game, round, p1_id, p1_name, p1_score, p1_chars, p2_id, p2_name, p2_score, p2_chars, winner")
    .ilike("round", "%final%")
    .not("round", "ilike", "%quarter%")
    .not("round", "ilike", "%semi%")
    .gte("p1_score", 0)
    .gte("p2_score", 0)
    .limit(5000);
  if (error) {
    cacheLife("seconds"); // kept only briefly: the next visit asks again
    return unreadable(`Finals sets unreadable: ${errorText(error)}`);
  }
  cacheLife("hours");
  const sets = ((data ?? []) as unknown as FinalsSet[]).filter((s) => {
    const [won, lost] = s.winner === 1 ? [s.p1_score, s.p2_score] : [s.p2_score, s.p1_score];
    const real = (name: string) => !name.includes(" / ") && !/^deleted user$/i.test(tagOnly(name));
    return FINALS_ROUND.test(s.round ?? "") && real(s.p1_name) && real(s.p2_name) && won !== null && lost !== null && won > lost;
  });
  return { sets };
}
