// Who rated Melee players use, when their sets at majors never said (round 1701): counted from every offline event's results
// (lib/meleeFill.ts, filling from 2027-01-08; nobody is found before then). Facts from start.gg, no ratings.
import "server-only";
import { createAdminClient } from "./supabase/admin";

/** Each of these players' characters and in how many sets, over the last two years. Empty when it can't be read. */
export async function meleeCharacterCounts(playerIds: string[]): Promise<Map<string, [string, number][]>> {
  const players = playerIds.filter((id) => /^\d{1,9}$/.test(id)).map(Number);
  const out = new Map<string, [string, number][]>();
  if (!players.length) return out;
  const { data, error } = await createAdminClient().rpc("melee_mains", { players });
  if (error) console.error("Melee characters unreadable:", error.message);
  for (const [player, character, sets] of (error ? [] : data ?? []) as [number, string, number][]) {
    const id = String(player);
    (out.get(id) ?? out.set(id, []).get(id)!).push([character, sets]);
  }
  return out;
}
