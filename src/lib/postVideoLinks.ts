// Where post videos live (Cloudflare R2 once it's set up, otherwise Supabase Storage). Kept apart from postVideos.ts so pages that only show
// videos don't load the video converter.

export type PostVideo = { url: string; posterUrl: string; width: number; height: number; durationMs: number };

/** Raw uploads (private; the browser puts the file here, the server processes and deletes it). */
export const POST_VIDEO_UPLOADS_BUCKET = "post-video-uploads";
/** Finished videos (MP4) and their still pictures (WebP), public. */
export const POST_VIDEOS_BUCKET = "post-videos";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // Supabase's free plan allows 50 MB per file
export const MAX_VIDEO_SECONDS = 120; // two minutes (round 1383 raised it from 60)
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

/**
 * Saved paths starting "r2:" are kept on Cloudflare R2 (round 1458): their link is Smashy's own
 * /v/..., which forwards to a short-lived R2 link (src/app/v/[...key]/route.ts). Older videos are on Supabase, and
 * since round 1669 they use the same /v/... links: the first time one is watched it's copied to R2, so Supabase sends
 * it once and not at every watch. Still pictures (WebP) are on Supabase, public.
 */
export const R2_PREFIX = "r2:";
export const postVideoUrl = (path: string) =>
  path.startsWith(R2_PREFIX) ? `/v/${path.slice(R2_PREFIX.length)}` : path.endsWith(".mp4") ? `/v/${path}` : supabaseVideoUrl(path);

/** Where a file in the public bucket is on Supabase itself. */
export const supabaseVideoUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${POST_VIDEOS_BUCKET}/${path}`;

/** "0:42" */
export function videoLength(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
