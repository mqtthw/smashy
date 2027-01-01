// Starts a run of the Smash history fill chain (src/app/api/cron/history-fill/route.ts): the run answers at
// once and works in the background. Server-only: it sends the cron secret.
import "server-only";
import { FILL_PATH } from "./historyFillChain";
import { siteUrl } from "./siteMeta";

/**
 * Why a run wasn't started: the status, and who answered when it wasn't Smashy (round 1662). For three weeks the log
 * said only "429", which reads like Smashy's own "slow down"; it was Vercel's firewall, and its answer says so in a
 * header. Exported for tests.
 */
export function refusal(res: { status: number; headers: { get(name: string): string | null } }): string {
  const firewall = res.headers.get("x-vercel-mitigated"); // "challenge" or "deny": stopped before Smashy saw it
  const vercel = res.headers.get("x-vercel-error");
  return [String(res.status), firewall && `stopped by Vercel's firewall (${firewall})`, vercel && `Vercel says ${vercel}`].filter(Boolean).join(", ");
}

/** `meleeOnly`: the majors are all filled, so the run does only the results from every Melee event (round 1700). */
export async function startHistoryFill(run = 1, meleeOnly = false): Promise<void> {
  const url = new URL(`${FILL_PATH}?run=${run}${meleeOnly ? "&only=melee" : ""}`, siteUrl());
  const res = await fetch(url, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Smash history fill run ${run} wasn't started: ${refusal(res)}`);
}
