import { describe, expect, it } from "vitest";
import { matchups, drills } from "@/lib/practice";
import { newReplayDays, replayCharacter, replayDayId, replaySessions } from "@/lib/practiceReplays";
import type { ReplayGame, ReplayPlayer } from "@/lib/slippiStats";

const r = { count: 0, total: 0 };
const player = (code: string, character: string, won: boolean | null, ls = 0, lf = 0): ReplayPlayer =>
  ({ index: 0, code, name: code, character, won, kills: 0, damage: 0, openingsPerKill: r, damagePerOpening: r, neutralWins: r, counterHits: r, inputsPerMinute: r, lCancels: { success: ls, fail: lf } }) as ReplayPlayer;
const game = (at: string, me: ReplayPlayer, opp: ReplayPlayer): ReplayGame => ({ file: at, startAt: at, stage: "Battlefield", frames: 3600 * 4, players: [me, opp] });
const words = { routine: "Slippi replays", games: "Games", lcancel: "L-cancel in games" };

describe("Slippi replays into the practice log", () => {
  it("maps Slippi's short names to the roster", () => {
    expect(replayCharacter("Falcon")).toBe("captain-falcon");
    expect(replayCharacter("Puff")).toBe("jigglypuff");
    expect(replayCharacter("Marth")).toBe("marth");
    expect(replayCharacter("Sandbag")).toBeNull();
  });
  it("makes one entry per day with matchups and the L-cancel rate", () => {
    const games = [
      game("2026-12-08T20:00:00", player("ME#1", "Fox", true, 8, 2), player("OP#1", "Marth", false)),
      game("2026-12-08T20:10:00", player("ME#1", "Fox", false, 5, 5), player("OP#1", "Marth", true)),
      game("2026-12-08T20:20:00", player("ME#1", "Fox", true, 4, 0), player("OP#2", "Puff", false)),
      game("2026-12-09T19:00:00", player("ME#1", "Fox", null), player("OP#3", "Sheik", null)),
    ];
    const out = replaySessions(games, "ME#1", words);
    expect(out).toHaveLength(2);
    const day = out.find((s) => s.blocks.length > 1)!;
    expect(day.minutes).toBe(12);
    expect(day.blocks).toEqual([
      { title: "Games · Marth", minutes: 0, hits: 1, misses: 1, games: true, vs: "marth" },
      { title: "Games · Jigglypuff", minutes: 0, hits: 1, misses: 0, games: true, vs: "jigglypuff" },
      { title: "L-cancel in games", minutes: 0, hits: 17, misses: 7 },
    ]);
    expect(matchups(out)).toEqual([{ vs: "marth", wins: 1, losses: 1 }, { vs: "jigglypuff", wins: 1, losses: 0 }]);
    expect(drills(out).map((d) => d.title)).toEqual(["L-cancel in games"]);
  });
  it("gives the same id for the same player and day, shaped like a UUID", () => {
    expect(replayDayId("ME#1", "2026-12-08")).toBe(replayDayId("ME#1", "2026-12-08"));
    expect(replayDayId("ME#1", "2026-12-08")).not.toBe(replayDayId("ME#1", "2026-12-09"));
    expect(replayDayId("ME#1", "2026-12-08")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("the same day in two accounts", () => {
  const games = [game("2026-12-08T20:00:00", player("Port 1", "Fox", true), player("OP#1", "Marth", false)), game("2026-12-09T20:00:00", player("Port 1", "Fox", true), player("OP#1", "Marth", false))];
  it("gets an id of its own in each, and a guest's stays as it was", () => {
    const ids = [null, "ann", "bob"].map((owner) => replaySessions(games, "Port 1", words, owner)[0].id);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe(replayDayId("Port 1", "2026-12-08"));
    expect(ids[1]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it("skips days already in the log, under the new id or the old one", () => {
    const list = replaySessions(games, "Port 1", words, "ann");
    const old = { ...list[0], id: replayDayId("Port 1", "2026-12-08") };
    expect(newReplayDays(list, "Port 1", [])).toEqual(list);
    expect(newReplayDays(list, "Port 1", [old])).toEqual([list[1]]);
    expect(newReplayDays(list, "Port 1", [old, list[1]])).toEqual([]);
  });
});
