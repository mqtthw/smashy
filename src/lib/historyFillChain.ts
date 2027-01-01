// Filling Smash history faster (round 583). Vercel's free plan runs the daily job once a day for at most
// 5 minutes, so standings, sets and characters for past majors filled a few dozen majors a day while
// start.gg and the database sat idle the rest of the time. After the daily job, a chain of runs keeps
// filling: each run works for about 4 minutes, then starts the next, up to MAX_RUNS a day. It stops on
// its own when a run saved nothing (all filled, or start.gg busy: the fill gives way to visitors).
// Plain logic, so it can be tested.

/**
 * Runs per day (about 4 minutes each, in the quiet hours after 11:00 UTC). 12 until round 801; 30 (two hours
 * at most) while saved copies of the players listed for search are being filled. A run that saves nothing
 * still ends the chain, so once everything is filled it stops after the first run.
 */
export const MAX_RUNS = 30;

/**
 * Where a run is started (round 1662). Under /api/cron/ on purpose. Vercel's firewall checks every request that
 * doesn't look like a browser (Bot Protection, switched to "Challenge" on 2026-12-02) and lets only /api/cron/,
 * /api/discord and /api/v1 through unchecked. The chain lived at /api/history-fill, which that rule doesn't cover: from
 * that day the daily job's own call got Vercel's "Security Checkpoint" page (a 429) instead of Smashy, every day, and
 * no run ever started. tests/unit/ownCalls.test.ts keeps the site's calls to itself under an address that's let through.
 */
export const FILL_PATH = "/api/cron/history-fill";

/**
 * The chain's extra runs wait until this moment (round 1662). The database's free plan allows 5 GB a month of data
 * sent out, and December 2026 had used 4.7 GB with two weeks to go; the count starts again on 2027-01-07. Each run is
 * hundreds of small database calls (about 1 KB of overhead each), so the chain stays off until then. The daily job's own
 * few minutes of filling carry on. From this date on the check does nothing and can be removed.
 */
export const CHAIN_WAITS_UNTIL = Date.UTC(2027, 0, 8);

/** Whether the chain is still waiting for the database plan's new month. */
export const chainWaits = (now: number): boolean => now < CHAIN_WAITS_UNTIL;

/** `melee`: what the run did for results from every Melee event (round 1700, lib/meleeFill.ts). */
export type FillResult = { saved: number; standings: number; brackets: number; players?: number; melee?: number };

/** Whether a run found nothing left to do for majors: the runs after it that day leave them out, and the reading that takes. */
export const majorsDone = (r: FillResult | null): boolean => !!r && r.saved + r.standings + r.brackets + (r.players ?? 0) === 0;

/** Whether run number `run` (1 = the first) should start the next one, given what it saved. */
export function shouldContinue(run: number, result: FillResult | null): boolean {
  if (!result || run >= MAX_RUNS) return false;
  return result.saved + result.standings + result.brackets + (result.players ?? 0) + (result.melee ?? 0) > 0;
}
