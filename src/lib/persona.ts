import "server-only";
// Smashy, the automated assistant (docs/persona/): its inbox, drafts, sending, escalations, kill switch and log.
//
// How a message travels:
// 1. The hourly Claude task (docs/persona/runner.md) asks /api/persona/inbox. That first reads anything new from
//    smashy.help@gmail.com, the help form and Discord #bug-reports / #feature-requests into persona_inbox.
//    Tweets arrive only when Matthew pastes one with /assistant reply (addTweet; Smashy never reads X itself).
//    Bluesky posts arrive from a few searches (syncBluesky, at most BLUESKY_INBOX_CAP waiting at once), and once
//    a day #smashy-drafts gets a shortlist of X searches for Matthew to skim (postShortlist).
// 2. The task writes a reply, an escalation or a social post and sends it to /api/persona/drafts.
// 3. Here, mayAutoSend() decides: a draft goes to #smashy-drafts with Approve / Edit / Reject buttons, or (only
//    from 4 January 2027, only the allowed kinds) it goes out on its own and the card in #smashy-drafts is the
//    record of it. Matthew's buttons come back through the Discord interactions route to decide().
// 4. Every send checks the kill switch right before it leaves, and every step is written to persona_log.
//
// The kill switch stops everything that would reach anyone but Matthew. Drafts and escalations still reach
// Matthew's private channels while paused, so nothing is lost.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import {
  type CardDraft,
  type DraftStatus,
  type DraftTarget,
  type InboxSource,
  type Platform,
  SOCIAL_CATEGORIES,
  SHOWCASE_VIDEOS,
  type ShowcaseVideo,
  repeatOf,
  showcaseVideo,
  showcaseVideoUrl,
  SUPPORT_CATEGORIES,
  draftCard,
  escalationPost,
  isApprovedEvent,
  mayAutoSend,
  onlyKnownLinks,
  parseApprovedEvents,
  parseTweetLink,
  tweetTextFromEmbed,
  xReplyUrl,
  redditSubmitUrl,
  signOpen,
  socialTooLong,
  texasDay,
  xComposeUrl,
  bearerMatches,
  BLUESKY_INBOX_CAP,
  BLUESKY_REPLIES_PER_DAY,
  BLUESKY_SEARCHES,
  blueskyPostUrl,
  pickBlueskyPosts,
  settledSearches,
  shortlistDue,
  shortlistMessage,
  topTournaments,
  type RegionTournament,
} from "@/lib/personaRules";
import { CHANNELS, botReady, channelId, editMessage, messageLink, postMessage, readMessages, replyTo } from "@/lib/personaDiscord";
import { gmailReady, labelEscalate, readMail, recentMessageIds, sendMail, threadLink } from "@/lib/personaGmail";
import { isEmail, replySubject } from "@/lib/personaMail";
import { BLUESKY_HANDLE, blueskyReady, postToBluesky, replyOnBluesky, searchBluesky } from "@/lib/personaBluesky";
import { savedEventLists } from "@/lib/events";
import { HOME_REGION } from "@/lib/regions";
import { siteUrl } from "@/lib/siteMeta";

type Db = ReturnType<typeof createAdminClient>;

// ── Settings and the kill switch ──────────────────────────────────────────────────────────────────────────

export type PersonaSettings = { paused: boolean; pausedBy: "env" | "switch" | null; autoSendFrom: string; today: string };

export async function personaSettings(db: Db = createAdminClient()): Promise<PersonaSettings> {
  const { data } = await db.from("persona_settings").select("paused, auto_send_from").eq("id", 1).maybeSingle();
  const envPaused = process.env.PERSONA_PAUSED?.trim() === "1";
  // No settings row (or no database) counts as paused: never send when unsure.
  const switchPaused = data ? data.paused : true;
  return {
    paused: envPaused || switchPaused,
    pausedBy: envPaused ? "env" : switchPaused ? "switch" : null,
    autoSendFrom: data?.auto_send_from ?? "2027-01-04",
    today: texasDay(new Date()),
  };
}

export async function setPaused(paused: boolean, by: string, db: Db = createAdminClient()): Promise<void> {
  const { error } = await db.from("persona_settings").upsert({ id: 1, paused, updated_at: new Date().toISOString(), updated_by: by.slice(0, 80) });
  if (error) throw new Error(error.message);
  await log(db, paused ? "paused" : "resumed", { summary: `${paused ? "Paused" : "Resumed"} by ${by}` });
}

// ── The log ───────────────────────────────────────────────────────────────────────────────────────────────

async function log(db: Db, action: string, e: { summary: string; draftId?: string | null; inboxId?: string | null; target?: string | null; url?: string | null; detail?: Json }) {
  const { error } = await db.from("persona_log").insert({
    action,
    summary: e.summary.slice(0, 1000),
    draft_id: e.draftId ?? null,
    inbox_id: e.inboxId ?? null,
    target: e.target ?? null,
    url: e.url?.slice(0, 500) ?? null,
    detail: e.detail ?? {},
  });
  if (error) console.error("persona: log failed", error.message);
}

export async function recentLog(limit = 15, db: Db = createAdminClient()) {
  const { data } = await db.from("persona_log").select("at, action, target, summary, url").order("at", { ascending: false }).limit(limit);
  return data ?? [];
}

// ── Reading the inbox ─────────────────────────────────────────────────────────────────────────────────────

type InboxRow = {
  source: InboxSource;
  external_id: string;
  thread_id?: string | null;
  sender?: string | null;
  sender_name?: string | null;
  subject?: string | null;
  body: string;
  link?: string | null;
  reply_to?: NonNullable<Json>;
  received_at?: string;
};

async function saveInbox(db: Db, rows: InboxRow[]): Promise<number> {
  if (!rows.length) return 0;
  const { data, error } = await db
    .from("persona_inbox")
    .upsert(rows.map((r) => ({ ...r, body: r.body.slice(0, 20000), subject: r.subject?.slice(0, 500) ?? null })), { onConflict: "source,external_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

async function known(db: Db, source: InboxSource, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data } = await db.from("persona_inbox").select("external_id").eq("source", source).in("external_id", ids);
  return new Set((data ?? []).map((r) => r.external_id));
}

async function syncGmail(db: Db): Promise<number> {
  const ids = await recentMessageIds();
  const seen = await known(db, "gmail", ids);
  const rows: InboxRow[] = [];
  for (const id of ids.filter((x) => !seen.has(x))) {
    const m = await readMail(id);
    rows.push({
      source: "gmail",
      external_id: m.id,
      thread_id: m.threadId,
      sender: m.from,
      sender_name: m.fromName,
      subject: m.subject,
      body: m.body,
      link: threadLink(m.threadId),
      reply_to: { threadId: m.threadId, messageId: m.messageId, references: m.references, subject: m.subject, to: m.from },
      received_at: m.receivedAt,
    });
  }
  return saveInbox(db, rows);
}

async function syncHelpForm(db: Db): Promise<number> {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data, error } = await db
    .from("community_suggestions")
    .select("id, kind, game, character, link, details, contact, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((s): InboxRow => ({
    source: "help_form",
    external_id: s.id,
    sender: s.contact,
    subject: `Help form: ${s.kind}${s.game ? ` · ${s.game}` : ""}${s.character ? ` · ${s.character}` : ""}`,
    body: [s.details, s.link ? `Link: ${s.link}` : ""].filter(Boolean).join("\n\n"),
    link: `${siteUrl().origin}/admin/suggestions`,
    reply_to: { contact: s.contact, canEmail: isEmail(s.contact) },
    received_at: s.created_at,
  }));
  return saveInbox(db, rows);
}

async function syncDiscord(db: Db): Promise<number> {
  const since = Date.now() - 3 * 86_400_000;
  let added = 0;
  for (const name of [CHANNELS.bugs, CHANNELS.features]) {
    const channel = await channelId(name);
    const messages = (await readMessages(channel)).filter((m) => !m.author.bot && [0, 19].includes(m.type ?? 0) && Date.parse(m.timestamp) > since);
    const seen = await known(db, "discord", messages.map((m) => m.id));
    added += await saveInbox(
      db,
      messages
        .filter((m) => !seen.has(m.id))
        .map((m) => ({
          source: "discord" as const,
          external_id: m.id,
          thread_id: channel,
          sender: m.author.id,
          sender_name: m.author.global_name || m.author.username,
          subject: `#${name}`,
          body: [m.content, ...(m.attachments ?? []).map((a) => `[attachment: ${a.filename}]`)].filter(Boolean).join("\n"),
          link: messageLink(channel, m.id),
          reply_to: { channelId: channel, messageId: m.id },
          received_at: m.timestamp,
        })),
    );
  }
  return added;
}

/**
 * Bluesky posts Smashy might answer, from BLUESKY_SEARCHES. Only tops the inbox up to BLUESKY_INBOX_CAP waiting
 * posts, so a busy day can't bury email under search results.
 */
async function syncBluesky(db: Db): Promise<number> {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const { count } = await db
    .from("persona_inbox")
    .select("id", { count: "exact", head: true })
    .eq("source", "bluesky")
    .eq("status", "new")
    .gte("received_at", since);
  const room = BLUESKY_INBOX_CAP - (count ?? 0);
  if (room <= 0) return 0;
  const { found, failed } = settledSearches(
    await Promise.allSettled(BLUESKY_SEARCHES.map((q) => searchBluesky(q).then((posts) => posts.map((p) => ({ p, q }))))),
  );
  if (failed.length) console.error(`persona: ${failed.length} of ${BLUESKY_SEARCHES.length} Bluesky searches failed`, failed[0]);
  const searchOf = new Map(found.map(({ p, q }) => [p.uri, q]));
  const picked = pickBlueskyPosts(found.map((x) => x.p), BLUESKY_HANDLE, new Date());
  const seen = await known(db, "bluesky", picked.map((p) => p.uri));
  const rows = picked
    .filter((p) => !seen.has(p.uri))
    .slice(0, room)
    .map((p): InboxRow => ({
      source: "bluesky",
      external_id: p.uri,
      sender: `@${p.author.handle}`,
      sender_name: p.author.displayName?.slice(0, 200) || null,
      subject: `Bluesky post (search: ${searchOf.get(p.uri) ?? "?"})`,
      body: p.record.text ?? "",
      link: blueskyPostUrl(p.author.handle, p.uri),
      reply_to: {
        uri: p.uri,
        cid: p.cid,
        rootUri: p.record.reply?.root?.uri ?? p.uri,
        rootCid: p.record.reply?.root?.cid ?? p.cid,
        handle: p.author.handle,
      },
      received_at: p.record.createdAt,
    }));
  return saveInbox(db, rows);
}

/** Once a Texas day from 9am: the shortlist of X searches in #smashy-drafts (Smashy can't read X itself). */
export async function postShortlist(db: Db = createAdminClient()): Promise<boolean> {
  if (!botReady()) return false;
  const { data } = await db.from("persona_log").select("at").eq("action", "shortlist").order("at", { ascending: false }).limit(1).maybeSingle();
  const now = new Date();
  if (!shortlistDue(now, data ? texasDay(new Date(data.at)) : null)) return false;
  await postMessage(await channelId(CHANNELS.drafts), shortlistMessage());
  await log(db, "shortlist", { target: "x", summary: "Posted today's X shortlist in #smashy-drafts" });
  return true;
}

export type SyncReport = Record<Exclude<InboxSource, "x">, number | string>;

/** Reads anything new from all three places. A place that isn't set up, or fails, is reported, not fatal. */
export async function syncInbox(db: Db = createAdminClient()): Promise<SyncReport> {
  const run = async (ready: boolean, f: () => Promise<number>, what: string) => {
    if (!ready) return `${what} is not set up yet`;
    try {
      return await f();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`persona: reading ${what} failed`, msg);
      return `reading ${what} failed: ${msg.slice(0, 200)}`;
    }
  };
  const [gmail, help_form, discord, bluesky] = await Promise.all([
    run(gmailReady(), () => syncGmail(db), "Gmail"),
    run(true, () => syncHelpForm(db), "the help form"),
    run(botReady(), () => syncDiscord(db), "Discord"),
    run(blueskyReady(), () => syncBluesky(db), "Bluesky search"),
  ]);
  return { gmail, help_form, discord, bluesky };
}

/**
 * A tweet Matthew wants answered (/assistant reply <link>): its text comes from X's free embed service (no API
 * key, public tweets only) and waits in the inbox for the next hourly run. Returns what to tell Matthew.
 */
export async function addTweet(link: string, by: string, db: Db = createAdminClient()): Promise<string> {
  const t = parseTweetLink(link);
  if (!t) return "That isn't a tweet link. Paste one like https://x.com/name/status/123…";
  const res = await fetch(`https://publish.x.com/oembed?url=${encodeURIComponent(t.url)}&omit_script=1&dnt=true`, {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return "X wouldn't show that tweet (deleted, private or from a locked account?). Nothing was added.";
  const embed = (await res.json().catch(() => null)) as { html?: string; author_name?: string } | null;
  const text = embed?.html ? tweetTextFromEmbed(embed.html) : null;
  if (!text) return "Couldn't read that tweet's text. Nothing was added.";
  const added = await saveInbox(db, [
    {
      source: "x",
      external_id: t.id,
      sender: `@${t.handle}`,
      sender_name: embed?.author_name?.slice(0, 200) ?? null,
      subject: `Tweet by @${t.handle}`,
      body: text,
      link: t.url,
      reply_to: { tweetId: t.id, handle: t.handle },
    },
  ]);
  if (!added) return "That tweet is already in Smashy's inbox.";
  await log(db, "added", { target: "x", summary: `${by} asked for a reply to @${t.handle}`, url: t.url });
  return `Added @${t.handle}'s tweet. Smashy will draft a reply at its next hourly run, and it will show up in #smashy-drafts.`;
}

/** What waits for a decision: messages people sent first, then a few recent Bluesky finds (older ones lapse). */
export async function newInbox(limit = 20, db: Db = createAdminClient()) {
  const columns = "id, source, sender, sender_name, subject, body, link, received_at, reply_to";
  const [{ data: sent }, { data: found }] = await Promise.all([
    db.from("persona_inbox").select(columns).eq("status", "new").neq("source", "bluesky").order("received_at", { ascending: true }).limit(limit),
    db
      .from("persona_inbox")
      .select(columns)
      .eq("status", "new")
      .eq("source", "bluesky")
      .gte("received_at", new Date(Date.now() - 2 * 86_400_000).toISOString())
      .order("received_at", { ascending: false })
      .limit(BLUESKY_INBOX_CAP),
  ]);
  return [...(sent ?? []), ...(found ?? [])].map((r) => ({ ...r, can_reply: r.source !== "help_form" || Boolean((r.reply_to as { canEmail?: boolean } | null)?.canEmail) }));
}

/**
 * What a social post can be about this week: the most-watched Reels clips (credit their channels), and from the
 * tournaments the site already keeps per region (region_events, start.gg), last week's biggest brackets and the
 * coming week's biggest locals for Melee and Ultimate (on the 9am run only). Numbers are start.gg's entrant counts.
 */
export async function socialContext(db: Db = createAdminClient()) {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  // Every region's list, from the copies the event pages keep (round 1657: it was about 9 MB from the database), and
  // only on the run that writes social posts (9am Texas, runner.md step 4).
  const postingRun = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(new Date())) === 9;
  const regions = postingRun ? (await savedEventLists()).lists.filter((l) => l.region !== HOME_REGION) : []; // Texas's list was never in these numbers
  const tournaments: RegionTournament[] = regions.flatMap((r) => [...r.recent, ...r.tournaments]);
  const now = new Date();
  const withLinks = (game: string, when: "ended" | "starting") =>
    topTournaments(tournaments, game, when, now).map(({ slug, ...h }) => ({ ...h, smashy: `${siteUrl().origin}/events/${slug}` }));
  const games = ["melee", "ultimate"] as const;
  const lastWeek = Object.fromEntries(games.map((g) => [g, withLinks(g, "ended")]));
  const comingWeek = Object.fromEntries(games.map((g) => [g, withLinks(g, "starting")]));
  const { data } = await db
    .from("reels")
    .select("clip_id, platform, title, channel_name, channel_login, game, view_count, video_id")
    .gte("created_at", since)
    .eq("hidden", false)
    .eq("low_quality", false)
    .eq("unavailable", false)
    .eq("title_flagged", false)
    .order("view_count", { ascending: false })
    .limit(8);
  const recent = await recentSocial(db, 45);
  return {
    // What was already written, newest first, so the next post is a new one (round 1597), and the videos on hand.
    recent: recent.map((r) => ({ date: r.created_at.slice(0, 10), category: r.category, status: r.status, video: (r.meta as { video?: string } | null)?.video ?? null, body: r.body })),
    videos: SHOWCASE_VIDEOS.map((v) => ({ ...v, lastUsed: recent.find((r) => (r.meta as { video?: string } | null)?.video === v.slug)?.created_at.slice(0, 10) ?? null })),
    clips: (data ?? []).map((c) => ({
      title: c.title,
      game: c.game,
      views: c.view_count,
      credit: c.channel_name || c.channel_login,
      platform: c.platform,
      smashy: `${siteUrl().origin}/reels/${encodeURIComponent(c.clip_id)}`,
    })),
    lastWeek,
    comingWeek,
  };
}

/** Social posts drafted in the last while (not the rejected ones), newest first. */
async function recentSocial(db: Db, days: number) {
  const { data } = await db
    .from("persona_drafts")
    .select("body, category, status, created_at, meta")
    .eq("target", "social")
    .neq("status", "rejected")
    .gte("created_at", new Date(Date.now() - days * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(60);
  return data ?? [];
}

// ── Drafts in ─────────────────────────────────────────────────────────────────────────────────────────────

export type Submission =
  | { action: "ignore"; inboxId: string; reason?: string }
  | { action: "reply"; inboxId: string; category: string; body: string; note?: string; auto?: boolean }
  | { action: "escalate"; inboxId: string; summary: string; reason: string; holdingReply?: string }
  | {
      action: "social";
      platforms: Platform[];
      category: string;
      body: string;
      note?: string;
      auto?: boolean;
      reddit?: { subreddit: string; title: string };
      event?: { name: string; link?: string };
      /** A showcase video to go with it: a slug from SHOWCASE_VIDEOS (personaRules.ts). */
      video?: string;
    };

export class PersonaError extends Error {}

async function approvedEventsList() {
  try {
    return parseApprovedEvents(await readFile(path.join(process.cwd(), "docs/persona/approved-events.md"), "utf8"));
  } catch {
    return []; // file missing in this build: nothing counts as approved
  }
}

async function inboxRow(db: Db, id: string) {
  const { data } = await db.from("persona_inbox").select("*").eq("id", id).maybeSingle();
  if (!data) throw new PersonaError("No such inbox item");
  return data;
}

export async function submit(s: Submission, db: Db = createAdminClient()): Promise<{ draftId?: string; sent?: boolean }> {
  if (s.action === "ignore") {
    const row = await inboxRow(db, s.inboxId);
    await db.from("persona_inbox").update({ status: "ignored" }).eq("id", row.id);
    await log(db, "ignored", { inboxId: row.id, target: row.source, summary: `Ignored: ${(s.reason ?? "no reason given").slice(0, 300)}` });
    return {};
  }

  if (s.action === "escalate") {
    const row = await inboxRow(db, s.inboxId);
    const text = escalationPost({ source: row.source as InboxSource, link: row.link, summary: s.summary, reason: s.reason });
    // Escalations always reach Matthew, paused or not: they're for him only.
    await postMessage(await channelId(CHANNELS.escalations), { content: text, allowed_mentions: { parse: [] } });
    await log(db, "escalated", { inboxId: row.id, target: row.source, summary: `${s.reason}: ${s.summary}`.slice(0, 1000), url: row.link });
    if (row.source === "gmail" && row.thread_id) {
      try {
        await labelEscalate(row.thread_id);
        await log(db, "labeled", { inboxId: row.id, target: "gmail", summary: "Added the Gmail label Escalate", url: row.link });
      } catch (e) {
        await log(db, "failed", { inboxId: row.id, target: "gmail", summary: `Couldn't add the Escalate label: ${e instanceof Error ? e.message : e}` });
      }
    }
    await db.from("persona_inbox").update({ status: "escalated" }).eq("id", row.id);
    if (s.holdingReply?.trim()) {
      return submit({ action: "reply", inboxId: row.id, category: "holding", body: s.holdingReply, note: `Holding reply for an escalation (${s.reason})` }, db);
    }
    return {};
  }

  const settings = await personaSettings(db);

  if (s.action === "reply") {
    const row = await inboxRow(db, s.inboxId);
    if (!(SUPPORT_CATEGORIES as readonly string[]).includes(s.category)) throw new PersonaError(`Unknown category ${s.category}`);
    const body = s.body.trim();
    if (!body || body.length > 4000) throw new PersonaError("The reply must be 1 to 4,000 characters");
    const rt = (row.reply_to ?? {}) as Record<string, string | boolean | null>;
    let target: DraftTarget;
    if (row.source === "x") {
      target = "x_reply";
      const tooLong = socialTooLong(body, ["x"]);
      if (tooLong) throw new PersonaError(tooLong);
    } else if (row.source === "bluesky") {
      target = "bluesky_reply";
      const tooLong = socialTooLong(body, ["bluesky"]);
      if (tooLong) throw new PersonaError(tooLong);
      const { count } = await db
        .from("persona_drafts")
        .select("id", { count: "exact", head: true })
        .eq("target", "bluesky_reply")
        .gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
      if ((count ?? 0) >= BLUESKY_REPLIES_PER_DAY)
        throw new PersonaError(`Already ${BLUESKY_REPLIES_PER_DAY} Bluesky replies in the last 24 hours: ignore this one instead`);
    } else if (row.source === "gmail") target = "gmail_reply";
    else if (row.source === "discord") target = "discord_reply";
    else if (rt.canEmail) target = "email";
    else throw new PersonaError("This help-form message left no email address, so it can't be answered");
    const to =
      row.source === "discord" ? `${row.sender_name ?? "someone"} in ${row.subject}` : row.source === "x" ? `${row.sender ?? "a tweet"} on X` : row.source === "bluesky" ? `${row.sender ?? "a post"} on Bluesky` : String(rt.to ?? rt.contact ?? row.sender ?? "");
    const { data: draft, error } = await db
      .from("persona_drafts")
      .insert({
        inbox_id: row.id,
        target,
        platforms: target === "x_reply" ? ["x"] : target === "bluesky_reply" ? ["bluesky"] : [],
        category: s.category,
        subject: row.source === "discord" || row.source === "x" || row.source === "bluesky" ? null : row.source === "help_form" ? "Your message to Smashy" : replySubject(String(rt.subject ?? row.subject ?? "")),
        body,
        meta: { to, source: row.source, link: row.link, note: s.note?.slice(0, 500) ?? null },
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (row.status === "new") await db.from("persona_inbox").update({ status: "drafted" }).eq("id", row.id);
    const auto = s.auto === true && onlyKnownLinks(body) && mayAutoSend({ ...settings, target, category: s.category, platforms: [] });
    await log(db, "drafted", { draftId: draft.id, inboxId: row.id, target, summary: `${auto ? "Sending on its own" : "Draft for Matthew"}: ${s.category} reply to ${to}` });
    return afterDraft(db, draft.id, auto);
  }

  // Social post.
  if (!(SOCIAL_CATEGORIES as readonly string[]).includes(s.category)) throw new PersonaError(`Unknown category ${s.category}`);
  const platforms = [...new Set(s.platforms)].filter((p): p is Platform => p === "bluesky" || p === "x" || p === "reddit");
  if (!platforms.length) throw new PersonaError("Pick at least one of bluesky, x, reddit");
  const body = s.body.trim();
  const tooLong = socialTooLong(body, platforms);
  if (tooLong) throw new PersonaError(tooLong);
  if (platforms.includes("reddit") && !(s.reddit?.subreddit && s.reddit.title)) throw new PersonaError("A Reddit post needs a subreddit and a title");
  // No repeats (round 1597): the same words again within a month is refused, and says which post it repeats.
  const again = repeatOf(body, await recentSocial(db, 30));
  if (again) throw new PersonaError(`Too close to the post drafted on ${again.created_at.slice(0, 10)} ("${again.body.slice(0, 80)}…"). Write a new one: another feature, angle or opening line.`);
  if (s.video !== undefined && !showcaseVideo(s.video)) throw new PersonaError(`Unknown video ${String(s.video)}: use a slug from social.videos`);
  let note = s.note?.slice(0, 400) ?? "";
  let eventApproved = false;
  if (s.category === "event_shoutout") {
    eventApproved = Boolean(s.event) && isApprovedEvent(await approvedEventsList(), { name: s.event?.name, link: s.event?.link });
    if (!eventApproved) note = `⚠️ ${s.event?.name ?? "This event"} is not on approved-events.md: approve only if you're happy to feature it. ${note}`.trim();
  }
  const { data: draft, error } = await db
    .from("persona_drafts")
    .insert({
      target: "social",
      platforms,
      category: s.category,
      body,
      meta: { note: note || null, subreddit: s.reddit?.subreddit ?? null, title: s.reddit?.title ?? null, event: s.event ?? null, ...(s.video ? { video: s.video, videoUrl: showcaseVideoUrl(s.video, siteUrl().origin) } : {}) },
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const auto = s.auto === true && onlyKnownLinks(body) && mayAutoSend({ ...settings, target: "social", category: s.category, platforms, eventApproved });
  await log(db, "drafted", { draftId: draft.id, target: platforms.join("+"), summary: `${auto ? "Posting on its own" : "Draft for Matthew"}: ${s.category} post` });
  return afterDraft(db, draft.id, auto);
}

async function afterDraft(db: Db, draftId: string, auto: boolean): Promise<{ draftId: string; sent: boolean }> {
  if (auto) {
    const status = await sendDraft(draftId, { auto: true }, db);
    return { draftId, sent: status === "sent" };
  }
  try {
    await showCard(db, draftId);
  } catch (e) {
    // The draft is saved; retryCards() shows it on the next run.
    await log(db, "failed", { draftId, target: "discord", summary: `Couldn't show the draft in #smashy-drafts yet: ${e instanceof Error ? e.message : e}`.slice(0, 1000) });
  }
  return { draftId, sent: false };
}

/** Shows waiting drafts whose card never reached #smashy-drafts (Discord was down, or not set up yet). */
export async function retryCards(db: Db = createAdminClient()): Promise<number> {
  if (!botReady()) return 0;
  const { data } = await db.from("persona_drafts").select("id").in("status", ["pending", "held", "failed"]).is("discord_message_id", null).order("created_at").limit(10);
  let shown = 0;
  for (const d of data ?? []) {
    try {
      await showCard(db, d.id);
      shown++;
    } catch {
      break; // still failing: try again next run
    }
  }
  return shown;
}

// ── The card in #smashy-drafts ────────────────────────────────────────────────────────────────────────────

type DraftRow = { id: string; target: string; platforms: string[]; category: string; subject: string | null; body: string; status: string; meta: Json; discord_message_id: string | null; error: string | null; inbox_id: string | null };

async function draftRow(db: Db, id: string): Promise<DraftRow> {
  const { data } = await db.from("persona_drafts").select("id, target, platforms, category, subject, body, status, meta, discord_message_id, error, inbox_id").eq("id", id).maybeSingle();
  if (!data) throw new PersonaError("No such draft");
  return data;
}

export function openLink(draftId: string, platform: Platform): string {
  const secret = process.env.PERSONA_API_SECRET?.trim() ?? "";
  return `${siteUrl().origin}/api/persona/open/${draftId}?p=${platform}&s=${signOpen(draftId, platform, secret)}`;
}

/**
 * Where an approved X or Reddit draft should open: the compose page with the text filled in, and the post's video when
 * it has one (X's compose link can't carry a video, so api/persona/open shows a page that shares both).
 */
export async function composeUrl(draftId: string, platform: Platform, db: Db = createAdminClient()): Promise<{ to: string; body: string; video: ShowcaseVideo | null } | null> {
  const d = await draftRow(db, draftId);
  if ((d.target !== "social" && d.target !== "x_reply") || !d.platforms.includes(platform) || !["sent", "partly_sent"].includes(d.status)) return null;
  if (d.target === "x_reply") {
    const tweetId = d.inbox_id ? ((await inboxRow(db, d.inbox_id)).reply_to as { tweetId?: string } | null)?.tweetId : null;
    return tweetId && platform === "x" ? { to: xReplyUrl(tweetId, d.body), body: d.body, video: null } : null;
  }
  const meta = (d.meta ?? {}) as { subreddit?: string; title?: string; video?: string };
  const to = platform === "reddit" ? redditSubmitUrl(meta.subreddit ?? "smashbros", meta.title ?? "", d.body) : xComposeUrl(d.body);
  return { to, body: d.body, video: platform === "x" ? showcaseVideo(meta.video) : null };
}

async function showCard(db: Db, draftId: string, auto = false): Promise<void> {
  const d = await draftRow(db, draftId);
  const card = draftCard({ ...d, target: d.target as DraftTarget, platforms: d.platforms as Platform[], status: d.status as DraftStatus, meta: (d.meta ?? {}) as CardDraft["meta"], auto }, (p) => openLink(d.id, p));
  const channel = await channelId(CHANNELS.drafts);
  if (d.discord_message_id) {
    await editMessage(channel, d.discord_message_id, card);
  } else {
    const m = await postMessage(channel, card);
    await db.from("persona_drafts").update({ discord_message_id: m.id }).eq("id", d.id);
  }
}

// ── Matthew's decisions ───────────────────────────────────────────────────────────────────────────────────

export async function draftForEdit(id: string, db: Db = createAdminClient()) {
  const d = await draftRow(db, id);
  return { body: d.body, editable: d.status === "pending" || d.status === "held" || d.status === "failed" };
}

export async function decide(id: string, action: "approve" | "reject" | "edit" | "posted", by: string, newBody?: string, db: Db = createAdminClient()): Promise<void> {
  const d = await draftRow(db, id);
  if (action === "posted") {
    await log(db, "posted_by_hand", { draftId: id, target: d.platforms.filter((p) => p !== "bluesky").join("+"), summary: `${by} posted it by hand` });
    const meta = (d.meta ?? {}) as { results?: string[] };
    await db.from("persona_drafts").update({ meta: { ...meta, results: [...(meta.results ?? []), `Posted by hand (${by})`] } as NonNullable<Json> }).eq("id", id);
    await showCard(db, id);
    return;
  }
  if (!["pending", "held", "failed"].includes(d.status)) return; // already decided: a double tap does nothing
  if (action === "reject") {
    await db.from("persona_drafts").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("id", id);
    await log(db, "rejected", { draftId: id, target: d.target, summary: `Rejected by ${by}` });
    await showCard(db, id);
    return;
  }
  if (action === "edit") {
    const body = (newBody ?? "").trim();
    if (!body || body.length > 4000) throw new PersonaError("The text must be 1 to 4,000 characters");
    if (d.target === "social" || d.target === "x_reply" || d.target === "bluesky_reply") {
      const tooLong = socialTooLong(body, d.platforms as Platform[]);
      if (tooLong) throw new PersonaError(tooLong);
    }
    await db.from("persona_drafts").update({ body }).eq("id", id);
    await log(db, "edited", { draftId: id, target: d.target, summary: `Edited by ${by} (${d.body.length} → ${body.length} characters)`, detail: { before: d.body } });
  }
  await db.from("persona_drafts").update({ status: "approved", decided_at: new Date().toISOString(), error: null }).eq("id", id);
  await log(db, "approved", { draftId: id, target: d.target, summary: `Approved by ${by}` });
  // A video takes Bluesky up to a minute: the card says "sending…" meanwhile.
  if ((d.meta as { video?: string } | null)?.video) await showCard(db, id).catch(() => {});
  await sendDraft(id, { auto: false }, db);
}

// ── Sending ───────────────────────────────────────────────────────────────────────────────────────────────

/** Sends or posts one draft. Checks the kill switch right before anything leaves. */
export async function sendDraft(id: string, opts: { auto: boolean }, db: Db = createAdminClient()): Promise<DraftStatus> {
  const d = await draftRow(db, id);
  const finish = async (status: DraftStatus, fields: { error?: string | null; results?: string[] } = {}) => {
    const meta = (d.meta ?? {}) as Record<string, unknown>;
    await db
      .from("persona_drafts")
      .update({
        status,
        error: fields.error ?? null,
        sent_at: status === "sent" || status === "partly_sent" ? new Date().toISOString() : null,
        meta: (fields.results ? { ...meta, results: fields.results } : meta) as NonNullable<Json>,
      })
      .eq("id", id);
    await showCard(db, id, opts.auto).catch((e) => console.error("persona: card update failed", e instanceof Error ? e.message : e));
    return status;
  };

  if ((await personaSettings(db)).paused) {
    await log(db, "held", { draftId: id, target: d.target, summary: "Not sent: Smashy is paused" });
    return finish("held");
  }

  const inbox = d.inbox_id ? await inboxRow(db, d.inbox_id) : null;
  const rt = ((inbox?.reply_to ?? {}) as Record<string, string | null>) ?? {};
  try {
    if (d.target === "gmail_reply") {
      if (!rt.threadId || !rt.to) throw new PersonaError("The original email is missing");
      await sendMail({ to: rt.to, subject: d.subject ?? replySubject(rt.subject ?? ""), body: d.body, threadId: rt.threadId, inReplyTo: rt.messageId, references: rt.references });
      await log(db, "sent", { draftId: id, inboxId: inbox?.id, target: "gmail", summary: `Email reply sent to ${rt.to}${opts.auto ? " (on its own)" : ""}`, url: threadLink(rt.threadId) });
      return finish("sent", { results: [`Email sent to ${rt.to}`] });
    }
    if (d.target === "email") {
      const to = String(rt.contact ?? "");
      if (!isEmail(to)) throw new PersonaError("No email address to write to");
      const sent = await sendMail({ to, subject: d.subject ?? "Your message to Smashy", body: d.body });
      await log(db, "sent", { draftId: id, inboxId: inbox?.id, target: "email", summary: `Email sent to ${to}${opts.auto ? " (on its own)" : ""}`, url: threadLink(sent.threadId) });
      return finish("sent", { results: [`Email sent to ${to}`] });
    }
    if (d.target === "discord_reply") {
      if (!rt.channelId || !rt.messageId) throw new PersonaError("The original Discord message is missing");
      const m = await replyTo(rt.channelId, rt.messageId, d.body);
      const url = messageLink(rt.channelId, m.id);
      await log(db, "sent", { draftId: id, inboxId: inbox?.id, target: "discord", summary: `Discord reply posted${opts.auto ? " (on its own)" : ""}`, url });
      return finish("sent", { results: [`Discord reply: ${url}`] });
    }
    if (d.target === "x_reply") {
      // No X API: approving makes the "Open X to reply" button; Matthew's tap posts it.
      await log(db, "ready_to_post", { draftId: id, inboxId: inbox?.id, target: "x", summary: "Approved reply on X: waiting for Matthew's tap", url: inbox?.link ?? null });
      return finish("sent", { results: ['X: tap "Open X to reply" below'] });
    }
    if (d.target === "bluesky_reply") {
      if (!blueskyReady()) throw new PersonaError("Bluesky is not set up yet");
      if (!rt.uri || !rt.cid) throw new PersonaError("The original Bluesky post is missing");
      const url = await replyOnBluesky(d.body, { uri: rt.uri, cid: rt.cid }, { uri: rt.rootUri ?? rt.uri, cid: rt.rootCid ?? rt.cid });
      await log(db, "posted", { draftId: id, inboxId: inbox?.id, target: "bluesky", summary: `Replied on Bluesky to ${inbox?.sender ?? "a post"}`, url });
      return finish("sent", { results: [`Bluesky reply: ${url}`] });
    }
    // Social: Bluesky is posted here; X and Reddit wait for Matthew's tap on the card.
    const results: string[] = [];
    let failed = 0;
    for (const p of d.platforms as Platform[]) {
      if (p === "bluesky") {
        try {
          if (!blueskyReady()) throw new PersonaError("Bluesky is not set up yet");
          if ((await personaSettings(db)).paused) throw new PersonaError("Smashy was paused before this went out");
          const video = showcaseVideo((d.meta as { video?: string } | null)?.video);
          const url = await postToBluesky(d.body, video);
          results.push(`Bluesky: ${url}`);
          await log(db, "posted", { draftId: id, target: "bluesky", summary: `Posted on Bluesky${opts.auto ? " (on its own)" : ""}`, url });
        } catch (e) {
          failed++;
          results.push(`Bluesky failed: ${e instanceof Error ? e.message : e}`);
          await log(db, "failed", { draftId: id, target: "bluesky", summary: `Bluesky post failed: ${e instanceof Error ? e.message : e}` });
        }
      } else {
        results.push(`${p === "x" ? "X" : "Reddit"}: tap "Open ${p === "x" ? "X" : "Reddit"} to post" below`);
        await log(db, "ready_to_post", { draftId: id, target: p, summary: `Approved for ${p === "x" ? "X" : "Reddit"}: waiting for Matthew's tap` });
      }
    }
    const status: DraftStatus = failed === 0 ? "sent" : failed === d.platforms.length ? "failed" : "partly_sent";
    return finish(status, { results, error: failed ? "One or more platforms failed; see Result" : null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await log(db, "failed", { draftId: id, target: d.target, summary: `Sending failed: ${msg}`.slice(0, 1000) });
    return finish("failed", { error: msg.slice(0, 1000) });
  }
}

/** Whether a request carries the assistant's secret (the hourly Claude task). Constant-time: see bearerMatches. */
export const personaAuthorized = (request: Request): boolean =>
  bearerMatches(request.headers.get("authorization"), process.env.PERSONA_API_SECRET);
