// "Open X to post" / "Open Reddit to post" on an approved draft in #smashy-drafts: sends Matthew's phone to X's or
// Reddit's compose page with the post filled in. Discord can't hold the whole compose link in a button (512
// characters at most), so the button points here. A phone link can't carry the secret itself, so each link carries
// a signature made from the secret (PERSONA_API_SECRET) for that one draft and platform. It's checked first, in
// constant time, and anything without a valid one gets 401 before anything else runs.
import { connection } from "next/server";
import { composeUrl } from "@/lib/persona";
import { checkOpen, showcaseVideoUrl } from "@/lib/personaRules";
import { sharePage } from "@/lib/personaShare";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = decodeURIComponent(url.pathname.split("/").pop() ?? "");
  const platform = url.searchParams.get("p");
  const secret = process.env.PERSONA_API_SECRET?.trim();
  if (
    !secret ||
    secret.length < 32 ||
    !/^[0-9a-f-]{36}$/.test(id) ||
    (platform !== "x" && platform !== "reddit") ||
    !checkOpen(id, platform, url.searchParams.get("s") ?? "", secret)
  ) {
    return new Response("Not allowed", { status: 401 });
  }
  await connection();
  const to = await composeUrl(id, platform).catch(() => null);
  if (!to) return new Response("Not found", { status: 404 });
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  // A post with a video: X's compose link takes words only, so this page hands X both.
  if (to.video) return new Response(sharePage({ body: to.body, xUrl: to.to, video: showcaseVideoUrl(to.video.slug, ""), name: `smashy-${to.video.slug}.mp4` }), { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  return new Response(null, { status: 302, headers: { ...headers, Location: to.to } });
}
