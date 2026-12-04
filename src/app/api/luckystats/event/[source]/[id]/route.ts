// A finished Melee event's Lucky Stats card data, for the card on its bracket page (round 1116, lib/luckyStats.ts).
// Kept by the CDN for a day, so most asks never run this. Crawlers get nothing: the free key's lookups are for people.
import { headers } from "next/headers";
import { getLuckyEvent, luckyStatsOn } from "@/lib/luckyStats";
import { luckyEventHasStats, luckyEventQuery } from "@/lib/luckyStatsEvent";
import { isCrawler } from "@/lib/guestPages";

const noStore = { "cache-control": "no-store", "x-robots-tag": "noindex" };
const keptADay = { "cache-control": "public, max-age=3600, s-maxage=86400", "x-robots-tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ source: string; id: string }> }) {
  const { source, id } = await params;
  if (!luckyEventQuery(source, id) || !luckyStatsOn()) return Response.json({ event: null }, { status: 404, headers: keptADay });
  if (isCrawler((await headers()).get("user-agent"))) return new Response(null, { status: 204, headers: noStore });
  const event = await getLuckyEvent(source, id);
  if (event === undefined) return Response.json({ event: null }, { status: 503, headers: noStore });
  return Response.json({ event: luckyEventHasStats(event) ? event : null }, { headers: keptADay });
}
