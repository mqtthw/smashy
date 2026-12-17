import { describe, expect, it } from "vitest";
import type { ReplayGame, ReplayPlayer } from "@/lib/slippiStats";
import { percents, perGame, rate, techCheck } from "@/lib/techCheck";
import { planAfterTournament, TROUBLES } from "@/lib/practiceFocus";
import { EMPTY_DOC } from "@/lib/practice";
import { en } from "@/lib/i18n/en";
import type { MessageKey } from "@/lib/i18n/core";

const r = { count: 0, total: 0 };
const p = (code: string, extra: Partial<ReplayPlayer> = {}): ReplayPlayer => ({
  index: code === "ME#1" ? 0 : 1, code, name: code, character: "Fox", won: true, kills: 0, damage: 0,
  openingsPerKill: r, damagePerOpening: r, neutralWins: r, counterHits: r, inputsPerMinute: r,
  lCancels: { success: 8, fail: 2 }, techs: { in: 2, away: 1, neutral: 1, missed: 1 }, wallTechs: { success: 0, fail: 0 }, ...extra,
});
const game = (startAt: string | null, me: Partial<ReplayPlayer> = {}): ReplayGame => ({ file: "x.slp", startAt, stage: "Battlefield", frames: 7200, players: [p("ME#1", me), p("OPP#2")] });

describe("techCheck", () => {
  it("adds up one day's games, with no earlier days", () => {
    const c = techCheck([game("2026-12-06T20:00:00"), game("2026-12-06T21:00:00")], "ME#1")!;
    expect(c.games).toBe(2);
    expect(c.day).toBeNull();
    expect(c.beforeGames).toBe(0);
    expect(c.lines.map((l) => l.key)).toEqual(["lcancel", "tech"]); // no wall techs counted, so no line
    expect(c.lines[0].now).toEqual({ made: 16, total: 20 });
    expect(c.lines[1].now).toEqual({ made: 8, total: 10 });
    expect(c.lines.every((l) => l.before === null)).toBe(true);
    expect(c.spread).toEqual({ in: 50, away: 25, neutral: 25, n: 8 });
  });

  it("puts the latest day next to earlier days once there are enough of them", () => {
    const earlier = [1, 2, 3].map((d) => game(`2026-12-0${d}T20:00:00`, { lCancels: { success: 5, fail: 5 } }));
    const c = techCheck([...earlier, game("2026-12-06T20:00:00")], "ME#1")!;
    expect(c.games).toBe(1);
    expect(c.day).toBe("2026-12-06");
    expect(c.beforeGames).toBe(3);
    expect(c.lines[0].before).toEqual({ made: 15, total: 30 });
    expect(techCheck([...earlier.slice(0, 2), game("2026-12-06T20:00:00")], "ME#1")!.lines[0].before).toBeNull();
  });

  it("leaves out games without tech counts and players not in the games", () => {
    expect(techCheck([game(null, { techs: undefined })], "ME#1")).toBeNull();
    expect(techCheck([game(null)], "NOBODY#9")).toBeNull();
  });

  it("adds wavedashes and shines a game, and ledgedashes with invincibility left (round 1389)", () => {
    const moves = { wavedash: 4, waveland: 2, ledgedash: 2, ledgedashLeft: 1, ledgedashFrames: 5, waveshine: 3, multishine: 0 };
    const c = techCheck([game(null, { moves }), game(null, { moves: { ...moves, waveshine: undefined, multishine: undefined } })], "ME#1")!;
    expect(c.lines.map((l) => l.key)).toEqual(["lcancel", "wavedash", "waveland", "ledgedash", "waveshine", "tech"]); // no multishines at all, so no line
    const at = (k: string) => c.lines.find((l) => l.key === k)!;
    expect(at("wavedash")).toMatchObject({ kind: "perGame", now: { made: 8, total: 2 } });
    expect(at("waveshine").now).toEqual({ made: 3, total: 1 }); // only the Fox or Falco game counts
    expect(at("ledgedash")).toMatchObject({ kind: "rate", now: { made: 2, total: 4 }, avgFrames: 5, trouble: "ledge" });
    expect(perGame(at("wavedash").now)).toBe(4);
  });

  it("shows the tech spread only with enough techs", () => {
    expect(techCheck([game(null, { techs: { in: 1, away: 1, neutral: 0, missed: 3 } })], "ME#1")!.spread).toBeNull();
  });

  it("rounds percents to add up to 100", () => {
    expect(percents(1, 1, 1)).toEqual([34, 33, 33]);
    expect(percents(0, 0, 0)).toEqual([0, 0, 0]);
    expect(rate({ made: 2, total: 3 })).toBe(67);
    expect(rate({ made: 0, total: 0 })).toBeNull();
  });

  it("each line's trouble makes a focus and a routine", () => {
    const say = (key: MessageKey, values?: Record<string, string | number>) => Object.entries(values ?? {}).reduce((x, [k, v]) => x.replace(`{${k}}`, String(v)), en[key] as string);
    for (const l of techCheck([game(null, { wallTechs: { success: 1, fail: 1 } })], "ME#1")!.lines) {
      expect(TROUBLES.some((t) => t.key === l.trouble)).toBe(true);
      const plan = planAfterTournament(EMPTY_DOC, [l.trouble], "", l.trouble, say)!;
      expect(plan.doc.focus).not.toBeNull();
      expect(plan.routine).not.toBeNull();
    }
  });
});
