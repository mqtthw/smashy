// A start.gg player's Lucky Stats card data, for the card on their player page (round 1113, lib/luckyStats.ts).
// The answer is kept by the CDN for a day, so most asks never run this. Crawlers get nothing: the free key's 300
// lookups a day are for people.
import { headers } from "next/headers";
import { getLuckyPlayer, luckyStatsOn } from "@/lib/luckyStats";
import { luckyHasStats } from "@/lib/luckyStatsPlayer";
import { isCrawler } from "@/lib/guestPages";
import { statsAllowedForPlayer } from "@/lib/playerStats";

const noStore = { "cache-control": "no-store", "x-robots-tag": "noindex" };
const keptADay = { "cache-control": "public, max-age=3600, s-maxage=86400", "x-robots-tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id) || !luckyStatsOn()) return Response.json({ player: null }, { status: 404, headers: keptADay });
  if (isCrawler((await headers()).get("user-agent"))) return new Response(null, { status: 204, headers: noStore });
  // Nothing for a player who asked not to be shown on Smashy, asked for directly (round 1118: the page already hides it).
  if (!(await statsAllowedForPlayer(id))) return Response.json({ player: null }, { headers: noStore });
  const player = await getLuckyPlayer(id);
  if (player === undefined) return Response.json({ player: null }, { status: 503, headers: noStore });
  return Response.json({ player: luckyHasStats(player) ? player : null }, { headers: keptADay });
}
