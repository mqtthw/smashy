// A post video kept on Cloudflare R2 (round 1458): forwards to a link that works for an hour. The
// bucket isn't public, so this is the only way in, and only for the file shapes Smashy makes
// (deleted videos are gone from R2, so their links stop working). Vercel's edge keeps each
// forward for half an hour, so a much-watched video costs almost nothing here either.
import { r2Link, r2On, R2_KEY } from "@/lib/r2";

export async function GET(_request: Request, { params }: RouteContext<"/v/[...key]">) {
  const key = (await params).key.join("/");
  if (!r2On() || !R2_KEY.test(key) || !key.endsWith(".mp4")) return new Response("Not found", { status: 404 });
  const to = await r2Link(key, "GET", 3600);
  return new Response(null, { status: 302, headers: { location: to, "cache-control": "public, max-age=1800, s-maxage=1800" } });
}
