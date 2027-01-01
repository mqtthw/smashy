// Scheduled refresh of majors (start.gg), Reels clips (Twitch/YouTube) and the Texas events list (start.gg),
// plus clearing out unused post photos.
// Called by a scheduler (Vercel Cron, see vercel.json: daily at 11:00 UTC, the most Vercel's free plan
// allows; page views also refresh things in the background when they're stale) with "Authorization: Bearer <CRON_SECRET>".
// Each job only runs if it's due and not already running (see lib/refreshJobs.ts), so extra calls are harmless.
import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { syncActiveRegions, syncTexasEvents } from "@/lib/events";
import { syncMajors } from "@/lib/majors";
import { fillArchive } from "@/lib/majorEvents";
import { fillMajorSets } from "@/lib/majorSets";
import { chainWaits } from "@/lib/historyFillChain";
import { startHistoryFill } from "@/lib/historyFillStart";
import { syncReels } from "@/lib/reels";
import { refreshTrending } from "@/lib/trendingVideos";
import { cleanupEmptyConversations } from "@/lib/messages";
import { cleanupPostImages } from "@/lib/postImages";
import { cleanupPostVideos } from "@/lib/postVideos";
import { moveOldVideos } from "@/lib/videoHome";
import { registerCommands } from "@/lib/discordRegister";
import { runRefresh } from "@/lib/refreshJobs";
import { sendEventReminders } from "@/lib/rsvps";
import { sendWeeklyDigests } from "@/lib/digest";
import { sendHostedReminders } from "@/lib/hostedPromotion";
import { sendFollowedSignups } from "@/lib/playerFollows";
import { startggQuietBy } from "@/lib/startgg";
import { sendMissedWelcomes } from "@/lib/welcomeMessage";
import { pingSearchEngines } from "@/lib/searchPing";
import { sendLocalEmails } from "@/lib/localEmailRun";
import { sendLocalsPosts } from "@/lib/localsPostRun";
import { postClipsOfWeek } from "@/lib/clipsOfWeekPostRun";

export const maxDuration = 300; // the majors scan can take a minute; give it room

// The history fill's share of those five minutes, counted from the start of the job (round 1662).
const QUIET_BY_MS = 140_000; // how long it waits for this server's start.gg minute to clear
const QUIET_LOAD = 5; // ...down to this many requests in the last minute (the fill gives way above 25)
const ARCHIVE_UNTIL_MS = 200_000; // results and standings start no request after this
const FILL_UNTIL_MS = 240_000; // sets stop 20 seconds before this

function allowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return Boolean(secret) && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function GET(request: Request) {
  if (!allowed(request)) return new Response("Not allowed", { status: 401 });
  const started = Date.now();
  // Slightly under the visitor-triggered intervals (6h / 3h / 3h), so the schedule does the work.
  const [majors, reels, events, images, chats, reminders, regionsAndDigest, welcomes, trending] = await Promise.all([
    runRefresh("majors", 5 * 60, syncMajors),
    runRefresh("reels", 2 * 60, syncReels),
    runRefresh("events", 2 * 60 + 30, syncTexasEvents),
    // Photo files from deleted posts and abandoned uploads (safe to run any time, no lock needed).
    // ...and the same for videos (plus raw uploads that were never processed).
    Promise.all([cleanupPostImages(), cleanupPostVideos()]).catch((e) => (console.error("Image/video cleanup failed", e), "failed")),
    // Chats nobody is in anymore (and their photos).
    cleanupEmptyConversations().catch((e) => (console.error("Chat cleanup failed", e), "failed")),
    // "Tomorrow: <event>" for people who said they're going.
    // ...and for everyone signed up to an event hosted on Smashy.
    Promise.all([sendEventReminders(), sendHostedReminders()]).catch((e) => (console.error("Event reminders failed", e), "failed")),
    // Events lists for the other regions people play in (stalest first), THEN the Monday digest, so the
    // digest reads fresh lists instead of fetching the same regions from start.gg again.
    (async () => {
      const regions = await syncActiveRegions().catch((e) => (console.error("Region events failed", e), "failed"));
      const digest = await sendWeeklyDigests().catch((e) => (console.error("Weekly digest failed", e), "failed"));
      return { regions, digest };
    })(),
    // The hello from @smashyhq for new accounts that stopped partway through joining (round 1628).
    sendMissedWelcomes().catch((e) => (console.error("Missed welcome messages failed", e), "failed")),
    // The week's trending YouTube videos (round 1642); page views of /videos keep it fresh between these.
    refreshTrending(5 * 60),
  ]);
  // "MkLeo signed up for …" for people who follow a player (round 799): up to a minute, before the history
  // fill takes what's left of start.gg's room.
  // Mondays: the week's most liked clips as a post from @smashyhq (round 843).
  const clipsPost = await postClipsOfWeek().catch((e) => (console.error("Clips of the week post failed", e), "failed"));
  // Mondays: each connected Discord channel gets its area's week (round 1685), once the lists above are fresh.
  const locals = await sendLocalsPosts().catch((e) => (console.error("Weekly locals posts failed", e instanceof Error ? e.message : e), "failed"));
  if (locals !== "not Monday") console.log("Weekly locals posts to Discord:", locals);
  // The emails members asked for (round 1697), once the lists above are fresh. "no key": not set up on this site.
  const emails = await sendLocalEmails().catch((e) => (console.error("Reminder emails failed", e instanceof Error ? e.message : e), "failed"));
  console.log("Reminder emails:", emails);
  // New event pages to Bing and the search engines it shares with (round 1684), once the lists above are fresh.
  const search = await pingSearchEngines().catch((e) => (console.error("Telling Bing about new pages failed", e instanceof Error ? e.message : e), "failed"));
  console.log("New pages to Bing:", search);
  // The Discord bot's commands, so a new one shows up by itself (round 1690).
  const commands = await registerCommands().catch((e) => (console.error("Registering the Discord commands failed", e instanceof Error ? e.message : e), "failed" as const));
  console.log("Discord commands registered:", commands);
  const follows = await sendFollowedSignups({ until: Date.now() + 60_000 }).catch((e) => (console.error("Followed player alerts failed", e), "failed"));
  // Older members' videos to Cloudflare R2, once the database plan's new month starts (round 1670).
  const oldVideos = await moveOldVideos().catch((e) => (console.error("Moving older videos failed", e), "failed"));
  if (oldVideos !== "waiting") console.log("Older videos on R2:", oldVideos);
  // Smash history: winners and top 8s of past majors nobody has opened yet, a few dozen a day. Last, so
  // it only uses the start.gg room the jobs above leave (it stops when start.gg is busy).
  // "Busy" is this server having sent more than a few requests in the last minute, and the jobs above send that many
  // themselves: on 2026-12-25 both fill steps were over two seconds after the followed-player check, having saved
  // nothing, as on the days before. So this server's minute gets time to clear first (round 1662), and the fill
  // then has until FILL_UNTIL_MS: the year scans it starts and the chain's first run still need room after the answer.
  const quiet = await startggQuietBy(started + QUIET_BY_MS, QUIET_LOAD);
  const archive = await fillArchive({ until: started + ARCHIVE_UNTIL_MS }).catch((e) => (console.error("Smash history fill failed", e), "failed"));
  // ...then the sets played at past majors (head-to-head and characters), in whatever time is left.
  const sets = await fillMajorSets({ until: started + FILL_UNTIL_MS }).catch((e) => (console.error("Smash history sets failed", e), "failed"));
  console.log("Smash history fill (daily job):", { quiet, archive, sets, seconds: Math.round((Date.now() - started) / 1000) });
  // ...and keeps filling in the quiet hours after this, a few minutes per run (round 583), until it's all saved.
  // Not before the database plan's new month, though (round 1662, historyFillChain.ts).
  if (chainWaits(Date.now())) console.log("Smash history fill chain: waiting for the database plan's new month");
  else after(() => startHistoryFill(1).catch((e) => console.error(e instanceof Error ? e.message : e)));
  return Response.json({ majors, reels, events, images, chats, reminders, ...regionsAndDigest, welcomes, trending, clipsPost, locals, emails, search, commands, follows, oldVideos, archive, sets });
}
