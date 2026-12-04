// Two start.gg players' Lucky Stats head-to-head, for the set and commentator pages (round 1118, lib/luckyStats.ts).
// Nothing for players who asked not to be shown on Smashy (the same rule as their player pages). Kept by the CDN for
// a day; crawlers get nothing.
import { headers } from "next/headers";
import { getLuckyHeadToHead, luckyStatsOn } from "@/lib/luckyStats";
import { luckyH2hPlayed } from "@/lib/luckyStatsH2h";
import { isCrawler } from "@/lib/guestPages";
import { statsAllowedForPlayer } from "@/lib/playerStats";

const noStore = { "cache-control": "no-store", "x-robots-tag": "noindex" };
const keptADay = { "cache-control": "public, max-age=3600, s-maxage=86400", "x-robots-tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ a: string; b: string }> }) {
  const { a, b } = await params;
  if (!/^\d{1,12}$/.test(a) || !/^\d{1,12}$/.test(b) || a === b || !luckyStatsOn()) return Response.json({ h2h: null }, { status: 404, headers: keptADay });
  if (isCrawler((await headers()).get("user-agent"))) return new Response(null, { status: 204, headers: noStore });
  const [allowA, allowB] = await Promise.all([statsAllowedForPlayer(a), statsAllowedForPlayer(b)]);
  if (!allowA || !allowB) return Response.json({ h2h: null }, { headers: noStore });
  const h2h = await getLuckyHeadToHead(a, b);
  if (h2h === undefined) return Response.json({ h2h: null }, { status: 503, headers: noStore });
  return Response.json({ h2h: luckyH2hPlayed(h2h) ? h2h : null }, { headers: keptADay });
}
