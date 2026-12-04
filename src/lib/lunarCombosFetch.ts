// The combos Reels shows from Lunar Melee (round 1129, lib/lunarCombos.ts): the month's biggest kill combos from
// tournament games. Since round 1152 the reels refresh (lib/reels.ts syncLunarCombos) asks for them and saves each as
// a reel, so they get likes and comments; Lunar is asked once a refresh, never per visitor (its fair-use notes ask for
// that). An empty list when Lunar can't be reached.
import "server-only";
import { LUNAR_API } from "@/lib/lunar";
import { parseLunarCombos, pickCombos, type LunarCombo } from "@/lib/lunarCombos";

/** How far back combos come from. */
const DAYS = 30;

export async function fetchLunarCombos(): Promise<LunarCombo[]> {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
  const res = await fetch(`${LUNAR_API}/api/clips`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "user-agent": "smashy.gg reels (+https://smashy.gg)" },
    // Kill combos of at least 60%, the biggest first; more than are kept, so the one-per-player limit has room.
    body: JSON.stringify({ type: "combo", source: "tournament", killOnly: true, minDamage: 60, startDate: since, sort: "best", limit: 100 }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Lunar answered ${res.status}`);
  return pickCombos(parseLunarCombos(await res.json()));
}
