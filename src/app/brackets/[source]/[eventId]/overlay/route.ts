// Stream overlay for a start.gg or parry.gg bracket (round 1077): an OBS / Streamlabs browser source (about 1280 x 160,
// see-through) that follows the deepest set being played, or the set in ?set=. Reloads itself every 5 seconds.
import { connection } from "next/server";
import { isSource } from "@/lib/brackets";
import { isLang } from "@/lib/i18n/core";
import { bracketOverlayResponse } from "@/lib/streamOverlay";

export async function GET(req: Request, { params }: { params: Promise<{ source: string; eventId: string }> }) {
  await connection();
  const url = new URL(req.url);
  const langParam = url.searchParams.get("lang");
  const lang = isLang(langParam) ? langParam : "en";
  const { source, eventId } = await params;
  if (!isSource(source) || !/^[\w-]{1,40}$/.test(decodeURIComponent(eventId))) return new Response("Not found", { status: 404 });
  return bracketOverlayResponse(source, decodeURIComponent(eventId), url.searchParams.get("group"), url.searchParams.get("set"), lang);
}
