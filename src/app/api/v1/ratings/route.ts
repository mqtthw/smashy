// Ratings from majors (round 1089, docs/luckystats-parity-plan.md #20): a game's Rating list (lib/majorRatings.ts, as on
// Rankings → Rating), with each player's tier and 90-day change, plus the biggest upsets of the last year. ?player= (a
// start.gg player id) returns just that player's row (null when they're not in the list). Players hiding their stats
// are left out.
import { isGameKey, type GameKey } from "@/lib/games";
import { ACTIVE_DAYS, CLIMB_DAYS, SETTLED_RD, ratingBoard, tierOf } from "@/lib/majorRatings";
import { playersHidingStats } from "@/lib/playerStats";
import { apiError, apiFailed, apiJson } from "@/lib/publicApi";

const RATED: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];
const LIST = 100;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const game = params.get("game") ?? "melee";
  const player = params.get("player");
  if (!isGameKey(game) || !RATED.includes(game)) return apiError(400, `game must be one of ${RATED.join(", ")}.`);
  if (player !== null && !/^\d{1,12}$/.test(player)) return apiError(400, "player must be a start.gg player id (digits).");
  try {
    const board = await ratingBoard(game);
    const ids = [...new Set([...board.list.slice(0, LIST * 2).map((r) => r.playerId), ...board.upsets.flatMap((u) => [u.winnerId, u.loserId]), ...(player ? [player] : [])])];
    const hidden = await playersHidingStats(ids);
    const row = (r: (typeof board.list)[number]) => ({
      rank: r.rank,
      startggPlayerId: r.playerId,
      name: r.name,
      rating: r.rating,
      deviation: r.rd,
      tier: tierOf(r.rank, board.players).toUpperCase(),
      setsWon: r.wins,
      setsLost: r.sets - r.wins,
      change90Days: r.climb,
      peak: r.peak,
      lastPlayed: new Date(r.last).toISOString(),
    });
    const about = {
      game,
      method: "Glicko-2, weekly, from the sets at majors saved in Smash history. Majors only, not locals.",
      listed: `Players who played a major in the last ${ACTIVE_DAYS} days with a deviation under ${SETTLED_RD}.`,
      ratedPlayers: board.players,
    };
    if (player) {
      const found = hidden.has(player) ? undefined : board.list.find((r) => r.playerId === player);
      return apiJson({ ...about, player: found ? row(found) : null });
    }
    return apiJson({
      ...about,
      players: board.list.filter((r) => !hidden.has(r.playerId)).slice(0, LIST).map(row),
      upsets: board.upsets
        .filter((u) => !hidden.has(u.winnerId) && !hidden.has(u.loserId))
        .slice(0, 20)
        .map((u) => ({ at: new Date(u.at).toISOString(), winner: { startggPlayerId: u.winnerId, name: u.winnerName, rating: u.winnerRating }, loser: { startggPlayerId: u.loserId, name: u.loserName, rating: u.loserRating }, winnerChance: Math.round(u.chance * 1000) / 1000, major: u.majorName, round: u.round })),
      changeWindowDays: CLIMB_DAYS,
    });
  } catch (e) {
    return apiFailed("ratings", e);
  }
}
