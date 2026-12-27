// Following any start.gg player (round 797): a private list of players a member keeps up with, on Smashy or
// not, to see where they compete next. Only the member sees their own list (player_follows' rules). And the
// daily alert when one of them signs up for a tournament (round 799).
import "server-only";
import { newSignups } from "./followedSignups";
import { translatorsFor } from "./i18n/recipients";
import { playersHidingStats } from "./playerStats";
import { errorText } from "./savedRead";
import { startggWait } from "./startgg";
import { fetchPlayerUpcoming } from "./startggPlayers";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";

/** How many players one member may follow (each one is a start.gg lookup on the Events page). */
export const MAX_PLAYER_FOLLOWS = 100;
/** How many of them the Events page looks up at once. */
export const FOLLOWS_SHOWN = 12;

export type PlayerFollow = { playerId: string; tag: string };

/** The players a member follows, latest first. */
export async function getPlayerFollows(userId: string | null): Promise<PlayerFollow[]> {
  if (!userId) return [];
  const db = await createClient();
  const { data, error } = await db.from("player_follows").select("player_id, tag").eq("user_id", userId).order("created_at", { ascending: false }).limit(MAX_PLAYER_FOLLOWS);
  if (error) throw error;
  return (data ?? []).map((r) => ({ playerId: r.player_id, tag: r.tag }));
}

/** Whether a member follows this player. */
export async function followsPlayer(userId: string | null, playerId: string): Promise<boolean> {
  if (!userId) return false;
  const db = await createClient();
  const { data } = await db.from("player_follows").select("player_id").eq("user_id", userId).eq("player_id", playerId).maybeSingle();
  return !!data;
}

/** Followed players looked at per daily run (one start.gg request each), longest-unchecked first. */
export const SIGNUP_CHECKS_PER_RUN = 150;
/**
 * "start.gg has no room" answers in a row that end the run: the rest wait for tomorrow. (Until round 1662 this
 * counted every kind of failed lookup; see OTHER_FAILURES_TO_STOP.)
 */
export const FAILURES_TO_STOP = 3;
/**
 * Lookups in a row that fail for another reason (start.gg down, or its answer for that player broken) before the run
 * gives up. One such failure only skips that player (round 1252): they stay first in line, so stopping on them would
 * block every other player's alerts each day. More than FAILURES_TO_STOP on purpose: three players start.gg can't
 * answer for, first in line every day, would otherwise end every day's run before anyone else was looked at.
 */
export const OTHER_FAILURES_TO_STOP = 8;
/**
 * How long the run waits after a "no room" answer before asking again (round 1616). The run starts right after the
 * cron's region lists, which can leave start.gg's minute full; then every lookup failed at once ("busy") and
 * three in a few milliseconds ended the day's run (2026-12-22, 11:01 UTC). A pause lets the minute free up.
 */
export const FAILURE_PAUSE_MS = 15_000;

/** Whether a failed lookup was start.gg having no room (this server's minute or the whole site's is full), not something about the player. */
export const lookupWasBusy = (e: unknown): boolean => /rate limited|busy/i.test(errorText(e));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The daily job (round 799): for followed players, their upcoming tournaments on start.gg; a tournament not
 * seen before sends each follower an alert ("MkLeo signed up for Genesis X4", opening the tournament). The
 * first look at a player only remembers. Players who asked not to be listed, or hide their stats, are
 * skipped. Stops at `until`. Returns how many players were looked at and alerts sent.
 *
 * start.gg having no room is not the player's fault (round 1662). The run follows the cron's other jobs, which
 * can fill start.gg's minute, so the first lookup of the day was told "busy", the player was skipped, and, never
 * having been looked at, they were first in line again the next day: the same player failed every day for a week
 * and their followers got no alerts. Now the run waits for room before asking (`roomIn`: how long until this
 * server may ask start.gg again), and a "no room" answer means wait `pauseMs` and ask about the same player
 * again; FAILURES_TO_STOP of those in a row end the run. Any other failure skips just that player.
 */
export async function sendFollowedSignups({ until, pauseMs = FAILURE_PAUSE_MS, roomIn = startggWait }: { until: number; pauseMs?: number; roomIn?: () => number }): Promise<{ players: number; alerts: number }> {
  const db = createAdminClient();
  const { data: follows, error } = await db.from("player_follows").select("user_id, player_id, tag").limit(20000);
  if (error) throw error;
  const byPlayer = new Map<string, { tag: string; users: string[] }>();
  for (const f of follows ?? []) {
    const p = byPlayer.get(f.player_id) ?? { tag: f.tag, users: [] };
    p.users.push(f.user_id);
    byPlayer.set(f.player_id, p);
  }
  if (!byPlayer.size) return { players: 0, alerts: 0 };
  const hidden = await playersHidingStats([...byPlayer.keys()]);
  const ids = [...byPlayer.keys()].filter((id) => !hidden.has(id));
  const { data: checks, error: checksError } = await db.from("followed_player_checks").select("player_id, checked_at, known_slugs").in("player_id", ids);
  if (checksError) throw checksError;
  const check = new Map((checks ?? []).map((c) => [c.player_id, c]));
  // Never looked at first, then the longest ago.
  const queue = ids.sort((a, b) => (check.get(a)?.checked_at ?? "").localeCompare(check.get(b)?.checked_at ?? "")).slice(0, SIGNUP_CHECKS_PER_RUN);

  let players = 0;
  let alerts = 0;
  let noRoom = 0; // "start.gg has no room" answers in a row
  let failures = 0; // other failed lookups in a row
  for (let next = 0; next < queue.length; ) {
    const playerId = queue[next];
    if (Date.now() > until) break;
    // Wait for this server's turn rather than ask into a full minute, unless that would pass `until`.
    const wait = roomIn();
    if (wait > 0) {
      if (Date.now() + wait > until) break;
      await sleep(wait);
    }
    let upcoming;
    try {
      // Asked now, not from the kept copy: today's answer, a real second try, and a failure that says why.
      upcoming = await fetchPlayerUpcoming(playerId);
    } catch (e) {
      if (lookupWasBusy(e)) {
        console.warn(`Followed player check: start.gg had no room for ${playerId}, asking again`, errorText(e));
        // Out of room for good, or no time left to wait: the rest (this player first) wait for tomorrow.
        if (++noRoom >= FAILURES_TO_STOP || Date.now() + pauseMs > until) break;
        await sleep(pauseMs);
        continue; // the same player
      }
      console.error(`Followed player check failed for ${playerId}`, errorText(e));
      if (++failures >= OTHER_FAILURES_TO_STOP) break; // start.gg is down: the rest wait for tomorrow
      next++;
      continue;
    }
    noRoom = 0;
    failures = 0;
    next++;
    players++;
    const before = check.get(playerId);
    const { announce, remember } = newSignups(before ? before.known_slugs : null, upcoming.map((u) => u.slug));
    await db.from("followed_player_checks").upsert({ player_id: playerId, checked_at: new Date().toISOString(), known_slugs: remember });
    if (!announce.length) continue;
    const who = byPlayer.get(playerId)!;
    const tr = await translatorsFor(who.users);
    const rows = announce.flatMap((slug) => {
      const event = upcoming.find((u) => u.slug === slug)!;
      return who.users.map((user_id) => ({
        user_id,
        actor_id: null,
        type: "event_update",
        event_name: tr(user_id)("alert.followSignup", { tag: who.tag, event: event.name }).slice(0, 200),
        event_href: `/events/${slug}`,
      }));
    });
    const { error: sendError } = await db.from("notifications").insert(rows);
    if (sendError) console.error("Followed player alerts failed", sendError.message);
    else alerts += rows.length;
  }
  return { players, alerts };
}
