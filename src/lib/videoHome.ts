// Where a post video is watched from (round 1669). Videos posted before Cloudflare R2 was set up (round 1458) are on
// Supabase, whose free plan sends out 5 GB a month in all, and every watch sent the whole file (5 to 12 MB) again:
// on 2026-12-26 four watches were as much as everything else the site asked for. R2 sends files for free, so the first
// watch copies the video there, and it's watched from R2 from then on. The original stays on Supabase.
import "server-only";
import { OLD_VIDEOS_HELD_UNTIL } from "./oldVideos";
import { MAX_VIDEO_BYTES, R2_PREFIX, supabaseVideoUrl } from "./postVideoLinks";
import { r2Has, r2Link, r2On, r2Put } from "./r2";
import { createAdminClient } from "./supabase/admin";

/** How long a link to R2 works, in seconds. */
const LINK_SECONDS = 3600;
/** After a copy fails, how long this server sends people to Supabase instead of trying again. */
const REST_MS = 60 * 60_000;
let restUntil = 0;

// Videos known to be on R2, and copies being made right now, so people watching at once share one.
const there = new Set<string>();
const copying = new Map<string, Promise<boolean>>();

/** Copies a video from Supabase to R2. False: it's gone. */
async function copyOver(key: string): Promise<boolean> {
  // Only a video Smashy still lists: Supabase's network can go on answering for a deleted file for a while, and a
  // video a moderator removed mustn't come back as a copy.
  const { data, error } = await createAdminClient().from("post_videos").select("id").eq("path", key).eq("status", "ready").limit(1);
  if (error) throw new Error(error.message);
  if (!data.length) return false;
  const res = await fetch(supabaseVideoUrl(key), { cache: "no-store" });
  if (res.status === 400 || res.status === 404) return false; // Supabase answers 400 for a file that isn't there
  if (!res.ok) throw new Error(`Supabase answered ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_VIDEO_BYTES) throw new Error(`odd size: ${bytes.length}`);
  await r2Put(key, bytes, "video/mp4");
  return true;
}

/**
 * The address to watch a finished video at ("<user id>/<random id>.mp4"), or null when it's gone. Never throws:
 * when R2 is off or not answering, it's Supabase's own address, as before.
 */
export async function videoAddress(key: string, now = Date.now()): Promise<string | null> {
  if (!r2On() || now < restUntil) return supabaseVideoUrl(key);
  try {
    if (!there.has(key) && !(await r2Has(key))) {
      let copy = copying.get(key);
      if (!copy) {
        copy = copyOver(key).finally(() => copying.delete(key));
        copying.set(key, copy);
      }
      if (!(await copy)) return null;
    }
    const link = await r2Link(key, "GET", LINK_SECONDS);
    if (there.size > 5000) there.clear();
    there.add(key);
    return link;
  } catch (e) {
    restUntil = now + REST_MS;
    console.warn("A post video couldn't be served from R2, using Supabase:", e instanceof Error ? e.message : e);
    return supabaseVideoUrl(key);
  }
}

/**
 * Copies every older video that isn't on R2 yet, one at a time, for the daily job (round 1670). Does nothing before the
 * database plan's new month. Answers how many are on R2; stops at the first that can't be copied and tries again the next day.
 */
export async function moveOldVideos(now = Date.now()): Promise<{ onR2: number; of: number } | "waiting"> {
  if (now < OLD_VIDEOS_HELD_UNTIL || !r2On()) return "waiting";
  const { data, error } = await createAdminClient().from("post_videos").select("path").eq("status", "ready").not("path", "like", `${R2_PREFIX}%`).limit(200);
  if (error) throw new Error(error.message);
  let onR2 = 0;
  for (const { path } of data) {
    if (!path) continue;
    await videoAddress(path, now);
    if (now < restUntil) break;
    if (there.has(path)) onR2++;
  }
  return { onR2, of: data.length };
}
