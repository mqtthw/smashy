"use client";
// A daily puzzle's saved state for one game in this browser (round 1028: each daily game has its own puzzle): the
// day's guesses and the record of solved days. A game with no record yet starts from the one kept before round 1028
// (carryStats), so a streak carries over.
import { carryStats, dailyKeys, readStats, type DailyStats } from "@/lib/arcade";
import type { GameKey } from "@/lib/games";
import { useStoredState } from "@/lib/useStoredState";

export function useDailyStats(puzzle: "major" | "player", game: GameKey, day: number): [DailyStats, (stats: DailyStats) => void] {
  const [stored, setStored] = useStoredState(dailyKeys(puzzle, game).stats, "");
  const [legacy] = useStoredState(`arcade.${puzzle}.stats`, "");
  const stats = stored ? readStats(stored) : carryStats(readStats(legacy), day);
  return [stats, (next) => setStored(JSON.stringify(next))];
}

export function useDailyGuesses(puzzle: "major" | "player", game: GameKey) {
  return useStoredState(dailyKeys(puzzle, game).guesses, "");
}
