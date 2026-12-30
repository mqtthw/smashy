// Sends the weekly Discord post of an area's Smash events (round 1685; what it says: localsPost.ts). Mondays, from the
// daily job; a Monday that failed is made up on Tuesday or Wednesday. The channel links are keys: read here, never
// passed to a page or written to a log. Server-only.
import "server-only";
import { postWebhook, type SendResult } from "./discordMessages";
import { readWeekAhead, refreshRegionIfStale } from "./events";
import { isGameKey, type GameKey } from "./games";
import { isLang, translate, type Lang } from "./i18n/core";
import { localsMessage, localsPost, type Week } from "./localsPost";
import { siteUrl } from "./siteMeta";
import { createAdminClient } from "./supabase/admin";

/** The lists are read again from start.gg when they're older than this. */
const FRESH_MINUTES = 12 * 60;

export type LocalsArea = { region: string; city: string | null; game: GameKey | null; lang: Lang };

/** Monday 00:00 UTC of the week `now` is in. */
export function weekStart(now: Date): Date {
  const day = (now.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day));
}

/** The first post, sent when a channel is connected, which is also how the link is checked. */
export async function sendFirstLocalsPost(url: string, area: LocalsArea, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const week = await readWeekAhead(area.region, area.city).catch(() => null);
  const post = week && localsPost(week, area);
  const hello = [translate(area.lang, "browse.dl.hello"), !post && translate(area.lang, "browse.dl.helloQuiet")].filter(Boolean).join(" ");
  return postWebhook(url, localsMessage(post, area.lang, siteUrl().toString(), hello), fetcher);
}

export type LocalsRun = { posted: number; quiet: number; gone: number; failed: number };

/** `onlyBy` limits it to one member's channels (used by tests). */
export async function sendLocalsPosts({ now = new Date(), until = Date.now() + 45_000, fetcher = fetch, onlyBy }: { now?: Date; until?: number; fetcher?: typeof fetch; onlyBy?: string } = {}): Promise<LocalsRun | string> {
  const day = now.getUTCDay();
  if (day < 1 || day > 3) return "not Monday";
  const db = createAdminClient();
  let due = db.from("discord_locals").select("id, url, region, city, game, lang, last_run_at").or(`last_run_at.is.null,last_run_at.lt.${weekStart(now).toISOString()}`).order("last_run_at", { nullsFirst: true }).limit(500);
  if (onlyBy) due = due.eq("created_by", onlyBy);
  const { data, error } = await due;
  if (error) throw error;
  const run: LocalsRun = { posted: 0, quiet: 0, gone: 0, failed: 0 };
  const weeks = new Map<string, Week | null>();
  const refreshed = new Set<string>();
  for (const row of data ?? []) {
    if (Date.now() > until) break; // the rest tomorrow
    try {
      if (!refreshed.has(row.region)) {
        refreshed.add(row.region);
        await refreshRegionIfStale(row.region, FRESH_MINUTES);
      }
      const key = `${row.region}/${row.city ?? ""}`;
      if (!weeks.has(key)) weeks.set(key, await readWeekAhead(row.region, row.city));
    } catch (e) {
      run.failed++; // the list couldn't be read: not marked, so tomorrow tries again
      console.error("Locals post: list unreadable", row.region, e instanceof Error ? e.message : e);
      continue;
    }
    // Marked before it's sent, and only if nobody else has: two jobs at once never post it twice.
    const claim = db.from("discord_locals").update({ last_run_at: now.toISOString() }).eq("id", row.id);
    const { data: mine } = await (row.last_run_at ? claim.eq("last_run_at", row.last_run_at) : claim.is("last_run_at", null)).select("id");
    if (!mine?.length) continue;
    const lang: Lang = isLang(row.lang) ? row.lang : "en";
    const week = weeks.get(`${row.region}/${row.city ?? ""}`) ?? null;
    const post = week && localsPost(week, { region: row.region, game: isGameKey(row.game) ? row.game : null, lang });
    if (!post) {
      run.quiet++; // nothing on: no post, rather than one that says so
      continue;
    }
    const sent = await postWebhook(row.url, localsMessage(post, lang, siteUrl().toString()), fetcher);
    if (sent.ok) run.posted++;
    else if (sent.gone) {
      run.gone++; // the webhook was deleted in Discord: that's how some people turn it off
      await db.from("discord_locals").delete().eq("id", row.id);
    } else {
      run.failed++;
      await db.from("discord_locals").update({ last_run_at: row.last_run_at }).eq("id", row.id);
    }
  }
  return run;
}
