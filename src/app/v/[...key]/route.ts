// A post video (round 1458): forwards to where it's watched from. That's a link to Cloudflare R2 that works for an
// hour; the bucket isn't public, so this is the only way in, and only for the file shapes Smashy makes (deleted videos
// are gone from R2, so their links stop working). Vercel's edge keeps each forward for half an hour, so a much-watched
// video costs almost nothing here either. Older videos, saved on Supabase, are copied to R2 the first time (round 1669).
import { R2_KEY } from "@/lib/r2";
import { videoAddress } from "@/lib/videoHome";

export async function GET(_request: Request, { params }: RouteContext<"/v/[...key]">) {
  const key = (await params).key.join("/");
  if (!R2_KEY.test(key) || !key.endsWith(".mp4")) return new Response("Not found", { status: 404 });
  const to = await videoAddress(key);
  if (!to) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: to, "cache-control": "public, max-age=1800, s-maxage=1800" } });
}
