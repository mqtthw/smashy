// A guest's replay numbers kept while they sign in (round 1636): they come back for a day, and nothing odd does.
import { describe, expect, it } from "vitest";
import { keptText, readKept } from "@/lib/keptReplayStats";
import type { SavedReplaySummary } from "@/lib/replayProfile";

const summary: SavedReplaySummary = {
  games: 10, wins: 6, losses: 4, minutes: 42, kills: 30, openingsPerKill: 4.25, damagePerOpening: 15.5, neutralWinRate: 0.52,
  counterHitRate: 0.31, inputsPerMinute: 310, lCancelRate: 0.8, byCharacter: [{ name: "Fox", games: 10, wins: 6, losses: 4 }], byOpponentCharacter: [], byStage: [],
};
const now = 1_800_000_000_000;

describe("replay numbers kept through signing in", () => {
  it("come back the same", () => expect(readKept(keptText(summary, now), now + 60_000)).toEqual(summary));
  it("are gone after a day", () => expect(readKept(keptText(summary, now), now + 25 * 60 * 60 * 1000)).toBeNull());
  it("are ignored when missing, broken, from the future or changed by hand", () => {
    expect(readKept(null, now)).toBeNull();
    expect(readKept("{nope", now)).toBeNull();
    expect(readKept(keptText(summary, now + 5000), now)).toBeNull();
    expect(readKept(JSON.stringify({ at: now, summary: { ...summary, byCharacter: [{ name: "call me", games: 1, wins: 1, losses: 0 }] } }), now)).toBeNull();
  });
});
