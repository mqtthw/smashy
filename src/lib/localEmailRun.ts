// Sends the optional emails (round 1697; what they say: localEmail.ts). From the daily job, through Resend, which also
// sends the sign-in emails: its free plan allows 100 a day for both together, so this stops well short of that.
// Each person gets one email a day at most. Server-only.
import "server-only";
import { addressOf, canEmail } from "./emailReminders";
import { getExpectedWeekly, getRegionEvents } from "./events";
import { eventRows } from "./eventRows";
import { isGameKey } from "./games";
import { displayCity } from "./cityMatch";
import { isLang, type Lang } from "./i18n/core";
import { trFor } from "./i18n/recipients";
import { mailEvent, reminderMail, weekFor, weekMail, type Mail, type MailEvent } from "./localEmail";
import { weekStart } from "./localsPostRun";
import { rsvpOf } from "./madeForYou";
import { isRegion } from "./regions";
import { dedupeRsvps } from "./rsvpDedupe";
import { eventHref, type EventKind } from "./rsvps";
import { siteUrl } from "./siteMeta";
import { getTournament } from "./startgg";
import { createAdminClient } from "./supabase/admin";

export const MOST_A_DAY = 60;
const FROM = "Smashy <locals@send.smashy.gg>";

export type EmailRun = { reminders: number; weekly: number; failed: number; held: number };
type Rsvp = { user_id: string; event_kind: string; event_ref: string; event_name: string; starts_at: string };

/** One email. `key`: Resend sends a repeated one only once. The address and the key never go in a log. */
async function send(to: string, mail: Mail, stop: string, key: string, fetcher: typeof fetch): Promise<boolean> {
  try {
    const res = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from: FROM, to: [to], subject: mail.subject, text: mail.text, html: mail.html, headers: { "List-Unsubscribe": `<${stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("Reminder email refused:", res.status);
    return res.ok;
  } catch (e) {
    console.error("Reminder email failed:", e instanceof Error ? e.name : e);
    return false;
  }
}

/** An event someone answered, with its time zone. When it can't be looked up, what was saved with the answer. */
async function answered(r: Rsvp): Promise<MailEvent> {
  const kind = r.event_kind as EventKind;
  const saved: MailEvent = { name: r.event_name, href: eventHref(kind, r.event_ref), startAt: Date.parse(r.starts_at) / 1000, timezone: null, city: null, games: [], expected: kind === "weekly" };
  try {
    const now = saved.startAt - 1;
    if (kind === "weekly") {
      const w = await getExpectedWeekly(r.event_ref.split("@")[0]);
      const row = w && eventRows([], [w], now)[0];
      return row && rsvpOf(row).ref === r.event_ref ? mailEvent(row) : saved;
    }
    const found = await getTournament(r.event_ref);
    return found ? { ...mailEvent(eventRows([found], [], now)[0]), startAt: found.startAt } : saved;
  } catch {
    return saved;
  }
}

/** `onlyUserIds` limits it to some accounts (used by tests). */
export async function sendLocalEmails({ now = new Date(), until = Date.now() + 45_000, fetcher = fetch, onlyUserIds }: { now?: Date; until?: number; fetcher?: typeof fetch; onlyUserIds?: string[] } = {}): Promise<EmailRun | string> {
  if (!canEmail()) return "no key";
  const db = createAdminClient();
  let who = db.from("email_reminders").select("user_id, token, weekly_sent_at, profiles!inner(home_city, region, games, lang)").order("weekly_sent_at", { nullsFirst: true }).limit(1000);
  if (onlyUserIds) who = who.in("user_id", onlyUserIds);
  const { data: people, error } = await who;
  if (error) throw error;
  const run: EmailRun = { reminders: 0, weekly: 0, failed: 0, held: 0 };
  if (!people.length) return run;
  const until48 = new Date(now.getTime() + 48 * 3600_000).toISOString();
  const { data: due, error: dueError } = await db
    .from("event_rsvps")
    .select("user_id")
    .in("user_id", people.map((p) => p.user_id))
    .is("emailed_at", null)
    .gt("starts_at", now.toISOString())
    .lt("starts_at", until48)
    .limit(1000);
  if (dueError) throw dueError;
  const waiting = new Set(due.map((d) => d.user_id));

  const site = siteUrl().toString();
  const stopLink = (token: string) => new URL(`/api/v1/email/stop?t=${token}`, site).toString();
  const day = now.toISOString().slice(0, 10);
  const room = () => run.reminders + run.weekly + run.failed < MOST_A_DAY && Date.now() < until;
  const lang = (p: (typeof people)[number]): Lang => (isLang(p.profiles.lang) ? p.profiles.lang : "en");
  const gotOne = new Set<string>();

  // Events they're going to come first: those can't wait for tomorrow. Everything in the next two days goes in one email.
  for (const p of people) {
    if (!waiting.has(p.user_id)) continue;
    if (!room()) { run.held++; continue; }
    gotOne.add(p.user_id);
    // Marked first: two jobs at once never send it twice.
    const mark = now.toISOString();
    const { data: claimed } = await db.from("event_rsvps").update({ emailed_at: mark }).eq("user_id", p.user_id).is("emailed_at", null).gt("starts_at", mark).lt("starts_at", until48).select("user_id, event_kind, event_ref, event_name, starts_at");
    if (!claimed?.length) continue;
    const mine = dedupeRsvps(claimed.sort((x, y) => x.starts_at.localeCompare(y.starts_at))).slice(0, 5);
    const to = await addressOf(p.user_id).catch(() => null);
    const stop = stopLink(p.token);
    if (to && (await send(to, reminderMail(await Promise.all(mine.map(answered)), { site, stop }, trFor(lang(p)), lang(p)), stop, `going/${p.user_id}/${day}`, fetcher))) run.reminders++;
    else {
      run.failed++; // tomorrow tries again, for what hasn't started
      await db.from("event_rsvps").update({ emailed_at: null }).eq("user_id", p.user_id).eq("emailed_at", mark);
    }
  }

  // The week in their city: Mondays, and made up on Tuesday or Wednesday for whoever got a reminder or a failure that day.
  const dow = now.getUTCDay();
  if (dow < 1 || dow > 3) return run;
  const monday = weekStart(now).toISOString();
  for (const p of people) {
    if (gotOne.has(p.user_id) || (p.weekly_sent_at && Date.parse(p.weekly_sent_at) >= Date.parse(monday)) || !p.profiles.home_city?.trim() || !isRegion(p.profiles.region)) continue;
    if (!room()) { run.held++; continue; }
    const events = await getRegionEvents(p.profiles.region).catch(() => null);
    if (!events) continue; // couldn't be read: not marked, so tomorrow tries again
    const at = now.getTime() / 1000;
    const week = weekFor(eventRows(events.tournaments, events.expected, at), { city: p.profiles.home_city, games: (p.profiles.games ?? []).filter(isGameKey) }, at);
    const claim = db.from("email_reminders").update({ weekly_sent_at: now.toISOString() }).eq("user_id", p.user_id);
    const { data: claimed } = await (p.weekly_sent_at ? claim.eq("weekly_sent_at", p.weekly_sent_at) : claim.is("weekly_sent_at", null)).select("user_id");
    if (!claimed?.length) continue;
    const stop = stopLink(p.token);
    const mail = weekMail(week, displayCity(p.profiles.home_city), { site, stop }, trFor(lang(p)), lang(p));
    if (!mail) continue; // a quiet week: no email
    const to = await addressOf(p.user_id).catch(() => null);
    if (to && (await send(to, mail, stop, `week/${p.user_id}/${monday.slice(0, 10)}/${day}`, fetcher))) run.weekly++;
    else {
      run.failed++;
      await db.from("email_reminders").update({ weekly_sent_at: p.weekly_sent_at }).eq("user_id", p.user_id);
    }
  }
  if (run.held) console.error(`Reminder emails: ${run.held} held back (limit ${MOST_A_DAY} a day, or out of time)`);
  return run;
}
