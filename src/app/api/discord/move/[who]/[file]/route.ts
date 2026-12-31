// /api/discord/move/fox/usmash.gif?h=…: a Melee move as a looping GIF, for the Discord bot's /move (round 1690). Here
// and not under /frame-data because Vercel's bot check already lets /api/discord through, which Discord's picture
// fetcher needs. Made from the site's own files the first time it's asked for, then kept by Vercel's cache and Discord's.
// Only the ~1,500 real addresses work, each with its one right fingerprint, so made-up ones never cost any drawing.
import sharp from "sharp";
import { moveGif, type Pixels } from "@/lib/frameGif";
import { frameMoves, framePictures, hasFrameData, pictureUrl } from "@/lib/frameDataFiles";
import type { PictureFile } from "@/lib/frameShapes";
import { moveGifPath } from "@/lib/discordFrames";
import { siteUrl } from "@/lib/siteMeta";

export const maxDuration = 30;

const none = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });

async function get(path: string): Promise<Response> {
  const res = await fetch(new URL(path, siteUrl()), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${res.status} for ${path}`);
  return res;
}
async function unpack(path: string): Promise<Pixels> {
  const { data, info } = await sharp(Buffer.from(await (await get(path)).arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export async function GET(request: Request, { params }: RouteContext<"/api/discord/move/[who]/[file]">) {
  const { who, file } = await params;
  const key = file.match(/^([A-Za-z0-9-]{1,40})\.gif$/)?.[1];
  if (!key || !hasFrameData(who)) return none();
  const m = (await frameMoves(who)).find((x) => x.k === key);
  const right = m && (await moveGifPath(who, key));
  const url = new URL(request.url);
  if (!m || !right || `${url.pathname}${url.search}` !== right) return none();
  try {
    const src = pictureUrl(who, await framePictures(who), key)!;
    const picture = (await (await get(src)).json()) as PictureFile;
    const base = src.slice(0, src.lastIndexOf("/") + 1);
    const gif = moveGif(m, picture, await Promise.all(picture.sheets.map((s) => unpack(base + s))));
    return new Response(gif, { headers: { "Content-Type": "image/gif", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
  } catch (e) {
    console.error("discord move gif:", who, key, e instanceof Error ? e.message : e);
    return new Response("Couldn't make it", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
